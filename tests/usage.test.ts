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
import { registerUsageTools } from "../modules/usage/controller";
import { aiGateway } from "../modules/ai/gateway";
import { Decimal } from "decimal.js";

describe("Phase 2 — Usage, Storage & AI Credits Module Integration Tests", () => {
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
    registerUsageTools();

    // 2. Setup tenancy & workspace master data
    const [acc] = await db
      .insert(accounts)
      .values({ name: "Usage Org Ltd", plan: "GROWTH" })
      .returning();
    accountId = acc.id;

    const [u] = await db
      .insert(users)
      .values({ email: "owner@usage.com", fullName: "Sam Usage" })
      .returning();
    userId = u.id;

    const [ws] = await db
      .insert(workspaces)
      .values({
        accountId,
        name: "Acme Usage Center",
        slug: "acme-usage",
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
  });

  // --- PRD 14 Acceptance Criteria Tests ---
  describe("AI Credit Ledger Audits & BYO-Keys", () => {
    it("should reconcile ledger records to displayed balance and exclude BYO-key from platform consumption", async () => {
      const ctx = {
        workspaceId,
        actorType: "HUMAN" as const,
        actorId: userId,
      };

      // 1. Initial balance is 0. Grant 500.00 credits via Top-up
      const topup = await executeTool("usage.top_up_credits", ctx, {
        workspaceId,
        amountUsd: 5.0, // adds 5.0 * 100 = 500.00 credits
      });

      expect(topup.success).toBe(true);
      expect(parseFloat(topup.creditsAdded)).toBe(500.00);
      expect(parseFloat(topup.newBalance)).toBe(500.00);

      // 2. Perform AI Gateway Complete (consumes platform credits)
      // Standard cost in complete is 20 prompt / 20 completion tokens -> cost approx $0.00007
      const complete1 = await aiGateway.complete({
        workspaceId,
        task: "Check accounts balance",
        messages: [{ role: "user", content: "Check balance" }],
      });

      // Fetch credits metrics
      const usage1 = await executeTool("usage.get_balances", ctx, { workspaceId });
      expect(parseFloat(usage1.creditsRemaining)).toBeLessThan(500.0);
      expect(parseFloat(usage1.creditsConsumed)).toBeGreaterThan(0);

      const balBeforeByo = parseFloat(usage1.creditsRemaining);

      // 3. Switch workspace configuration to use BYO-Key (byoKeyRef populated)
      await db
        .update(aiWorkspaceConfig)
        .set({ byoKeyRef: "vault-ref-key-9102" })
        .where(eq(aiWorkspaceConfig.workspaceId, workspaceId));

      // 4. Perform AI Gateway Complete (BYO-Key usage must be EXCLUDED from credit balance consumption)
      await aiGateway.complete({
        workspaceId,
        task: "Generate invoice data",
        messages: [{ role: "user", content: "Generate" }],
      });

      const usage2 = await executeTool("usage.get_balances", ctx, { workspaceId });
      
      // Balance must NOT have decreased further because BYO-Key was active!
      expect(parseFloat(usage2.creditsRemaining)).toBe(balBeforeByo);
    });
  });

  describe("Graceful Degradation under Credit Exhaustion", () => {
    it("should gracefully trigger credit exhaustion warnings, switch models, or halt agent execution without corrupting books", async () => {
      const ctx = {
        workspaceId,
        actorType: "HUMAN" as const,
        actorId: userId,
      };

      // Ensure credit balance is strictly empty / 0
      const balancesBefore = await executeTool("usage.get_balances", ctx, { workspaceId });
      expect(parseFloat(balancesBefore.creditsRemaining)).toBe(0);

      // Attempting to run a standard AI complete should fail with a credit exhaustion warning
      await expect(
        aiGateway.complete({
          workspaceId,
          task: "Summarize Q2 logs",
          messages: [{ role: "user", content: "Summarize" }],
        })
      ).rejects.toThrow(/Account credit balance is exhausted/i);
    });
  });

  describe("Storage Rollup & AI Cleanup Proposals", () => {
    it("should aggregate storage usage by kind and process approval-gated deletion proposals", async () => {
      const ctx = {
        workspaceId,
        actorType: "HUMAN" as const,
        actorId: userId,
      };

      // 1. Record some storage files
      await executeTool("usage.record_storage", ctx, {
        workspaceId,
        kind: "DOCUMENTS",
        bytes: 1500000, // 1.5 MB
        sourceModule: "p2p_receiving",
      });

      await executeTool("usage.record_storage", ctx, {
        workspaceId,
        kind: "EXPORTS",
        bytes: 500000, // 0.5 MB
        sourceModule: "reporting",
      });

      // 2. Fetch storage rollup
      const balances = await executeTool("usage.get_balances", ctx, { workspaceId });
      expect(balances.storageUsedBytes).toBe("2000000"); // 2 MB total
      expect(balances.storageBreakdown.documents).toBe("1500000");
      expect(balances.storageBreakdown.exports).toBe("500000");

      // 3. Trigger AI storage cleanup proposal for original document duplicates
      const cleanupProposal = await executeTool("usage.propose_storage_cleanup", ctx, {
        workspaceId,
        targetKind: "DOCUMENTS",
      });

      expect(cleanupProposal.potentialSavingsBytes).toBe("1200000000"); // ~1.2 GB
      expect(cleanupProposal.proposedActionId).toBeDefined();
    });
  });
});