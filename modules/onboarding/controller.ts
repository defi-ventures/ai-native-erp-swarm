import { db } from "../../lib/db";
import {
  onboardingSessions,
  setupTemplates,
  importJobs,
  setupChecklist,
  accountsCoa,
  taxCodes,
  docSequences,
  workspaces,
  auditLogs,
} from "../../db/schema/core";
import { eq, and } from "drizzle-orm";
import { postJournalEntry } from "../core/ledger";
import { registerTool, executeTool } from "../core/tools";
import { Decimal } from "decimal.js";
import { z } from "zod";

// --- 1. Static Setup Templates (Default Seeds) ---

export const SEED_TEMPLATES = [
  {
    industry: "SERVICES",
    coa: [
      { code: "1010", name: "Operating Bank Account", type: "ASSET", normalBalance: "DEBIT" },
      { code: "1200", name: "Accounts Receivable (AR)", type: "ASSET", normalBalance: "DEBIT" },
      { code: "2000", name: "Accounts Payable (AP)", type: "LIABILITY", normalBalance: "CREDIT" },
      { code: "3000", name: "Retained Earnings", type: "EQUITY", normalBalance: "CREDIT" },
      { code: "3999", name: "Opening Balance Suspense", type: "EQUITY", normalBalance: "CREDIT" },
      { code: "4000", name: "Service Income", type: "INCOME", normalBalance: "CREDIT" },
      { code: "6000", name: "Rent & Utilities Expense", type: "EXPENSE", normalBalance: "DEBIT" },
    ],
    taxDefaults: [
      { name: "VAT Standard 10%", rate: "0.1000", type: "SALES" },
      { name: "VAT Input 10%", rate: "0.1000", type: "PURCHASE" },
    ],
    modules: ["finance", "sales", "hr-payroll"],
  },
  {
    industry: "RETAIL",
    coa: [
      { code: "1010", name: "Operating Bank Account", type: "ASSET", normalBalance: "DEBIT" },
      { code: "1100", name: "Inventory Asset", type: "ASSET", normalBalance: "DEBIT" },
      { code: "1200", name: "Accounts Receivable (AR)", type: "ASSET", normalBalance: "DEBIT" },
      { code: "2000", name: "Accounts Payable (AP)", type: "LIABILITY", normalBalance: "CREDIT" },
      { code: "3000", name: "Retained Earnings", type: "EQUITY", normalBalance: "CREDIT" },
      { code: "3999", name: "Opening Balance Suspense", type: "EQUITY", normalBalance: "CREDIT" },
      { code: "4100", name: "Retail Product Income", type: "INCOME", normalBalance: "CREDIT" },
      { code: "5000", name: "Cost of Goods Sold (COGS)", type: "EXPENSE", normalBalance: "DEBIT" },
    ],
    taxDefaults: [
      { name: "Sales Tax 8%", rate: "0.0800", type: "SALES" },
    ],
    modules: ["finance", "sales", "purchase", "inventory"],
  },
];

/**
 * Seeds static templates into the DB if not present.
 */
export async function seedSetupTemplates(): Promise<void> {
  for (const t of SEED_TEMPLATES) {
    const existing = await db
      .select()
      .from(setupTemplates)
      .where(eq(setupTemplates.industry, t.industry))
      .limit(1);

    if (existing.length === 0) {
      await db.insert(setupTemplates).values({
        industry: t.industry,
        coa: t.coa,
        taxDefaults: t.taxDefaults,
        modules: t.modules,
        metrics: [],
      });
    }
  }
}

// --- 2. Register Onboarding Setup Tools ---

