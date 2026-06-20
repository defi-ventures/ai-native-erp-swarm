import { Decimal } from "decimal.js";
import { eq, and, lte, gte } from "drizzle-orm";
import {
  journalEntries,
  journalLines,
  accountingPeriods,
  docSequences,
  auditLogs,
} from "../../db/schema/core";

export interface JournalLineInput {
  accountId: string;
  debit?: string | number | Decimal;
  credit?: string | number | Decimal;
  partyType?: "CUSTOMER" | "VENDOR" | null;
  partyId?: string | null;
  itemId?: string | null;
  memo?: string | null;
}

export interface PostJournalEntryInput {
  workspaceId: string;
  date: Date;
  memo: string;
  sourceModule: "core" | "finance" | "sales" | "purchase" | "inventory" | "hr";
  sourceDocType?: string | null;
  sourceDocId?: string | null;
  createdByType: "HUMAN" | "AGENT";
  createdBy?: string | null; // links to users.id or agent_runs.id
  agentRunId?: string | null; // links to agent_runs.id
  lines: JournalLineInput[];
}

/**
 * Posts a balanced journal entry in a transaction.
 * Enforces all ledger invariants.
 */
export async function postJournalEntry(
  tx: any,
  input: PostJournalEntryInput
): Promise<any> {
  const {
    workspaceId,
    date,
    memo,
    sourceModule,
    sourceDocType,
    sourceDocId,
    createdByType,
    createdBy,
    agentRunId,
    lines,
  } = input;

  // Invariant 3: Must have at least 2 lines
  if (!lines || lines.length < 2) {
    throw new Error("Ledger Error: A journal entry must have at least 2 lines.");
  }

  // Invariant 4: Must be in an open period
  const openPeriod = await tx
    .select()
    .from(accountingPeriods)
    .where(
      and(
        eq(accountingPeriods.workspaceId, workspaceId),
        eq(accountingPeriods.status, "OPEN"),
        lte(accountingPeriods.startDate, date),
        gte(accountingPeriods.endDate, date)
      )
    )
    .limit(1);

  if (openPeriod.length === 0) {
    throw new Error(
      `Ledger Error: Date ${date.toISOString()} is not within any OPEN accounting period for workspace ${workspaceId}.`
    );
  }

  let totalDebit = new Decimal(0);
  let totalCredit = new Decimal(0);
  const processedLines = [];

  for (const line of lines) {
    const debit = new Decimal(line.debit || 0);
    const credit = new Decimal(line.credit || 0);

    // Invariant 2: Each line must be debit-XOR-credit (non-zero/positive, one of them is zero)
    if (debit.isZero() && credit.isZero()) {
      throw new Error("Ledger Error: A line must have either a debit or a credit.");
    }
    if (!debit.isZero() && !credit.isZero()) {
      throw new Error("Ledger Error: A single line cannot have both a debit and a credit.");
    }
    if (debit.isNegative() || credit.isNegative()) {
      throw new Error("Ledger Error: Debits and credits must be positive numbers.");
    }

    totalDebit = totalDebit.plus(debit);
    totalCredit = totalCredit.plus(credit);

    processedLines.push({
      accountId: line.accountId,
      debit: debit.toFixed(4),
      credit: credit.toFixed(4),
      partyType: line.partyType || null,
      partyId: line.partyId || null,
      itemId: line.itemId || null,
      memo: line.memo || null,
    });
  }

  // Invariant 1: sum(debit) == sum(credit) to 4 decimal places
  if (!totalDebit.equals(totalCredit)) {
    throw new Error(
      `Ledger Error: Unbalanced journal entry. Debits (${totalDebit.toFixed(
        4
      )}) must equal Credits (${totalCredit.toFixed(4)}).`
    );
  }

  // Generate sequence number inside transaction
  let docSeq = await tx
    .select()
    .from(docSequences)
    .where(
      and(
        eq(docSequences.workspaceId, workspaceId),
        eq(docSequences.docType, "JOURNAL")
      )
    )
    .limit(1);

  let seq;
  if (docSeq.length === 0) {
    // Create new doc sequence
    const [newSeq] = await tx
      .insert(docSequences)
      .values({
        workspaceId,
        docType: "JOURNAL",
        prefix: "JE-",
        nextNumber: 2,
        padding: 6,
      })
      .returning();
    seq = {
      prefix: "JE-",
      nextNumber: 1,
      padding: 6,
    };
  } else {
    seq = docSeq[0];
    await tx
      .update(docSequences)
      .set({ nextNumber: seq.nextNumber + 1 })
      .where(eq(docSequences.id, seq.id));
  }

  const entryNo = `${seq.prefix}${String(seq.nextNumber).padStart(
    seq.padding,
    "0"
  )}`;

  // Insert journal entry
  const [entry] = await tx
    .insert(journalEntries)
    .values({
      workspaceId,
      entryNo,
      date,
      memo,
      sourceModule,
      sourceDocType,
      sourceDocId,
      status: "POSTED",
      createdByType,
      createdBy,
      agentRunId,
      postedAt: new Date(),
      postedBy: createdByType === "HUMAN" ? createdBy : null,
    })
    .returning();

  // Insert journal lines
  for (const line of processedLines) {
    await tx.insert(journalLines).values({
      journalEntryId: entry.id,
      workspaceId,
      accountId: line.accountId,
      debit: line.debit,
      credit: line.credit,
      partyType: line.partyType,
      partyId: line.partyId,
      itemId: line.itemId,
      memo: line.memo,
    });
  }

  // Create audit log
  await tx.insert(auditLogs).values({
    workspaceId,
    action: "POST_JOURNAL_ENTRY",
    entityType: "journal_entries",
    entityId: entry.id,
    actorType: createdByType,
    actorId: createdBy || null,
    agentRunId: agentRunId || null,
    payload: { entryNo, total: totalDebit.toFixed(4) },
  });

  return entry;
}
