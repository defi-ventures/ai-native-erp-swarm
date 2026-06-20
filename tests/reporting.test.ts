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
import { registerReportingTools } from "../modules/reporting/controller";
import { registerFinanceTools } from "../modules/finance/controller";
import { Decimal } from "decimal.js";

describe("Phase 2 — Reporting & Conversational Analytics Module Integration Tests", () => {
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
    registerReportingTools();
    registerFinanceTools();

    // 2. Setup tenancy & workspace master data
    const [acc] = await db
      .insert(accounts)
      .values({ name: "Reporting Org Ltd", plan: "GROWTH" })
      .returning();
    accountId = acc.id;

    const [u] = await db
      .insert(users)
      .values({ email: "analyst@reports.com", fullName: "Alice Analyst" })
      .returning();
    userId = u.id;

    const [ws] = await db
      .insert(workspaces)
      .values({
        accountId,
        name: "Acme Analytics",
        slug: "acme-anal",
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

    const [inc] = await db
      .insert(accountsCoa)
      .values({
        workspaceId,
        code: "4000",
        name: "Operational Income",
        type: "INCOME",
        normalBalance: "CREDIT",
      })
      .returning();

    // Seed metrics definitions
    await db.insert(metrics).values({
      workspaceId,
      key: "revenue",
      name: "Total Income Revenue MTD",
      definitionSql: "SELECT sum(credit) - sum(debit) FROM journal_lines JOIN accounts_coa ON journal_lines.account_id = accounts_coa.id WHERE type = 'INCOME'",
      grain: "MONTHLY",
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

    // Post some mock transactions to generate revenue of $500.00
    await db.transaction(async (tx) => {
      await db.insert(journalEntries).values({
        id: "00000000-0000-0000-0000-000000000001",
        workspaceId,
        entryNo: "JE-000001",
        date: new Date("2026-06-21"),
        memo: "Revenue matching sample",
        sourceModule: "sales",
        sourceDocType: "INVOICE",
        status: "POSTED",
        createdByType: "HUMAN",
        createdBy: userId,
      });

      await db.insert(journalLines).values([
        {
          workspaceId,
          journalEntryId: "00000000-0000-0000-0000-000000000001",
          accountId: ar.id,
          debit: "500.0000",
          credit: "0.0000",
        },
        {
          workspaceId,
          journalEntryId: "00000000-0000-0000-0000-000000000001",
          accountId: inc.id,
          debit: "0.0000",
          credit: "500.0000",
        },
      ]);
    });
  });

  // --- PRD 08 Acceptance Criteria Tests ---
  describe("Metric Calculations & Dashboards Reconciliation", () => {
    it("should ensure dashboard total revenue matches P&L total revenue exactly for the same range", async () => {
      const ctx = {
        workspaceId,
        actorType: "HUMAN" as const,
        actorId: userId,
      };

      // 1. Fetch dashboard metrics
      const dash = await executeTool("report.get_dashboard", ctx, {
        workspaceId,
        dashboardType: "EXECUTIVE",
        startDate: "2026-01-01",
        endDate: "2026-12-31",
      });

      expect(parseFloat(dash.revenue)).toBe(500);

      // 2. Fetch standard P&L report totals
      const pandl = await executeTool("finance.get_pnl", ctx, {
        workspaceId,
        startDate: "2026-01-01",
        endDate: "2026-12-31",
      });

      // RECONCILIATION CHECK: Dashboard total must be EXACTLY equal to the standard P&L Revenue!
      expect(parseFloat(dash.revenue)).toBe(parseFloat(pandl.revenue));
    });
  });

  describe("Conversational Semantic Queries & Citations", () => {
    it("should fetch governed SQL definitions and cite backing journal entries for conversational transparency", async () => {
      const ctx = {
        workspaceId,
        actorType: "HUMAN" as const,
        actorId: userId,
      };

      const result = await executeTool("report.answer_metric", ctx, {
        workspaceId,
        metricKey: "revenue",
        startDate: "2026-01-01",
        endDate: "2026-12-31",
      });

      expect(result.metricKey).toBe("revenue");
      expect(parseFloat(result.value)).toBe(500);
      expect(result.definitionSql).toContain("SELECT sum(credit)");
      expect(result.citations).toContain("00000000-0000-0000-0000-000000000001"); // cited our backing entry!
      expect(result.narrative).toContain("calculated balance is $500.00");
    });
  });

  describe("Gated Explorer SQL Sandboxing", () => {
    it("should prevent low privilege roles from executing sandbox queries and block SQL mutations", async () => {
      // 1. Create simple STAFF user (cannot access sandbox queries because requiredRole is ANALYST)
      const [uStaff] = await db
        .insert(users)
        .values({ email: "staffworker@reports.com", fullName: "Sam Staff" })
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

      await expect(
        executeTool("report.run_sandbox_sql", staffCtx, {
          workspaceId,
          sqlQuery: "SELECT * FROM workspaces WHERE id = '00000000-0000-0000-0000-000000000000'",
        })
      ).rejects.toThrow(/Forbidden: Required role ANALYST/i);

      // 2. Analyst context attempting a mutating update query (must be blocked)
      const analystCtx = {
        workspaceId,
        actorType: "HUMAN" as const,
        actorId: userId, // owner has permission, but query itself is mutating
      };

      await expect(
        executeTool("report.run_sandbox_sql", analystCtx, {
          workspaceId,
          sqlQuery: "UPDATE workspaces SET name = 'Hacked' WHERE id = '00000000-0000-0000-0000-000000000000'",
        })
      ).rejects.toThrow(/disallowed mutating command/i);

      // 3. Analyst context attempting tenant bypass query (no workspace_id filter)
      await expect(
        executeTool("report.run_sandbox_sql", analystCtx, {
          workspaceId,
          sqlQuery: "SELECT * FROM workspaces",
        })
      ).rejects.toThrow(/Tenant breach security risk/i);

      // 4. Safe query with workspace_id filter (must succeed)
      const safeQuery = await executeTool("report.run_sandbox_sql", analystCtx, {
        workspaceId,
        sqlQuery: `SELECT name FROM workspaces WHERE id = '${workspaceId}'`,
      });

      expect(safeQuery.columns).toContain("name");
      expect(safeQuery.rowLimitEnforced).toBe(50);
    });
  });

  describe("Proactive Analytical Board Packs", () => {
    it("should draft commentary summaries and variance audits for periodic close files", async () => {
      const ctx = {
        workspaceId,
        actorType: "HUMAN" as const,
        actorId: userId,
      };

      const pack = await executeTool("report.generate_board_pack", ctx, {
        workspaceId,
        periodId,
      });

      expect(pack.periodName).toBe("Fiscal Period 2026");
      expect(parseFloat(pack.reconciledRevenue)).toBe(500);
      expect(pack.draftMarkdown).toContain("total recorded P&L Revenue of **$500.00**");
    });
  });
});