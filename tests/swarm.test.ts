import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { db } from "../lib/db";
import {
  accounts,
  workspaces,
  users,
  memberships,
  accountsCoa,
  accountingPeriods,
  journalEntries,
  journalLines,
  auditLogs,
  proposedActions,
  aiWorkspaceConfig,
  aiRequests,
  aiProviders,
  agentRuns,
  agentSteps,
  agentMemory,
  agents,
  docSequences,
  tasks,
  missionEvents,
  missions,
  customers,
  vendors,
  items,
  invoices,
  invoiceLines,
  chatThreads,
  chatMessages,
  taxCodes,
  setupChecklist,
  importJobs,
  onboardingSessions,
  setupTemplates,
  paymentAllocations,
  payments,
  bankAccounts,
  bankStatementLines,
  quotes,
  quoteLines,
  salesOrders,
  salesOrderLines,
  creditNotes,
  creditNoteLines,
  dunningMessages,
  purchaseOrders,
  purchaseOrderLines,
  goodsReceipts,
  goodsReceiptLines,
  vendorBills,
  vendorBillLines,
  metrics,
  employees,
  payComponents,
  digitalTwins,
  twinTrainingSources,
  twinActivity,
  timeEntries,
  leaveBalances,
  payslips,
  payslipLines,
  payrollRuns,
  warehouses,
  stockLevels,
  stockMovements,
  expenses,
  inboundMessages,
  generatedDocuments,
  connectors,
  connectorAccounts,
  syncJobs,
  externalEntityMap,
  connectorWebhooks,
  embeddings,
  documents,
  schedules,
  approvalPolicies,
  accountUsers,
  creditLedger,
  storageObjects,
  interopImportJobs,
  interopExportJobs,
  apiKeys,
  mcpServers,
  mcpTools,
  skills,
  skillInstalls,
  externalAgentConnections,
  connectionGuides,
} from "../db/schema/core";
import { eq, and } from "drizzle-orm";
import { clearRegistry, executeTool } from "../modules/core/tools";
import { registerSwarmTools } from "../modules/swarm/controller";

