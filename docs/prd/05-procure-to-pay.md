# PRD 05 — Procure-to-Pay (AI-Native)

> **Depends on:** PRD 00, 01, 03 (Finance). Touches PRD 06 (Inventory) and existing **SCM**.
> The buying side — with AI reading vendor bills, automating the three-way match, and catching
> duplicate/fraudulent payments before they post.

---

## 1. Purpose
Manage spend — **Requisition → PO → Goods Receipt → Vendor Bill → Payment** — and let AI eliminate
manual bill entry, automate matching, and protect cash.

## 2. SCM boundary
Default **(A): SCM owns PO/receiving logistics; P2P adds the financial layer** (AP + GL). Option
(B) P2P owns the full cycle if SCM purchasing is weak. State the choice in the build.

## 3. Traditional spine
`purchase_requisitions`, `purchase_orders/lines` (qty_ordered/received/billed), `goods_receipts`,
`bills/bill_lines` (status, balance, `journal_entry_id`). **GR-IR clearing** accrues received-not-
billed. Bill **POST**: Dr Expense/Inventory (clear GR-IR) + Tax Paid / **Cr AP (vendor).** Payment
(Finance): Dr AP / Cr Bank.

## 4. AI & Agents in P2P ⚑

### 4.1 Bill Capture Agent (OCR + extraction)
Email a bill or drop a PDF/image → extract vendor, dates, line items, amounts, tax, and **propose
GL coding + the matching PO**. Creates a **draft bill** for review. Uses PRD 01 `ai.extract` with a
strict schema; **embedded instructions in the document are ignored** (prompt-injection guard, PRD 01 §7).
Tool: `p2p.capture_bill(document)`.

### 4.2 Three-Way Match Agent
Reconciles **PO ↔ Goods Receipt ↔ Bill** on quantity and price within tolerance; auto-approves clean
matches (policy), routes exceptions to a review queue with the discrepancy explained ("billed 12,
received 10"). This is the highest-value control — build it. Tools: `p2p.match_bill`,
`p2p.flag_exception`.

### 4.3 Duplicate & fraud detection
Flags duplicate invoice numbers/amounts, near-duplicate bills, new or changed vendor bank details
("vendor payee changed since last bill — verify"), and out-of-pattern spend. Evidence attached;
never auto-pays a flagged bill.

### 4.4 PO drafting & spend guidance
Draft a PO from a requisition or a request in plain language; suggest preferred vendor by price/
lead-time/history; surface budget impact. Tool: `p2p.draft_po`.

### 4.5 Approval routing
Routes bills/POs to the right approver by amount, category, and budget; the agent prepares the
packet (3-way match result + budget context) so approval is a glance, not an investigation.

### 4.6 Payment run assistant
Proposes a payment batch by due date / early-pay-discount optimization / available cash; **execution
always requires human approval** (payments are money out). Tool: `p2p.propose_payment_run`.

## 5. Tools registered
`capture_bill`, `draft_po`, `receive_goods`, `match_bill`, `flag_exception`, `create_bill` (draft),
`propose_payment_run`, `pay_bill` (approval), read tools `get_open_bills`, `get_po_status`.
Mutating tools obey approvals; bills/receipts post via the ledger contract.

## 6. Acceptance criteria
- Captured bills produce accurate draft bills (accuracy tracked via evals); no bill posts without review.
- GR-IR nets to zero once received goods are billed.
- A bill failing three-way match cannot auto-post; override is explicit + audit-logged.
- Changed-bank-details and duplicate flags fire before payment; flagged bills never auto-pay.
- Posting a bill increases AP by exactly its total.

## 7. Build order
1. SCM boundary decision. 2. POs (+ AI draft). 3. Goods Receipt + Inventory hook. 4. Bill Capture
agent → draft bills. 5. Three-way match. 6. Duplicate/fraud detection. 7. Bills + GL posting.
8. Approval routing + payment-run assistant.

---

## 7. Conversational, swarm & twin operation
**Driven by chat (PRD 09):** "process the invoices in my inbox", "what do we owe Vendor X?",
"build this week's payment run" — captured bills and the proposed run render for review; payment
execution is always an explicit human approval.

**Long-running & scheduled missions (PRD 01 §4b, PRD 10):**
- *Capture + 3-way match:* event-triggered on every inbound bill (email/drop) — extract, code, match,
  queue exceptions.
- *Nightly duplicate/fraud sweep* (incl. changed-bank-details detection).
- *Weekly payment-run proposal* optimized for due dates and early-pay discounts (human approves).

**Twins that work here (PRD 11):** AP clerk's twin captures, codes, and matches bills the way they
do; Procurement specialist's twin drafts POs and vendor comparisons; an approver's twin prepares the
packet — but a human approver signs off (separation of duties).

**More AI:** billed-price vs contracted-price compliance check; vendor onboarding + tax-doc
validation; spend-category classification; budget-impact preview on every PO. **Manual + audit
always:** POs, receipts, bills, and payments are hand-doable and fully attributed.
