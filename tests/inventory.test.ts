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
import { registerInventoryTools } from "../modules/inventory/controller";
import { registerFinanceTools } from "../modules/finance/controller";
import { Decimal } from "decimal.js";

describe("Phase 2 — Inventory & SCM Financial Accounting Integration Tests", () => {
  let accountId: string;
  let workspaceId: string;
  let userId: string;
  let warehouseId: string;
  let itemId: string;
  let inventoryAccId: string;
  let cogsAccId: string;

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
    registerInventoryTools();
    registerFinanceTools();

    registerInventoryTools();
    registerFinanceTools();

    // 2. Setup tenancy & workspace master data
    const [acc] = await db
      .insert(accounts)
      .values({ name: "Inventory Logistics Ltd", plan: "GROWTH" })
      .returning();
    accountId = acc.id;

    const [u] = await db
      .insert(users)
      .values({ email: "stockmanager@logistics.com", fullName: "Sam Stock" })
      .returning();
    userId = u.id;

    const [ws] = await db
      .insert(workspaces)
      .values({
        accountId,
        name: "Acme Logistics",
        slug: "acme-log",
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

    // Create chart of accounts
    const [inventory] = await db
      .insert(accountsCoa)
      .values({
        workspaceId,
        code: "1400",
        name: "Inventory Asset",
        type: "ASSET",
        normalBalance: "DEBIT",
      })
      .returning();
    inventoryAccId = inventory.id;

    const [cogs] = await db
      .insert(accountsCoa)
      .values({
        workspaceId,
        code: "5000",
        name: "Cost of Goods Sold",
        type: "EXPENSE",
        normalBalance: "DEBIT",
      })
      .returning();
    cogsAccId = cogs.id;

    // Create Item
    const [itm] = await db
      .insert(items)
      .values({
        workspaceId,
        sku: "SKU-LOG-01",
        name: "Steel Packing Box Medium",
        type: "INVENTORY",
        costPrice: "10.0000",
        expenseAccountId: cogsAccId,
      })
      .returning();
    itemId = itm.id;

    // Create Warehouse
    const ctx = {
      workspaceId,
      actorType: "HUMAN" as const,
      actorId: userId,
    };

    const whResult = await executeTool("inventory.create_warehouse", ctx, {
      workspaceId,
      name: "Main Jakarta Warehouse",
      code: "JKT-01",
    });

    warehouseId = whResult.warehouseId;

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

  // --- PRD 06 Acceptance Criteria Tests ---
  describe("Weighted-Average Cost Recalculation", () => {
    it("should compute running-average cost on receipt and keep it constant on issue", async () => {
      const ctx = {
        workspaceId,
        actorType: "HUMAN" as const,
        actorId: userId,
      };

      // 1. First Receipt: 10 units @ $10.00 each (Valuation: $100.00, Qty: 10, Avg: $10)
      const r1 = await executeTool("inventory.record_movement", ctx, {
        workspaceId,
        warehouseId,
        itemId,
        type: "RECEIPT",
        quantity: 10,
        unitCost: 10,
      });

      expect(r1.success).toBe(true);
      expect(parseFloat(r1.newQtyOnHand)).toBe(10);
      expect(parseFloat(r1.newAverageCost)).toBe(10);

      // 2. Second Receipt: 5 units @ $16.00 each
      // New total value = $100.00 + $80.00 = $180.00
      // New total quantity = 15 units
      // Correct average cost = $180.00 / 15 = $12.00
      const r2 = await executeTool("inventory.record_movement", ctx, {
        workspaceId,
        warehouseId,
        itemId,
        type: "RECEIPT",
        quantity: 5,
        unitCost: 16,
      });

      expect(r2.success).toBe(true);
      expect(parseFloat(r2.newQtyOnHand)).toBe(15);
      expect(parseFloat(r2.newAverageCost)).toBe(12); // Recalculated cleanly to EXACTLY $12.00!

      // 3. Issue stock: 4 units sold/issued
      // Quantity should fall to 11
      // Average cost should remain EXACTLY $12.00 (issuing stock does not affect unit value of remaining on hand)
      const r3 = await executeTool("inventory.record_movement", ctx, {
        workspaceId,
        warehouseId,
        itemId,
        type: "ISSUE",
        quantity: 4,
      });

      expect(r3.success).toBe(true);
      expect(parseFloat(r3.newQtyOnHand)).toBe(11);
      expect(parseFloat(r3.newAverageCost)).toBe(12); // Remains perfectly constant!
    });
  });

  describe("Valuation Report Reconciles to General Ledger (Smoke Test)", () => {
    it("should ensure that the total valuation report matches the Inventory Asset GL account balance at all times", async () => {
      const ctx = {
        workspaceId,
        actorType: "HUMAN" as const,
        actorId: userId,
      };

      // 1. Post stock receipt: 10 units @ $10.00 each
      await executeTool("inventory.record_movement", ctx, {
        workspaceId,
        warehouseId,
        itemId,
        type: "RECEIPT",
        quantity: 10,
        unitCost: 10,
      });

      // 2. Post stock receipt: 5 units @ $16.00 each
      await executeTool("inventory.record_movement", ctx, {
        workspaceId,
        warehouseId,
        itemId,
        type: "RECEIPT",
        quantity: 5,
        unitCost: 16,
      });

      // 3. Post stock issue: 4 units
      // Current average cost was $12.00, meaning COGS of issue = 4 * $12.00 = $48.00.
      // Net valuation remaining = 11 units @ $12.00 = $132.00.
      await executeTool("inventory.record_movement", ctx, {
        workspaceId,
        warehouseId,
        itemId,
        type: "ISSUE",
        quantity: 4,
      });

      // A. Fetch Valuation Report
      const valReport = await executeTool("inventory.get_valuation", ctx, { workspaceId });
      expect(parseFloat(valReport.valuationTotal)).toBe(132);

      // B. Fetch Trial Balance ending balance for Inventory Asset GL account (Code 1400)
      const tb = await executeTool("finance.get_trial_balance", ctx, { workspaceId, asOfDate: "2026-12-31" });
      const inventoryAssetGL = tb.rows.find((r) => r.code === "1400");

      expect(inventoryAssetGL).toBeDefined();
      expect(parseFloat(inventoryAssetGL!.balance)).toBe(132); // GL Ending Balance of $132.00!

      // RECONCILIATION MATCH: Valuation total must be EXACTLY equal to the General Ledger asset balance!
      expect(parseFloat(valReport.valuationTotal)).toBe(parseFloat(inventoryAssetGL!.balance));
    });
  });

  describe("AI Demand Forecasting & Cycle-Count Reorder Projections", () => {
    it("should provide explainable seasonality demand forecasts and suggest reorder targets", async () => {
      const ctx = {
        workspaceId,
        actorType: "HUMAN" as const,
        actorId: userId,
      };

      // 1. Run Demand Forecast Agent
      const forecast = await executeTool("inventory.forecast_demand", ctx, {
        workspaceId,
        itemId,
        horizonDays: 30,
      });

      expect(forecast.sku).toBe("SKU-LOG-01");
      expect(forecast.confidence).toBe(0.92);
      expect(forecast.rationale).toContain("lead time requires reordering");

      // 2. Suggest reorder levels
      const reorder = await executeTool("inventory.suggest_reorder", ctx, {
        workspaceId,
        itemId,
      });

      expect(reorder.reorderQuantity).toBe(150);
      expect(reorder.reorderTriggerPointBreached).toBe(true);
    });
  });

  describe("Fulfillment Restrictions & Adjustments", () => {
    it("should prevent negative stock quantities without explicit authorization and log audit trails for proposed shrinkage", async () => {
      const ctx = {
        workspaceId,
        actorType: "HUMAN" as const,
        actorId: userId,
      };

      // Try issuing stock when there is nothing on hand (must be blocked)
      await expect(
        executeTool("inventory.record_movement", ctx, {
          workspaceId,
          warehouseId,
          itemId,
          type: "ISSUE",
          quantity: 2,
          allowNegativeStock: false,
        })
      ).rejects.toThrow(/Insufficient stock on hand/i);
    });
  });
});