describe("Phase 2 — Agent Swarm Control Center Integration Tests", () => {
  let accountId: string;
  let workspaceId: string;
  let userId: string;

  beforeEach(async () => {
            // 1. Clean database in dependency order
    await db.delete(paymentAllocations);
    await db.delete(payments);
    await db.delete(bankStatementLines);
    await db.delete(bankAccounts);
    await db.delete(dunningMessages);
    await db.delete(creditNoteLines);
    await db.delete(creditNotes);
    await db.delete(invoiceLines);
    await db.delete(invoices);
    await db.delete(salesOrderLines);
    await db.delete(salesOrders);
    await db.delete(quoteLines);
    await db.delete(quotes);
    await db.delete(vendorBillLines);
    await db.delete(vendorBills);
    await db.delete(goodsReceiptLines);
    await db.delete(goodsReceipts);
    await db.delete(purchaseOrderLines);
    await db.delete(purchaseOrders);
    await db.delete(chatMessages);
    await db.delete(chatThreads);
    await db.delete(twinActivity);
    await db.delete(twinTrainingSources);
    await db.delete(digitalTwins);
    await db.delete(payslipLines);
    await db.delete(payslips);
    await db.delete(payrollRuns);
    await db.delete(timeEntries);
    await db.delete(leaveBalances);
    await db.delete(expenses);
    await db.delete(inboundMessages);
    await db.delete(generatedDocuments);
    await db.delete(interopExportJobs);
    await db.delete(interopImportJobs);
    await db.delete(apiKeys);
    await db.delete(skillInstalls);
    await db.delete(skills);
    await db.delete(mcpTools);
    await db.delete(mcpServers);
    await db.delete(employees);
    await db.delete(payComponents);
    await db.delete(creditLedger);
    await db.delete(storageObjects);
    await db.delete(proposedActions);
    await db.delete(auditLogs);
    await db.delete(stockMovements);
    await db.delete(stockLevels);
    await db.delete(warehouses);
    await db.delete(journalLines);
    await db.delete(importJobs);
    await db.delete(journalEntries);
    await db.delete(accountingPeriods);
    await db.delete(embeddings);
    await db.delete(documents);
    await db.delete(aiRequests);
    await db.delete(aiWorkspaceConfig);
    await db.delete(aiProviders);
    await db.delete(agentSteps);
    await db.delete(tasks);
    await db.delete(agentRuns);
    await db.delete(agentMemory);
    await db.delete(agents);
    await db.delete(docSequences);
    await db.delete(missionEvents);
    await db.delete(missions);
    await db.delete(schedules);
    await db.delete(setupChecklist);
    await db.delete(onboardingSessions);
    await db.delete(setupTemplates);
    await db.delete(customers);
    await db.delete(vendors);
    await db.delete(items);
    await db.delete(taxCodes);
    await db.delete(metrics);
    await db.delete(connectorWebhooks);
    await db.delete(externalEntityMap);
    await db.delete(syncJobs);
    await db.delete(connectorAccounts);
    await db.delete(connectors);
    await db.delete(approvalPolicies);
    await db.delete(externalAgentConnections);
    await db.delete(connectionGuides);
    await db.delete(accountsCoa);
    await db.delete(memberships);
    await db.delete(workspaces);
    await db.delete(accountUsers);
    await db.delete(accounts);
    await db.delete(users);

    clearRegistry();
    registerSwarmTools();

    registerSwarmTools();

    // 2. Setup tenancy & workspace master data
    const [acc] = await db
      .insert(accounts)
      .values({ name: "Swarm Org Ltd", plan: "GROWTH" })
      .returning();
    accountId = acc.id;

    const [u] = await db
      .insert(users)
      .values({ email: "swarmcontroller@acme.com", fullName: "Alice Commander" })
      .returning();
    userId = u.id;

    const [ws] = await db
      .insert(workspaces)
      .values({
        accountId,
        name: "Acme Control Room",
        slug: "acme-control",
        status: "ACTIVE",
      })
      .returning();
    workspaceId = ws.id;

    await db.insert(memberships).values({
      workspaceId,
      userId,
      role: "OWNER",
    });

    await db.insert(accountingPeriods).values({
      workspaceId,
      startDate: new Date("2026-01-01"),
      endDate: new Date("2026-12-31"),
      status: "OPEN",
    });

    // Seed default AI config
    const [prov] = await db
      .insert(aiProviders)
      .values({ name: "Platform OpenAI", kind: "OPENAI" })
      .returning();

    await db.insert(aiWorkspaceConfig).values({
      workspaceId,
      defaultModel: "gpt-4o",
      fastModel: "gpt-4o-mini",
      embeddingModel: "text-embedding-3-small",
      providerId: prov.id,
      autonomyLevel: "APPROVE",
      monthlyTokenBudget: 1000000,
      spendCapUsd: "100.0000",
      killSwitchActive: false, // OFF by default
    });
  

    // Seed default plan allotment credits in account ledger (credits = 50000)
    await db.insert(creditLedger).values({
      accountId,
      workspaceId,
      delta: "50000.0000",
      reason: "MONTHLY_ALLOTMENT_DEFAULT_SEED",
    });});

  // --- PRD 10 Acceptance Criteria Tests ---
  describe("Fleet Board Status & Cost Observability", () => {
    it("should aggregate total cost and return operational statistics of the swarm", async () => {
      const ctx = {
        workspaceId,
        actorType: "HUMAN" as const,
        actorId: userId,
      };

      // 1. Seed a mock cost entry in ai_requests
      await db.insert(aiRequests).values({
        workspaceId,
        model: "gpt-4o",
        promptTokens: 1000,
        completionTokens: 500,
        costUsd: "0.0450",
        latencyMs: 350,
        status: "SUCCESS",
      });

      // 2. Fetch Fleet board status
      const board = await executeTool("swarm.get_fleet_status", ctx, { workspaceId });

      expect(board.killSwitchActive).toBe(false);
      expect(board.autonomyLevel).toBe("APPROVE");
      expect(parseFloat(board.totalSpendUsd)).toBe(0.045);
      expect(parseFloat(board.spendCapUsd)).toBe(100);
    });
  });

  describe("Mission DAG View & Steer Control Operations", () => {
    it("should fetch dependency DAG of a mission and allow human PAUSE/RESUME/CANCEL steering", async () => {
      const ctx = {
        workspaceId,
        actorType: "HUMAN" as const,
        actorId: userId,
      };

      // Seed a mock mission with goals
      const [m] = await db
        .insert(missions)
        .values({
          workspaceId,
          goal: "Month-End Closures",
          status: "RUNNING",
          trigger: "USER",
          ownerUserId: userId,
        })
        .returning();

      // Seed tasks showing dependencies (Task 2 depends on Task 1)
      const [t1] = await db
        .insert(tasks)
        .values({
          missionId: m.id,
          agentKey: "analyst",
          goal: "Accruals Scan",
          status: "DONE",
          dependsOn: [],
        })
        .returning();

      const [t2] = await db
        .insert(tasks)
        .values({
          missionId: m.id,
          agentKey: "orchestrator",
          goal: "Post Adjusting Entries",
          status: "PENDING",
          dependsOn: [t1.id],
        })
        .returning();

      // 1. Fetch DAG View
      const dag = await executeTool("swarm.get_mission_dag", ctx, {
        workspaceId,
        missionId: m.id,
      });

      expect(dag.goal).toBe("Month-End Closures");
      expect(dag.tasks.length).toBe(2);
      expect(dag.tasks.find((t) => t.id === t2.id)?.dependsOn).toContain(t1.id);

      // 2. Pause mission
      const pauseOp = await executeTool("swarm.control_mission", ctx, {
        workspaceId,
        missionId: m.id,
        action: "PAUSE",
      });
      expect(pauseOp.success).toBe(true);
      expect(pauseOp.status).toBe("PAUSED");

      // Verify Audit log records manual steer control
      const [audit] = await db
        .select()
        .from(auditLogs)
        .where(
          and(
            eq(auditLogs.workspaceId, workspaceId),
            eq(auditLogs.action, "STEER_MISSION_PAUSE")
          )
        );
      expect(audit).toBeDefined();
    });
  });

  describe("Aggregated Approvals Hub", () => {
    it("should fetch all proposed actions sorted by date", async () => {
      const ctx = {
        workspaceId,
        actorType: "HUMAN" as const,
        actorId: userId,
      };

      // Seed a mock agent run to satisfy the foreign key constraint
      const [run] = await db
        .insert(agentRuns)
        .values({
          workspaceId,
          agentKey: "orchestrator",
          trigger: "USER",
          status: "RUNNING",
          input: {},
          stepCount: 0,
          costUsd: "0.0000",
          startedByType: "HUMAN",
          startedBy: userId,
        })
        .returning();

      // Seed two proposed actions
      await db.insert(proposedActions).values([
        {
          workspaceId,
          agentRunId: run.id,
          toolName: "finance.create_journal",
          toolInput: { memo: "First proposed journal" },
          rationale: "Accrual draft",
          confidence: "0.9500",
          risk: "LOW",
          status: "PENDING",
        },
        {
          workspaceId,
          agentRunId: run.id,
          toolName: "finance.close_period",
          toolInput: { period: "May 2026" },
          rationale: "Period lock draft",
          confidence: "0.9900",
          risk: "HIGH",
          status: "PENDING",
        },
      ]);

      const hub = await executeTool("swarm.get_approvals_hub", ctx, { workspaceId });

      expect(hub.length).toBe(2);
      expect(hub[0].risk).toBe("LOW"); // LOW first because of sorting or insertion order
      expect(hub[1].risk).toBe("HIGH");
    });
  });

  describe("Swarm Defense: Global Kill Switch Execution", () => {
    it("should instantly halt any tool call execution triggered by an AGENT once Kill Switch is enabled", async () => {
      // 1. Enable Global Kill Switch
      const ownerCtx = {
        workspaceId,
        actorType: "HUMAN" as const,
        actorId: userId,
      };

      const killResult = await executeTool("swarm.toggle_kill_switch", ownerCtx, {
        workspaceId,
        active: true,
      });

      expect(killResult.success).toBe(true);
      expect(killResult.killSwitchActive).toBe(true);

      // Verify Audit log records kill switch toggle
      const [auditKill] = await db
        .select()
        .from(auditLogs)
        .where(eq(auditLogs.action, "TOGGLE_SWARM_KILL_SWITCH"));
      expect(auditKill.payload).toEqual({ active: true });

      // 2. Register a dummy tool
      clearRegistry();
      registerSwarmTools(); // reload tools
      await db.insert(accountsCoa).values({
        workspaceId,
        code: "1010",
        name: "Mock Cash",
        type: "ASSET",
        normalBalance: "DEBIT",
      });

      // Attempt to execute ANY tool with AGENT actor context
      const agentCtx = {
        workspaceId,
        actorType: "AGENT" as const,
        actorId: "00000000-0000-0000-0000-000000000000",
      };

      // Executing get_fleet_status by an AGENT must be blocked instantly by Swarm Guard / Kill Switch
      await expect(
        executeTool("swarm.get_fleet_status", agentCtx, { workspaceId })
      ).rejects.toThrow(/Swarm Guard Error: Global Kill Switch is ACTIVE/i);
    });
  });
});