import { db } from "../../lib/db";
import {
  chatThreads,
  chatMessages,
  invoices,
  invoiceLines,
  customers,
  items,
  auditLogs,
  docSequences,
  agentRuns,
} from "../../db/schema/core";
import { eq, and } from "drizzle-orm";
import { executeTool, registerTool } from "../core/tools";
import { postJournalEntry } from "../core/ledger";
import { z } from "zod";
import { Decimal } from "decimal.js";
import { proposeAction } from "../ai/approvals";
import { agentRuntime } from "../ai/runtime";

// --- 1. Register Invoice Creation Tool ---

export function registerInvoiceTool() {
  try {
    registerTool({
      name: "finance.create_invoice",
      description: "Create a customer invoice and post balanced journal entries.",
      input: z.object({
        customerId: z.string(),
        date: z.string(), // ISO Date
        dueDate: z.string(), // ISO Date
        lines: z.array(
          z.object({
            itemId: z.string(),
            quantity: z.number(),
            unitPrice: z.number(),
          })
        ),
      }),
      output: z.object({
        invoiceId: z.string(),
        invoiceNo: z.string(),
        totalAmount: z.string(),
        journalEntryId: z.string().nullable(),
        success: z.boolean(),
      }),
      requiredRole: "SALES",
      mutates: true,
      sideEffects: ["gl_post"],
      handler: async (ctx, input) => {
        return await db.transaction(async (tx) => {
          // Fetch customer
          const [customer] = await tx
            .select()
            .from(customers)
            .where(eq(customers.id, input.customerId))
            .limit(1);

          if (!customer) {
            throw new Error(`Invoice Error: Customer ${input.customerId} not found.`);
          }

          if (!customer.arAccountId) {
            throw new Error(`Invoice Error: Customer has no Accounts Receivable account configured.`);
          }

          // Generate Invoice sequence number
          let docSeq = await tx
            .select()
            .from(docSequences)
            .where(
              and(
                eq(docSequences.workspaceId, ctx.workspaceId),
                eq(docSequences.docType, "INVOICE")
              )
            )
            .limit(1);

          let seq;
          if (docSeq.length === 0) {
            [seq] = await tx
              .insert(docSequences)
              .values({
                workspaceId: ctx.workspaceId,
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

          const invoiceNo = `${seq.prefix}${String(seq.nextNumber).padStart(
            seq.padding,
            "0"
          )}`;

          // Calculate totals
          let total = new Decimal(0);
          const processedLines = [];

          for (const line of input.lines) {
            const itemArray = await tx
              .select()
              .from(items)
              .where(eq(items.id, line.itemId))
              .limit(1);

            const item = itemArray[0];
            if (!item) {
              throw new Error(`Invoice Error: Item ${line.itemId} not found.`);
            }

            if (!item.incomeAccountId) {
              throw new Error(`Invoice Error: Item ${item.sku} has no Income account configured.`);
            }

            const amt = new Decimal(line.quantity).mul(line.unitPrice);
            total = total.plus(amt);

            processedLines.push({
              itemId: line.itemId,
              quantity: line.quantity.toString(),
              unitPrice: line.unitPrice.toString(),
              amount: amt.toFixed(4),
              incomeAccountId: item.incomeAccountId,
            });
          }

          // Create Balanced Ledger Entry using postJournalEntry Contract
          // Recipe: Dr Accounts Receivable / Cr Sales Income
          const ledgerLines = [
            {
              accountId: customer.arAccountId,
              debit: total.toFixed(4),
              credit: "0.0000",
              partyType: "CUSTOMER" as const,
              partyId: customer.id,
              memo: `Accounts Receivable for Invoice ${invoiceNo}`,
            },
          ];

          for (const pl of processedLines) {
            ledgerLines.push({
              accountId: pl.incomeAccountId,
              debit: "0.0000",
              credit: pl.amount,
              partyType: "CUSTOMER" as const,
              partyId: customer.id,
              itemId: pl.itemId,
              memo: `Sales Income from Invoice ${invoiceNo}`,
            });
          }

          // Post Journal Entry using ledger contract
          const journalEntry = await postJournalEntry(tx, {
            workspaceId: ctx.workspaceId,
            date: new Date(input.date),
            memo: `Sales Invoice ${invoiceNo}`,
            sourceModule: "sales",
            sourceDocType: "INVOICE",
            createdByType: ctx.actorType,
            createdBy: ctx.actorId,
            agentRunId: ctx.agentRunId,
            lines: ledgerLines,
          });

          // Insert invoice header
          const [invoice] = await tx
            .insert(invoices)
            .values({
              workspaceId: ctx.workspaceId,
              invoiceNo,
              customerId: input.customerId,
              date: new Date(input.date),
              dueDate: new Date(input.dueDate),
              status: "SUBMITTED",
              totalAmount: total.toFixed(4),
              journalEntryId: journalEntry.id,
            })
            .returning();

          // Insert lines
          for (const pl of processedLines) {
            await tx.insert(invoiceLines).values({
              invoiceId: invoice.id,
              workspaceId: ctx.workspaceId,
              itemId: pl.itemId,
              quantity: pl.quantity,
              unitPrice: pl.unitPrice,
              amount: pl.amount,
            });
          }

          return {
            invoiceId: invoice.id,
            invoiceNo,
            totalAmount: total.toFixed(4),
            journalEntryId: journalEntry.id,
            success: true,
          };
        });
      },
    });
  } catch (err) {
    // Already registered, ignore or override
  }
}

// Call on load
registerInvoiceTool();

// --- 2. Controller Functions for UX Shell ---

export interface ChatMessageResult {
  messageId: string;
  role: string;
  content: string;
  agentRunId?: string | null;
  proposedActionId?: string | null;
  steps?: any[];
}

export class UXController {
  /**
   * Creates a new chat thread for conversation workspace.
   */
  async createThread(workspaceId: string, title: string, userId: string): Promise<any> {
    const [thread] = await db
      .insert(chatThreads)
      .values({
        workspaceId,
        title,
        createdBy: userId,
      })
      .returning();

    // Log thread creation
    await db.insert(auditLogs).values({
      workspaceId,
      action: "CREATE_CHAT_THREAD",
      entityType: "chat_threads",
      entityId: thread.id,
      actorType: "HUMAN",
      actorId: userId,
      payload: { title },
    });

    return thread;
  }

  /**
   * Submits a user message to the thread, simulates Chief-of-Staff orchestrator run,
   * executes tools, logs steps, handles approvals, and returns orchestrator assistant response.
   */
  async sendMessage(
    workspaceId: string,
    threadId: string,
    userId: string,
    content: string
  ): Promise<ChatMessageResult> {
    // 1. Persist human user message
    const [userMsg] = await db
      .insert(chatMessages)
      .values({
        threadId,
        workspaceId,
        role: "user",
        content,
      })
      .returning();

    // 2. Spawn Chief-of-Staff agent run
    const run = await agentRuntime.createRun({
      workspaceId,
      agentKey: "orchestrator",
      trigger: "USER",
      input: { text: content },
      startedByType: "HUMAN",
      startedBy: userId,
    });

    // Simple Intent recognition for mock Chief-of-Staff Orchestrator:
    // If text mentions "invoice", extract parameters or simulate invoice creation.
    let assistantResponse = "";
    let proposedActionId: string | null = null;

    if (content.toLowerCase().includes("invoice")) {
      // Find a customer and an item dynamically from the database to avoid placeholder errors in the mock orchestrator run
      const [customer] = await db
        .select()
        .from(customers)
        .where(eq(customers.workspaceId, workspaceId))
        .limit(1);

      const [item] = await db
        .select()
        .from(items)
        .where(eq(items.workspaceId, workspaceId))
        .limit(1);

      if (!customer || !item) {
        throw new Error("Invoice Error: No customer or item found in workspace.");
      }

      // Orchestrator plans to create invoice, needs to run the mutating tool: finance.create_invoice
      // To run mutating tool by agent under APPROVE autonomy, it routes to Proposed Action Queue
      const mockInvoiceInput = {
        customerId: customer.id,
        date: "2026-06-21",
        dueDate: "2026-07-21",
        lines: [{ itemId: item.id, quantity: 1, unitPrice: 1000 }],
      };

      // Attempt to execute mutating tool under AGENT context
      const ctx = {
        workspaceId,
        actorType: "AGENT" as const,
        actorId: run.id,
        agentRunId: run.id,
      };

      // Try running tool; executeTool will detect mutates: true + AGENT and queue it
      const toolResult = await executeTool("finance.create_invoice", ctx, mockInvoiceInput);

      if (toolResult?.status === "PENDING") {
        proposedActionId = toolResult.proposedActionId;
        assistantResponse = `I have planned the invoice creation based on your prompt. Since this mutates financial state, I've queued a proposed action for your review: Invoice creation for Customer with Total $1000.00.`;
      }
    } else {
      assistantResponse = `I'm the Chief-of-Staff Orchestrator. I can help you create invoices, post journal entries, and run closes. Try typing "create invoice for Acme".`;
    }

    // 3. Persist orchestrator assistant message
    const [assistantMsg] = await db
      .insert(chatMessages)
      .values({
        threadId,
        workspaceId,
        role: "assistant",
        content: assistantResponse,
        agentRunId: run.id,
      })
      .returning();

    // Update agent run status to COMPLETED or PAUSED (if waiting approval)
    await db
      .update(agentRuns)
      .set({
        status: proposedActionId ? "PAUSED" : "COMPLETED",
        result: {
          text: assistantResponse,
          proposedActionId,
        },
      })
      .where(eq(agentRuns.id, run.id));

    return {
      messageId: assistantMsg.id,
      role: "assistant",
      content: assistantResponse,
      agentRunId: run.id,
      proposedActionId,
    };
  }

  /**
   * Executes manual form submission for the exact same transaction.
   * Runs under HUMAN context (userRole check).
   */
  async executeManualInvoice(
    workspaceId: string,
    userId: string,
    invoiceInput: {
      customerId: string;
      date: string;
      dueDate: string;
      lines: Array<{ itemId: string; quantity: number; unitPrice: number }>;
    }
  ): Promise<any> {
    const ctx = {
      workspaceId,
      actorType: "HUMAN" as const,
      actorId: userId,
    };

    // Execute tool directly under HUMAN context
    return await executeTool("finance.create_invoice", ctx, invoiceInput);
  }
}

export const uxController = new UXController();
export default uxController;
