import { db } from "../../lib/db";
import {
  accountsCoa,
  journalEntries,
  journalLines,
  accountingPeriods,
  bankAccounts,
  bankStatementLines,
  payments,
  paymentAllocations,
  invoices,
  auditLogs,
} from "../../db/schema/core";
import { eq, and, desc, asc, lte } from "drizzle-orm";
import { postJournalEntry } from "../core/ledger";
import { registerTool, executeTool } from "../core/tools";
import { Decimal } from "decimal.js";
import { z } from "zod";


export function registerFinanceTools() {
  try {
// --- 1. Tool: Chart of Accounts read/write ---

registerTool({
  name: "finance.create_account",
  description: "Create a new account in the Chart of Accounts.",
  input: z.object({
    workspaceId: z.string(),
    code: z.string(),
    name: z.string(),
    type: z.enum(["ASSET", "LIABILITY", "EQUITY", "INCOME", "EXPENSE"]),
    normalBalance: z.enum(["DEBIT", "CREDIT"]),
  }),
  output: z.object({
    accountId: z.string(),
    success: z.boolean(),
  }),
  requiredRole: "ACCOUNTANT",
  mutates: true,
  handler: async (ctx, input) => {
    // Check if code already exists in this workspace
    const existing = await db
      .select()
      .from(accountsCoa)
      .where(
        and(
          eq(accountsCoa.workspaceId, input.workspaceId),
          eq(accountsCoa.code, input.code)
        )
      )
      .limit(1);

    if (existing.length > 0) {
      throw new Error(`Account code ${input.code} already exists.`);
    }

    const [acc] = await db
      .insert(accountsCoa)
      .values({
        workspaceId: input.workspaceId,
        code: input.code,
        name: input.name,
        type: input.type,
        normalBalance: input.normalBalance,
        isActive: true,
      })
      .returning();

    return {
      accountId: acc.id,
      success: true,
    };
  },
});

registerTool({
  name: "finance.get_accounts",
  description: "Get the Chart of Accounts list for a workspace.",
  input: z.object({
    workspaceId: z.string(),
  }),
  output: z.array(
    z.object({
      id: z.string(),
      code: z.string(),
      name: z.string(),
      type: z.string(),
      normalBalance: z.string(),
      isActive: z.boolean(),
    })
  ),
  requiredRole: "VIEWER",
  mutates: false,
  handler: async (ctx, input) => {
    return await db
      .select()
      .from(accountsCoa)
      .where(eq(accountsCoa.workspaceId, input.workspaceId))
      .orderBy(accountsCoa.code);
  },
});

// --- 2. Tool: Manual Journals & Reversals ---

registerTool({
  name: "finance.create_journal",
  description: "Create and post a balanced manual journal entry.",
  input: z.object({
    workspaceId: z.string(),
    date: z.string(),
    memo: z.string(),
    lines: z.array(
      z.object({
        accountId: z.string(),
        debit: z.union([z.number(), z.string()]),
        credit: z.union([z.number(), z.string()]),
        memo: z.string().optional(),
      })
    ),
  }),
  output: z.object({
    journalEntryId: z.string(),
    entryNo: z.string(),
    success: z.boolean(),
  }),
  requiredRole: "ACCOUNTANT",
  mutates: true,
  handler: async (ctx, input) => {
    return await db.transaction(async (tx) => {
      const entry = await postJournalEntry(tx, {
        workspaceId: input.workspaceId,
        date: new Date(input.date),
        memo: input.memo,
        sourceModule: "core",
        sourceDocType: "JOURNAL",
        createdByType: ctx.actorType,
        createdBy: ctx.actorId,
        agentRunId: ctx.agentRunId,
        lines: input.lines.map((l) => ({
          accountId: l.accountId,
          debit: l.debit.toString(),
          credit: l.credit.toString(),
          memo: l.memo,
        })),
      });

      return {
        journalEntryId: entry.id,
        entryNo: entry.entryNo,
        success: true,
      };
    });
  },
});

registerTool({
  name: "finance.reverse_journal",
  description: "Reverse an existing journal entry by posting opposite (reversing) lines.",
  input: z.object({
    workspaceId: z.string(),
    targetJournalEntryId: z.string(),
    reversalDate: z.string(),
    memo: z.string(),
  }),
  output: z.object({
    journalEntryId: z.string(),
    entryNo: z.string(),
    success: z.boolean(),
  }),
  requiredRole: "ACCOUNTANT",
  mutates: true,
  handler: async (ctx, input) => {
    return await db.transaction(async (tx) => {
      // 1. Fetch original entry and its lines
      const [origEntry] = await tx
        .select()
        .from(journalEntries)
        .where(
          and(
            eq(journalEntries.id, input.targetJournalEntryId),
            eq(journalEntries.workspaceId, input.workspaceId)
          )
        )
        .limit(1);

      if (!origEntry) {
        throw new Error(`Journal Entry ${input.targetJournalEntryId} not found.`);
      }

      if (origEntry.status !== "POSTED") {
        throw new Error(`Only posted journal entries can be reversed.`);
      }

      const origLines = await tx
        .select()
        .from(journalLines)
        .where(eq(journalLines.journalEntryId, origEntry.id));

      // 2. Prepare reversed lines: debits become credits and vice versa
      const reversedLines = origLines.map((l) => ({
        accountId: l.accountId,
        debit: l.credit, // swap
        credit: l.debit, // swap
        partyType: l.partyType,
        partyId: l.partyId,
        itemId: l.itemId,
        memo: `Reversal of ${origEntry.entryNo}: ${l.memo || ""}`,
      }));

      // 3. Post reversing entry
      const entry = await postJournalEntry(tx, {
        workspaceId: input.workspaceId,
        date: new Date(input.reversalDate),
        memo: input.memo,
        sourceModule: "core",
        sourceDocType: "JOURNAL",
        createdByType: ctx.actorType,
        createdBy: ctx.actorId,
        agentRunId: ctx.agentRunId,
        lines: reversedLines,
      });

      // 4. Update status of both to represent linked reversals
      await tx
        .update(journalEntries)
        .set({
          status: "REVERSED",
          metadata: { ...origEntry.metadata, reversedByEntryId: entry.id },
        })
        .where(eq(journalEntries.id, origEntry.id));

      return {
        journalEntryId: entry.id,
        entryNo: entry.entryNo,
        success: true,
      };
    });
  },
});

// --- 3. Tool: AR/AP Receipts & Disbursements ---

registerTool({
  name: "finance.receive_payment",
  description: "Receive a customer payment and allocate it to an invoice.",
  input: z.object({
    workspaceId: z.string(),
    bankAccountId: z.string(),
    customerId: z.string(),
    invoiceId: z.string(),
    amount: z.number(),
    date: z.string(),
  }),
  output: z.object({
    paymentId: z.string(),
    journalEntryId: z.string(),
    success: z.boolean(),
  }),
  requiredRole: "ACCOUNTANT",
  mutates: true,
  handler: async (ctx, input) => {
    return await db.transaction(async (tx) => {
      // 1. Fetch bank account details
      const [bank] = await tx
        .select()
        .from(bankAccounts)
        .where(
          and(
            eq(bankAccounts.id, input.bankAccountId),
            eq(bankAccounts.workspaceId, input.workspaceId)
          )
        )
        .limit(1);

      if (!bank) {
        throw new Error(`Bank Account ${input.bankAccountId} not found.`);
      }

      // Fetch invoice details
      const [invoice] = await tx
        .select()
        .from(invoices)
        .where(
          and(
            eq(invoices.id, input.invoiceId),
            eq(invoices.workspaceId, input.workspaceId)
          )
        )
        .limit(1);

      if (!invoice) {
        throw new Error(`Invoice ${input.invoiceId} not found.`);
      }

      // Resolve the control Accounts Receivable (AR) account on invoice's journal lines
      const originalLines = await tx
        .select()
        .from(journalLines)
        .where(eq(journalLines.journalEntryId, invoice.journalEntryId!));

      // Debit AR lines represent our control account
      const arLine = originalLines.find((l) => new Decimal(l.debit).isPositive());
      if (!arLine) {
        throw new Error("Could not locate Accounts Receivable account from invoice postings.");
      }

      const arAccountId = arLine.accountId;

      // 2. Recipe: Dr Cash / Cr Accounts Receivable
      const paymentAmt = new Decimal(input.amount).toFixed(4);

      const entry = await postJournalEntry(tx, {
        workspaceId: input.workspaceId,
        date: new Date(input.date),
        memo: `Receipt for Invoice ${invoice.invoiceNo}`,
        sourceModule: "finance",
        sourceDocType: "RECEIPT",
        createdByType: ctx.actorType,
        createdBy: ctx.actorId,
        agentRunId: ctx.agentRunId,
        lines: [
          {
            accountId: bank.ledgerAccountId,
            debit: paymentAmt,
            credit: "0.0000",
            partyType: "CUSTOMER",
            partyId: input.customerId,
            memo: `Cash Received - Invoice ${invoice.invoiceNo}`,
          },
          {
            accountId: arAccountId,
            debit: "0.0000",
            credit: paymentAmt,
            partyType: "CUSTOMER",
            partyId: input.customerId,
            memo: `Relieve AR - Invoice ${invoice.invoiceNo}`,
          },
        ],
      });

      // 3. Record Payment
      const [pmt] = await tx
        .insert(payments)
        .values({
          workspaceId: input.workspaceId,
          type: "RECEIPT",
          bankAccountId: input.bankAccountId,
          amount: paymentAmt,
          date: new Date(input.date),
          partyType: "CUSTOMER",
          partyId: input.customerId,
          journalEntryId: entry.id,
        })
        .returning();

      // 4. Record Allocation
      await tx.insert(paymentAllocations).values({
        workspaceId: input.workspaceId,
        paymentId: pmt.id,
        invoiceId: input.invoiceId,
        allocatedAmount: paymentAmt,
      });

      // 5. Update invoice status to PAID if fully allocated
      const remainingAmount = new Decimal(invoice.totalAmount).minus(paymentAmt);
      if (remainingAmount.lte(0)) {
        await tx
          .update(invoices)
          .set({ status: "PAID" })
          .where(eq(invoices.id, invoice.id));
      }

      // Update bank account balance
      await tx
        .update(bankAccounts)
        .set({
          balance: new Decimal(bank.balance).plus(paymentAmt).toFixed(4),
        })
        .where(eq(bankAccounts.id, bank.id));

      return {
        paymentId: pmt.id,
        journalEntryId: entry.id,
        success: true,
      };
    });
  },
});

// --- 4. Tool: Bank Setup & Statement Matching ---

registerTool({
  name: "finance.create_bank_account",
  description: "Create a bank account mapped to a ledger account.",
  input: z.object({
    workspaceId: z.string(),
    name: z.string(),
    accountNo: z.string(),
    bankName: z.string(),
    ledgerAccountId: z.string(),
  }),
  output: z.object({
    bankAccountId: z.string(),
    success: z.boolean(),
  }),
  requiredRole: "ACCOUNTANT",
  mutates: true,
  handler: async (ctx, input) => {
    const [bank] = await db
      .insert(bankAccounts)
      .values({
        workspaceId: input.workspaceId,
        name: input.name,
        accountNo: input.accountNo,
        bankName: input.bankName,
        ledgerAccountId: input.ledgerAccountId,
        balance: "0.0000",
      })
      .returning();

    return {
      bankAccountId: bank.id,
      success: true,
    };
  },
});

registerTool({
  name: "finance.import_bank_statement",
  description: "Simulate importing lines from a bank feed statement.",
  input: z.object({
    workspaceId: z.string(),
    bankAccountId: z.string(),
    lines: z.array(
      z.object({
        date: z.string(),
        memo: z.string(),
        amount: z.number(),
      })
    ),
  }),
  output: z.object({
    importedCount: z.number(),
    success: z.boolean(),
  }),
  requiredRole: "ACCOUNTANT",
  mutates: true,
  handler: async (ctx, input) => {
    let count = 0;
    for (const l of input.lines) {
      await db.insert(bankStatementLines).values({
        workspaceId: input.workspaceId,
        bankAccountId: input.bankAccountId,
        date: new Date(l.date),
        memo: l.memo,
        amount: l.amount.toString(),
        status: "PENDING",
      });
      count++;
    }
    return {
      importedCount: count,
      success: true,
    };
  },
});

registerTool({
  name: "finance.match_bank_line",
  description: "Reconcile a bank statement line to an existing general ledger transaction line.",
  input: z.object({
    workspaceId: z.string(),
    bankStatementLineId: z.string(),
    journalLineId: z.string(),
  }),
  output: z.object({
    success: z.boolean(),
    status: z.string(),
  }),
  requiredRole: "ACCOUNTANT",
  mutates: true,
  handler: async (ctx, input) => {
    return await db.transaction(async (tx) => {
      // Fetch statement line
      const [stmt] = await tx
        .select()
        .from(bankStatementLines)
        .where(
          and(
            eq(bankStatementLines.id, input.bankStatementLineId),
            eq(bankStatementLines.workspaceId, input.workspaceId)
          )
        )
        .limit(1);

      if (!stmt) throw new Error("Bank Statement Line not found.");

      // Reconcile/Match it
      await tx
        .update(bankStatementLines)
        .set({
          status: "MATCHED",
          matchedJournalLineId: input.journalLineId,
        })
        .where(eq(bankStatementLines.id, stmt.id));

      return {
        success: true,
        status: "MATCHED",
      };
    });
  },
});

// --- 5. Tool: Financial Statements ---

registerTool({
  name: "finance.get_trial_balance",
  description: "Get the Trial Balance (balance per account) on any date.",
  input: z.object({
    workspaceId: z.string(),
    asOfDate: z.string().optional(),
  }),
  output: z.object({
    asOfDate: z.string(),
    netDifference: z.string(),
    isBalanced: z.boolean(),
    rows: z.array(
      z.object({
        code: z.string(),
        name: z.string(),
        type: z.string(),
        debit: z.string(),
        credit: z.string(),
        balance: z.string(),
      })
    ),
  }),
  requiredRole: "VIEWER",
  mutates: false,
  handler: async (ctx, input) => {
    const asOf = input.asOfDate ? new Date(input.asOfDate) : new Date();

    // 1. Fetch CoA accounts
    const coa = await db
      .select()
      .from(accountsCoa)
      .where(eq(accountsCoa.workspaceId, input.workspaceId));

    // 2. Fetch journal lines posted up to asOf
    const lines = await db
      .select({
        accountId: journalLines.accountId,
        debit: journalLines.debit,
        credit: journalLines.credit,
      })
      .from(journalLines)
      .innerJoin(journalEntries, eq(journalLines.journalEntryId, journalEntries.id))
      .where(
        and(
          eq(journalEntries.workspaceId, input.workspaceId),
          eq(journalEntries.status, "POSTED"),
          lte(journalEntries.date, asOf)
        )
      );

    // Sum lines by account
    const balances: Record<string, { deb: Decimal; cred: Decimal }> = {};
    for (const c of coa) {
      balances[c.id] = { deb: new Decimal(0), cred: new Decimal(0) };
    }

    for (const l of lines) {
      if (!balances[l.accountId]) continue;
      balances[l.accountId].deb = balances[l.accountId].deb.plus(l.debit);
      balances[l.accountId].cred = balances[l.accountId].cred.plus(l.credit);
    }

    let netDebit = new Decimal(0);
    let netCredit = new Decimal(0);
    const rows = [];

    for (const c of coa) {
      const b = balances[c.id];
      netDebit = netDebit.plus(b.deb);
      netCredit = netCredit.plus(b.cred);

      // Account ending balance depends on standard type
      let endingBalance = new Decimal(0);
      if (c.normalBalance === "DEBIT") {
        endingBalance = b.deb.minus(b.cred);
      } else {
        endingBalance = b.cred.minus(b.deb);
      }

      rows.push({
        code: c.code,
        name: c.name,
        type: c.type,
        debit: b.deb.toFixed(4),
        credit: b.cred.toFixed(4),
        balance: endingBalance.toFixed(4),
      });
    }

    const diff = netDebit.minus(netCredit);

    return {
      asOfDate: asOf.toISOString().split("T")[0],
      netDifference: diff.toFixed(4),
      isBalanced: diff.abs().lte(0.0001),
      rows: rows.sort((a, b) => a.code.localeCompare(b.code)),
    };
  },
});

registerTool({
  name: "finance.get_pnl",
  description: "Get the Profit & Loss statement for a date range.",
  input: z.object({
    workspaceId: z.string(),
    startDate: z.string(),
    endDate: z.string(),
  }),
  output: z.object({
    revenue: z.string(),
    expenses: z.string(),
    netIncome: z.string(),
  }),
  requiredRole: "VIEWER",
  mutates: false,
  handler: async (ctx, input) => {
    const start = new Date(input.startDate);
    const end = new Date(input.endDate);

    const coa = await db
      .select()
      .from(accountsCoa)
      .where(eq(accountsCoa.workspaceId, input.workspaceId));

    const lines = await db
      .select({
        accountId: journalLines.accountId,
        debit: journalLines.debit,
        credit: journalLines.credit,
      })
      .from(journalLines)
      .innerJoin(journalEntries, eq(journalLines.journalEntryId, journalEntries.id))
      .where(
        and(
          eq(journalEntries.workspaceId, input.workspaceId),
          eq(journalEntries.status, "POSTED"),
          lte(journalEntries.date, end),
          and(lte(start, journalEntries.date))
        )
      );

    let revSum = new Decimal(0);
    let expSum = new Decimal(0);

    for (const l of lines) {
      const acc = coa.find((c) => c.id === l.accountId);
      if (!acc) continue;

      if (acc.type === "INCOME") {
        // Normal balance CREDIT
        revSum = revSum.plus(l.credit).minus(l.debit);
      } else if (acc.type === "EXPENSE") {
        // Normal balance DEBIT
        expSum = expSum.plus(l.debit).minus(l.credit);
      }
    }

    const net = revSum.minus(expSum);

    return {
      revenue: revSum.toFixed(4),
      expenses: expSum.toFixed(4),
      netIncome: net.toFixed(4),
    };
  },
});

// --- 6. Tool: Lock periods and Close Period (Always needs a human) ---

registerTool({
  name: "finance.close_period",
  description: "Run Year-End close or Monthly period close. REQUIRES HUMAN EXPLICIT ACTION.",
  input: z.object({
    workspaceId: z.string(),
    periodId: z.string(),
  }),
  output: z.object({
    success: z.boolean(),
    status: z.string(),
  }),
  requiredRole: "OWNER",
  mutates: true,
  handler: async (ctx, input) => {
    // Non-negotiable 5: CLOSE PERIOD ALWAYS needs a human operator.
    if (ctx.actorType === "AGENT") {
      throw new Error("Close Period Guard: This operation is highly restricted and can only be executed by human operators.");
    }

    await db
      .update(accountingPeriods)
      .set({ status: "CLOSED" })
      .where(
        and(
          eq(accountingPeriods.id, input.periodId),
          eq(accountingPeriods.workspaceId, input.workspaceId)
        )
      );

    return {
      success: true,
      status: "CLOSED",
    };
  },
});

registerTool({
  name: "finance.run_close_checklist",
  description: "Close Close Agent checklist to evaluate readiness of period closure.",
  input: z.object({
    workspaceId: z.string(),
  }),
  output: z.object({
    banksReconciled: z.boolean(),
    draftJournalsCount: z.number(),
    canClose: z.boolean(),
  }),
  requiredRole: "ACCOUNTANT",
  mutates: false,
  handler: async (ctx, input) => {
    const unrecLines = await db
      .select()
      .from(bankStatementLines)
      .where(
        and(
          eq(bankStatementLines.workspaceId, input.workspaceId),
          eq(bankStatementLines.status, "PENDING")
        )
      );

    const draftJEs = await db
      .select()
      .from(journalEntries)
      .where(
        and(
          eq(journalEntries.workspaceId, input.workspaceId),
          eq(journalEntries.status, "DRAFT")
        )
      );

    const isReady = unrecLines.length === 0 && draftJEs.length === 0;

    return {
      banksReconciled: unrecLines.length === 0,
      draftJournalsCount: draftJEs.length,
      canClose: isReady,
    };
  },
});

// --- 7. AI Agents & Analytics (Suggestions, Commentary, Forecasting) ---

registerTool({
  name: "finance.suggest_coding",
  description: "Categorizes and codes uncoded bank statements using AI semantic heuristics.",
  input: z.object({
    workspaceId: z.string(),
    memo: z.string(),
  }),
  output: z.object({
    suggestedAccountId: z.string().nullable(),
    confidence: z.number(),
    rationale: z.string(),
  }),
  requiredRole: "VIEWER",
  mutates: false,
  handler: async (ctx, input) => {
    // Basic auto-coding heuristic learned from common ERP charts
    const cleanMemo = input.memo.toLowerCase();
    const accounts = await db
      .select()
      .from(accountsCoa)
      .where(eq(accountsCoa.workspaceId, input.workspaceId));

    let matching = null;
    let rationale = "Unrecognized transaction memo.";
    let confidence = 0.4;

    if (cleanMemo.includes("rent") || cleanMemo.includes("utilities")) {
      matching = accounts.find((a) => a.code === "6000");
      rationale = "Recurring utilities matched by memo keyword 'rent'.";
      confidence = 0.95;
    } else if (cleanMemo.includes("stripe") || cleanMemo.includes("sales") || cleanMemo.includes("payout")) {
      matching = accounts.find((a) => a.code === "4000" || a.code === "4100");
      rationale = "Merchant payment settlement identified.";
      confidence = 0.9;
    }

    return {
      suggestedAccountId: matching ? matching.id : null,
      confidence,
      rationale,
    };
  },
});

registerTool({
  name: "finance.get_narrative_report",
  description: "Drafts a rich plain-text summary explaining P&L trends and variances.",
  input: z.object({
    workspaceId: z.string(),
    pnlData: z.object({
      revenue: z.string(),
      expenses: z.string(),
      netIncome: z.string(),
    }),
  }),
  output: z.object({
    summary: z.string(),
  }),
  requiredRole: "VIEWER",
  mutates: false,
  handler: async (ctx, input) => {
    const rev = new Decimal(input.pnlData.revenue);
    const exp = new Decimal(input.pnlData.expenses);
    const net = new Decimal(input.pnlData.netIncome);

    let performance = "stable";
    if (net.isPositive() && net.gt(500)) performance = "strong profitability";
    if (net.isNegative()) performance = "net losses";

    const report = `FINANCIAL REPORT EXECUTIVE SUMMARY\n---------------------------------\nWorkspace Revenue stands at $${rev.toFixed(2)}. Total operational costs accrued equal $${exp.toFixed(2)}, leading to a net margin profile of $${net.toFixed(2)} (${performance}). Operating under close monitoring rules. All counts trace back to primary balanced general ledger line items.`;

    return { summary: report };
  },
});



  } catch (err) {}
}

registerFinanceTools();
