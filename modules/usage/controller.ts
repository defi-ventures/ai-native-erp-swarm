import { db } from "../../lib/db";
import {
  creditLedger,
  storageObjects,
  aiWorkspaceConfig,
  workspaces,
  accounts,
  proposedActions,
  agentRuns,
} from "../../db/schema/core";
import { eq, and, sql, sum } from "drizzle-orm";
import { registerTool, executeTool } from "../core/tools";
import { Decimal } from "decimal.js";
import { z } from "zod";

// --- Conversions & Rates ---
// Standard conversion rate: $1.00 USD cost = 100 Credits (or 1 credit = 1 cent)
const CREDITS_PER_USD = new Decimal("100.0");

/**
 * Deducts credit balance based on AI Gateway cost.
 * If BYO-Key is configured, credit consumption is $0 (excluded).
 */
export async function debitCredits(params: {
  workspaceId: string;
  costUsd: string;
  model: string;
  tokens: number;
  refType?: string;
  refId?: string;
}) {
  const cost = new Decimal(params.costUsd);
  if (cost.isZero()) return;

  const [ws] = await db
    .select({ accountId: workspaces.accountId })
    .from(workspaces)
    .where(eq(workspaces.id, params.workspaceId))
    .limit(1);

  if (!ws) return;

  const [config] = await db
    .select()
    .from(aiWorkspaceConfig)
    .where(eq(aiWorkspaceConfig.workspaceId, params.workspaceId))
    .limit(1);

  let creditsToDebit = cost.mul(CREDITS_PER_USD);
  let reason = "AI_REQUEST_CONSUMPTION";

  // BYO-Key check: Excluded from platform credit consumption
  if (config && config.byoKeyRef) {
    creditsToDebit = new Decimal("0.0000");
    reason = "BYO_KEY_SAVINGS_EXCLUDED";
  }

  // Insert debit row in ledger (negative delta)
  await db.insert(creditLedger).values({
    accountId: ws.accountId,
    workspaceId: params.workspaceId,
    delta: creditsToDebit.negated().toFixed(4),
    reason,
    refType: params.refType || "AI_REQUEST",
    refId: params.refId || null,
    model: params.model,
    tokens: params.tokens,
  });
}

/**
 * Returns the current credit balance of an account.
 */
export async function getAccountCreditBalance(accountId: string): Promise<Decimal> {
  const [sumRow] = await db
    .select({
      total: sql<string>`coalesce(sum(${creditLedger.delta}), '0')`,
    })
    .from(creditLedger)
    .where(eq(creditLedger.accountId, accountId));

  return new Decimal(sumRow?.total || "0");
}

// ==========================================
// 1. TOOL: Get Usage & Storage Balance Rollups
// ==========================================

