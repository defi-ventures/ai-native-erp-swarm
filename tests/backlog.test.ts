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
import { registerBacklogTools } from "../modules/backlog/controller";
import { registerFinanceTools } from "../modules/finance/controller";
import { Decimal } from "decimal.js";

describe("Phase 3 — Automation Backlog Suite Integration Tests", () => {
  let accountId: string;
  let workspaceId: string;
  let userId: string;
  let employeeId: string;
  let arAccountId: string;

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
    registerBacklogTools();
    registerFinanceTools();

    // 2. Setup tenancy & workspace master data
    const [acc] = await db
      .insert(accounts)
      .values({ name: "Backlog Suite Org", plan: "GROWTH" })
      .returning();
    accountId = acc.id;

    const [u] = await db
      .insert(users)
      .values({ email: "steward@acme.com", fullName: "Sam Steward" })
      .returning();
    userId = u.id;

    const [ws] = await db
      .insert(workspaces)
      .values({
        accountId,
        name: "Acme Triage Center",
        slug: "acme-triage",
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

    // Create AR Account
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

    // Create Employee record
    const [emp] = await db
      .insert(employees)
      .values({
        workspaceId,
        name: "Sam Employee",
        email: "employee@acme.com",
        payType: "SALARY",
        basePay: 3000,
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

  // --- PRD 12 Backlog Tests ---
  describe("Subledger Reconciliation Agent", () => {
    it("should flag breaks and propose adjusting draft JEs on subledger-GL imbalances", async () => {
      const ctx = {
        workspaceId,
        actorType: "HUMAN" as const,
        actorId: userId,
      };

      // Seed an invoice representing subledger amount ($1200)
      const [customer] = await db
        .insert(customers)
        .values({
          workspaceId,
          name: "Placeholder Customer",
          email: "cust@placeholder.com",
        })
        .returning();

      await db.insert(invoices).values({
        workspaceId,
        invoiceNo: "INV-99",
        customerId: customer.id,
        date: new Date(),
        dueDate: new Date(),
        status: "SUBMITTED",
        totalAmount: "1200.0000",
      });

      // Fetch reconciliation status: GL balance is currently 0, subledger is 1200, variance should be 1200
      const recon = await executeTool("backlog.reconcile_subledger", ctx, {
        workspaceId,
        subledgerType: "AR",
      });

      expect(recon.isTiedOut).toBe(false);
      expect(parseFloat(recon.subledgerBalance)).toBe(1200);
      expect(parseFloat(recon.glControlBalance)).toBe(0);
      expect(parseFloat(recon.variance)).toBe(1200);
      expect(recon.proposedCorrectionId).toBeDefined();

      // Verify the proposed correction journal exists in pending proposed_actions queue
      const [action] = await db
        .select()
        .from(proposedActions)
        .where(eq(proposedActions.id, recon.proposedCorrectionId!));
      expect(action.status).toBe("PENDING");
      expect(action.toolName).toBe("finance.create_journal");
    });
  });

  describe("Inbox Classification & Routing Agent", () => {
    it("should classify incoming mail strings as data parameters and route to modules", async () => {
      const ctx = {
        workspaceId,
        actorType: "HUMAN" as const,
        actorId: userId,
      };

      // Triage incoming invoice/bill email
      const res = await executeTool("backlog.triage_inbox", ctx, {
        workspaceId,
        sender: "vendor@supplier.com",
        subject: "Invoice for Widget Shipments",
        body: "Attached is the bill for $250.00 for Widget items. Please process.",
      });

      expect(res.success).toBe(true);
      expect(res.classifiedType).toBe("BILL");
      expect(res.routedToModule).toBe("p2p");
      expect(res.status).toBe("ROUTED_SUCCESSFULLY");

      // Verify log exists in database
      const msgList = await db
        .select()
        .from(inboundMessages)
        .where(eq(inboundMessages.workspaceId, workspaceId));
      expect(msgList.length).toBe(1);
      expect(msgList[0].classifiedType).toBe("BILL");
    });
  });

  describe("Employee Expense Reimbursement Policy Agent", () => {
    it("should auto-approve compliant expenses, post to GL, and flag meal limits over $100 for approvals review", async () => {
      const ctx = {
        workspaceId,
        actorType: "HUMAN" as const,
        actorId: userId,
      };

      // 1. Submit compliant travel expense (amount: 85) -> auto-approved + GL posted
      const res1 = await executeTool("backlog.submit_expense", ctx, {
        workspaceId,
        employeeId,
        merchantName: "Amtrak Rail",
        amount: 85,
        category: "TRAVEL",
        date: "2026-06-21",
      });

      expect(res1.policyCheckPassed).toBe(true);
      expect(res1.status).toBe("APPROVED");
      expect(res1.journalEntryId).toBeDefined();

      // 2. Submit non-compliant meal expense (amount: 120) -> goes to review (policyCheckPassed = false)
      const res2 = await executeTool("backlog.submit_expense", ctx, {
        workspaceId,
        employeeId,
        merchantName: "Fancy Diner",
        amount: 120,
        category: "MEALS",
        date: "2026-06-21",
      });

      expect(res2.policyCheckPassed).toBe(false);
      expect(res2.status).toBe("PENDING_APPROVAL");
      expect(res2.violationReason).toContain("cannot exceed the standard $100.00 daily limit");
    });
  });

  describe("Document Generation Agent", () => {
    it("should draft dunning or SOW contracts with disclosure disclosures based on template data", async () => {
      const ctx = {
        workspaceId,
        actorType: "HUMAN" as const,
        actorId: userId,
      };

      const doc = await executeTool("backlog.generate_document", ctx, {
        workspaceId,
        docType: "DUNNING",
        title: "Standard Notice Level 1",
        templateData: {
          customerName: "Acme Client",
          overdueBalance: "$5,000.00",
          daysPastDue: "45 days",
        },
      });

      expect(doc.success).toBe(true);
      expect(doc.compiledContent).toContain("CUSTOMERNAME: Acme Client");
      expect(doc.compiledContent).toContain("OVERDUEBALANCE: $5,000.00");
      expect(doc.compiledContent).toContain("Disclosure Notice"); // carries automated compliance notice
    });
  });

  describe("Workflow Approval Chaser Agent", () => {
    it("should audit proposed actions queues and blocked tasks to trigger alerts to assignees", async () => {
      const ctx = {
        workspaceId,
        actorType: "HUMAN" as const,
        actorId: userId,
      };

      // Create a valid agent run for proposed action
      const [agentRunRecord] = await db
        .insert(agentRuns)
        .values({
          workspaceId,
          agentKey: "workflow-chaser",
          trigger: "USER",
          status: "RUNNING",
          input: {},
          stepCount: 0,
          costUsd: "0.0000",
          startedByType: "HUMAN",
          startedBy: userId,
        })
        .returning();

      // Seed a pending proposed action to chase
      await db.insert(proposedActions).values({
        workspaceId,
        agentRunId: agentRunRecord.id,
        toolName: "finance.create_journal",
        toolInput: {},
        rationale: "Accrual",
        status: "PENDING",
      });

      const chase = await executeTool("backlog.chase_workflow", ctx, { workspaceId });

      expect(chase.success).toBe(true);
      expect(chase.chasedActionsCount).toBe(1);
      expect(chase.chasedRecords[0]).toContain("CHASED proposed action");
    });
  });
});