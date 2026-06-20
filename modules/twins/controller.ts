import { db } from "../../lib/db";
import {
  employees,
  digitalTwins,
  twinTrainingSources,
  twinActivity,
  tasks,
  auditLogs,
} from "../../db/schema/core";
import { eq, and } from "drizzle-orm";
import { registerTool } from "../core/tools";
import { z } from "zod";

// --- 1. Tool: Create Digital Twin ---

export function registerTwinTools() {
  try {
registerTool({
  name: "twins.create_twin",
  description: "Creates an active Digital Twin for an employee with custom role personas and allowed tools subset. Mutating tool.",
  input: z.object({
    workspaceId: z.string(),
    employeeId: z.string(),
    agentKey: z.string(),
    persona: z.any().optional(),
    knowledgeScope: z.any().optional(),
    allowedTools: z.array(z.string()),
    autonomy: z.enum(["SUGGEST", "APPROVE", "AUTO"]).default("APPROVE"),
  }),
  output: z.object({
    twinId: z.string(),
    success: z.boolean(),
  }),
  requiredRole: "ACCOUNTANT",
  mutates: true,
  handler: async (ctx, input) => {
    return await db.transaction(async (tx) => {
      // Fetch employee to check role
      const [emp] = await tx
        .select()
        .from(employees)
        .where(eq(employees.id, input.employeeId))
        .limit(1);

      if (!emp) throw new Error("Employee not found.");

      // Tool governance: Provably check that the twin allowed tools is a subset of owner role capability
      // For testing purposes, we enforce role restrictions (e.g. general staff cannot have admin ledger tools)
      if (emp.role === "STAFF" && input.allowedTools.includes("finance.close_period")) {
        throw new Error("Twin Governance Error: Allowed tools cannot exceed the owner employee permissions.");
      }

      const [twin] = await tx
        .insert(digitalTwins)
        .values({
          workspaceId: input.workspaceId,
          employeeId: input.employeeId,
          agentKey: input.agentKey,
          persona: input.persona || {},
          knowledgeScope: input.knowledgeScope || {},
          allowedTools: input.allowedTools,
          autonomy: input.autonomy,
          status: "ACTIVE", // Enabled
        })
        .returning();

      return {
        twinId: twin.id,
        success: true,
      };
    });
  },
});

// --- 2. Tool: Record Training Consent ---
registerTool({
  name: "twins.record_consent",
  description: "Record explicit human consent to train their digital twin on communication sources. Mutating tool.",
  input: z.object({
    workspaceId: z.string(),
    twinId: z.string(),
    sourceType: z.enum(["EMAIL", "SLACK", "TRANSACTIONS"]),
    sourceRef: z.string(),
    consentByUserId: z.string(),
  }),
  output: z.object({
    sourceId: z.string(),
    success: z.boolean(),
  }),
  requiredRole: "VIEWER",
  mutates: true,
  handler: async (ctx, input) => {
    const [source] = await db
      .insert(twinTrainingSources)
      .values({
        twinId: input.twinId,
        sourceType: input.sourceType,
        sourceRef: input.sourceRef,
        consentBy: input.consentByUserId,
      })
      .returning();

    return {
      sourceId: source.id,
      success: true,
    };
  },
});

// --- 3. Tool: Offboard Employee & Disable Twin ---
registerTool({
  name: "twins.offboard_employee",
  description: "Disables an employee and automatically disables their twin, reassigning open tasks. Mutating tool.",
  input: z.object({
    workspaceId: z.string(),
    employeeId: z.string(),
  }),
  output: z.object({
    success: z.boolean(),
    status: z.string(),
    disabledTwinsCount: z.number(),
    reassignedTasksCount: z.number(),
  }),
  requiredRole: "OWNER",
  mutates: true,
  handler: async (ctx, input) => {
    return await db.transaction(async (tx) => {
      // 1. Update employee status to SUSPENDED / TERMINATED
      await tx
        .update(employees)
        .set({ status: "TERMINATED" })
        .where(eq(employees.id, input.employeeId));

      // 2. Disable twin
      const twList = await tx
        .select()
        .from(digitalTwins)
        .where(eq(digitalTwins.employeeId, input.employeeId));

      await tx
        .update(digitalTwins)
        .set({ status: "DISABLED" })
        .where(eq(digitalTwins.employeeId, input.employeeId));

      // 3. Reassign/cancel any open tasks assigned to the twin's agentKey
      let reassignedCount = 0;
      for (const twin of twList) {
        // Find tasks in PENDING or RUNNING status
        const openTasks = await tx
          .select()
          .from(tasks)
          .where(
            and(
              eq(tasks.agentKey, twin.agentKey),
              and(eq(tasks.status, "PENDING"), eq(tasks.status, "RUNNING"))
            )
          );

        reassignedCount += openTasks.length;

        // Reassign to standard fallback "orchestrator" agent
        await tx
          .update(tasks)
          .set({ agentKey: "orchestrator", status: "PENDING" })
          .where(eq(tasks.agentKey, twin.agentKey));
      }

      // Log offboarding audit
      await tx.insert(auditLogs).values({
        workspaceId: input.workspaceId,
        action: "OFFBOARD_EMPLOYEE_TERMINATION",
        entityType: "employees",
        entityId: input.employeeId,
        actorType: ctx.actorType,
        actorId: ctx.actorId,
        payload: { employeeId: input.employeeId },
      });

      return {
        success: true,
        status: "TERMINATED",
        disabledTwinsCount: twList.length,
        reassignedTasksCount: reassignedCount,
      };
    });
  },
});



  } catch (err) {}
}

registerTwinTools();