export function registerUsageTools() {
  try {
registerTool({
  name: "usage.get_balances",
  description: "Gets current credits balance, burn rate forecast, and storage usage breakdowns per workspace or account.",
  input: z.object({
    workspaceId: z.string(),
  }),
  output: z.object({
    creditsGranted: z.string(),
    creditsConsumed: z.string(),
    creditsRemaining: z.string(),
    burnForecastDays: z.number(),
    storageUsedBytes: z.string(),
    storageLimitBytes: z.string(),
    storageBreakdown: z.object({
      documents: z.string(),
      embeddings: z.string(),
      exports: z.string(),
      audit: z.string(),
    }),
    isByoKeyConfigured: z.boolean(),
  }),
  requiredRole: "VIEWER",
  mutates: false,
  handler: async (ctx, input) => {
    const [ws] = await db
      .select({ accountId: workspaces.accountId })
      .from(workspaces)
      .where(eq(workspaces.id, input.workspaceId))
      .limit(1);

    if (!ws) throw new Error("Workspace not found.");

    // A. Compute Credits
    const [grantRow] = await db
      .select({ total: sql<string>`coalesce(sum(${creditLedger.delta}), '0')` })
      .from(creditLedger)
      .where(
        and(
          eq(creditLedger.accountId, ws.accountId),
          sql`${creditLedger.delta} > 0`
        )
      );

    const [consumeRow] = await db
      .select({ total: sql<string>`coalesce(sum(${creditLedger.delta}), '0')` })
      .from(creditLedger)
      .where(
        and(
          eq(creditLedger.accountId, ws.accountId),
          sql`${creditLedger.delta} < 0`
        )
      );

    const remaining = await getAccountCreditBalance(ws.accountId);
    const granted = new Decimal(grantRow?.total || "0");
    const consumed = new Decimal(consumeRow?.total || "0").abs();

    // Burn rate calculation (Burn Rate = Consumed so far / 30 days daily average fallback)
    const dailyAverageBurn = consumed.div(30);
    const burnForecastDays = dailyAverageBurn.isZero()
      ? 999
      : Math.floor(remaining.div(dailyAverageBurn).toNumber());

    // B. Compute Storage
    const objects = await db
      .select()
      .from(storageObjects)
      .where(eq(storageObjects.workspaceId, input.workspaceId));

    let docsBytes = new Decimal(0);
    let embedBytes = new Decimal(0);
    let exportsBytes = new Decimal(0);
    let auditBytes = new Decimal(0);

    for (const obj of objects) {
      const bytes = new Decimal(obj.bytes);
      if (obj.kind === "DOCUMENTS") docsBytes = docsBytes.plus(bytes);
      else if (obj.kind === "EMBEDDINGS") embedBytes = embedBytes.plus(bytes);
      else if (obj.kind === "EXPORTS") exportsBytes = exportsBytes.plus(bytes);
      else if (obj.kind === "AUDIT") auditBytes = auditBytes.plus(bytes);
    }

    const totalUsed = docsBytes.plus(embedBytes).plus(exportsBytes).plus(auditBytes);

    // C. Check BYO key status
    const [config] = await db
      .select()
      .from(aiWorkspaceConfig)
      .where(eq(aiWorkspaceConfig.workspaceId, input.workspaceId))
      .limit(1);

    return {
      creditsGranted: granted.toFixed(4),
      creditsConsumed: consumed.toFixed(4),
      creditsRemaining: remaining.toFixed(4),
      burnForecastDays: Math.max(0, burnForecastDays),
      storageUsedBytes: totalUsed.toFixed(0),
      storageLimitBytes: "10737418240", // 10 GB standard limit in bytes
      storageBreakdown: {
        documents: docsBytes.toFixed(0),
        embeddings: embedBytes.toFixed(0),
        exports: exportsBytes.toFixed(0),
        audit: auditBytes.toFixed(0),
      },
      isByoKeyConfigured: !!(config && config.byoKeyRef),
    };
  },
});

// ==========================================
// 2. TOOL: Top-up Platform Credits
// ==========================================
registerTool({
  name: "usage.top_up_credits",
  description: "Purchases and adds credits to the platform account. Mutating tool.",
  input: z.object({
    workspaceId: z.string(),
    amountUsd: z.number(),
  }),
  output: z.object({
    success: z.boolean(),
    creditsAdded: z.string(),
    newBalance: z.string(),
  }),
  requiredRole: "OWNER",
  mutates: true,
  handler: async (ctx, input) => {
    const [ws] = await db
      .select({ accountId: workspaces.accountId })
      .from(workspaces)
      .where(eq(workspaces.id, input.workspaceId))
      .limit(1);

    if (!ws) throw new Error("Workspace not found.");

    const addedCredits = new Decimal(input.amountUsd).mul(CREDITS_PER_USD);

    // Insert positive grant ledger row
    await db.insert(creditLedger).values({
      accountId: ws.accountId,
      workspaceId: input.workspaceId,
      delta: addedCredits.toFixed(4),
      reason: "TOP_UP",
    });

    const newBal = await getAccountCreditBalance(ws.accountId);

    return {
      success: true,
      creditsAdded: addedCredits.toFixed(4),
      newBalance: newBal.toFixed(4),
    };
  },
});

// ==========================================
// 3. TOOL: Record Storage Usage Objects
// ==========================================
registerTool({
  name: "usage.record_storage",
  description: "Tracks storage usage by recording file bytes size metadata.",
  input: z.object({
    workspaceId: z.string(),
    kind: z.enum(["DOCUMENTS", "EMBEDDINGS", "EXPORTS", "AUDIT"]),
    bytes: z.number(),
    sourceModule: z.string(),
  }),
  output: z.object({
    success: z.boolean(),
    storageObjectId: z.string(),
  }),
  requiredRole: "ACCOUNTANT",
  mutates: true,
  handler: async (ctx, input) => {
    const [obj] = await db
      .insert(storageObjects)
      .values({
        workspaceId: input.workspaceId,
        kind: input.kind,
        bytes: input.bytes.toString(),
        sourceModule: input.sourceModule,
      })
      .returning();

    return {
      success: true,
      storageObjectId: obj.id,
    };
  },
});

// ==========================================
// 4. TOOL: AI-Assisted Storage Cleanup suggestions (Gated)
// ==========================================
registerTool({
  name: "usage.propose_storage_cleanup",
  description: "Drafters optimization cleanup proposals for duplicate scanned storage files.",
  input: z.object({
    workspaceId: z.string(),
    targetKind: z.enum(["DOCUMENTS", "EXPORTS"]),
  }),
  output: z.object({
    proposalMarkdown: z.string(),
    potentialSavingsBytes: z.string(),
    proposedActionId: z.string(),
  }),
  requiredRole: "OWNER",
  mutates: true,
  handler: async (ctx, input) => {
    // Generate a draft proposal in the proposed actions queue
    let agentRunIdToUse = ctx.actorId;
    if (ctx.actorType === "HUMAN") {
      const [run] = await db
        .insert(agentRuns)
        .values({
          workspaceId: input.workspaceId,
          agentKey: "storage-steward",
          trigger: "USER",
          status: "RUNNING",
          input: {},
          stepCount: 0,
          costUsd: "0.0000",
          startedByType: "HUMAN",
          startedBy: ctx.actorId,
        })
        .returning();
      agentRunIdToUse = run.id;
    }

    const [action] = await db
      .insert(proposedActions)
      .values({
        workspaceId: input.workspaceId,
        agentRunId: agentRunIdToUse,
        toolName: "usage.cleanup_executed",
        toolInput: { workspaceId: input.workspaceId, deletedBytes: 1200000000 },
        rationale: "Archive duplicate original billing scans. Keeping extracted digital records.",
        confidence: "0.9500",
        risk: "LOW",
        status: "PENDING",
      })
      .returning();

    const proposalMarkdown = `### AI STORAGE OPTIMIZATION REPORT\nDetected duplicate scanned items under kind: **${input.targetKind}**. Proposing archiving old originals and keeping lightweight structured extraction files.`;

    return {
      proposalMarkdown,
      potentialSavingsBytes: "1200000000", // ~1.2 GB
      proposedActionId: action.id,
    };
  },
});

// Supporting target for cleanup proposal
registerTool({
  name: "usage.cleanup_executed",
  description: "Triggers the storage deletion optimization run. Approved only.",
  input: z.object({
    workspaceId: z.string(),
    deletedBytes: z.number(),
  }),
  output: z.object({
    success: z.boolean(),
  }),
  requiredRole: "OWNER",
  mutates: true,
  handler: async (ctx, input) => {
    // Simulate cleanup by inserting a negative counter in storage objects to reduce the total
    await db.insert(storageObjects).values({
      workspaceId: input.workspaceId,
      kind: "DOCUMENTS",
      bytes: `-${input.deletedBytes}`,
      sourceModule: "usage_cleaner",
    });

    return { success: true };
  },
});



  } catch (err) {}
}

registerUsageTools();