export function registerOnboardingTools() {
  const tools = [
    {
      name: "setup.start_onboarding",
      description: "Initialize a conversational setup wizard for workspace onboarding.",
      input: z.object({
        workspaceId: z.string(),
        userId: z.string(),
        industry: z.enum(["SERVICES", "RETAIL", "DISTRIBUTION"]),
      }),
      output: z.object({
        sessionId: z.string(),
        industry: z.string(),
        status: z.string(),
        firstQuestion: z.string(),
      }),
      requiredRole: "OWNER" as const,
      mutates: true,
      handler: async (ctx: any, input: any) => {
        // Clean up or find active sessions
        const [session] = await db
          .insert(onboardingSessions)
          .values({
            workspaceId: input.workspaceId,
            status: "IN_PROGRESS",
            mode: "CONVERSATIONAL",
            transcript: [
              { role: "assistant", content: `Welcome! Let's get your business set up for ${input.industry}.` },
            ],
            proposedConfig: {
              industry: input.industry,
              fiscalYearStartMonth: 1,
              baseCurrency: "USD",
            },
          })
          .returning();

        return {
          sessionId: session.id,
          industry: input.industry,
          status: session.status,
          firstQuestion: "Excellent! Let's verify: What month does your fiscal year start, and what is your base currency?",
        };
      },
    },
    {
      name: "setup.propose_config",
      description: "Formulate the proposed Chart of Accounts, Tax codes, and Modules list from setup templates.",
      input: z.object({
        sessionId: z.string(),
        workspaceId: z.string(),
        baseCurrency: z.string().default("USD"),
        fiscalYearStartMonth: z.number().default(1),
      }),
      output: z.object({
        sessionId: z.string(),
        proposedCoa: z.array(z.any()),
        proposedTaxes: z.array(z.any()),
        autonomyLevelNotice: z.string(),
        status: z.string(),
      }),
      requiredRole: "OWNER" as const,
      mutates: true,
      handler: async (ctx: any, input: any) => {
        // 1. Fetch Onboarding session
        const [session] = await db
          .select()
          .from(onboardingSessions)
          .where(eq(onboardingSessions.id, input.sessionId))
          .limit(1);

        if (!session) {
          throw new Error(`Onboarding Error: Session ${input.sessionId} not found.`);
        }

        const config = session.proposedConfig as any;
        const industry = config?.industry || "SERVICES";

        // Seed static templates first if not already done
        await seedSetupTemplates();

        // 2. Fetch template
        const [template] = await db
          .select()
          .from(setupTemplates)
          .where(eq(setupTemplates.industry, industry))
          .limit(1);

        if (!template) {
          throw new Error(`Onboarding Error: No template found for industry ${industry}`);
        }

        const updatedConfig = {
          ...config,
          baseCurrency: input.baseCurrency,
          fiscalYearStartMonth: input.fiscalYearStartMonth,
          coa: template.coa,
          taxDefaults: template.taxDefaults,
          modules: template.modules,
        };

        // Update proposed config
        await db
          .update(onboardingSessions)
          .set({
            proposedConfig: updatedConfig,
            status: "PROPOSED",
          })
          .where(eq(onboardingSessions.id, input.sessionId));

        return {
          sessionId: session.id,
          proposedCoa: template.coa as any[],
          proposedTaxes: template.taxDefaults as any[],
          autonomyLevelNotice: "NOTICE: These default tax codes are recommended presets. Please verify and confirm with your accountant before activating.",
          status: "PROPOSED",
        };
      },
    },
    {
      name: "setup.apply_provision",
      description: "Provision the workspace configuration: CoA, Taxes, and generate the Guided First Tasks checklist.",
      input: z.object({
        sessionId: z.string(),
        workspaceId: z.string(),
      }),
      output: z.object({
        success: z.boolean(),
        status: z.string(),
        provisionedAccounts: z.number(),
        provisionedTaxes: z.number(),
      }),
      requiredRole: "OWNER" as const,
      mutates: true,
      handler: async (ctx: any, input: any) => {
        return await db.transaction(async (tx) => {
          // 1. Fetch Proposed configuration
          const [session] = await tx
            .select()
            .from(onboardingSessions)
            .where(eq(onboardingSessions.id, input.sessionId))
            .limit(1);

          if (!session || session.status !== "PROPOSED") {
            throw new Error(`Onboarding Error: No proposed config ready to provision for session ${input.sessionId}.`);
          }

          const config = session.proposedConfig as any;

          // 2. Update workspace settings
          await tx
            .update(workspaces)
            .set({
              baseCurrency: config.baseCurrency || "USD",
              fiscalYearStartMonth: config.fiscalYearStartMonth || 1,
              industry: config.industry,
              status: "SETUP", // remains in setup until checklist or balance is posted
            })
            .where(eq(workspaces.id, input.workspaceId));

          // 3. Populate Chart of Accounts
          let accCount = 0;
          for (const acc of config.coa || []) {
            // Enforce uniqueness code within same workspace
            const existing = await tx
              .select()
              .from(accountsCoa)
              .where(
                and(
                  eq(accountsCoa.workspaceId, input.workspaceId),
                  eq(accountsCoa.code, acc.code)
                )
              )
              .limit(1);

            if (existing.length === 0) {
              await tx.insert(accountsCoa).values({
                workspaceId: input.workspaceId,
                code: acc.code,
                name: acc.name,
                type: acc.type,
                normalBalance: acc.normalBalance,
                isActive: true,
              });
              accCount++;
            }
          }

          // 4. Populate Tax codes
          let taxCount = 0;
          for (const tax of config.taxDefaults || []) {
            const existing = await tx
              .select()
              .from(taxCodes)
              .where(
                and(
                  eq(taxCodes.workspaceId, input.workspaceId),
                  eq(taxCodes.name, tax.name)
                )
              )
              .limit(1);

            if (existing.length === 0) {
              await tx.insert(taxCodes).values({
                workspaceId: input.workspaceId,
                name: tax.name,
                rate: tax.rate,
                type: tax.type,
              });
              taxCount++;
            }
          }

          // 5. Generate Guided first tasks checklist
          const checklistItems = [
            "Invite your Accountant to double check rates",
            "Reconcile/Import your opening ledger balances",
            "Generate your first Customer Invoice",
          ];

          for (const item of checklistItems) {
            await tx.insert(setupChecklist).values({
              workspaceId: input.workspaceId,
              item,
              status: "PENDING",
              ownerRole: "OWNER",
            });
          }

          // Update Session
          await tx
            .update(onboardingSessions)
            .set({ status: "COMPLETED" })
            .where(eq(onboardingSessions.id, input.sessionId));

          // Log audit
          await tx.insert(auditLogs).values({
            workspaceId: input.workspaceId,
            action: "PROVISION_SETUP_CONFIG",
            entityType: "onboarding_sessions",
            entityId: input.sessionId,
            actorType: "HUMAN",
            actorId: ctx.actorId,
            payload: { accountsCreated: accCount, taxesCreated: taxCount },
          });

          return {
            success: true,
            status: "COMPLETED",
            provisionedAccounts: accCount,
            provisionedTaxes: taxCount,
          };
        });
      },
    },
    {
      name: "setup.classify_import",
      description: "Maps and classifies incoming spreadsheet accounts into appropriate type, subtype, and normal balances.",
      input: z.object({
        workspaceId: z.string(),
        sourceKind: z.enum(["QBO", "XERO", "SPREADSHEET"]),
        records: z.array(
          z.object({
            rawCode: z.string(),
            rawName: z.string(),
            rawBalance: z.string(), // e.g. "Debit: 4500" or "Credit: 3000" or single raw number
          })
        ),
      }),
      output: z.object({
        jobId: z.string(),
        classifiedAccounts: z.array(
          z.object({
            code: z.string(),
            name: z.string(),
            type: z.string(),
            normalBalance: z.string(),
            balance: z.string(),
            confidence: z.string(),
          })
        ),
      }),
      requiredRole: "OWNER" as const,
      mutates: true,
      handler: async (ctx: any, input: any) => {
        // Simulate classification logic of Migration Agent
        const classified = input.records.map((r: any) => {
          let type = "ASSET";
          let normalBalance = "DEBIT";
          let balanceVal = "0.0000";

          const cleanedName = r.rawName.toLowerCase();
          if (cleanedName.includes("revenue") || cleanedName.includes("sales") || cleanedName.includes("income")) {
            type = "INCOME";
            normalBalance = "CREDIT";
          } else if (cleanedName.includes("payable") || cleanedName.includes("liability")) {
            type = "LIABILITY";
            normalBalance = "CREDIT";
          } else if (cleanedName.includes("equity") || cleanedName.includes("retained")) {
            type = "EQUITY";
            normalBalance = "CREDIT";
          } else if (cleanedName.includes("expense") || cleanedName.includes("rent") || cleanedName.includes("cogs")) {
            type = "EXPENSE";
            normalBalance = "DEBIT";
          }

          // Parse balance
          const match = r.rawBalance.match(/-?\d+(.\d+)?/);
          if (match) {
            balanceVal = new Decimal(match[0]).toFixed(4);
          }

          return {
            code: r.rawCode,
            name: r.rawName,
            type,
            normalBalance,
            balance: balanceVal,
            confidence: "0.9500",
          };
        });

        const [job] = await db
          .insert(importJobs)
          .values({
            workspaceId: input.workspaceId,
            sourceKind: input.sourceKind,
            fileRef: "uploaded_trial_balance.csv",
            mapping: {},
            detected: { classified },
            status: "PENDING",
          })
          .returning();

        return {
          jobId: job.id,
          classifiedAccounts: classified,
        };
      },
    },
    {
      name: "setup.propose_opening_balance",
      description: "Formulates a single balanced opening journal entry from imported classifications, using Suspense for any difference.",
      input: z.object({
        jobId: z.string(),
        workspaceId: z.string(),
      }),
      output: z.object({
        jobId: z.string(),
        debits: z.string(),
        credits: z.string(),
        suspenseAllocated: z.string(),
        isBalanced: z.boolean(),
        proposedLines: z.array(z.any()),
      }),
      requiredRole: "OWNER" as const,
      mutates: true,
      handler: async (ctx: any, input: any) => {
        // 1. Fetch import job
        const [job] = await db
          .select()
          .from(importJobs)
          .where(eq(importJobs.id, input.jobId))
          .limit(1);

        if (!job) {
          throw new Error(`Import Error: Job ${input.jobId} not found.`);
        }

        const detected = job.detected as any;
        const classified = detected.classified || [];

        // Calculate sum of debits vs credits
        let sumDebit = new Decimal(0);
        let sumCredit = new Decimal(0);
        const proposedLines = [];

        // Find workspace chart of accounts to locate or match codes
        const dbCoa = await db
          .select()
          .from(accountsCoa)
          .where(eq(accountsCoa.workspaceId, input.workspaceId));

        // Resolve or provision suspense account if needed
        let suspenseAccount = dbCoa.find((c) => c.code === "3999");
        if (!suspenseAccount) {
          const [newSusp] = await db
            .insert(accountsCoa)
            .values({
              workspaceId: input.workspaceId,
              code: "3999",
              name: "Opening Balance Suspense",
              type: "EQUITY",
              normalBalance: "CREDIT",
            })
            .returning();
          suspenseAccount = newSusp;
        }

        for (const item of classified) {
          // Find matching account id in workspace
          let matchedAcc = dbCoa.find((c) => c.code === item.code);
          if (!matchedAcc) {
            // Provision on the fly
            const [provisioned] = await db
              .insert(accountsCoa)
              .values({
                workspaceId: input.workspaceId,
                code: item.code,
                name: item.name,
                type: item.type,
                normalBalance: item.normalBalance,
              })
              .returning();
            matchedAcc = provisioned;
          }

          const bal = new Decimal(item.balance);
          if (item.normalBalance === "DEBIT") {
            sumDebit = sumDebit.plus(bal);
            proposedLines.push({
              accountId: matchedAcc.id,
              debit: bal.toFixed(4),
              credit: "0.0000",
              memo: `Opening Balance for ${item.name}`,
            });
          } else {
            sumCredit = sumCredit.plus(bal);
            proposedLines.push({
              accountId: matchedAcc.id,
              debit: "0.0000",
              credit: bal.toFixed(4),
              memo: `Opening Balance for ${item.name}`,
            });
          }
        }

        // Check balance difference
        let suspenseAllocated = new Decimal(0);
        if (!sumDebit.equals(sumCredit)) {
          const diff = sumDebit.minus(sumCredit);
          if (diff.isPositive()) {
            // Debits exceed credits. Need a Credit in Suspense
            sumCredit = sumCredit.plus(diff);
            suspenseAllocated = diff;
            proposedLines.push({
              accountId: suspenseAccount.id,
              debit: "0.0000",
              credit: diff.toFixed(4),
              memo: "Opening Balance Imbalance adjustment",
            });
          } else {
            // Credits exceed debits. Need a Debit in Suspense
            const absDiff = diff.abs();
            sumDebit = sumDebit.plus(absDiff);
            suspenseAllocated = absDiff;
            proposedLines.push({
              accountId: suspenseAccount.id,
              debit: absDiff.toFixed(4),
              credit: "0.0000",
              memo: "Opening Balance Imbalance adjustment",
            });
          }
        }

        // Save proposed lines back to job record
        await db
          .update(importJobs)
          .set({
            detected: { ...detected, proposedLines, sumDebit: sumDebit.toFixed(4), sumCredit: sumCredit.toFixed(4) },
            status: "RECONCILED",
          })
          .where(eq(importJobs.id, input.jobId));

        return {
          jobId: input.jobId,
          debits: sumDebit.toFixed(4),
          credits: sumCredit.toFixed(4),
          suspenseAllocated: suspenseAllocated.toFixed(4),
          isBalanced: true,
          proposedLines,
        };
      },
    },
    {
      name: "setup.post_opening_balances",
      description: "Review, approve, and post the single balanced opening journal entry to the ledger.",
      input: z.object({
        jobId: z.string(),
        workspaceId: z.string(),
      }),
      output: z.object({
        success: z.boolean(),
        journalEntryId: z.string(),
        entryNo: z.string(),
      }),
      requiredRole: "OWNER" as const,
      mutates: true,
      handler: async (ctx: any, input: any) => {
        return await db.transaction(async (tx) => {
          // 1. Fetch import job
          const [job] = await tx
            .select()
            .from(importJobs)
            .where(eq(importJobs.id, input.jobId))
            .limit(1);

          if (!job || job.status !== "RECONCILED") {
            throw new Error(`Import Error: No reconciled proposed balances ready to post for job ${input.jobId}.`);
          }

          const detected = job.detected as any;
          const proposedLines = detected.proposedLines || [];

          // 2. Post as ONE single balanced opening JE using postJournalEntry Contract
          const entry = await postJournalEntry(tx, {
            workspaceId: input.workspaceId,
            date: new Date("2026-01-01"), // Opening period date
            memo: "Opening balance migration post",
            sourceModule: "core",
            sourceDocType: "JOURNAL",
            createdByType: ctx.actorType,
            createdBy: ctx.actorId,
            agentRunId: ctx.agentRunId,
            lines: proposedLines.map((line: any) => ({
              accountId: line.accountId,
              debit: line.debit,
              credit: line.credit,
              memo: line.memo,
            })),
          });

          // Update import job status
          await tx
            .update(importJobs)
            .set({
              status: "POSTED",
              openingJournalEntryId: entry.id,
            })
            .where(eq(importJobs.id, input.jobId));

          // Mark the "Reconcile/Import your opening ledger balances" task done in checklist if found
          await tx
            .update(setupChecklist)
            .set({ status: "DONE", aiAssisted: true })
            .where(
              and(
                eq(setupChecklist.workspaceId, input.workspaceId),
                eq(setupChecklist.item, "Reconcile/Import your opening ledger balances")
              )
            );

          return {
            success: true,
            journalEntryId: entry.id,
            entryNo: entry.entryNo,
          };
        });
      },
    },
    {
      name: "setup.complete_checklist_item",
      description: "Mark a guided first task as completed. Transitions workspace SETUP -> ACTIVE when complete.",
      input: z.object({
        workspaceId: z.string(),
        itemText: z.string(),
      }),
      output: z.object({
        itemText: z.string(),
        status: z.string(),
        workspaceStatus: z.string(),
      }),
      requiredRole: "OWNER" as const,
      mutates: true,
      handler: async (ctx: any, input: any) => {
        return await db.transaction(async (tx) => {
          // 1. Mark checklist item completed
          await tx
            .update(setupChecklist)
            .set({ status: "DONE" })
            .where(
              and(
                eq(setupChecklist.workspaceId, input.workspaceId),
                eq(setupChecklist.item, input.itemText)
              )
            );

          // 2. Check if all items in checklist are complete
          const allItems = await tx
            .select()
            .from(setupChecklist)
            .where(eq(setupChecklist.workspaceId, input.workspaceId));

          const allDone = allItems.every((item) => item.status === "DONE");
          let wsStatus = "SETUP";

          if (allDone && allItems.length > 0) {
            // Transition workspace to ACTIVE
            await tx
              .update(workspaces)
              .set({ status: "ACTIVE" })
              .where(eq(workspaces.id, input.workspaceId));
            wsStatus = "ACTIVE";
          }

          return {
            itemText: input.itemText,
            status: "DONE",
            workspaceStatus: wsStatus,
          };
        });
      },
    }
  ];

  for (const tool of tools) {
    try {
      registerTool(tool);
    } catch (err) {
      // ignore if already registered
    }
  }
}

// Call on load
registerOnboardingTools();
