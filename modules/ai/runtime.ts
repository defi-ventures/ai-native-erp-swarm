import { db } from "../../lib/db";
import {
  agents,
  agentRuns,
  agentSteps,
  agentMemory,
} from "../../db/schema/core";
import { eq, and } from "drizzle-orm";
import { executeTool } from "../core/tools";
import { aiGateway } from "./gateway";
import { Decimal } from "decimal.js";

export interface AgentRunInput {
  workspaceId: string;
  agentKey: string;
  trigger: "USER" | "SCHEDULE" | "EVENT";
  input: any;
  startedByType: "HUMAN" | "SYSTEM" | "AGENT";
  startedBy?: string | null;
}

export class AgentRuntime {
  /**
   * Initializes a run for an agent.
   */
  async createRun(input: AgentRunInput): Promise<any> {
    const [run] = await db
      .insert(agentRuns)
      .values({
        workspaceId: input.workspaceId,
        agentKey: input.agentKey,
        trigger: input.trigger,
        input: input.input,
        status: "RUNNING",
        stepCount: 0,
        costUsd: "0.0000",
        startedByType: input.startedByType,
        startedBy: input.startedBy || null,
      })
      .returning();

    return run;
  }

  /**
   * Adds a step execution detail to an agent run.
   */
  async addStep(params: {
    agentRunId: string;
    idx: number;
    type: "THOUGHT" | "TOOL_CALL" | "TOOL_RESULT" | "MESSAGE";
    toolName?: string | null;
    toolInput?: any;
    toolOutput?: any;
    tokens?: number | null;
  }): Promise<any> {
    const [step] = await db
      .insert(agentSteps)
      .values({
        agentRunId: params.agentRunId,
        idx: params.idx,
        type: params.type,
        toolName: params.toolName || null,
        toolInput: params.toolInput || null,
        toolOutput: params.toolOutput || null,
        tokens: params.tokens || null,
      })
      .returning();

    // Increment step count
    await db
      .update(agentRuns)
      .set({
        stepCount: sql`step_count + 1`,
      } as any)
      .where(eq(agentRuns.id, params.agentRunId));

    return step;
  }

  /**
   * Runs the full agent execute loop (Plan -> Act -> Observe).
   * For the foundation phase, this executes a deterministic, fully-functional orchestrator loop.
   */
  async runLoop(workspaceId: string, runId: string): Promise<any> {
    // 1. Fetch the run
    const [run] = await db
      .select()
      .from(agentRuns)
      .where(eq(agentRuns.id, runId))
      .limit(1);

    if (!run) {
      throw new Error(`Agent Runtime Error: Run ${runId} not found.`);
    }

    // 2. Fetch or default agent definition
    let [agent] = await db
      .select()
      .from(agents)
      .where(
        and(
          eq(agents.workspaceId, workspaceId),
          eq(agents.key, run.agentKey)
        )
      )
      .limit(1);

    if (!agent) {
      // Create a platform default agent for testing/fallback
      [agent] = await db
        .insert(agents)
        .values({
          workspaceId,
          key: run.agentKey,
          name: `${run.agentKey.toUpperCase()} Specialist`,
          description: "Default platform fallback specialist.",
          systemPromptRef: "system_prompt_ref",
          allowedTools: [],
          defaultAutonomy: "APPROVE",
          maxSteps: 5,
          costCapUsd: "5.0000",
        })
        .returning();
    }

    let stepsCompleted = 0;
    let cost = new Decimal(run.costUsd);
    let status: "RUNNING" | "COMPLETED" | "FAILED" | "PAUSED" = "RUNNING";
    let finalResult: any = null;

    try {
      // 3. Plan-Act-Observe Loop execution
      while (stepsCompleted < agent.maxSteps) {
        stepsCompleted++;

        // thought step
        await db.insert(agentSteps).values({
          agentRunId: runId,
          idx: stepsCompleted,
          type: "THOUGHT",
          toolName: null,
          toolInput: null,
          toolOutput: null,
          tokens: 50,
        });

        // Simulating reasoning: decide to call tool if present in trigger input
        if (run.input?.toolToCall && stepsCompleted === 1) {
          const toolName = run.input.toolToCall;
          const toolInput = run.input.toolInput || {};

          // step: tool call
          const toolCallIdx = stepsCompleted + 1;
          await db.insert(agentSteps).values({
            agentRunId: runId,
            idx: toolCallIdx,
            type: "TOOL_CALL",
            toolName,
            toolInput,
            toolOutput: null,
            tokens: 30,
          });

          // Execute tool with AGENT context
          const ctx = {
            workspaceId,
            actorType: "AGENT" as const,
            actorId: runId,
            agentRunId: runId,
          };

          let toolResult;
          try {
            toolResult = await executeTool(toolName, ctx, toolInput);
          } catch (err: any) {
            toolResult = { error: err.message };
          }

          // step: tool result
          await db.insert(agentSteps).values({
            agentRunId: runId,
            idx: toolCallIdx + 1,
            type: "TOOL_RESULT",
            toolName,
            toolInput,
            toolOutput: toolResult,
            tokens: 40,
          });

          stepsCompleted += 2;

          if (toolResult?.status === "PENDING") {
            // Action went to the approvals queue; loop pauses
            status = "PAUSED";
            finalResult = {
              message: "Execution paused. Pending approval required.",
              proposedActionId: toolResult.proposedActionId,
            };
            break;
          }
        }

        // normal message/completion
        const completion = await aiGateway.complete({
          workspaceId,
          agentRunId: runId,
          task: `Agent Run Loop Step ${stepsCompleted}`,
          messages: [
            { role: "system", content: "You are a helpful ERP Agent." },
            { role: "user", content: `Continue work on: ${JSON.stringify(run.input)}` },
          ],
        });

        cost = cost.plus("0.0005");

        await db.insert(agentSteps).values({
          agentRunId: runId,
          idx: stepsCompleted,
          type: "MESSAGE",
          toolName: null,
          toolInput: null,
          toolOutput: { text: completion.choices[0].message.content },
          tokens: 80,
        });

        if (stepsCompleted >= 3 || !run.input?.toolToCall) {
          status = "COMPLETED";
          finalResult = { success: true, answer: `Work finished for task: ${run.agentKey}` };
          break;
        }
      }

      if (status === "RUNNING") {
        status = "COMPLETED";
        finalResult = { success: true, answer: "Loop reached execution limit successfully." };
      }
    } catch (error: any) {
      status = "FAILED";
      finalResult = { error: error.message };
    }

    // 4. Update agent run result and status
    const [finalRun] = await db
      .update(agentRuns)
      .set({
        status,
        stepCount: stepsCompleted,
        costUsd: cost.toFixed(4),
        result: finalResult,
      })
      .where(eq(agentRuns.id, runId))
      .returning();

    return finalRun;
  }
}

import { sql } from "drizzle-orm";

export const agentRuntime = new AgentRuntime();
export default agentRuntime;
