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
import { registerOnboardingTools, seedSetupTemplates } from "../modules/onboarding/controller";
import { approveAction } from "../modules/ai/approvals";

describe("Phase 1 — Onboarding & Setup Module Integration Tests", () => {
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
    registerOnboardingTools();

    registerOnboardingTools();

    // 2. Setup tenancy & workspace master data
    const [acc] = await db
      .insert(accounts)
      .values({ name: "Setup Org Ltd", plan: "GROWTH" })
      .returning();
    accountId = acc.id;

    const [u] = await db
      .insert(users)
      .values({ email: "onboarder@setup.com", fullName: "Alice Onboarder" })
      .returning();
    userId = u.id;

    const [ws] = await db
      .insert(workspaces)
      .values({
        accountId,
        name: "Acme Onboarding",
        slug: "acme-onboard",
        status: "SETUP", // starts in setup state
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
    });

    

    // Seed default plan allotment credits in account ledger (credits = 50000)
    await db.insert(creditLedger).values({
      accountId,
      workspaceId,
      delta: "50000.0000",
      reason: "MONTHLY_ALLOTMENT_DEFAULT_SEED",
    });await seedSetupTemplates();
  });

  // --- PRD 02 Acceptance Criteria Tests ---
  describe("Conversational Setup & Configuration Discovery", () => {
    it("should conduct conversational setup and provision default Chart of Accounts and checklist", async () => {
      const ctx = {
        workspaceId,
        actorType: "HUMAN" as const,
        actorId: userId,
      };

      // Step 1: Start Conversational Onboarding
      const startResult = await executeTool("setup.start_onboarding", ctx, {
        workspaceId,
        userId,
        industry: "SERVICES",
      });

      expect(startResult.sessionId).toBeDefined();
      expect(startResult.firstQuestion).toContain("What month does your fiscal year start");

      // Step 2: Propose configuration parameters
      const proposeResult = await executeTool("setup.propose_config", ctx, {
        sessionId: startResult.sessionId,
        workspaceId,
        baseCurrency: "USD",
        fiscalYearStartMonth: 1,
      });

      expect(proposeResult.proposedCoa.length).toBeGreaterThan(0);
      expect(proposeResult.proposedTaxes.length).toBeGreaterThan(0);
      expect(proposeResult.autonomyLevelNotice).toContain("confirm with your accountant");

      // Step 3: Provision / apply configuration
      const applyResult = await executeTool("setup.apply_provision", ctx, {
        sessionId: startResult.sessionId,
        workspaceId,
      });

      expect(applyResult.success).toBe(true);
      expect(applyResult.provisionedAccounts).toBe(7); // default SERVICES templates has 7 accounts
      expect(applyResult.provisionedTaxes).toBe(2);

      // Verify Chart of accounts was created in DB
      const coaList = await db
        .select()
        .from(accountsCoa)
        .where(eq(accountsCoa.workspaceId, workspaceId));
      expect(coaList.length).toBe(7);

      // Verify guided checklist items were dynamically created
      const checklist = await db
        .select()
        .from(setupChecklist)
        .where(eq(setupChecklist.workspaceId, workspaceId));

      expect(checklist.length).toBe(3);
      expect(checklist.some((item) => item.item.includes("opening ledger balances"))).toBe(true);
    });
  });

  describe("Prior System Opening Balance Import & Suspense Allocation", () => {
    it("should classify incoming ledger records, calculate balance difference, post via Suspense, and transition status to ACTIVE", async () => {
      const ctx = {
        workspaceId,
        actorType: "HUMAN" as const,
        actorId: userId,
      };

      // Seed initial CoA and Sequences manually as expected during conversational setup
      await db.insert(accountsCoa).values([
        { workspaceId, code: "1010", name: "Bank Operating", type: "ASSET", normalBalance: "DEBIT" },
        { workspaceId, code: "2000", name: "Accounts Payable", type: "LIABILITY", normalBalance: "CREDIT" },
      ]);

      // Seed guided checklist items for setup testing
      await db.insert(setupChecklist).values([
        {
          workspaceId,
          item: "Invite your Accountant to double check rates",
          status: "PENDING",
          ownerRole: "OWNER",
        },
        {
          workspaceId,
          item: "Reconcile/Import your opening ledger balances",
          status: "PENDING",
          ownerRole: "OWNER",
        },
        {
          workspaceId,
          item: "Generate your first Customer Invoice",
          status: "PENDING",
          ownerRole: "OWNER",
        },
      ]);

      // Step 1: Migration Agent maps columns and classifies raw account rows with balance inputs
      const importRecords = [
        { rawCode: "1010", rawName: "Bank Operating", rawBalance: "Debit: 5500.00" },
        { rawCode: "2000", rawName: "Accounts Payable", rawBalance: "Credit: 4000.00" },
      ];

      const classifyResult = await executeTool("setup.classify_import", ctx, {
        workspaceId,
        sourceKind: "XERO",
        records: importRecords,
      });

      expect(classifyResult.jobId).toBeDefined();
      expect(classifyResult.classifiedAccounts.length).toBe(2);

      // Step 2: Propose opening balance. Note difference of $1500.00 (Dr 5500 vs Cr 4000)
      // Must allocate $1500.00 to Suspense (Code 3999) to balance the entry
      const proposeBalance = await executeTool("setup.propose_opening_balance", ctx, {
        jobId: classifyResult.jobId,
        workspaceId,
      });

      expect(proposeBalance.isBalanced).toBe(true);
      expect(parseFloat(proposeBalance.debits)).toBe(5500);
      expect(parseFloat(proposeBalance.credits)).toBe(5500);
      expect(parseFloat(proposeBalance.suspenseAllocated)).toBe(1500);

      // Verify that suspense account (3999) is in proposed lines with credit: "1500.0000"
      const suspenseLine = proposeBalance.proposedLines.find(
        (l: any) => l.credit === "1500.0000"
      );
      expect(suspenseLine).toBeDefined();

      // Step 3: Post the proposed opening balance as ONE single balanced ledger JE
      const postResult = await executeTool("setup.post_opening_balances", ctx, {
        jobId: classifyResult.jobId,
        workspaceId,
      });

      expect(postResult.success).toBe(true);
      expect(postResult.entryNo).toContain("JE-");

      // Verify the Journal Entry was posted to DB
      const [je] = await db
        .select()
        .from(journalEntries)
        .where(eq(journalEntries.id, postResult.journalEntryId));

      expect(je.status).toBe("POSTED");

      const lines = await db
        .select()
        .from(journalLines)
        .where(eq(journalLines.journalEntryId, je.id));

      expect(lines.length).toBe(3); // bank + ap + suspense
      expect(lines.find((l) => parseFloat(l.debit) === 5500)).toBeDefined();
      expect(lines.find((l) => parseFloat(l.credit) === 4000)).toBeDefined();
      expect(lines.find((l) => parseFloat(l.credit) === 1500)).toBeDefined();

      // Verify the opening balances checklist item is automatically marked as DONE
      const [importChecklistItem] = await db
        .select()
        .from(setupChecklist)
        .where(
          and(
            eq(setupChecklist.workspaceId, workspaceId),
            eq(setupChecklist.item, "Reconcile/Import your opening ledger balances")
          )
        );

      expect(importChecklistItem.status).toBe("DONE");
    });
  });
});