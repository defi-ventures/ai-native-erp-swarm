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
import { registerFinanceTools } from "../modules/finance/controller";
import { registerInvoiceTool } from "../modules/ux/controller";
import { Decimal } from "decimal.js";

describe("Phase 1 — Finance & Accounting Module Integration Tests", () => {
  let accountId: string;
  let workspaceId: string;
  let userId: string;
  let assetAccId: string;
  let revenueAccId: string;
  let expenseAccId: string;
  let customerId: string;
  let itemId: string;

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
    registerFinanceTools();
    registerInvoiceTool();

    registerFinanceTools();
    registerInvoiceTool(); // For the invoice smoke test

    // 2. Setup tenancy & workspace master data
    const [acc] = await db
      .insert(accounts)
      .values({ name: "Finance Group", plan: "GROWTH" })
      .returning();
    accountId = acc.id;

    const [u] = await db
      .insert(users)
      .values({ email: "finance@acme.com", fullName: "Bob Finance" })
      .returning();
    userId = u.id;

    const [ws] = await db
      .insert(workspaces)
      .values({
        accountId,
        name: "Acme Finance",
        slug: "acme-finance",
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
      killSwitchActive: false,
    });

    // Seed default plan allotment credits in account ledger (credits = 50000)
    await db.insert(creditLedger).values({
      accountId,
      workspaceId,
      delta: "50000.0000",
      reason: "MONTHLY_ALLOTMENT_DEFAULT_SEED",
    });

    // Create chart of accounts
    const [asset] = await db
      .insert(accountsCoa)
      .values({
        workspaceId,
        code: "1010",
        name: "Cash and Equivalents",
        type: "ASSET",
        normalBalance: "DEBIT",
      })
      .returning();
    assetAccId = asset.id;

    const [rev] = await db
      .insert(accountsCoa)
      .values({
        workspaceId,
        code: "4000",
        name: "Operational Revenue",
        type: "INCOME",
        normalBalance: "CREDIT",
      })
      .returning();
    revenueAccId = rev.id;

    const [exp] = await db
      .insert(accountsCoa)
      .values({
        workspaceId,
        code: "6000",
        name: "Rent & Utilities Expense",
        type: "EXPENSE",
        normalBalance: "DEBIT",
      })
      .returning();
    expenseAccId = exp.id;

    // Seed customer & items for invoice smoke testing
    const [cust] = await db
      .insert(customers)
      .values({
        workspaceId,
        name: "Test Customer",
        email: "cust@test.com",
        arAccountId: assetAccId, // map control account to asset Cash for smoke testing
      })
      .returning();
    customerId = cust.id;

    const [itm] = await db
      .insert(items)
      .values({
        workspaceId,
        sku: "RET-MAY",
        name: "Monthly Retainer",
        type: "SERVICE",
        salesPrice: "1200.0000",
        incomeAccountId: revenueAccId,
      })
      .returning();
    itemId = itm.id;
  });

  // --- PRD 03 Acceptance Criteria Tests ---
  describe("General Ledger: Manual Journals & Reversals", () => {
    it("should successfully post a balanced manual journal and process a transaction reversal", async () => {
      const ctx = {
        workspaceId,
        actorType: "HUMAN" as const,
        actorId: userId,
      };

      // 1. Post manual balanced journal (Debit Rent $500, Credit Cash $500)
      const postResult = await executeTool("finance.create_journal", ctx, {
        workspaceId,
        date: "2026-06-21",
        memo: "Rent Payment June",
        lines: [
          { accountId: expenseAccId, debit: 500, credit: 0 },
          { accountId: assetAccId, debit: 0, credit: 500 },
        ],
      });

      expect(postResult.success).toBe(true);
      expect(postResult.entryNo).toBeDefined();

      const [je] = await db
        .select()
        .from(journalEntries)
        .where(eq(journalEntries.id, postResult.journalEntryId));
      expect(je.status).toBe("POSTED");

      // Verify Trial Balance balances correctly
      const tb1 = await executeTool("finance.get_trial_balance", ctx, { workspaceId });
      expect(tb1.isBalanced).toBe(true);
      expect(parseFloat(tb1.netDifference)).toBe(0);

      // 2. Reverse the posted manual journal
      const revResult = await executeTool("finance.reverse_journal", ctx, {
        workspaceId,
        targetJournalEntryId: postResult.journalEntryId,
        reversalDate: "2026-06-22",
        memo: "Reversing rent entry due to double charge",
      });

      expect(revResult.success).toBe(true);

      const [jeOrig] = await db
        .select()
        .from(journalEntries)
        .where(eq(journalEntries.id, postResult.journalEntryId));
      expect(jeOrig.status).toBe("REVERSED");

      const [jeRev] = await db
        .select()
        .from(journalEntries)
        .where(eq(journalEntries.id, revResult.journalEntryId));
      expect(jeRev.status).toBe("POSTED");

      // Verify lines of reversing entry have opposite balances
      const revLines = await db
        .select()
        .from(journalLines)
        .where(eq(journalLines.journalEntryId, jeRev.id));

      expect(revLines.length).toBe(2);
      expect(revLines.find((l) => l.accountId === expenseAccId)?.credit).toBe("500.0000");
      expect(revLines.find((l) => l.accountId === assetAccId)?.debit).toBe("500.0000");

      // Trial balance must remain perfectly balanced at zero
      const tb2 = await executeTool("finance.get_trial_balance", ctx, { workspaceId });
      expect(tb2.isBalanced).toBe(true);
    });
  });

  describe("Subledger Accounting: AR/AP Payments & Allocation", () => {
    it("should process invoice generation, receive customer payment, allocate to AR, and transition invoice to PAID", async () => {
      const ctx = {
        workspaceId,
        actorType: "HUMAN" as const,
        actorId: userId,
      };

      // 1. Create a customer invoice
      const invoiceResult = await executeTool("finance.create_invoice", ctx, {
        customerId,
        date: "2026-06-21",
        dueDate: "2026-07-21",
        lines: [{ itemId, quantity: 1, unitPrice: 1200 }],
      });

      expect(invoiceResult.success).toBe(true);

      const [invoice] = await db
        .select()
        .from(invoices)
        .where(eq(invoices.id, invoiceResult.invoiceId));
      expect(invoice.status).toBe("SUBMITTED");
      expect(parseFloat(invoice.totalAmount)).toBe(1200);

      // Setup a Bank Account for receiving payments
      const [bank] = await db
        .insert(bankAccounts)
        .values({
          workspaceId,
          name: "Main Operating Account",
          accountNo: "123456789",
          bankName: "Chase Bank",
          ledgerAccountId: assetAccId,
          balance: "0.0000",
        })
        .returning();

      // 2. Receive customer payment and allocate to invoice
      const paymentResult = await executeTool("finance.receive_payment", ctx, {
        workspaceId,
        bankAccountId: bank.id,
        customerId,
        invoiceId: invoice.id,
        amount: 1200,
        date: "2026-06-21",
      });

      expect(paymentResult.success).toBe(true);

      const [invoicePaid] = await db
        .select()
        .from(invoices)
        .where(eq(invoices.id, invoice.id));
      expect(invoicePaid.status).toBe("PAID");

      // Verify Payments & allocations table records
      const [pmt] = await db
        .select()
        .from(payments)
        .where(eq(payments.id, paymentResult.paymentId));
      expect(parseFloat(pmt.amount)).toBe(1200);

      const [alloc] = await db
        .select()
        .from(paymentAllocations)
        .where(eq(paymentAllocations.paymentId, pmt.id));
      expect(parseFloat(alloc.allocatedAmount)).toBe(1200);
    });
  });

  describe("Control & Guardrails: Close Period Restrictive Rules", () => {
    it("should prevent AGENT context from executing close period, but allow HUMAN explicit execution", async () => {
      // Create a locked period
      const [p] = await db
        .select()
        .from(accountingPeriods)
        .where(eq(accountingPeriods.workspaceId, workspaceId))
        .limit(1);

      // Create an agent run started by Bob Finance (OWNER) so agentCtx resolves to OWNER role
      const [agentRunRecord] = await db
        .insert(agentRuns)
        .values({
          workspaceId,
          agentKey: "close-agent",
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

      // Attempt Close Period with AGENT context (must be rejected by Close Period Guard in handler)
      const agentCtx = {
        workspaceId,
        actorType: "AGENT" as const,
        actorId: agentRunRecord.id, // reference the valid agent run
      };

      await expect(
        executeTool("finance.close_period", agentCtx, {
          workspaceId,
          periodId: p.id,
        })
      ).rejects.toThrow(/Close Period Guard/i);

      // Perform Close Period with HUMAN context (must succeed)
      const humanCtx = {
        workspaceId,
        actorType: "HUMAN" as const,
        actorId: userId,
      };

      const result = await executeTool("finance.close_period", humanCtx, {
        workspaceId,
        periodId: p.id,
      });

      expect(result.success).toBe(true);
      expect(result.status).toBe("CLOSED");
    });
  });

  describe("AI Copilot & Narrative Analytics Helpers", () => {
    it("should trigger AI suggestions for uncoded bank statements and generate executive report summaries", async () => {
      const ctx = {
        workspaceId,
        actorType: "HUMAN" as const,
        actorId: userId,
      };

      // 1. Suggest coding for utility rent
      const suggestionRent = await executeTool("finance.suggest_coding", ctx, {
        workspaceId,
        memo: "CHASE BILL PAYMENT RENT JUN",
      });

      expect(suggestionRent.suggestedAccountId).toBe(expenseAccId);
      expect(suggestionRent.confidence).toBe(0.95);
      expect(suggestionRent.rationale.toLowerCase()).toContain("rent");

      // 2. Suggest coding for stripe payouts
      const suggestionStripe = await executeTool("finance.suggest_coding", ctx, {
        workspaceId,
        memo: "STRIPE PAYOUT ACC-9102",
      });

      expect(suggestionStripe.suggestedAccountId).toBe(revenueAccId);
      expect(suggestionStripe.confidence).toBe(0.9);

      // 3. Narrative reporting summary
      const narrative = await executeTool("finance.get_narrative_report", ctx, {
        workspaceId,
        pnlData: {
          revenue: "10000.0000",
          expenses: "6500.0000",
          netIncome: "3500.0000",
        },
      });

      expect(narrative.summary).toContain("FINANCIAL REPORT");
      expect(narrative.summary).toContain("strong profitability");
    });
  });

  // --- TRIAL BALANCE NETS TO ZERO SMOKE TEST ---
  describe("General Ledger Smoke Test: Trial Balance nets to zero", () => {
    it("should ensure that trial balance net difference remains zero after customer invoicing, payment receipts, and accruals", async () => {
      const ctx = {
        workspaceId,
        actorType: "HUMAN" as const,
        actorId: userId,
      };

      // 1. Setup a control Accounts Receivable (AR) account
      const [arAcc] = await db
        .insert(accountsCoa)
        .values({
          workspaceId,
          code: "1200",
          name: "Accounts Receivable",
          type: "ASSET",
          normalBalance: "DEBIT",
        })
        .returning();

      // Map Test Customer AR to the AR account
      await db
        .update(customers)
        .set({ arAccountId: arAcc.id })
        .where(eq(customers.id, customerId));

      // 2. Post customer invoice (Total: $1200)
      const invoice = await executeTool("finance.create_invoice", ctx, {
        customerId,
        date: "2026-06-21",
        dueDate: "2026-07-21",
        lines: [{ itemId, quantity: 1, unitPrice: 1200 }],
      });
      expect(invoice.success).toBe(true);

      // Verify Trial Balance balances perfectly
      const tbInvoice = await executeTool("finance.get_trial_balance", ctx, { workspaceId });
      expect(tbInvoice.isBalanced).toBe(true);
      expect(parseFloat(tbInvoice.netDifference)).toBe(0);

      // 3. Post a payment receipt (Received $1200)
      const [bank] = await db
        .insert(bankAccounts)
        .values({
          workspaceId,
          name: "Chase Checking",
          accountNo: "987654321",
          bankName: "Chase",
          ledgerAccountId: assetAccId,
          balance: "0.0000",
        })
        .returning();

      const receipt = await executeTool("finance.receive_payment", ctx, {
        workspaceId,
        bankAccountId: bank.id,
        customerId,
        invoiceId: invoice.invoiceId,
        amount: 1200,
        date: "2026-06-21",
      });
      expect(receipt.success).toBe(true);

      // Verify Trial Balance STILL balances perfectly at zero
      const tbReceipt = await executeTool("finance.get_trial_balance", ctx, { workspaceId });
      expect(tbReceipt.isBalanced).toBe(true);
      expect(parseFloat(tbReceipt.netDifference)).toBe(0);

      // 4. Verify P&L totals
      const pandl = await executeTool("finance.get_pnl", ctx, {
        workspaceId,
        startDate: "2026-01-01",
        endDate: "2026-12-31",
      });

      expect(parseFloat(pandl.revenue)).toBe(1200);
      expect(parseFloat(pandl.expenses)).toBe(0);
      expect(parseFloat(pandl.netIncome)).toBe(1200);
    });
  });
});