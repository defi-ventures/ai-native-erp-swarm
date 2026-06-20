# PRD 04 — Order-to-Cash (AI-Native)

> **Depends on:** PRD 00, 01, 03 (Finance), and the existing **CRM**. Turns a won deal into an
> invoice and cash — with AI drafting quotes, applying incoming payments, and running collections.

---

## 1. Purpose
Manage the revenue lifecycle — **Quote → Sales Order → Fulfillment → Invoice → Receipt** — and
use AI to compress the manual work at each step and to get paid faster.

## 2. CRM handoff
A CRM "won" opportunity spawns a Quote/SO, pulling the party via `customers.crm_ref` (creating the
ERP customer with default AR account + terms if needed). CRM owns the relationship; O2C owns the
transaction. Never duplicate relationship data.

## 3. Traditional spine
`quotes/quote_lines`, `sales_orders/sales_order_lines` (qty_ordered/fulfilled),
`invoices/invoice_lines` (status, balance, `journal_entry_id`), credit notes. Invoice **POST**
posts the balanced JE: **Dr AR (customer) / Cr Income (per line) + Tax Collected.** Inventory items
trigger a stock issue + COGS via PRD 06. Receipts handled in Finance (Dr Bank / Cr AR).

## 4. AI & Agents in O2C ⚑

### 4.1 AI quote drafting
From a CRM deal, an email thread, or a few words ("3-year support contract for Acme, 50 seats"),
draft a quote with line items, pricing, and terms. Tool: `o2c.draft_quote(context)` → draft quote
for review. Pulls item prices; explains assumptions.

### 4.2 Pricing & discount guidance
Suggests price/discount within policy using history and margin floors; warns when a discount
breaches margin or needs approval. Tool: `o2c.suggest_pricing`. Read-only advice; never auto-applies
below-floor discounts.

### 4.3 Invoice generation from contracts/SOWs/email
Extract billable terms from an uploaded contract/SOW (milestones, recurring fees) and draft the
invoice(s) + a recurring schedule. Uses PRD 01 extraction. Output is a draft invoice for approval.

### 4.4 Cash Application Agent
Auto-match incoming bank receipts to open invoices using remittance text, amount, and customer
patterns — including partial payments and one-payment-many-invoices. Proposes the allocation; high-
confidence exact matches can AUTO-apply under policy. Tool: `o2c.apply_receipt`.

### 4.5 Collections Agent (background, high value)
- **Predicts late payers** (per-customer expected pay date, feeds `ai_credit_score`).
- Prioritizes the AR worklist by risk × amount.
- **Drafts dunning emails** tuned to relationship and overdue stage; schedules a follow-up cadence.
- **Sending requires approval by default** (an outbound message on the client's behalf) — drafts
  sit in the approval queue; under policy, gentle first reminders may AUTO-send.
- Tools: `o2c.draft_dunning`, `o2c.send_dunning` (approval-gated), `o2c.predict_payment_date`.

### 4.6 Credit risk scoring
Scores customers from payment history + external signals (optional), surfaced at quote/order time
("this customer is 20 days slow on average — require deposit?"). Explainable + overridable.

## 5. Tools registered
`draft_quote`, `convert_quote_to_order`, `create_invoice` (draft), `suggest_pricing`,
`apply_receipt`, `draft_dunning`, `send_dunning` (approval), `predict_payment_date`,
`get_open_invoices`, `credit_score`. Mutating tools obey approvals; invoices post via the ledger
contract.

## 6. Acceptance criteria
- Quote→SO→Invoice preserves line amounts exactly; posting raises AR by the invoice total.
- Inventory items reduce stock + post COGS on fulfillment; service items don't.
- Cash Application proposes correct allocations incl. partials; nothing applies beyond an invoice balance.
- Outbound collections messages never send without approval unless an explicit policy permits a specific reminder tier.
- Credit scores and pay-date predictions are explainable and editable.

## 7. Build order
1. CRM handoff + customer link. 2. Quotes (+ AI draft). 3. Sales Orders + convert. 4. Invoices + GL
posting. 5. Cash Application agent. 6. Collections agent (drafts → approval send). 7. Pricing/credit
guidance. 8. Contract-to-invoice extraction.

---

## 8. Conversational, swarm & twin operation
**Driven by chat (PRD 09):** "quote Acme for 50 seats on the 3-year plan", "chase everyone overdue",
"apply today's receipts" — drafts render in the artifact panel; sends surface as inline approvals.

**Long-running & scheduled missions (PRD 01 §4b, PRD 10):**
- *Daily collections sweep:* works the whole overdue AR book, per-customer cadence, drafting dunning
  (send gated/approved per policy) over days.
- *Cash-application:* event-triggered on each inbound receipt — auto-match, high-confidence AUTO-apply.
- *Quote follow-up nurture* on open/expiring quotes.

**Twins that work here (PRD 11):** Sales rep's twin drafts quotes and follow-ups in the rep's voice
(sends after approval); AR clerk's twin applies cash and prepares dunning; Revenue accountant's twin
maintains recognition schedules.

**More AI:** contract/SOW → invoice + recurring schedule; dynamic dunning-tone escalation by stage;
credit-risk early warning at quote time; revenue-recognition (ASC 606-lite) scheduling suggestions.
**Manual + audit always:** quotes, invoices, and receipts are hand-doable; every action attributed.
