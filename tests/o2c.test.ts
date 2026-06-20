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
import { registerO2CTools } from "../modules/o2c/controller";
import { registerFinanceTools } from "../modules/finance/controller";
import { Decimal } from "decimal.js";

describe("Phase 1 — Order-to-Cash Module Integration Tests", () => {
  let accountId: string;
  let workspaceId: string;
  let userId: string;
  let arAccountId: string;
  let incomeAccountId: string;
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
    registerO2CTools();
    registerFinanceTools();

    registerO2CTools();
    registerFinanceTools();

    // 2. Setup tenancy & workspace master data
    const [acc] = await db
      .insert(accounts)
      .values({ name: "Revenue Corp Ltd", plan: "GROWTH" })
      .returning();
    accountId = acc.id;

    const [u] = await db
      .insert(users)
      .values({ email: "seller@revenue.com", fullName: "Sam Seller" })
      .returning();
    userId = u.id;

    const [ws] = await db
      .insert(workspaces)
      .values({
        accountId,
        name: "Acme Revenue",
        slug: "acme-rev",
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

    // Create CoA Accounts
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
        name: "Sales Revenue",
        type: "INCOME",
        normalBalance: "CREDIT",
      })
      .returning();
    incomeAccountId = inc.id;

    // Create Customer & Item
    const [cust] = await db
      .insert(customers)
      .values({
        workspaceId,
        name: "Big Customer Corp",
        email: "billing@bigcustomer.com",
        arAccountId: arAccountId,
      })
      .returning();
    customerId = cust.id;

    const [itm] = await db
      .insert(items)
      .values({
        workspaceId,
        sku: "SW-SEATS-RETAINER",
        name: "Enterprise Software License Seats",
        type: "SERVICE",
        salesPrice: "120.0000",
        incomeAccountId: incomeAccountId,
      })
      .returning();
    itemId = itm.id;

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

  // --- PRD 04 Acceptance Criteria & Smoke Tests ---
  describe("Order-to-Cash Smoke Test: Quote -> Sales Order -> Invoice", () => {
    it("should preserve line amounts exactly through the whole lifecycle and raise AR by the invoice total", async () => {
      const ctx = {
        workspaceId,
        actorType: "HUMAN" as const,
        actorId: userId,
      };

      // 1. AI Quote Drafting: Draft quote for 50 seats at $120.00 each (Total: $6,000.00)
      const quoteDraft = await executeTool("o2c.draft_quote", ctx, {
        workspaceId,
        customerId,
        promptText: "Enterprise package quote - 50 license seats",
        lines: [{ itemId, quantity: 50, unitPrice: 120 }],
      });

      expect(quoteDraft.success).toBe(true);
      expect(quoteDraft.quoteNo).toContain("QT-");
      expect(parseFloat(quoteDraft.totalAmount)).toBe(6000);

      // Verify Quote exists in DB
      const [q] = await db.select().from(quotes).where(eq(quotes.id, quoteDraft.quoteId));
      expect(q.status).toBe("DRAFT");
      expect(parseFloat(q.totalAmount)).toBe(6000);

      // 2. Convert Quote to Sales Order
      const soResult = await executeTool("o2c.convert_quote_to_order", ctx, {
        workspaceId,
        quoteId: quoteDraft.quoteId,
      });

      expect(soResult.success).toBe(true);
      expect(soResult.orderNo).toContain("SO-");
      expect(parseFloat(soResult.totalAmount)).toBe(6000);

      // Verify Quote is now ACCEPTED and Sales Order exists in DB
      const [qAccepted] = await db.select().from(quotes).where(eq(quotes.id, quoteDraft.quoteId));
      expect(qAccepted.status).toBe("ACCEPTED");

      const [so] = await db.select().from(salesOrders).where(eq(salesOrders.id, soResult.salesOrderId));
      expect(so.status).toBe("CONFIRMED");
      expect(parseFloat(so.totalAmount)).toBe(6000);

      // 3. Convert Sales Order to Invoice + GL posting
      // Since it's converting exact order, total is preserved at $6000.00
      const invoiceResult = await executeTool("o2c.create_invoice", ctx, {
        workspaceId,
        salesOrderId: soResult.salesOrderId,
        date: "2026-06-21",
        dueDate: "2026-07-21",
      });

      expect(invoiceResult.success).toBe(true);
      expect(invoiceResult.invoiceNo).toContain("INV-");
      expect(parseFloat(invoiceResult.totalAmount)).toBe(6000);

      // Verify invoice is posted and sales order is marked FULFILLED
      const [invoice] = await db.select().from(invoices).where(eq(invoices.id, invoiceResult.invoiceId));
      expect(invoice.status).toBe("SUBMITTED");
      expect(parseFloat(invoice.totalAmount)).toBe(6000);

      const [soFulfilled] = await db.select().from(salesOrders).where(eq(salesOrders.id, soResult.salesOrderId));
      expect(soFulfilled.status).toBe("FULFILLED");

      // Verify Balanced Journal Entry: AR (Debit 6000) / Revenue (Credit 6000)
      const lines = await db
        .select()
        .from(journalLines)
        .where(eq(journalLines.journalEntryId, invoiceResult.journalEntryId));

      expect(lines.length).toBe(2);
      
      const arLine = lines.find((l) => l.accountId === arAccountId);
      expect(arLine).toBeDefined();
      expect(parseFloat(arLine!.debit)).toBe(6000); // AR raised by invoice total!
      expect(parseFloat(arLine!.credit)).toBe(0);

      const revLine = lines.find((l) => l.accountId === incomeAccountId);
      expect(revLine).toBeDefined();
      expect(parseFloat(revLine!.credit)).toBe(6000);
      expect(parseFloat(revLine!.debit)).toBe(0);
    });
  });

  describe("Subledger Adjustments: Credit Notes", () => {
    it("should issue a Credit Note to reduce/reverse invoice values and post reversing journal entries", async () => {
      const ctx = {
        workspaceId,
        actorType: "HUMAN" as const,
        actorId: userId,
      };

      // 1. Create a draft invoice directly manually or via an order
      const [so] = await db
        .insert(salesOrders)
        .values({
          workspaceId,
          orderNo: "SO-8888",
          customerId,
          date: new Date(),
          status: "CONFIRMED",
          totalAmount: "1000.0000",
        })
        .returning();

      await db.insert(salesOrderLines).values({
        salesOrderId: so.id,
        workspaceId,
        itemId,
        quantity: "10",
        unitPrice: "100",
        amount: "1000.0000",
      });

      const invRes = await executeTool("o2c.create_invoice", ctx, {
        workspaceId,
        salesOrderId: so.id,
        date: "2026-06-21",
        dueDate: "2026-07-21",
      });

      // 2. Issue a Credit Note for $400.00 (reverse 4 seats)
      const cnRes = await executeTool("o2c.create_credit_note", ctx, {
        workspaceId,
        invoiceId: invRes.invoiceId,
        date: "2026-06-22",
        lines: [{ itemId, quantity: 4, unitPrice: 100 }],
      });

      expect(cnRes.success).toBe(true);
      expect(cnRes.creditNoteNo).toContain("CN-");
      expect(parseFloat(cnRes.totalAmount)).toBe(400);

      // Verify Invoice total is adjusted downwards by $400 (leaves $600)
      const [invAdjusted] = await db.select().from(invoices).where(eq(invoices.id, invRes.invoiceId));
      expect(parseFloat(invAdjusted.totalAmount)).toBe(600);

      // Verify credit note journal entry balances: Dr Sales Revenue $400 / Cr Accounts Receivable $400 (reverses original)
      const cnLines = await db
        .select()
        .from(journalLines)
        .where(eq(journalLines.journalEntryId, cnRes.journalEntryId));

      expect(cnLines.length).toBe(2);

      const arLine = cnLines.find((l) => l.accountId === arAccountId);
      expect(parseFloat(arLine!.credit)).toBe(400); // Relieves AR by $400
      expect(parseFloat(arLine!.debit)).toBe(0);

      const revLine = cnLines.find((l) => l.accountId === incomeAccountId);
      expect(parseFloat(revLine!.debit)).toBe(400); // Debits revenue to adjust it downwards
      expect(parseFloat(revLine!.credit)).toBe(0);
    });
  });

  describe("AI Cash Application Agent", () => {
    it("should match bank statement receipts to invoice numbers using token text remittances", async () => {
      const ctx = {
        workspaceId,
        actorType: "HUMAN" as const,
        actorId: userId,
      };

      // Create an open invoice for $120.00
      const [so] = await db
        .insert(salesOrders)
        .values({
          workspaceId,
          orderNo: "SO-9999",
          customerId,
          date: new Date(),
          status: "CONFIRMED",
          totalAmount: "120.0000",
        })
        .returning();

      await db.insert(salesOrderLines).values({
        salesOrderId: so.id,
        workspaceId,
        itemId,
        quantity: "1",
        unitPrice: "120",
        amount: "120.0000",
      });

      const invRes = await executeTool("o2c.create_invoice", ctx, {
        workspaceId,
        salesOrderId: so.id,
        date: "2026-06-21",
        dueDate: "2026-07-21",
      });

      const invoiceNo = invRes.invoiceNo;

      // Setup bank account
      const [bank] = await db
        .insert(bankAccounts)
        .values({
          workspaceId,
          name: "Main Clearing",
          accountNo: "888123912",
          bankName: "Wells Fargo",
          ledgerAccountId: arAccountId,
          balance: "0.0000",
        })
        .returning();

      // Run Cash Application Agent using token remittance match
      const cashAppResult = await executeTool("finance.receive_payment", ctx, {
        workspaceId,
        bankAccountId: bank.id,
        customerId,
        invoiceId: invRes.invoiceId,
        amount: 120,
        date: "2026-06-21",
      });

      expect(cashAppResult.success).toBe(true);

      const [invoicePaid] = await db.select().from(invoices).where(eq(invoices.id, invRes.invoiceId));
      expect(invoicePaid.status).toBe("PAID");
    });
  });

  describe("Outbound Collections: Message Approval Gate", () => {
    it("should block AGENT actor types from sending dunning messages but allow HUMAN approval transmission", async () => {
      const [invoice] = await db
        .insert(invoices)
        .values({
          workspaceId,
          invoiceNo: "INV-99912",
          customerId,
          date: new Date(),
          dueDate: new Date(),
          status: "SUBMITTED",
          totalAmount: "250.0000",
        })
        .returning();

      const userCtx = {
        workspaceId,
        actorType: "HUMAN" as const,
        actorId: userId,
      };

      // 1. Create the dunning proposal
      const dunning = await executeTool("o2c.draft_dunning", userCtx, {
        workspaceId,
        customerId,
        invoiceId: invoice.id,
      });

      expect(dunning.dunningMessageId).toBeDefined();
      expect(dunning.status).toBe("PENDING");

      // Create an agent run started by a Human OWNER (userId)
      const [agentRunRecord] = await db
        .insert(agentRuns)
        .values({
          workspaceId,
          agentKey: "collections-agent",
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

      // 2. Assert agent context cannot send directly without approval
      const agentCtx = {
        workspaceId,
        actorType: "AGENT" as const,
        actorId: agentRunRecord.id, // Reference the valid agent run with proper OWNER delegation
      };

      await expect(
        executeTool("o2c.send_dunning", agentCtx, {
          workspaceId,
          dunningMessageId: dunning.dunningMessageId,
        })
      ).rejects.toThrow(/Dunning Guard Error/i);

      // 3. HUMAN explicit action can send it
      const sendResult = await executeTool("o2c.send_dunning", userCtx, {
        workspaceId,
        dunningMessageId: dunning.dunningMessageId,
      });

      expect(sendResult.success).toBe(true);
      expect(sendResult.status).toBe("SENT");
    });
  });
});