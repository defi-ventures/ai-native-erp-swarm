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
import { clearRegistry, executeTool, registerTool } from "../modules/core/tools";
import { registerTwinTools } from "../modules/twins/controller";
import { approveAction } from "../modules/ai/approvals";
import { z } from "zod";

describe("Phase 3 — Digital Twins & AI Avatars Governance Integration Tests", () => {
  let accountId: string;
  let workspaceId: string;
  let userId: string;
  let employeeId: string;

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
    registerTwinTools();

    // 2. Setup tenancy & workspace master data
    const [acc] = await db
      .insert(accounts)
      .values({ name: "Twin Org Ltd", plan: "GROWTH" })
      .returning();
    accountId = acc.id;

    const [u] = await db
      .insert(users)
      .values({ email: "owner@twin.com", fullName: "Alice Owner" })
      .returning();
    userId = u.id;

    const [ws] = await db
      .insert(workspaces)
      .values({
        accountId,
        name: "Acme Control Twin",
        slug: "acme-twin",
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

    // Create Employee record (representing our twin's owner)
    const [emp] = await db
      .insert(employees)
      .values({
        workspaceId,
        name: "Bob Employee",
        email: "bob@twin.com", // Bob's email matches the user email
        role: "STAFF", // Regular staff employee
        payType: "SALARY",
        basePay: 4000,
        status: "ACTIVE",
      })
      .returning();
    employeeId = emp.id;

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
      killSwitchActive: false,
    });

    // Seed default plan allotment credits in account ledger (credits = 50000)
    await db.insert(creditLedger).values({
      accountId,
      workspaceId,
      delta: "50000.0000",
      reason: "MONTHLY_ALLOTMENT_DEFAULT_SEED",
    });
  });

  // --- PRD 11 Acceptance Criteria Tests ---
  describe("Twin Least Privilege Guardrails", () => {
    it("should prevent creation of twins exceeding owner role permissions and block illegal tool calls mid-flight", async () => {
      const ctx = {
        workspaceId,
        actorType: "HUMAN" as const,
        actorId: userId,
      };

      // 1. Regular STAFF employee tries to draft twin with OWNER-gated "finance.close_period" tool (must be rejected)
      await expect(
        executeTool("twins.create_twin", ctx, {
          workspaceId,
          employeeId,
          agentKey: "bob-twin",
          allowedTools: ["finance.close_period"], // Exceeds STAFF permissions!
          autonomy: "APPROVE",
        })
      ).rejects.toThrow(/Twin Governance Error: Allowed tools cannot exceed/i);

      // 2. Draft valid twin with only non-privileged tools
      const twin = await executeTool("twins.create_twin", ctx, {
        workspaceId,
        employeeId,
        agentKey: "bob-twin",
        allowedTools: ["inventory.create_warehouse"], // allowed subset
        autonomy: "APPROVE",
      });

      expect(twin.success).toBe(true);

      // 3. Register a dummy privileged tool
      registerTool({
        name: "finance.post_test_privileged",
        description: "Post a test adjustment to the ledger.",
        input: z.object({ workspaceId: z.string() }),
        output: z.object({ success: z.boolean() }),
        requiredRole: "ACCOUNTANT",
        mutates: true,
        handler: async () => ({ success: true }),
      });

      // 4. Create an agent run for Bob's Twin
      const [run] = await db
        .insert(agentRuns)
        .values({
          workspaceId,
          agentKey: "bob-twin", // Matches twin key
          trigger: "USER",
          status: "RUNNING",
          input: {},
          stepCount: 0,
          costUsd: "0.0000",
          startedByType: "HUMAN",
          startedBy: userId,
        })
        .returning();

      // Attempting to execute "finance.post_test_privileged" under Bob's Twin context (must be rejected)
      const twinCtx = {
        workspaceId,
        actorType: "AGENT" as const,
        actorId: run.id,
      };

      await expect(
        executeTool("finance.post_test_privileged", twinCtx, { workspaceId })
      ).rejects.toThrow(/Tool finance.post_test_privileged is not in Twin bob-twin allowed tools/i);
    });
  });

  describe("Twin Separation of Duties Approvals Guard", () => {
    it("should block the twin's human owner from approving proposed actions generated by their own twin", async () => {
      const ctx = {
        workspaceId,
        actorType: "HUMAN" as const,
        actorId: userId,
      };

      // 1. Create Bob's twin
      await executeTool("twins.create_twin", ctx, {
        workspaceId,
        employeeId,
        agentKey: "bob-twin",
        allowedTools: ["inventory.create_warehouse"],
        autonomy: "APPROVE",
      });

      // 2. Create the twin's human owner user record
      const [bobUser] = await db
        .insert(users)
        .values({ email: "bob@twin.com", fullName: "Bob Human Owner" })
        .returning();

      await db.insert(memberships).values({
        workspaceId,
        userId: bobUser.id,
        role: "ACCOUNTANT",
      });

      // 3. Create Bob's Twin Agent Run started by Bob Human Owner
      const [run] = await db
        .insert(agentRuns)
        .values({
          workspaceId,
          agentKey: "bob-twin",
          trigger: "USER",
          status: "RUNNING",
          input: {},
          stepCount: 0,
          costUsd: "0.0000",
          startedByType: "HUMAN",
          startedBy: bobUser.id,
        })
        .returning();

      // Register the tool
      registerTool({
        name: "inventory.create_warehouse",
        description: "Post a test adjustment to the ledger.",
        input: z.object({ workspaceId: z.string(), name: z.string(), code: z.string() }),
        output: z.object({ warehouseId: z.string(), success: z.boolean() }),
        requiredRole: "ACCOUNTANT",
        mutates: true,
        handler: async () => ({ warehouseId: "wh-99", success: true }),
      });

      // 4. Executing tool under Twin context proposals
      const twinCtx = {
        workspaceId,
        actorType: "AGENT" as const,
        actorId: run.id,
      };

      const proposal = await executeTool("inventory.create_warehouse", twinCtx, {
        workspaceId,
        name: "Chicago Hub",
        code: "CHI-02",
      });

      expect(proposal.status).toBe("PENDING");

      // 5. Attempting to approve the twin action by the human owner Bob (MUST BE REJECTED!)
      await expect(
        approveAction(proposal.proposedActionId, bobUser.id)
      ).rejects.toThrow(/A twin owner cannot approve proposed actions generated by their own twin/i);

      // 6. Attempting to approve the twin action by independent owner Alice (must succeed)
      const approvedResult = await approveAction(proposal.proposedActionId, userId);
      expect(approvedResult.status).toBe("EXECUTED");
    });
  });

  describe("Twin Offboarding & State Automation", () => {
    it("should instantly disable the twin and reassign/cancel in-flight tasks when the employee is offboarded", async () => {
      const ctx = {
        workspaceId,
        actorType: "HUMAN" as const,
        actorId: userId,
      };

      // 1. Create Bob's twin
      const twin = await executeTool("twins.create_twin", ctx, {
        workspaceId,
        employeeId,
        agentKey: "bob-twin",
        allowedTools: ["inventory.create_warehouse"],
        autonomy: "APPROVE",
      });

      // 2. Seed a mock pending task assigned to Bob's twin
      const [m] = await db
        .insert(missions)
        .values({
          workspaceId,
          goal: "Stock take",
          status: "RUNNING",
          trigger: "USER",
          ownerUserId: userId,
        })
        .returning();

      await db.insert(tasks).values({
        missionId: m.id,
        agentKey: "bob-twin",
        goal: "Count JKT-01 steel widgets",
        status: "PENDING",
        dependsOn: [],
      });

      // 3. Offboard Bob employee (terminates status)
      const offboard = await executeTool("twins.offboard_employee", ctx, {
        workspaceId,
        employeeId,
      });

      expect(offboard.success).toBe(true);
      expect(offboard.status).toBe("TERMINATED");
      expect(offboard.disabledTwinsCount).toBe(1);

      // 4. Verify Digital Twin status is now DISABLED
      const [tw] = await db
        .select()
        .from(digitalTwins)
        .where(eq(digitalTwins.id, twin.twinId));
      expect(tw.status).toBe("DISABLED");

      // 5. Verify the open task is successfully reassigned back to the "orchestrator" fallback
      const list = await db
        .select()
        .from(tasks)
        .where(eq(tasks.missionId, m.id));
      expect(list[0].agentKey).toBe("orchestrator");
    });
  });
});