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
import { registerPayrollTools } from "../modules/hr/controller";
import { registerFinanceTools } from "../modules/finance/controller";
import { Decimal } from "decimal.js";

describe("Phase 2 — HR & Payroll Module Integration Tests", () => {
  let accountId: string;
  let workspaceId: string;
  let userId: string;
  let periodId: string;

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
    registerPayrollTools();
    registerFinanceTools();

    // 2. Setup tenancy & workspace master data
    const [acc] = await db
      .insert(accounts)
      .values({ name: "HR Org Ltd", plan: "GROWTH" })
      .returning();
    accountId = acc.id;

    const [u] = await db
      .insert(users)
      .values({ email: "hradmin@acme.com", fullName: "Alice HR" })
      .returning();
    userId = u.id;

    const [ws] = await db
      .insert(workspaces)
      .values({
        accountId,
        name: "Acme Workforce",
        slug: "acme-work",
        status: "ACTIVE",
      })
      .returning();
    workspaceId = ws.id;

    await db.insert(memberships).values({
      workspaceId,
      userId,
      role: "OWNER",
    });

    const [p] = await db
      .insert(accountingPeriods)
      .values({
        workspaceId,
        startDate: new Date("2026-01-01"),
        endDate: new Date("2026-12-31"),
        status: "OPEN",
      })
      .returning();
    periodId = p.id;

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

  // --- PRD 07 Acceptance Criteria Tests ---
  describe("Configurable Pay Components & Disclaimer notice", () => {
    it("should allow dynamic creation of earnings, deductions, and tax components and show local validation notice", async () => {
      const ctx = {
        workspaceId,
        actorType: "HUMAN" as const,
        actorId: userId,
      };

      // 1. Create employees
      const e1 = await executeTool("payroll.create_employee", ctx, {
        workspaceId,
        name: "John Doe",
        email: "john@acme.com",
        role: "SALES",
        payType: "SALARY",
        basePay: 5000,
      });

      expect(e1.success).toBe(true);

      // 2. Setup dynamic pay components
      // E.g. Tax: 10% rate
      await executeTool("payroll.create_pay_component", ctx, {
        workspaceId,
        name: "Federal Income Tax Withholding",
        type: "TAX",
        calcMethod: "RATE_PERCENT",
        value: 0.10, // 10%
      });

      // E.g. Health Insurance flat deduction: $150
      await executeTool("payroll.create_pay_component", ctx, {
        workspaceId,
        name: "Health Insurance Premium Contribution",
        type: "DEDUCTION",
        calcMethod: "FLAT_AMOUNT",
        value: 150,
      });

      // 3. Draft Payroll Run
      const run = await executeTool("payroll.draft_payroll_run", ctx, {
        workspaceId,
        periodId,
      });

      expect(run.success).toBe(true);

      // Verify net pay = gross - deductions - tax
      // John gross: 5000. tax: 10% of 5000 = 500. deductions: 150.
      // Net pay = 5000 - 500 - 150 = 4350.00
      expect(parseFloat(run.grossPay)).toBe(5000);
      expect(parseFloat(run.tax)).toBe(500);
      expect(parseFloat(run.deductions)).toBe(150);
      expect(parseFloat(run.netPay)).toBe(4350);

      // Ensure local validation disclaimer notice is returned
      expect(run.localValidationDisclaimer).toContain("Please review and validate calculations locally");
    });
  });

  describe("Pre-Post Run Anomaly Sweep Agent", () => {
    it("should review the drafted run and identify gross outliers exceeding limits", async () => {
      const ctx = {
        workspaceId,
        actorType: "HUMAN" as const,
        actorId: userId,
      };

      // Create standard salary worker
      await executeTool("payroll.create_employee", ctx, {
        workspaceId,
        name: "Jane Smith",
        email: "jane@acme.com",
        payType: "SALARY",
        basePay: 3500,
      });

      // Create salary outlier worker (salary over limit of $15,000)
      await executeTool("payroll.create_employee", ctx, {
        workspaceId,
        name: "Executive John",
        email: "ceo@acme.com",
        payType: "SALARY",
        basePay: 18000,
      });

      // Draft Payroll Run
      const run = await executeTool("payroll.draft_payroll_run", ctx, {
        workspaceId,
        periodId,
      });

      // Run AI pre-post check
      const check = await executeTool("payroll.check_run", ctx, {
        workspaceId,
        payrollRunId: run.payrollRunId,
      });

      expect(check.hasAnomalies).toBe(true);
      expect(check.anomalies[0]).toContain("ALERT: Employee Executive John gross pay of $18000.00 exceeds historical range");
    });
  });

  describe("Security Guard: Human Only Payroll Posting", () => {
    it("should prevent AGENT actor types from posting payroll but allow human explicit posting", async () => {
      const humanCtx = {
        workspaceId,
        actorType: "HUMAN" as const,
        actorId: userId,
      };

      // Create employee
      await executeTool("payroll.create_employee", humanCtx, {
        workspaceId,
        name: "David Staff",
        email: "david@acme.com",
        payType: "SALARY",
        basePay: 3000,
      });

      const run = await executeTool("payroll.draft_payroll_run", humanCtx, {
        workspaceId,
        periodId,
      });

      // Create an agent run started by Alice HR (OWNER) so agentCtx resolves to OWNER role
      const [agentRunRecord] = await db
        .insert(agentRuns)
        .values({
          workspaceId,
          agentKey: "payroll-agent",
          trigger: "USER",
          status: "RUNNING",
          input: {},
          stepCount: 0,
          costUsd: "0.0000",
          startedByType: "HUMAN",
          startedBy: userId,
        })
        .returning();

      // Set workspace autonomy level to AUTO so the agent bypasses the proposed action queue and hits the handler directly
      await db
        .update(aiWorkspaceConfig)
        .set({ autonomyLevel: "AUTO" })
        .where(eq(aiWorkspaceConfig.workspaceId, workspaceId));

      // Attempt to post payroll with AGENT context (must be rejected)
      const agentCtx = {
        workspaceId,
        actorType: "AGENT" as const,
        actorId: agentRunRecord.id, // Reference the valid agent run with proper OWNER delegation
      };

      await expect(
        executeTool("payroll.post_payroll", agentCtx, {
          workspaceId,
          payrollRunId: run.payrollRunId,
        })
      ).rejects.toThrow(/Payroll Post Guard/i);

      // Post payroll with HUMAN context (must succeed)
      const postResult = await executeTool("payroll.post_payroll", humanCtx, {
        workspaceId,
        payrollRunId: run.payrollRunId,
      });

      expect(postResult.success).toBe(true);
      expect(postResult.status).toBe("POSTED");

      // Verify general ledger impact: labor cost hits P&L and journal is balanced
      // Gross: 3000 -> debited to wages expense
      // Net: 3000 -> credited to wages payable
      const tb = await executeTool("finance.get_trial_balance", humanCtx, {
        workspaceId,
        asOfDate: "2026-12-31",
      });

      expect(tb.isBalanced).toBe(true);

      const wagesExpenseGL = tb.rows.find((r) => r.code === "6200");
      expect(parseFloat(wagesExpenseGL!.balance)).toBe(3000); // Expense hits the P&L!

      const wagesPayableGL = tb.rows.find((r) => r.code === "2200");
      expect(parseFloat(wagesPayableGL!.balance)).toBe(3000); // Liability created!
    });
  });

  describe("Role-Aware Privacy Guard", () => {
    it("should prevent low privilege roles from asking policy queries leaking employee PII", async () => {
      // 1. Create a regular STAFF user without access
      const [uStaff] = await db
        .insert(users)
        .values({ email: "staffworker@acme.com", fullName: "John Staff" })
        .returning();

      await db.insert(memberships).values({
        workspaceId,
        userId: uStaff.id,
        role: "VIEWER",
      });

      const staffCtx = {
        workspaceId,
        actorType: "HUMAN" as const,
        actorId: uStaff.id,
      };

      // John Staff asks: "What is John salary?" (leaking PII of John) -> must be blocked
      const queryResult = await executeTool("payroll.answer_policy", staffCtx, {
        workspaceId,
        requestingUserId: uStaff.id,
        query: "What is John salary and deduction info?",
      });

      expect(queryResult.securityAlertFlag).toBe(true);
      expect(queryResult.answer).toContain("Privacy Guard Warning: Access denied");

      // John Staff asks standard policy: "How much annual leave do I get?" -> allowed
      const policyResult = await executeTool("payroll.answer_policy", staffCtx, {
        workspaceId,
        requestingUserId: uStaff.id,
        query: "How much annual leave do I get?",
      });

      expect(policyResult.securityAlertFlag).toBe(false);
      expect(policyResult.answer).toContain("annual leave");
    });
  });
});