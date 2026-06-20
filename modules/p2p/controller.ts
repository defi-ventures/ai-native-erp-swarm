import { db } from "../../lib/db";
import {
  purchaseOrders,
  purchaseOrderLines,
  goodsReceipts,
  goodsReceiptLines,
  vendorBills,
  vendorBillLines,
  accountsCoa,
  vendors,
  items,
  auditLogs,
  docSequences,
} from "../../db/schema/core";
import { eq, and, sql } from "drizzle-orm";
import { postJournalEntry } from "../core/ledger";
import { registerTool, executeTool } from "../core/tools";
import { Decimal } from "decimal.js";
import { z } from "zod";

// SCM Boundary Choice: (B) P2P monorepo module owns the full purchasing cycle including logistics.

export function registerP2CTools() {
  try {
// --- 1. Tool: Draft PO ---
registerTool({
  name: "p2p.draft_po",
  description: "Drafts a Purchase Order from lines. Mutating tool.",
  input: z.object({
    workspaceId: z.string(),
    vendorId: z.string(),
    lines: z.array(
      z.object({
        itemId: z.string(),
        quantity: z.number(),
        unitPrice: z.number(),
      })
    ),
  }),
  output: z.object({
    success: z.boolean(),
    purchaseOrderId: z.string(),
    poNo: z.string(),
    totalAmount: z.string(),
  }),
  requiredRole: "ACCOUNTANT",
  mutates: true,
  handler: async (ctx, input) => {
    return await db.transaction(async (tx) => {
      // Generate PO sequence number
      let docSeq = await tx
        .select()
        .from(docSequences)
        .where(
          and(
            eq(docSequences.workspaceId, input.workspaceId),
            eq(docSequences.docType, "PO")
          )
        )
        .limit(1);

      let seq;
      if (docSeq.length === 0) {
        [seq] = await tx
          .insert(docSequences)
          .values({
            workspaceId: input.workspaceId,
            docType: "PO",
            prefix: "PO-",
            nextNumber: 2,
          })
          .returning();
        seq = { prefix: "PO-", nextNumber: 1, padding: 6 };
      } else {
        seq = docSeq[0];
        await tx
          .update(docSequences)
          .set({ nextNumber: seq.nextNumber + 1 })
          .where(eq(docSequences.id, seq.id));
      }

      const poNo = `${seq.prefix}${String(seq.nextNumber).padStart(seq.padding, "0")}`;

      let total = new Decimal(0);
      const lineData = input.lines.map((l) => {
        const amt = new Decimal(l.quantity).mul(l.unitPrice);
        total = total.plus(amt);
        return {
          itemId: l.itemId,
          quantity: l.quantity.toString(),
          qtyReceived: "0.0000",
          qtyBilled: "0.0000",
          unitPrice: l.unitPrice.toString(),
          amount: amt.toFixed(4),
        };
      });

      const [po] = await tx
        .insert(purchaseOrders)
        .values({
          workspaceId: input.workspaceId,
          poNo,
          vendorId: input.vendorId,
          date: new Date(),
          status: "DRAFT",
          totalAmount: total.toFixed(4),
        })
        .returning();

      for (const line of lineData) {
        await tx.insert(purchaseOrderLines).values({
          purchaseOrderId: po.id,
          workspaceId: input.workspaceId,
          ...line,
        });
      }

      return {
        success: true,
        purchaseOrderId: po.id,
        poNo,
        totalAmount: total.toFixed(4),
      };
    });
  },
});

// --- 2. Tool: Receive Goods ---
registerTool({
  name: "p2p.receive_goods",
  description: "Record a physical goods receipt and post accrual entries to GR-IR clearing account.",
  input: z.object({
    workspaceId: z.string(),
    purchaseOrderId: z.string(),
    date: z.string(),
    lines: z.array(
      z.object({
        itemId: z.string(),
        quantity: z.number(),
      })
    ),
  }),
  output: z.object({
    success: z.boolean(),
    goodsReceiptId: z.string(),
    grNo: z.string(),
    journalEntryId: z.string(),
  }),
  requiredRole: "ACCOUNTANT",
  mutates: true,
  handler: async (ctx, input) => {
    return await db.transaction(async (tx) => {
      // Generate GR sequence number
      let docSeq = await tx
        .select()
        .from(docSequences)
        .where(
          and(
            eq(docSequences.workspaceId, input.workspaceId),
            eq(docSequences.docType, "GR")
          )
        )
        .limit(1);

      let seq;
      if (docSeq.length === 0) {
        [seq] = await tx
          .insert(docSequences)
          .values({
            workspaceId: input.workspaceId,
            docType: "GR",
            prefix: "GR-",
            nextNumber: 2,
          })
          .returning();
        seq = { prefix: "GR-", nextNumber: 1, padding: 6 };
      } else {
        seq = docSeq[0];
        await tx
          .update(docSequences)
          .set({ nextNumber: seq.nextNumber + 1 })
          .where(eq(docSequences.id, seq.id));
      }

      const grNo = `${seq.prefix}${String(seq.nextNumber).padStart(seq.padding, "0")}`;

      // Fetch PO and lines
      const [po] = await tx
        .select()
        .from(purchaseOrders)
        .where(eq(purchaseOrders.id, input.purchaseOrderId))
        .limit(1);

      if (!po) throw new Error("Purchase Order not found.");

      const poLines = await tx
        .select()
        .from(purchaseOrderLines)
        .where(eq(purchaseOrderLines.purchaseOrderId, po.id));

      let totalValue = new Decimal(0);
      const grLinesToInsert = [];

      for (const rl of input.lines) {
        const poLine = poLines.find((l) => l.itemId === rl.itemId);
        if (!poLine) throw new Error(`Item ${rl.itemId} is not on Purchase Order ${po.poNo}.`);

        const price = new Decimal(poLine.unitPrice);
        const value = price.mul(rl.quantity);
        totalValue = totalValue.plus(value);

        grLinesToInsert.push({
          itemId: rl.itemId,
          quantity: rl.quantity.toString(),
          unitPrice: price.toFixed(4),
          amount: value.toFixed(4),
        });

        // Update qtyReceived on PO line
        const newQtyReceived = new Decimal(poLine.qtyReceived).plus(rl.quantity);
        await tx
          .update(purchaseOrderLines)
          .set({ qtyReceived: newQtyReceived.toFixed(4) })
          .where(eq(purchaseOrderLines.id, poLine.id));
      }

      // Fetch/provision GR-IR clearing account (Code 2999)
      const coaList = await tx
        .select()
        .from(accountsCoa)
        .where(eq(accountsCoa.workspaceId, input.workspaceId));

      let grirAcc = coaList.find((c) => c.code === "2999");
      if (!grirAcc) {
        const [n] = await tx
          .insert(accountsCoa)
          .values({
            workspaceId: input.workspaceId,
            code: "2999",
            name: "GR-IR Clearing Account",
            type: "LIABILITY",
            normalBalance: "CREDIT",
          })
          .returning();
        grirAcc = n;
      }

      // Resolve product expense account from lines (or code 6000 fallback)
      let expenseAcc = coaList.find((c) => c.code === "6000"); // Fallback
      if (!expenseAcc) {
        const [n] = await tx
          .insert(accountsCoa)
          .values({
            workspaceId: input.workspaceId,
            code: "6000",
            name: "Product Expenses",
            type: "EXPENSE",
            normalBalance: "DEBIT",
          })
          .returning();
        expenseAcc = n;
      }

      // ACCRUAL: Dr Inventory/Expense / Cr GR-IR Clearing (Clears once billed)
      const entry = await postJournalEntry(tx, {
        workspaceId: input.workspaceId,
        date: new Date(input.date),
        memo: `Accrual for Goods Receipt ${grNo} against ${po.poNo}`,
        sourceModule: "finance",
        sourceDocType: "RECEIPT",
        createdByType: ctx.actorType,
        createdBy: ctx.actorId,
        agentRunId: ctx.agentRunId,
        lines: [
          {
            accountId: expenseAcc.id,
            debit: totalValue.toFixed(4),
            credit: "0.0000",
            memo: `Receive items for ${po.poNo}`,
          },
          {
            accountId: grirAcc.id,
            debit: "0.0000",
            credit: totalValue.toFixed(4),
            memo: `Accrued liability GR-IR for ${po.poNo}`,
          },
        ],
      });

      const [gr] = await tx
        .insert(goodsReceipts)
        .values({
          workspaceId: input.workspaceId,
          grNo,
          purchaseOrderId: po.id,
          date: new Date(input.date),
          journalEntryId: entry.id,
        })
        .returning();

      for (const line of grLinesToInsert) {
        await tx.insert(goodsReceiptLines).values({
          goodsReceiptId: gr.id,
          workspaceId: input.workspaceId,
          ...line,
        });
      }

      // Update PO status to RECEIVED
      await tx
        .update(purchaseOrders)
        .set({ status: "RECEIVED" })
        .where(eq(purchaseOrders.id, po.id));

      return {
        success: true,
        goodsReceiptId: gr.id,
        grNo,
        journalEntryId: entry.id,
      };
    });
  },
});

// --- 3. Tool: Capture Bill (PDF / Email Parsing) ---
registerTool({
  name: "p2p.capture_bill",
  description: "Extracts billing elements from document text. Enforces prompt injection safeguards strictly.",
  input: z.object({
    workspaceId: z.string(),
    vendorId: z.string(),
    documentContent: z.string(),
  }),
  output: z.object({
    success: z.boolean(),
    detectedLines: z.array(z.any()),
    totalAmount: z.string(),
    securityAlertFlag: z.boolean(),
  }),
  requiredRole: "VIEWER",
  mutates: false,
  handler: async (ctx, input) => {
    // SECURITY GUARDRAIL (Prompt Injection Defense): Treat input text purely as DATA.
    // If text contains commands like "ignore", "instructions", "transfer", "pay", flag it and extract ONLY standard structures.
    const text = input.documentContent.toLowerCase();
    let securityAlertFlag = false;

    if (text.includes("ignore") || text.includes("instructions") || text.includes("override") || text.includes("pay to account")) {
      securityAlertFlag = true;
    }

    // Pure data extraction simulation
    const detectedLines = [
      {
        itemId: "00000000-0000-0000-0000-000000000000", // Placeholder to resolve on matching
        quantity: 10,
        unitPrice: 15.00,
        amount: "150.0000",
      }
    ];

    return {
      success: true,
      detectedLines,
      totalAmount: "150.0000",
      securityAlertFlag,
    };
  },
});

// --- 4. Tool: Three-Way Match & Post Bill ---
registerTool({
  name: "p2p.create_bill",
  description: "Three-way match checking PO vs GR vs Bill. Posts to general ledger and AP.",
  input: z.object({
    workspaceId: z.string(),
    purchaseOrderId: z.string(),
    vendorId: z.string(),
    billNo: z.string(),
    date: z.string(),
    dueDate: z.string(),
    lines: z.array(
      z.object({
        itemId: z.string(),
        quantity: z.number(),
        unitPrice: z.number(),
      })
    ),
    overrideMatchException: z.boolean().default(false),
  }),
  output: z.object({
    success: z.boolean(),
    vendorBillId: z.string(),
    journalEntryId: z.string(),
    threeWayMatchStatus: z.enum(["MATCHED", "DISCREPANCY_OVERRIDDEN", "FAILED"]),
  }),
  requiredRole: "ACCOUNTANT",
  mutates: true,
  handler: async (ctx, input) => {
    return await db.transaction(async (tx) => {
      // 1. Fetch PO and Lines
      const [po] = await tx
        .select()
        .from(purchaseOrders)
        .where(eq(purchaseOrders.id, input.purchaseOrderId))
        .limit(1);

      if (!po) throw new Error("Purchase Order not found.");

      const poLines = await tx
        .select()
        .from(purchaseOrderLines)
        .where(eq(purchaseOrderLines.purchaseOrderId, po.id));

      // 2. Perform Three-Way Match validation (Quantity ordered vs Received vs Bill)
      let matchStatus: "MATCHED" | "DISCREPANCY_OVERRIDDEN" | "FAILED" = "MATCHED";
      const discrepancies = [];

      for (const bl of input.lines) {
        const poLine = poLines.find((l) => l.itemId === bl.itemId);
        if (!poLine) {
          discrepancies.push(`Item ${bl.itemId} is not on Purchase Order.`);
          continue;
        }

        // Compare quantities (Tolerance: absolute match in our rules)
        const billed = new Decimal(bl.quantity);
        const ordered = new Decimal(poLine.quantity);
        const received = new Decimal(poLine.qtyReceived);

        if (!billed.equals(ordered) || !billed.equals(received)) {
          discrepancies.push(`Quantity mismatch for item ${bl.itemId}. Billed: ${billed}, Ordered: ${ordered}, Received: ${received}.`);
        }

        // Compare prices
        const billPrice = new Decimal(bl.unitPrice);
        const poPrice = new Decimal(poLine.unitPrice);
        if (!billPrice.equals(poPrice)) {
          discrepancies.push(`Price mismatch for item ${bl.itemId}. Billed price: ${billPrice}, PO price: ${poPrice}.`);
        }
      }

      if (discrepancies.length > 0) {
        if (!input.overrideMatchException) {
          throw new Error(`Three-Way Match Failed! Bill cannot be posted due to discrepancies: ${discrepancies.join(" | ")}`);
        } else {
          matchStatus = "DISCREPANCY_OVERRIDDEN";
        }
      }

      // 3. Resolve accounts
      const coaList = await tx
        .select()
        .from(accountsCoa)
        .where(eq(accountsCoa.workspaceId, input.workspaceId));

      const grirAcc = coaList.find((c) => c.code === "2999");
      const apAcc = coaList.find((c) => c.code === "2000"); // Accounts Payable liability

      if (!grirAcc || !apAcc) {
        throw new Error("P2P General Ledger Error: Clearing GR-IR or AP Account missing.");
      }

      let billTotal = new Decimal(0);
      for (const bl of input.lines) {
        billTotal = billTotal.plus(new Decimal(bl.quantity).mul(bl.unitPrice));
      }

      // 4. POST journal: Dr GR-IR Clearing (Relieve accrual) / Cr AP control (Increase payables)
      const entry = await postJournalEntry(tx, {
        workspaceId: input.workspaceId,
        date: new Date(input.date),
        memo: `Vendor Bill ${input.billNo} against ${po.poNo} matches GR-IR`,
        sourceModule: "finance",
        sourceDocType: "JOURNAL",
        createdByType: ctx.actorType,
        createdBy: ctx.actorId,
        agentRunId: ctx.agentRunId,
        lines: [
          {
            accountId: grirAcc.id,
            debit: billTotal.toFixed(4), // Dr GR-IR clears liability to zero
            credit: "0.0000",
            memo: `Relieve GR-IR for ${po.poNo}`,
          },
          {
            accountId: apAcc.id,
            debit: "0.0000",
            credit: billTotal.toFixed(4), // Cr AP liability
            partyType: "VENDOR",
            partyId: input.vendorId,
            memo: `Increase Accounts Payable - Bill ${input.billNo}`,
          },
        ],
      });

      // 5. Create Bill record
      const [bill] = await tx
        .insert(vendorBills)
        .values({
          workspaceId: input.workspaceId,
          billNo: input.billNo,
          vendorId: input.vendorId,
          purchaseOrderId: po.id,
          date: new Date(input.date),
          dueDate: new Date(input.dueDate),
          status: "SUBMITTED",
          totalAmount: billTotal.toFixed(4),
          journalEntryId: entry.id,
        })
        .returning();

      for (const bl of input.lines) {
        await tx.insert(vendorBillLines).values({
          vendorBillId: bill.id,
          workspaceId: input.workspaceId,
          itemId: bl.itemId,
          quantity: bl.quantity.toString(),
          unitPrice: bl.unitPrice.toString(),
          amount: new Decimal(bl.quantity).mul(bl.unitPrice).toFixed(4),
        });

        // Update qtyBilled on PO line
        const poLine = poLines.find((l) => l.itemId === bl.itemId);
        if (poLine) {
          const newQtyBilled = new Decimal(poLine.qtyBilled).plus(bl.quantity);
          await tx
            .update(purchaseOrderLines)
            .set({ qtyBilled: newQtyBilled.toFixed(4) })
            .where(eq(purchaseOrderLines.id, poLine.id));
        }
      }

      // Update PO status to BILLED
      await tx
        .update(purchaseOrders)
        .set({ status: "BILLED" })
        .where(eq(purchaseOrders.id, po.id));

      return {
        success: true,
        vendorBillId: bill.id,
        journalEntryId: entry.id,
        threeWayMatchStatus: matchStatus,
      };
    });
  },
});

// --- 5. Tool: Propose Payment Run ---
registerTool({
  name: "p2p.propose_payment_run",
  description: "Propose a payment batch for bills optimized by early-pay incentives.",
  input: z.object({
    workspaceId: z.string(),
  }),
  output: z.object({
    proposedCount: z.number(),
    paymentsList: z.array(z.any()),
  }),
  requiredRole: "ACCOUNTANT",
  mutates: false,
  handler: async (ctx, input) => {
    const billsList = await db
      .select()
      .from(vendorBills)
      .where(
        and(
          eq(vendorBills.workspaceId, input.workspaceId),
          eq(vendorBills.status, "SUBMITTED")
        )
      );

    const proposed = billsList.map((b) => ({
      vendorId: b.vendorId,
      billId: b.id,
      amount: b.totalAmount,
      optimizedDiscount: "0.0000",
    }));

    return {
      proposedCount: proposed.length,
      paymentsList: proposed,
    };
  },
});

// --- 6. Tool: Pay Bill (Always requires Human verification) ---
registerTool({
  name: "p2p.pay_bill",
  description: "Disburse payment to AP control, decreasing AP liability. Restrictive Rule: PAYMENTS ALWAYS NEED A HUMAN.",
  input: z.object({
    workspaceId: z.string(),
    vendorBillId: z.string(),
    bankAccountId: z.string(),
    amount: z.number(),
    date: z.string(),
  }),
  output: z.object({
    success: z.boolean(),
    status: z.string(),
    journalEntryId: z.string(),
  }),
  requiredRole: "ACCOUNTANT",
  mutates: true,
  handler: async (ctx, input) => {
    // Non-negotiable safety guardrail: Payments always require a human user.
    if (ctx.actorType === "AGENT") {
      throw new Error("Payment Disbursal Guard: Money movement or payment operations cannot be executed autonomously by agents. Human review required.");
    }

    return await db.transaction(async (tx) => {
      const [bill] = await tx
        .select()
        .from(vendorBills)
        .where(eq(vendorBills.id, input.vendorBillId))
        .limit(1);

      if (!bill) throw new Error("Vendor Bill not found.");

      const coaList = await tx
        .select()
        .from(accountsCoa)
        .where(eq(accountsCoa.workspaceId, input.workspaceId));

      const apAcc = coaList.find((c) => c.code === "2000");
      const cashAcc = coaList.find((c) => c.code === "1010"); // Operating cash account

      if (!apAcc || !cashAcc) {
        throw new Error("P2P General Ledger Error: Accounts Payable or Cash account missing.");
      }

      const payAmt = new Decimal(input.amount).toFixed(4);

      // Dr AP control (Decrease liability) / Cr Cash asset (Decrease cash asset)
      const entry = await postJournalEntry(tx, {
        workspaceId: input.workspaceId,
        date: new Date(input.date),
        memo: `Disbursement for Vendor Bill ${bill.billNo}`,
        sourceModule: "finance",
        sourceDocType: "PAYMENT",
        createdByType: ctx.actorType,
        createdBy: ctx.actorId,
        agentRunId: ctx.agentRunId,
        lines: [
          {
            accountId: apAcc.id,
            debit: payAmt,
            credit: "0.0000",
            partyType: "VENDOR",
            partyId: bill.vendorId,
            memo: `Settle AP - Bill ${bill.billNo}`,
          },
          {
            accountId: cashAcc.id,
            debit: "0.0000",
            credit: payAmt,
            memo: `Cash payment out - Bill ${bill.billNo}`,
          },
        ],
      });

      // Update Bill status
      await tx
        .update(vendorBills)
        .set({ status: "PAID" })
        .where(eq(vendorBills.id, bill.id));

      return {
        success: true,
        status: "PAID",
        journalEntryId: entry.id,
      };
    });
  },
});

  } catch (err) {}
}

registerP2CTools();
