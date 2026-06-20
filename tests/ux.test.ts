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
import { clearRegistry } from "../modules/core/tools";
import { uxController, registerInvoiceTool } from "../modules/ux/controller";
import { approveAction } from "../modules/ai/approvals";

describe("Phase 1 — Conversational Workspace & UX Integration Tests", () => {
  let accountId: string;
  let workspaceId: string;
  let userId: string;
  let customerId: string;
  let itemId: string;
  let arAccountId: string;
  let incomeAccountId: string;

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
    registerInvoiceTool();

    registerInvoiceTool();

    // 2. Setup tenancy & workspace master data
    const [acc] = await db
      .insert(accounts)
      .values({ name: "Acme Group", plan: "GROWTH" })
      .returning();
    accountId = acc.id;

    const [u] = await db
      .insert(users)
      .values({ email: "uxowner@acme.com", fullName: "Alice Owner" })
      .returning();
    userId = u.id;

    const [ws] = await db
      .insert(workspaces)
      .values({
        accountId,
        name: "Acme USA",
        slug: "acme-usa",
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
      autonomyLevel: "APPROVE", // MUTATING AGENT CALLS GO TO APPROVALS
      monthlyTokenBudget: 1000000,
      spendCapUsd: "100.0000",
    });

    

    // Seed default plan allotment credits in account ledger (credits = 50000)
    await db.insert(creditLedger).values({
      accountId,
      workspaceId,
      delta: "50000.0000",
      reason: "MONTHLY_ALLOTMENT_DEFAULT_SEED",
    });// Create CoA accounts for Invoice Recipe
    const [ar] = await db
      .insert(accountsCoa)
      .values({
        workspaceId,
        code: "1200",
        name: "Accounts Receivable",
        type: "ASSET",
        normalBalance: "DEBIT",
      })
      .returning();
    arAccountId = ar.id;

    const [inc] = await db
      .insert(accountsCoa)
      .values({
        workspaceId,
        code: "4000",
        name: "Sales Income",
        type: "INCOME",
        normalBalance: "CREDIT",
      })
      .returning();
    incomeAccountId = inc.id;

    // Create customer & items
    const [cust] = await db
      .insert(customers)
      .values({
        workspaceId,
        name: "Acme Corp Ltd",
        email: "billing@acmecorp.com",
        arAccountId: arAccountId,
      })
      .returning();
    customerId = cust.id;

    const [itm] = await db
      .insert(items)
      .values({
        workspaceId,
        sku: "RETAINER-MAY",
        name: "Monthly May Retainer",
        type: "SERVICE",
        salesPrice: "1000.0000",
        incomeAccountId: incomeAccountId,
      })
      .returning();
    itemId = itm.id;
  });

  // --- PRD 09 Acceptance Criteria: Identical Chat vs Manual Execution + Audit ---
  describe("Conversational vs Manual Execution Dual Mode", () => {
    it("should process and verify invoice creation identical in results and auditing across Chat vs Manual", async () => {
      // Setup payload for our tool
      const payload = {
        customerId,
        date: "2026-06-21",
        dueDate: "2026-07-21",
        lines: [{ itemId, quantity: 1, unitPrice: 1000 }],
      };

      // ----------------------------------------------------
      // PATH A: Conversational Workspace Flow
      // ----------------------------------------------------
      // 1. User creates a conversational thread
      const thread = await uxController.createThread(workspaceId, "Acme Invoices Thread", userId);
      expect(thread.id).toBeDefined();

      // 2. User types intent "Please create invoice for Acme"
      // Chief-of-Staff Orchestrator runs: Since it's AGENT context, it proposes action
      const chatResult = await uxController.sendMessage(
        workspaceId,
        thread.id,
        userId,
        "Create invoice for Acme"
      );

      expect(chatResult.proposedActionId).toBeDefined();
      expect(chatResult.content).toContain("queued a proposed action");

      const actionId = chatResult.proposedActionId!;

      // 3. Human owner approves the action from the thread/queue
      const approvalResult = await approveAction(actionId, userId);
      expect(approvalResult.status).toBe("EXECUTED");

      // Verify Invoice created by Chat
      const [invoiceA] = await db
        .select()
        .from(invoices)
        .where(eq(invoices.id, approvalResult.result.invoiceId));

      expect(invoiceA).toBeDefined();
      expect(invoiceA.invoiceNo).toBe("INV-000001");
      expect(parseFloat(invoiceA.totalAmount)).toBe(1000);

      // Verify Audit logs for Path A
      const logsA = await db
        .select()
        .from(auditLogs)
        .where(eq(auditLogs.workspaceId, workspaceId));

      // Audit must capture PROPOSE_ACTION (actor: AGENT) and APPROVE_ACTION (actor: HUMAN)
      expect(logsA.some((l) => l.action === "PROPOSE_ACTION")).toBe(true);
      expect(logsA.some((l) => l.action === "APPROVE_ACTION")).toBe(true);
      expect(logsA.some((l) => l.action === "POST_JOURNAL_ENTRY")).toBe(true);

      // Verify balanced ledger entry Dr AR / Cr Income
      const [jeA] = await db
        .select()
        .from(journalEntries)
        .where(eq(journalEntries.id, invoiceA.journalEntryId!));

      expect(jeA.status).toBe("POSTED");

      const linesA = await db
        .select()
        .from(journalLines)
        .where(eq(journalLines.journalEntryId, jeA.id));

      expect(linesA.length).toBe(2);
      expect(linesA.find((l) => l.accountId === arAccountId)?.debit).toBe("1000.0000");
      expect(linesA.find((l) => l.accountId === incomeAccountId)?.credit).toBe("1000.0000");

      // ----------------------------------------------------
      // PATH B: Manual Screen Flow (Traditional Fallback)
      // ----------------------------------------------------
      // 1. Submit invoice manually using the exact same registered tool
      // Under HUMAN context, executeTool runs directly (no approval queue delay, but identical logic)
      const manualResult = await uxController.executeManualInvoice(workspaceId, userId, {
        customerId,
        date: "2026-06-21",
        dueDate: "2026-07-21",
        lines: [{ itemId, quantity: 2, unitPrice: 1500 }], // total 3000
      });

      expect(manualResult.success).toBe(true);

      // Verify Invoice created manually
      const [invoiceB] = await db
        .select()
        .from(invoices)
        .where(eq(invoices.id, manualResult.invoiceId));

      expect(invoiceB).toBeDefined();
      expect(invoiceB.invoiceNo).toBe("INV-000002");
      expect(parseFloat(invoiceB.totalAmount)).toBe(3000);

      // Verify Audit logs for Path B
      const logsB = await db
        .select()
        .from(auditLogs)
        .where(eq(auditLogs.workspaceId, workspaceId));

      // Manual execute bypasses propose action queue, posts directly to ledger with identical handler code
      expect(logsB.some((l) => l.action === "EXECUTE_TOOL_FINANCE_CREATE_INVOICE")).toBe(true);

      // Verify balanced ledger entry Dr AR / Cr Income
      const [jeB] = await db
        .select()
        .from(journalEntries)
        .where(eq(journalEntries.id, invoiceB.journalEntryId!));

      expect(jeB.status).toBe("POSTED");

      const linesB = await db
        .select()
        .from(journalLines)
        .where(eq(journalLines.journalEntryId, jeB.id));

      expect(linesB.length).toBe(2);
      expect(linesB.find((l) => l.accountId === arAccountId)?.debit).toBe("3000.0000");
      expect(linesB.find((l) => l.accountId === incomeAccountId)?.credit).toBe("3000.0000");
    });
  });
});