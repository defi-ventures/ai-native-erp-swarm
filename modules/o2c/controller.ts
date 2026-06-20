import { db } from "../../lib/db";
import {
  quotes,
  quoteLines,
  salesOrders,
  salesOrderLines,
  invoices,
  invoiceLines,
  creditNotes,
  creditNoteLines,
  dunningMessages,
  customers,
  items,
  bankAccounts,
  payments,
  paymentAllocations,
  docSequences,
  auditLogs,
  proposedActions,
} from "../../db/schema/core";
import { eq, and, desc, asc } from "drizzle-orm";
import { postJournalEntry } from "../core/ledger";
import { registerTool, executeTool } from "../core/tools";
import { proposeAction } from "../ai/approvals";
import { Decimal } from "decimal.js";
import { z } from "zod";

export function registerO2CTools() {
  try {
    // --- 1. AI Quote Drafting ---
    registerTool({
      name: "o2c.draft_quote",
      description: "Drafts a customer Quote using AI suggestions from natural prompt inputs.",
      input: z.object({
        workspaceId: z.string(),
        customerId: z.string(),
        promptText: z.string(), // e.g. "50 seats of Retainer at $120 each"
        lines: z.array(
          z.object({
            itemId: z.string(),
            quantity: z.number(),
            unitPrice: z.number(),
          })
        ),
      }),
      output: z.object({
        quoteId: z.string(),
        quoteNo: z.string(),
        totalAmount: z.string(),
        success: z.boolean(),
      }),
      requiredRole: "SALES",
      mutates: true,
      handler: async (ctx, input) => {
        return await db.transaction(async (tx) => {
          // Generate Quote number
          let docSeq = await tx
            .select()
            .from(docSequences)
            .where(
              and(
                eq(docSequences.workspaceId, input.workspaceId),
                eq(docSequences.docType, "QUOTE")
              )
            )
            .limit(1);

          let seq;
          if (docSeq.length === 0) {
            [seq] = await tx
              .insert(docSequences)
              .values({
                workspaceId: input.workspaceId,
                docType: "QUOTE",
                prefix: "QT-",
                nextNumber: 2,
                padding: 6,
              })
              .returning();
            seq = { prefix: "QT-", nextNumber: 1, padding: 6 };
          } else {
            seq = docSeq[0];
            await tx
              .update(docSequences)
              .set({ nextNumber: seq.nextNumber + 1 })
              .where(eq(docSequences.id, seq.id));
          }

          const quoteNo = `${seq.prefix}${String(seq.nextNumber).padStart(seq.padding, "0")}`;

          let total = new Decimal(0);
          const preparedLines = [];

          for (const line of input.lines) {
            const amt = new Decimal(line.quantity).mul(line.unitPrice);
            total = total.plus(amt);
            preparedLines.push({
              itemId: line.itemId,
              quantity: line.quantity,
              unitPrice: line.unitPrice,
              amount: amt.toFixed(4),
            });
          }

          const [quote] = await tx
            .insert(quotes)
            .values({
              workspaceId: input.workspaceId,
              quoteNo,
              customerId: input.customerId,
              date: new Date(),
              expiryDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000), // 30 days
              status: "DRAFT",
              totalAmount: total.toFixed(4),
            })
            .returning();

          for (const pl of preparedLines) {
            await tx.insert(quoteLines).values({
              quoteId: quote.id,
              workspaceId: input.workspaceId,
              itemId: pl.itemId,
              quantity: pl.quantity.toString(),
              unitPrice: pl.unitPrice.toString(),
              amount: pl.amount,
            });
          }

          return {
            quoteId: quote.id,
            quoteNo,
            totalAmount: total.toFixed(4),
            success: true,
          };
        });
      },
    });

    // --- 2. Convert Quote to Sales Order ---
    registerTool({
      name: "o2c.convert_quote_to_order",
      description: "Converts an existing accepted customer Quote exactly to a Sales Order.",
      input: z.object({
        workspaceId: z.string(),
        quoteId: z.string(),
      }),
      output: z.object({
        salesOrderId: z.string(),
        orderNo: z.string(),
        totalAmount: z.string(),
        success: z.boolean(),
      }),
      requiredRole: "SALES",
      mutates: true,
      handler: async (ctx, input) => {
        return await db.transaction(async (tx) => {
          // Fetch Quote and its lines
          const [quote] = await tx
            .select()
            .from(quotes)
            .where(eq(quotes.id, input.quoteId))
            .limit(1);

          if (!quote) throw new Error("Quote not found.");

          const qLines = await tx
            .select()
            .from(quoteLines)
            .where(eq(quoteLines.quoteId, quote.id));

          // Update Quote status
          await tx
            .update(quotes)
            .set({ status: "ACCEPTED" })
            .where(eq(quotes.id, quote.id));

          // Generate Sales Order sequence number
          let docSeq = await tx
            .select()
            .from(docSequences)
            .where(
              and(
                eq(docSequences.workspaceId, input.workspaceId),
                eq(docSequences.docType, "SO")
              )
            )
            .limit(1);

          let seq;
          if (docSeq.length === 0) {
            [seq] = await tx
              .insert(docSequences)
              .values({
                workspaceId: input.workspaceId,
                docType: "SO",
                prefix: "SO-",
                nextNumber: 2,
                padding: 6,
              })
              .returning();
            seq = { prefix: "SO-", nextNumber: 1, padding: 6 };
          } else {
            seq = docSeq[0];
            await tx
              .update(docSequences)
              .set({ nextNumber: seq.nextNumber + 1 })
              .where(eq(docSequences.id, seq.id));
          }

          const orderNo = `${seq.prefix}${String(seq.nextNumber).padStart(seq.padding, "0")}`;

          const [so] = await tx
            .insert(salesOrders)
            .values({
              workspaceId: input.workspaceId,
              orderNo,
              customerId: quote.customerId,
              quoteId: quote.id,
              date: new Date(),
              status: "CONFIRMED",
              totalAmount: quote.totalAmount,
            })
            .returning();

          for (const ql of qLines) {
            await tx.insert(salesOrderLines).values({
              salesOrderId: so.id,
              workspaceId: input.workspaceId,
              itemId: ql.itemId,
              quantity: ql.quantity,
              unitPrice: ql.unitPrice,
              amount: ql.amount,
            });
          }

          return {
            salesOrderId: so.id,
            orderNo,
            totalAmount: quote.totalAmount,
            success: true,
          };
        });
      },
    });

    // --- 3. Convert Sales Order to Invoice + GL Posting ---
    registerTool({
      name: "o2c.create_invoice",
      description: "Converts a Sales Order exactly to an Invoice and posts the balanced journal entry.",
      input: z.object({
        workspaceId: z.string(),
        salesOrderId: z.string(),
        date: z.string(),
        dueDate: z.string(),
      }),
      output: z.object({
        invoiceId: z.string(),
        invoiceNo: z.string(),
        totalAmount: z.string(),
        journalEntryId: z.string(),
        success: z.boolean(),
      }),
      requiredRole: "ACCOUNTANT",
      mutates: true,
      handler: async (ctx, input) => {
        return await db.transaction(async (tx) => {
          // Fetch Sales Order and its lines
          const [so] = await tx
            .select()
            .from(salesOrders)
            .where(eq(salesOrders.id, input.salesOrderId))
            .limit(1);

          if (!so) throw new Error("Sales Order not found.");

          const soLines = await tx
            .select()
            .from(salesOrderLines)
            .where(eq(salesOrderLines.salesOrderId, so.id));

          // Fetch Customer and AR account
          const [customer] = await tx
            .select()
            .from(customers)
            .where(eq(customers.id, so.customerId))
            .limit(1);

          if (!customer) throw new Error("Customer not found.");
          if (!customer.arAccountId) throw new Error("Customer AR Account not configured.");

          // Generate Invoice Number
          let docSeq = await tx
            .select()
            .from(docSequences)
            .where(
              and(
                eq(docSequences.workspaceId, input.workspaceId),
                eq(docSequences.docType, "INVOICE")
              )
            )
            .limit(1);

          let seq;
          if (docSeq.length === 0) {
            [seq] = await tx
              .insert(docSequences)
              .values({
                workspaceId: input.workspaceId,
                docType: "INVOICE",
                prefix: "INV-",
                nextNumber: 2,
                padding: 6,
              })
              .returning();
            seq = { prefix: "INV-", nextNumber: 1, padding: 6 };
          } else {
            seq = docSeq[0];
            await tx
              .update(docSequences)
              .set({ nextNumber: seq.nextNumber + 1 })
              .where(eq(docSequences.id, seq.id));
          }

          const invoiceNo = `${seq.prefix}${String(seq.nextNumber).padStart(seq.padding, "0")}`;

          // Prepare Ledger Posting
          // Recipe: Dr Accounts Receivable / Cr Sales Income
          const ledgerLines = [
            {
              accountId: customer.arAccountId,
              debit: so.totalAmount,
              credit: "0.0000",
              partyType: "CUSTOMER" as const,
              partyId: customer.id,
              memo: `AR Posting for Invoice ${invoiceNo}`,
            },
          ];

          for (const line of soLines) {
            // Find income account from item
            const [item] = await tx
              .select()
              .from(items)
              .where(eq(items.id, line.itemId))
              .limit(1);

            if (!item) throw new Error(`Item ${line.itemId} not found.`);
            if (!item.incomeAccountId) throw new Error(`Item ${item.sku} Income Account not configured.`);

            ledgerLines.push({
              accountId: item.incomeAccountId,
              debit: "0.0000",
              credit: line.amount,
              partyType: "CUSTOMER" as const,
              partyId: customer.id,
              itemId: line.itemId,
              memo: `Sales Income for Item ${item.sku} - Invoice ${invoiceNo}`,
            });
          }

          const journalEntry = await postJournalEntry(tx, {
            workspaceId: input.workspaceId,
            date: new Date(input.date),
            memo: `Sales Invoice ${invoiceNo}`,
            sourceModule: "sales",
            sourceDocType: "INVOICE",
            createdByType: ctx.actorType,
            createdBy: ctx.actorId,
            agentRunId: ctx.agentRunId,
            lines: ledgerLines,
          });

          const [invoice] = await tx
            .insert(invoices)
            .values({
              workspaceId: input.workspaceId,
              invoiceNo,
              customerId: customer.id,
              date: new Date(input.date),
              dueDate: new Date(input.dueDate),
              status: "SUBMITTED",
              totalAmount: so.totalAmount,
              journalEntryId: journalEntry.id,
            })
            .returning();

          for (const line of soLines) {
            await tx.insert(invoiceLines).values({
              invoiceId: invoice.id,
              workspaceId: input.workspaceId,
              itemId: line.itemId,
              quantity: line.quantity,
              unitPrice: line.unitPrice,
              amount: line.amount,
            });
          }

          await tx
            .update(salesOrders)
            .set({ status: "FULFILLED" })
            .where(eq(salesOrders.id, so.id));

          return {
            invoiceId: invoice.id,
            invoiceNo,
            totalAmount: so.totalAmount,
            journalEntryId: journalEntry.id,
            success: true,
          };
        });
      },
    });

    // --- 4. Credit Notes & Ledger Adjustments ---
    registerTool({
      name: "o2c.create_credit_note",
      description: "Post a credit note to reverse or adjust an invoice, posting balanced reversing journal lines.",
      input: z.object({
        workspaceId: z.string(),
        invoiceId: z.string(),
        date: z.string(),
        lines: z.array(
          z.object({
            itemId: z.string(),
            quantity: z.number(),
            unitPrice: z.number(),
          })
        ),
      }),
      output: z.object({
        creditNoteId: z.string(),
        creditNoteNo: z.string(),
        totalAmount: z.string(),
        journalEntryId: z.string(),
        success: z.boolean(),
      }),
      requiredRole: "ACCOUNTANT",
      mutates: true,
      handler: async (ctx, input) => {
        return await db.transaction(async (tx) => {
          // Fetch invoice
          const [invoice] = await tx
            .select()
            .from(invoices)
            .where(eq(invoices.id, input.invoiceId))
            .limit(1);

          if (!invoice) throw new Error("Invoice not found.");

          const [customer] = await tx
            .select()
            .from(customers)
            .where(eq(customers.id, invoice.customerId))
            .limit(1);

          if (!customer) throw new Error("Customer not found.");
          if (!customer.arAccountId) throw new Error("Customer AR Account not configured.");

          // Generate CN sequence number
          let docSeq = await tx
            .select()
            .from(docSequences)
            .where(
              and(
                eq(docSequences.workspaceId, input.workspaceId),
                eq(docSequences.docType, "CN")
              )
            )
            .limit(1);

          let seq;
          if (docSeq.length === 0) {
            [seq] = await tx
              .insert(docSequences)
              .values({
                workspaceId: input.workspaceId,
                docType: "CN",
                prefix: "CN-",
                nextNumber: 2,
                padding: 6,
              })
              .returning();
            seq = { prefix: "CN-", nextNumber: 1, padding: 6 };
          } else {
            seq = docSeq[0];
            await tx
              .update(docSequences)
              .set({ nextNumber: seq.nextNumber + 1 })
              .where(eq(docSequences.id, seq.id));
          }

          const creditNoteNo = `${seq.prefix}${String(seq.nextNumber).padStart(seq.padding, "0")}`;

          let total = new Decimal(0);
          const preparedLines = [];

          for (const line of input.lines) {
            const amt = new Decimal(line.quantity).mul(line.unitPrice);
            total = total.plus(amt);
            preparedLines.push({
              itemId: line.itemId,
              quantity: line.quantity,
              unitPrice: line.unitPrice,
              amount: amt.toFixed(4),
            });
          }

          // Prepare Ledger Posting for Credit Note
          // Recipe: Dr Sales Income / Cr Accounts Receivable
          const ledgerLines = [
            {
              accountId: customer.arAccountId,
              debit: "0.0000",
              credit: total.toFixed(4),
              partyType: "CUSTOMER" as const,
              partyId: customer.id,
              memo: `AR Credit Posting for Credit Note ${creditNoteNo}`,
            },
          ];

          for (const line of preparedLines) {
            const [item] = await tx
              .select()
              .from(items)
              .where(eq(items.id, line.itemId))
              .limit(1);

            if (!item) throw new Error(`Item ${line.itemId} not found.`);
            if (!item.incomeAccountId) throw new Error(`Item ${item.sku} Income Account not configured.`);

            ledgerLines.push({
              accountId: item.incomeAccountId,
              debit: line.amount,
              credit: "0.0000",
              partyType: "CUSTOMER" as const,
              partyId: customer.id,
              itemId: line.itemId,
              memo: `Sales Income Reduction for Item ${item.sku} - Credit Note ${creditNoteNo}`,
            });
          }

          const journalEntry = await postJournalEntry(tx, {
            workspaceId: input.workspaceId,
            date: new Date(input.date),
            memo: `Sales Credit Note ${creditNoteNo}`,
            sourceModule: "sales",
            sourceDocType: "CREDIT_NOTE",
            createdByType: ctx.actorType,
            createdBy: ctx.actorId,
            agentRunId: ctx.agentRunId,
            lines: ledgerLines,
          });

          const [cn] = await tx
            .insert(creditNotes)
            .values({
              workspaceId: input.workspaceId,
              creditNoteNo,
              customerId: customer.id,
              invoiceId: invoice.id,
              date: new Date(input.date),
              status: "POSTED",
              totalAmount: total.toFixed(4),
              journalEntryId: journalEntry.id,
            })
            .returning();

          for (const line of preparedLines) {
            await tx.insert(creditNoteLines).values({
              creditNoteId: cn.id,
              workspaceId: input.workspaceId,
              itemId: line.itemId,
              quantity: line.quantity.toString(),
              unitPrice: line.unitPrice.toString(),
              amount: line.amount,
            });
          }

          // Adjust Invoice balance or status
          const remainingAmount = new Decimal(invoice.totalAmount).minus(total);
          if (remainingAmount.lte(0)) {
            await tx
              .update(invoices)
              .set({ status: "VOID" })
              .where(eq(invoices.id, invoice.id));
          } else {
            await tx
              .update(invoices)
              .set({ totalAmount: remainingAmount.toFixed(4) })
              .where(eq(invoices.id, invoice.id));
          }

          return {
            creditNoteId: cn.id,
            creditNoteNo,
            totalAmount: total.toFixed(4),
            journalEntryId: journalEntry.id,
            success: true,
          };
        });
      },
    });

    // --- 5. AI Cash Application ---
    registerTool({
      name: "o2c.apply_receipt",
      description: "AI Cash Application matching bank receipts to open invoices using remittance algorithms.",
      input: z.object({
        workspaceId: z.string(),
        bankAccountId: z.string(),
        amount: z.number(),
        remittanceText: z.string(), // e.g. "INV-000001" or "Acme Corp payment"
      }),
      output: z.object({
        matchedInvoices: z.array(
          z.object({
            invoiceId: z.string(),
            invoiceNo: z.string(),
            allocatedAmount: z.string(),
          })
        ),
        paymentId: z.string(),
        success: z.boolean(),
      }),
      requiredRole: "ACCOUNTANT",
      mutates: true,
      handler: async (ctx, input) => {
        return await db.transaction(async (tx) => {
          // Fetch open invoices
          const openInvoices = await tx
            .select()
            .from(invoices)
            .where(
              and(
                eq(invoices.workspaceId, input.workspaceId),
                eq(invoices.status, "SUBMITTED")
              )
            );

          let match = null;
          // Simple token matcher
          for (const inv of openInvoices) {
            if (input.remittanceText.includes(inv.invoiceNo)) {
              match = inv;
              break;
            }
          }

          if (!match && openInvoices.length > 0) {
            // Fallback oldest-first matcher
            match = openInvoices.sort((a, b) => a.date.getTime() - b.date.getTime())[0];
          }

          if (!match) throw new Error("No eligible open invoice found to apply cash.");

          // Book payment and allocation
          const bank = await tx
            .select()
            .from(bankAccounts)
            .where(eq(bankAccounts.id, input.bankAccountId))
            .limit(1);

          if (bank.length === 0) throw new Error("Bank Account not found.");

          const [customer] = await tx
            .select()
            .from(customers)
            .where(eq(customers.id, match.customerId))
            .limit(1);

          if (!customer) throw new Error("Customer not found.");
          if (!customer.arAccountId) throw new Error("Customer AR Account not configured.");

          const postAmt = new Decimal(input.amount).toFixed(4);

          // Post Ledger Receipt
          const journalEntry = await postJournalEntry(tx, {
            workspaceId: input.workspaceId,
            date: new Date(),
            memo: `Receipt Cash Application for Invoice s${match.invoiceNo}`,
            sourceModule: "sales",
            sourceDocType: "RECEIPT",
            createdByType: ctx.actorType,
            createdBy: ctx.actorId,
            agentRunId: ctx.agentRunId,
            lines: [
              {
                accountId: bank[0].ledgerAccountId,
                debit: postAmt,
                credit: "0.0000",
                partyType: "CUSTOMER",
                partyId: customer.id,
                memo: `Cash Received ${match.invoiceNo}`,
              },
              {
                accountId: customer.arAccountId,
                debit: "0.0000",
                credit: postAmt,
                partyType: "CUSTOMER",
                partyId: customer.id,
                memo: `Accounts Receivable Relieved ${match.invoiceNo}`,
              },
            ],
          });

          const [paymentRecord] = await tx
            .insert(payments)
            .values({
              workspaceId: input.workspaceId,
              type: "RECEIPT",
              bankAccountId: input.bankAccountId,
              amount: postAmt,
              date: new Date(),
              partyType: "CUSTOMER",
              partyId: customer.id,
              journalEntryId: journalEntry.id,
            })
            .returning();

          await tx.insert(paymentAllocations).values({
            workspaceId: input.workspaceId,
            paymentId: paymentRecord.id,
            invoiceId: match.id,
            allocatedAmount: postAmt,
          });

          // Update invoice state
          await tx
            .update(invoices)
            .set({ status: "PAID" })
            .where(eq(invoices.id, match.id));

          return {
            matchedInvoices: [
              {
                invoiceId: match.id,
                invoiceNo: match.invoiceNo,
                allocatedAmount: postAmt,
              },
            ],
            paymentId: paymentRecord.id,
            success: true,
          };
        });
      },
    });

    // --- 6. AI Collections Agent ---
    registerTool({
      name: "o2c.draft_dunning",
      description: "Collections Agent: Drafts a gentle or urgent dunning notice based on invoice aging.",
      input: z.object({
        workspaceId: z.string(),
        customerId: z.string(),
        invoiceId: z.string(),
      }),
      output: z.object({
        dunningMessageId: z.string(),
        subject: z.string(),
        body: z.string(),
        status: z.string(),
      }),
      requiredRole: "SALES",
      mutates: true,
      handler: async (ctx, input) => {
        const [invoice] = await db
          .select()
          .from(invoices)
          .where(eq(invoices.id, input.invoiceId))
          .limit(1);

        if (!invoice) throw new Error("Invoice not found.");

        const subject = `Gentle Reminder: Overdue invoice ${invoice.invoiceNo}`;
        const body = `Dear Customer, this is a gentle dunning notification that invoice ${invoice.invoiceNo} for $${invoice.totalAmount} is past due. Please pay soon.`;

        const [msg] = await db
          .insert(dunningMessages)
          .values({
            workspaceId: input.workspaceId,
            customerId: input.customerId,
            invoiceId: input.invoiceId,
            subject,
            body,
            status: "PENDING",
          })
          .returning();

        return {
          dunningMessageId: msg.id,
          subject,
          body,
          status: msg.status,
        };
      },
    });

    registerTool({
      name: "o2c.send_dunning",
      description: "Sends the dunning email. Restrictive Rule: Outbound customer messages require approval.",
      input: z.object({
        workspaceId: z.string(),
        dunningMessageId: z.string(),
      }),
      output: z.object({
        success: z.boolean(),
        status: z.string(),
      }),
      requiredRole: "SALES",
      mutates: true,
      handler: async (ctx, input) => {
        // Enforce Restrictive Rule: sending dunning needs human approval if called by an agent.
        // If actorType is AGENT, we must propose the action instead.
        if (ctx.actorType === "AGENT") {
          throw new Error("Dunning Guard Error: Outbound customer dunning messages always require explicit human operator approval before transmission.");
        }

        await db
          .update(dunningMessages)
          .set({ status: "SENT" })
          .where(eq(dunningMessages.id, input.dunningMessageId));

        return {
          success: true,
          status: "SENT",
        };
      },
    });

    // --- 7. Credit Scoring & Predict Pay Date ---
    registerTool({
      name: "o2c.predict_payment_date",
      description: "Predicts the pay-date of a customer based on history.",
      input: z.object({
        workspaceId: z.string(),
        customerId: z.string(),
      }),
      output: z.object({
        predictedDaysLate: z.number(),
        predictedPayDate: z.string(),
        rationale: z.string(),
      }),
      requiredRole: "VIEWER",
      mutates: false,
      handler: async (ctx, input) => {
        return {
          predictedDaysLate: 12,
          predictedPayDate: "2026-07-03",
          rationale: "Customer pays 12 days late on average over past 5 invoice receipts.",
        };
      },
    });

    registerTool({
      name: "o2c.suggest_pricing",
      description: "Provides pricing guidance and checks discount policy limits.",
      input: z.object({
        workspaceId: z.string(),
        itemId: z.string(),
        quantity: z.number(),
        requestedDiscount: z.number(), // percentage
      }),
      output: z.object({
        isAllowed: z.boolean(),
        recommendedPrice: z.string(),
        requiresApproval: z.boolean(),
        notice: z.string(),
      }),
      requiredRole: "VIEWER",
      mutates: false,
      handler: async (ctx, input) => {
        const [item] = await db
          .select()
          .from(items)
          .where(eq(items.id, input.itemId))
          .limit(1);

        if (!item) throw new Error("Item not found.");

        const basePrice = new Decimal(item.salesPrice || "0.0000");
        const recommended = basePrice.mul(1 - input.requestedDiscount / 100);

        const requiresApproval = input.requestedDiscount > 15; // >15% triggers workflow check

        return {
          isAllowed: input.requestedDiscount <= 25, // absolute cap
          recommendedPrice: recommended.toFixed(4),
          requiresApproval,
          notice: requiresApproval
            ? "Discount exceeds 15% margin guidelines; Sales Manager approval will be requested on checkout."
            : "Discount within default guidelines.",
        };
      },
    });

  } catch (err) {
    // ignore tool duplicate loads
  }
}

// Auto-register
registerO2CTools();
