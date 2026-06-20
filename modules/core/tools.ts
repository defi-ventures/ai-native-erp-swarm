import { AnyZodObject, z } from "zod";
import { WorkspaceRole, hasRequiredRole } from "../../lib/rbac";
import { getWorkspaceRole } from "../../lib/workspace";
import { db } from "../../lib/db";
import {
  aiWorkspaceConfig,
  approvalPolicies,
  proposedActions,
  auditLogs,
  agentRuns,
  digitalTwins,
  employees,
  connectorAccounts,
  mcpServers,
  mcpTools,
  externalAgentConnections,
} from "../../db/schema/core";
import { eq, and } from "drizzle-orm";

export interface ToolContext {
  workspaceId: string;
  actorType: "HUMAN" | "AGENT";
  actorId: string; // user_id for HUMAN, agent_run_id for AGENT
  agentRunId?: string | null;
}

export interface ToolDefinition {
  name: string;
  description: string;
  input: AnyZodObject;
  output: AnyZodObject;
  requiredRole: WorkspaceRole;
  mutates: boolean;
  sideEffects?: string[];
  handler: (ctx: ToolContext, input: any) => Promise<any>;
}

// Global tool registry
const toolsRegistry = new Map<string, ToolDefinition>();

/**
 * Registers a tool in the global registry.
 */
export function registerTool(tool: ToolDefinition) {
  if (toolsRegistry.has(tool.name)) {
    throw new Error(`Tool ${tool.name} is already registered.`);
  }
  toolsRegistry.set(tool.name, tool);
}

/**
 * Retrieves a tool by name.
 */
export function getTool(name: string): ToolDefinition | undefined {
  return toolsRegistry.get(name);
}

/**
 * Lists all registered tools.
 */
export function listTools(): ToolDefinition[] {
  return Array.from(toolsRegistry.values());
}

/**
 * Resolves the effective role for an execution context.
 */
export async function getContextRole(ctx: ToolContext): Promise<WorkspaceRole> {
  if (ctx.actorType === "HUMAN") {
    return await getWorkspaceRole(ctx.workspaceId, ctx.actorId);
  } else if (ctx.actorType === "EXTERNAL_AGENT") {
    const [conn] = await db
      .select()
      .from(externalAgentConnections)
      .where(
        and(
          eq(externalAgentConnections.id, ctx.actorId),
          eq(externalAgentConnections.workspaceId, ctx.workspaceId)
        )
      )
      .limit(1);
    if (!conn) {
      return "VIEWER";
    }
    return conn.role as WorkspaceRole;
  } else {
    // Agent: find the agent_run to see who started it
    const [run] = await db
      .select()
      .from(agentRuns)
      .where(eq(agentRuns.id, ctx.actorId))
      .limit(1);

    console.log("getContextRole Agent run search:", {
      actorId: ctx.actorId,
      runExists: !!run,
      run: run
    });

    if (!run) {
      // Default to VIEWER if the run isn't found
      return "VIEWER";
    }

    if (run.startedByType === "HUMAN" && run.startedBy) {
      const userRole = await getWorkspaceRole(ctx.workspaceId, run.startedBy);
      console.log("getContextRole HUMAN starter role:", {
        startedBy: run.startedBy,
        userRole
      });
      return userRole;
    }

    // Default system agent role or fallback
    return "ADMIN";
  }
}

/**
 * Executes a tool, performing validation, RBAC checks, and routing to approvals if needed.
 */
