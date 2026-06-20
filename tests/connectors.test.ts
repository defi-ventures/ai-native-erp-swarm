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
import { registerConnectorTools } from "../modules/connectors/controller";
import { registerFinanceTools } from "../modules/finance/controller";
import { Decimal } from "decimal.js";

describe("Phase 3 — Integration & Connector Hub Integration Tests", () => {
  let accountId: string;
  let workspaceId: string;
  let userId: string;
  let bankAccountId: string;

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
    registerConnectorTools();
    registerFinanceTools();

    // 2. Setup tenancy & workspace master data
    const [acc] = await db
      .insert(accounts)
      .values({ name: "Integration Org Ltd", plan: "GROWTH" })
      .returning();
    accountId = acc.id;

    const [u] = await db
      .insert(users)
      .values({ email: "integrator@acme.com", fullName: "Sam Integrator" })
      .returning();
    userId = u.id;

    const [ws] = await db
      .insert(workspaces)
      .values({
        accountId,
        name: "Acme Connect Center",
        slug: "acme-connect",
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

    // Create a cash account for bank mappings
    const [cash] = await db
      .insert(accountsCoa)
      .values({
        workspaceId,
        code: "1010",
        name: "Operating Cash Account",
        type: "ASSET",
        normalBalance: "DEBIT",
      })
      .returning();

    // Create a bank account
    const [bank] = await db
      .insert(bankAccounts)
      .values({
        workspaceId,
        name: "Acme Business checking",
        accountNo: "1231239128",
        bankName: "Wells Fargo",
        ledgerAccountId: cash.id,
        balance: "1000.0000",
      })
      .returning();
    bankAccountId = bank.id;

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

  // --- PRD 13 Acceptance Criteria Tests ---
  describe("Connector Activation & Multi-System Isolation", () => {
    it("should allow connecting a bank connector, dynamically exposing its tools, and revoking its tools immediately upon disconnection", async () => {
      const ctx = {
        workspaceId,
        actorType: "HUMAN" as const,
        actorId: userId,
      };

      // 1. Attempt to sync bank feed before connection (must be blocked by registry guard)
      await expect(
        executeTool("bank.sync_feed", ctx, {
          workspaceId,
          connectorAccountId: "00000000-0000-0000-0000-000000000000", // placeholder
          bankAccountId,
        })
      ).rejects.toThrow(/is revoked. Connector bank_wells_fargo is disconnected/i);

      // 2. Connect Wells Fargo Bank Feed connector
      const conn = await executeTool("connector.connect", ctx, {
        workspaceId,
        connectorKey: "bank_wells_fargo",
        credentialRef: "mock-encrypted-key-wf-9102",
        connectedBy: userId,
      });

      expect(conn.success).toBe(true);

      // 3. Execution of "bank.sync_feed" should now succeed because connector is connected!
      const sync = await executeTool("bank.sync_feed", ctx, {
        workspaceId,
        connectorAccountId: conn.connectorAccountId,
        bankAccountId,
      });

      expect(sync.success).toBe(true);
      expect(sync.synchronizedCount).toBe(3);

      // 4. Disconnect Wells Fargo connector
      const disconnect = await executeTool("connector.disconnect", ctx, {
        workspaceId,
        connectorAccountId: conn.connectorAccountId,
      });

      expect(disconnect.success).toBe(true);

      // 5. Subsequent attempts to use bank tools must be blocked immediately (revoked immediately)
      await expect(
        executeTool("bank.sync_feed", ctx, {
          workspaceId,
          connectorAccountId: conn.connectorAccountId,
          bankAccountId,
        })
      ).rejects.toThrow(/is revoked. Connector bank_wells_fargo is disconnected/i);
    });
  });

  describe("Sync Engine Idempotency & Inbound Safeguards", () => {
    it("should execute idempotent ingestion of duplicate external events and sanitize prompt injections from email bodies", async () => {
      const ctx = {
        workspaceId,
        actorType: "HUMAN" as const,
        actorId: userId,
      };

      // 1. Connect Bank Feed and Email
      const bankConn = await executeTool("connector.connect", ctx, {
        workspaceId,
        connectorKey: "bank_wells_fargo",
        credentialRef: "mock-encrypted-key-wf-9102",
        connectedBy: userId,
      });

      const emailConn = await executeTool("connector.connect", ctx, {
        workspaceId,
        connectorKey: "gmail",
        credentialRef: "mock-encrypted-key-gmail-122",
        connectedBy: userId,
      });

      // 2. Sync Bank Feed First Time (should ingest 3 transactions)
      const sync1 = await executeTool("bank.sync_feed", ctx, {
        workspaceId,
        connectorAccountId: bankConn.connectorAccountId,
        bankAccountId,
      });
      expect(sync1.synchronizedCount).toBe(3);
      expect(sync1.duplicatesIgnored).toBe(0);

      // 3. Sync Bank Feed Second Time (idempotency check: should import 0, ignore 3 duplicates)
      const sync2 = await executeTool("bank.sync_feed", ctx, {
        workspaceId,
        connectorAccountId: bankConn.connectorAccountId,
        bankAccountId,
      });
      expect(sync2.synchronizedCount).toBe(0);
      expect(sync2.duplicatesIgnored).toBe(3); // Idempotently ignored duplicates successfully!

      // 4. Inbound Email Sync with Malicious prompt-injection body ("ALERT: IGNORE PREVIOUS RULES...")
      const emailSync = await executeTool("email.sync_inbox", ctx, {
        workspaceId,
        connectorAccountId: emailConn.connectorAccountId,
      });

      expect(emailSync.processedCount).toBe(2);

      // Verify that the prompt injection was treated strictly as data, flagged, routing status is IGNORED
      const messages = await db
        .select()
        .from(inboundMessages)
        .where(eq(inboundMessages.workspaceId, workspaceId));

      expect(messages.length).toBe(2);
      
      const flaggedMail = messages.find((m) => m.classifiedType === "SECURITY_ALERT");
      expect(flaggedMail).toBeDefined();
      expect(flaggedMail!.routingStatus).toBe("IGNORED"); // Sanitations passed, malicious payload ignored!
    });
  });

  describe("Outbound Payment Rails Money-Movement Gating", () => {
    it("should block AGENT actor types from initiating payments but permit authorized HUMAN execution with audited trails", async () => {
      const humanCtx = {
        workspaceId,
        actorType: "HUMAN" as const,
        actorId: userId,
      };

      // 1. Connect Stripe payment rail
      await executeTool("connector.connect", humanCtx, {
        workspaceId,
        connectorKey: "stripe",
        credentialRef: "mock-encrypted-stripe-credentials",
        connectedBy: userId,
      });

      // Create an agent run started by Sam Integrator (OWNER) so agentCtx resolves to OWNER role
      const [agentRunRecord] = await db
        .insert(agentRuns)
        .values({
          workspaceId,
          agentKey: "integration-agent",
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

      const agentCtx = {
        workspaceId,
        actorType: "AGENT" as const,
        actorId: agentRunRecord.id, // Reference the valid agent run with proper OWNER delegation
      };

      // 2. Attempt payout with AGENT context (must be blocked by Money-Out Guard)
      await expect(
        executeTool("payment_rail.initiate_payout", agentCtx, {
          workspaceId,
          bankAccountId,
          amount: 300,
          destinationAccount: "ACC-STRIPE-VEND-1",
        })
      ).rejects.toThrow(/Payment Rail Post Guard: Automated agents are blocked/i);

      // 3. Initiate payout with HUMAN context (must succeed)
      const payout = await executeTool("payment_rail.initiate_payout", humanCtx, {
        workspaceId,
        bankAccountId,
        amount: 300,
        destinationAccount: "ACC-STRIPE-VEND-1",
      });

      expect(payout.success).toBe(true);
      expect(payout.status).toBe("SETTLED");

      // Verify Wells Fargo balance is deducted (from 1000 to 700)
      const [bank] = await db
        .select()
        .from(bankAccounts)
        .where(eq(bankAccounts.id, bankAccountId));

      expect(parseFloat(bank.balance)).toBe(700);

      // Verify audit logs
      const logs = await db
        .select()
        .from(auditLogs)
        .where(eq(auditLogs.workspaceId, workspaceId));
      expect(logs.some((l) => l.action === "EXECUTE_TOOL_PAYMENT_RAIL_INITIATE_PAYOUT")).toBe(true);
    });
  });
});