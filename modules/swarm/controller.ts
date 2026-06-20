import { db } from "../../lib/db";
import {
  aiWorkspaceConfig,
  missions,
  tasks,
  agentRuns,
  proposedActions,
  schedules,
  aiRequests,
  auditLogs,
} from "../../db/schema/core";
import { eq, and, desc } from "drizzle-orm";
import { registerTool, executeTool } from "../core/tools";
import { proposeAction } from "../ai/approvals";
import { z } from "zod";
import { Decimal } from "decimal.js";

// --- 1. Toggle Global Kill Switch ---
export function registerSwarmTools() {
  try {
    registerTool({
      name: "swarm.toggle_kill_switch",
      description: "Enables or disables the global agent kill switch for a workspace. Role-gated to OWNER.",
      input: z.object({
        workspaceId: z.string(),
        active: z.boolean(),
      }),
      output: z.object({
        success: z.boolean(),
        killSwitchActive: z.boolean(),
      }),
      requiredRole: "OWNER",
      mutates: true,
      handler: async (ctx, input) => {
        return await db.transaction(async (tx) => {
          // Toggle the config
          await tx
            .update(aiWorkspaceConfig)
            .set({ killSwitchActive: input.active })
            .where(eq(aiWorkspaceConfig.workspaceId, input.workspaceId));

          // Audit log the action
          await tx.insert(auditLogs).values({
            workspaceId: input.workspaceId,
            action: "TOGGLE_SWARM_KILL_SWITCH",
            entityType: "ai_workspace_config",
            entityId: input.workspaceId,
            actorType: ctx.actorType,
            actorId: ctx.actorId,
            payload: { active: input.active },
          });

          return {
            success: true,
            killSwitchActive: input.active,
          };
        });
      },
    });

    // --- 2. Set Swarm Autonomy Configuration ---
    registerTool({
      name: "swarm.set_autonomy",
      description: "Sets the global swarm autonomy level for a workspace (OFF, SUGGEST, APPROVE, AUTO).",
      input: z.object({
        workspaceId: z.string(),
        level: z.enum(["OFF", "SUGGEST", "APPROVE", "AUTO"]),
      }),
      output: z.object({
        success: z.boolean(),
        autonomyLevel: z.string(),
      }),
      requiredRole: "OWNER",
      mutates: true,
      handler: async (ctx, input) => {
        return await db.transaction(async (tx) => {
          await tx
            .update(aiWorkspaceConfig)
            .set({ autonomyLevel: input.level })
            .where(eq(aiWorkspaceConfig.workspaceId, input.workspaceId));

          await tx.insert(auditLogs).values({
            workspaceId: input.workspaceId,
            action: "SET_SWARM_AUTONOMY_LEVEL",
            entityType: "ai_workspace_config",
            entityId: input.workspaceId,
            actorType: ctx.actorType,
            actorId: ctx.actorId,
            payload: { autonomyLevel: input.level },
          });

          return {
            success: true,
            autonomyLevel: input.level,
          };
        });
      },
    });

    // --- 3. Get Fleet Status Board ---
    registerTool({
      name: "swarm.get_fleet_status",
      description: "Returns active mission progress, running agents, and overall spend vs caps.",
      input: z.object({
        workspaceId: z.string(),
      }),
      output: z.object({
        killSwitchActive: z.boolean(),
        autonomyLevel: z.string(),
        runningMissionsCount: z.number(),
        runningAgentsCount: z.number(),
        totalSpendUsd: z.string(),
        spendCapUsd: z.string(),
      }),
      requiredRole: "VIEWER",
      mutates: false,
      handler: async (ctx, input) => {
        const [config] = await db
          .select()
          .from(aiWorkspaceConfig)
          .where(eq(aiWorkspaceConfig.workspaceId, input.workspaceId))
          .limit(1);

        const activeMissions = await db
          .select()
          .from(missions)
          .where(
            and(
              eq(missions.workspaceId, input.workspaceId),
              eq(missions.status, "RUNNING")
            )
          );

        const activeRuns = await db
          .select()
          .from(agentRuns)
          .where(
            and(
              eq(agentRuns.workspaceId, input.workspaceId),
              eq(agentRuns.status, "RUNNING")
            )
          );

        // Sum up the total costs of AI requests in this workspace
        const requests = await db
          .select({ costUsd: aiRequests.costUsd })
          .from(aiRequests)
          .where(eq(aiRequests.workspaceId, input.workspaceId));

        const totalCost = requests.reduce(
          (sum, req) => sum.plus(new Decimal(req.costUsd)),
          new Decimal(0)
        );

        return {
          killSwitchActive: config ? config.killSwitchActive : false,
          autonomyLevel: config ? config.autonomyLevel : "APPROVE",
          runningMissionsCount: activeMissions.length,
          runningAgentsCount: activeRuns.length,
          totalSpendUsd: totalCost.toFixed(4),
          spendCapUsd: config ? config.spendCapUsd : "100.0000",
        };
      },
    });

    // --- 4. Get Mission DAG View ---
    registerTool({
      name: "swarm.get_mission_dag",
      description: "Returns a mission's list of tasks as a DAG representing execution dependencies.",
      input: z.object({
        workspaceId: z.string(),
        missionId: z.string(),
      }),
      output: z.object({
        missionId: z.string(),
        goal: z.string(),
        status: z.string(),
        tasks: z.array(
          z.object({
            id: z.string(),
            agentKey: z.string(),
            goal: z.string(),
            status: z.string(),
            dependsOn: z.array(z.string()),
            attempts: z.number(),
          })
        ),
      }),
      requiredRole: "VIEWER",
      mutates: false,
      handler: async (ctx, input) => {
        const [m] = await db
          .select()
          .from(missions)
          .where(
            and(
              eq(missions.id, input.missionId),
              eq(missions.workspaceId, input.workspaceId)
            )
          )
          .limit(1);

        if (!m) throw new Error("Mission not found.");

        const missionTasks = await db
          .select()
          .from(tasks)
          .where(eq(tasks.missionId, m.id));

        return {
          missionId: m.id,
          goal: m.goal,
          status: m.status,
          tasks: missionTasks.map((t) => ({
            id: t.id,
            agentKey: t.agentKey,
            goal: t.goal,
            status: t.status,
            dependsOn: t.dependsOn as string[],
            attempts: t.attempts,
          })),
        };
      },
    });

    // --- 5. Control Mission ---
    registerTool({
      name: "swarm.control_mission",
      description: "Steers or changes the status of a long-running mission. Role-gated to ACCOUNTANT.",
      input: z.object({
        workspaceId: z.string(),
        missionId: z.string(),
        action: z.enum(["PAUSE", "RESUME", "CANCEL"]),
      }),
      output: z.object({
        missionId: z.string(),
        status: z.string(),
        success: z.boolean(),
      }),
      requiredRole: "ACCOUNTANT",
      mutates: true,
      handler: async (ctx, input) => {
        return await db.transaction(async (tx) => {
          let targetStatus = "RUNNING";
          if (input.action === "PAUSE") targetStatus = "PAUSED";
          if (input.action === "CANCEL") targetStatus = "FAILED";

          await tx
            .update(missions)
            .set({ status: targetStatus, updatedAt: new Date() })
            .where(
              and(
                eq(missions.id, input.missionId),
                eq(missions.workspaceId, input.workspaceId)
              )
            );

          await tx.insert(auditLogs).values({
            workspaceId: input.workspaceId,
            action: `STEER_MISSION_${input.action}`,
            entityType: "missions",
            entityId: input.missionId,
            actorType: ctx.actorType,
            actorId: ctx.actorId,
            payload: { action: input.action },
          });

          return {
            missionId: input.missionId,
            status: targetStatus,
            success: true,
          };
        });
      },
    });

    // --- 6. Get Aggregated Approvals Hub ---
    registerTool({
      name: "swarm.get_approvals_hub",
      description: "Returns the aggregated proposed action proposals awaiting review across the workspace.",
      input: z.object({
        workspaceId: z.string(),
      }),
      output: z.array(
        z.object({
          id: z.string(),
          toolName: z.string(),
          toolInput: z.any(),
          rationale: z.string().nullable(),
          confidence: z.string(),
          risk: z.string(),
          status: z.string(),
        })
      ),
      requiredRole: "ACCOUNTANT",
      mutates: false,
      handler: async (ctx, input) => {
        return await db
          .select({
            id: proposedActions.id,
            toolName: proposedActions.toolName,
            toolInput: proposedActions.toolInput,
            rationale: proposedActions.rationale,
            confidence: proposedActions.confidence,
            risk: proposedActions.risk,
            status: proposedActions.status,
          })
          .from(proposedActions)
          .where(eq(proposedActions.workspaceId, input.workspaceId))
          .orderBy(desc(proposedActions.createdAt));
      },
    });

  } catch (err) {
    // ignore tool duplication on duplicate loads
  }
}

// Call on load
registerSwarmTools();