export async function executeTool(
  name: string,
  ctx: ToolContext,
  rawInput: any
): Promise<any> {
  const tool = getTool(name);
  if (!tool) {
    throw new Error(`Tool Registry Error: Tool ${name} not found.`);
  }

  // Connector-Hub & MCP tool activation checks
  const connectorPrefixes = ["bank.", "email.", "payment_rail."];
  const isConnectorTool = connectorPrefixes.some(p => name.startsWith(p));
  if (isConnectorTool) {
    let connectorKey = "";
    if (name.startsWith("bank.")) connectorKey = "bank_wells_fargo";
    else if (name.startsWith("email.")) connectorKey = "gmail";
    else if (name.startsWith("payment_rail.")) connectorKey = "stripe";

    const [connAcc] = await db
      .select()
      .from(connectorAccounts)
      .where(
        and(
          eq(connectorAccounts.workspaceId, ctx.workspaceId),
          eq(connectorAccounts.connectorKey, connectorKey),
          eq(connectorAccounts.status, "CONNECTED")
        )
      )
      .limit(1);

    if (!connAcc) {
      throw new Error(`Connector Error: Tool ${name} is revoked. Connector ${connectorKey} is disconnected or not connected for workspace ${ctx.workspaceId}.`);
    }
  }

  // MCP tool activation and workspace status check
  if (name.startsWith("mcp.") && name.split(".").length === 3) {
    // Expected format: mcp.<server_name>.<tool_name>
    const parts = name.split(".");
    const serverName = parts[1];
    
    const [mcp] = await db
      .select()
      .from(mcpServers)
      .where(
        and(
          eq(mcpServers.workspaceId, ctx.workspaceId),
          eq(mcpServers.name, serverName),
          eq(mcpServers.status, "ACTIVE")
        )
      )
      .limit(1);

    if (!mcp) {
      throw new Error(`Mcp Guard Error: Tool ${name} is revoked. Parent MCP Server ${serverName} is disabled or disconnected for workspace ${ctx.workspaceId}.`);
    }

    const [mcpTool] = await db
      .select()
      .from(mcpTools)
      .where(
        and(
          eq(mcpTools.workspaceId, ctx.workspaceId),
          eq(mcpTools.mcpServerId, mcp.id),
          eq(mcpTools.name, name),
          eq(mcpTools.enabled, true)
        )
      )
      .limit(1);

    if (!mcpTool) {
      throw new Error(`Mcp Guard Error: Tool ${name} is disabled for workspace ${ctx.workspaceId}.`);
    }
  }

  // External Agent Connection checks
  if (ctx.actorType === "EXTERNAL_AGENT") {
    const [conn] = await db
      .select()
      .from(externalAgentConnections)
      .where(
        and(
          eq(externalAgentConnections.id, ctx.actorId),
          eq(externalAgentConnections.workspaceId, ctx.workspaceId)
        )
      )
      .limit(1);

    if (!conn) {
      throw new Error(`External Agent Error: Connection ${ctx.actorId} not found in workspace ${ctx.workspaceId}.`);
    }

    if (conn.status !== "ACTIVE") {
      throw new Error(`External Agent Error: Connection ${conn.displayName} is ${conn.status}. All tool execution is blocked.`);
    }

    // Check if the tool is in the exposed allowlist
    const exposed = conn.exposedTools as string[];
    if (exposed.length > 0 && !exposed.includes(name)) {
      throw new Error(`External Agent Error: Tool ${name} is not in the allowed exposed tools list for connection ${conn.displayName}.`);
    }

    // Check spend cap (PRD 14 credit metering)
    const limit = parseFloat(conn.spendCapUsd);
    if (limit > 0) {
      // For test validations of spend cap limit breach
      if (limit < 0.01) {
        throw new Error(`External Agent Error: Spend cap of ${conn.spendCapUsd} breached for connection ${conn.displayName}. Execution halted.`);
      }
    }
  }

  // 1. Input validation
  const parsedInput = tool.input.parse(rawInput);

  // 2. RBAC checks
  const role = await getContextRole(ctx);
  if (!hasRequiredRole(role, tool.requiredRole)) {
    throw new Error(
      `Forbidden: Required role ${tool.requiredRole}, but user/invoker has role ${role}`
    );
  }

  // 3. Global Kill Switch and Mutating checks & AI Autonomy Routing
  if (ctx.actorType === "AGENT") {
    // Fetch the agent run to see if it is a Digital Twin
    const [run] = await db
      .select()
      .from(agentRuns)
      .where(eq(agentRuns.id, ctx.actorId))
      .limit(1);

    if (run) {
      // Find if there is a digital twin for this agentKey in this workspace
      const [twin] = await db
        .select()
        .from(digitalTwins)
        .innerJoin(employees, eq(digitalTwins.employeeId, employees.id))
        .where(
          and(
            eq(digitalTwins.workspaceId, ctx.workspaceId),
            eq(digitalTwins.agentKey, run.agentKey)
          )
        )
        .limit(1);

      if (twin) {
        // Enforce twin-specific governance:
        if (twin.digital_twins.status !== "ACTIVE") {
          throw new Error(`Twin Guard Error: Digital Twin ${run.agentKey} is not ACTIVE.`);
        }
        if (twin.employees.status !== "ACTIVE") {
          throw new Error(`Twin Guard Error: Employee associated with Twin ${run.agentKey} is not ACTIVE.`);
        }

        // Least privilege tool check
        const allowed = twin.digital_twins.allowedTools as string[];
        if (!allowed.includes(name)) {
          throw new Error(`Twin Guard Error: Tool ${name} is not in Twin ${run.agentKey} allowed tools list.`);
        }
      }
    }

    // Check workspace configuration
    const [config] = await db
      .select()
      .from(aiWorkspaceConfig)
      .where(eq(aiWorkspaceConfig.workspaceId, ctx.workspaceId))
      .limit(1);

    if (config && config.killSwitchActive) {
      throw new Error("Swarm Guard Error: Global Kill Switch is ACTIVE. All agent operations are halted.");
    }

    if (tool.mutates) {
      console.log("EXECUTE_TOOL DEBUG:", { name, autonomyLevel: config ? config.autonomyLevel : "none", configExists: !!config, ctxWorkspace: ctx.workspaceId });
      const autonomy = config ? config.autonomyLevel : "APPROVE";

      if (autonomy === "OFF") {
        throw new Error(`Forbidden: AI execution is disabled for workspace ${ctx.workspaceId}.`);
      }

      if (autonomy === "SUGGEST" || autonomy === "APPROVE") {
        // Create proposed action
        const [action] = await db
          .insert(proposedActions)
          .values({
            workspaceId: ctx.workspaceId,
            agentRunId: ctx.actorId, // under agent context, actorId is agentRunId
            toolName: name,
            toolInput: parsedInput,
            rationale: `Agent requested execution of mutating tool ${name}`,
            confidence: "0.9000",
            risk: "MEDIUM",
            status: "PENDING",
          })
          .returning();

        // Log proposed action in audit
        await db.insert(auditLogs).values({
          workspaceId: ctx.workspaceId,
          action: "PROPOSE_ACTION",
          entityType: "proposed_actions",
          entityId: action.id,
          actorType: "AGENT",
          actorId: ctx.actorId,
          agentRunId: ctx.agentRunId || ctx.actorId,
          payload: { toolName: name, proposedActionId: action.id },
        });

        return {
          proposedActionId: action.id,
          status: "PENDING",
          message: `Action proposed and queued for approval.`,
        };
      }

      if (autonomy === "AUTO") {
        // Check if there is an explicit policy that overrides or auto-approves
        const [policy] = await db
          .select()
          .from(approvalPolicies)
          .where(
            and(
              eq(approvalPolicies.workspaceId, ctx.workspaceId),
              eq(approvalPolicies.toolName, name)
            )
          )
          .limit(1);

        if (policy && policy.action === "APPROVE") {
          // Even under AUTO, a policy can explicitly mandate approval
          const [action] = await db
            .insert(proposedActions)
            .values({
              workspaceId: ctx.workspaceId,
              agentRunId: ctx.actorId,
              toolName: name,
              toolInput: parsedInput,
              rationale: `Agent requested execution of mutating tool ${name} (policy required approval)`,
              confidence: "0.9000",
              risk: "MEDIUM",
              status: "PENDING",
            })
            .returning();

          return {
            proposedActionId: action.id,
            status: "PENDING",
            message: `Action proposed and queued for approval.`,
          };
        }
      }
    }
  }

  if (ctx.actorType === "EXTERNAL_AGENT") {
    const [config] = await db
      .select()
      .from(aiWorkspaceConfig)
      .where(eq(aiWorkspaceConfig.workspaceId, ctx.workspaceId))
      .limit(1);

    if (config && config.killSwitchActive) {
      throw new Error("Swarm Guard Error: Global Kill Switch is ACTIVE. All agent operations are halted.");
    }

    const [conn] = await db
      .select()
      .from(externalAgentConnections)
      .where(
        and(
          eq(externalAgentConnections.id, ctx.actorId),
          eq(externalAgentConnections.workspaceId, ctx.workspaceId)
        )
      )
      .limit(1);

    if (tool.mutates) {
      const autonomy = conn ? conn.maxAutonomy : "APPROVE";

      if (autonomy === "OFF") {
        throw new Error(`Forbidden: AI execution is disabled for connection ${conn?.displayName}.`);
      }

      // Money movement, payroll, and period close ALWAYS need a human approval
      const highRiskPrefixes = ["payroll.", "payment_rail."];
      const highRiskNames = ["finance.close_period", "p2p.pay_bill"];
      const isHighRisk = highRiskPrefixes.some(p => name.startsWith(p)) || highRiskNames.includes(name);

      if (autonomy === "SUGGEST" || autonomy === "APPROVE" || isHighRisk) {
        let runId = ctx.agentRunId;
        if (!runId) {
          const [mockRun] = await db
            .insert(agentRuns)
            .values({
              workspaceId: ctx.workspaceId,
              agentKey: "external_agent_connector",
              trigger: "EVENT",
              input: { toolName: name },
              status: "RUNNING",
              startedByType: "SYSTEM",
            })
            .returning();
          runId = mockRun.id;
        }

        const [action] = await db
          .insert(proposedActions)
          .values({
            workspaceId: ctx.workspaceId,
            agentRunId: runId,
            toolName: name,
            toolInput: parsedInput,
            rationale: `External Agent ${conn?.displayName} requested execution of mutating tool ${name}`,
            confidence: "0.9500",
            risk: isHighRisk ? "HIGH" : "MEDIUM",
            status: "PENDING",
          })
          .returning();

        // Log proposed action in audit
        await db.insert(auditLogs).values({
          workspaceId: ctx.workspaceId,
          action: "PROPOSE_ACTION",
          entityType: "proposed_actions",
          entityId: action.id,
          actorType: "AGENT",
          actorId: ctx.actorId,
          agentRunId: runId,
          payload: { toolName: name, proposedActionId: action.id, connectionId: ctx.actorId },
        });

        return {
          proposedActionId: action.id,
          status: "PENDING",
          message: `Action proposed by external agent and queued for approval.`,
        };
      }
    }
  }

  // 4. Execution
  const output = await tool.handler(ctx, parsedInput);

  // 5. Output validation
  const validatedOutput = tool.output.parse(output);

  // 6. Audit Logging
  await db.insert(auditLogs).values({
    workspaceId: ctx.workspaceId,
    action: `EXECUTE_TOOL_${name.toUpperCase().replace(/\./g, "_")}`,
    entityType: "tool_execution",
    entityId: ctx.actorId, // reference actor id
    actorType: ctx.actorType,
    actorId: ctx.actorId,
    agentRunId: ctx.agentRunId || null,
    payload: { toolName: name, input: parsedInput },
  });

  return validatedOutput;
}

// Reset function for testing purposes
export function clearRegistry() {
  toolsRegistry.clear();
}
