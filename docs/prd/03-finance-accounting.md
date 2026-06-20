# PRD 03 — Finance & Accounting (AI-Native)

> **Depends on:** PRD 00 (ledger), PRD 01 (AI platform). The financial spine — now with an AI
> close assistant, continuous anomaly detection, auto-coding, and narrative reporting. AI never
> bypasses the ledger contract; it drafts entries that humans approve.

---

## 1. Purpose
Trustworthy books — balanced GL, accurate AR/AP, reconciled banks, locked periods, three correct
statements — with AI removing the manual drudgery: coding transactions, matching the bank,
chasing the close, explaining the numbers, and forecasting cash.

## 2. Traditional spine (unchanged semantics)
- **CoA, manual journals (+ reversal), General Ledger** drill-down.
- **AR:** receive customer payments, allocate to invoices (oldest-first option), aging.
- **AP:** pay vendor bills, allocate, aging.
- **Banking:** bank accounts mapped to GL, statement import, **reconciliation**.
- **Periods:** OPEN/CLOSED/LOCKED; close checklist; year-end income roll to Retained Earnings.
- **Statements:** Trial Balance, P&L, Balance Sheet, Cash Flow, AR/AP aging — all drill to source.

Data model: `accounting_periods`, `bank_accounts`, `bank_statement_lines`, `payments`,
`payment_allocations` (per the prior finance spec), all `workspace_id`-scoped.

## 3. AI & Agents in Finance ⚑

### 3.1 AI auto-coding (categorization)
Every uncoded transaction (bank line, expense, bill) gets a **suggested GL account + tax code +
party**, with confidence and a one-line rationale, learned from this workspace's history.
- Tool: `finance.suggest_coding(transaction)` → `{accountId, taxCodeId, confidence, rationale}`.
- Under AUTO autonomy, high-confidence small items auto-code; else they queue as suggestions.

### 3.2 Bank Reconciliation Agent
- Auto-matches statement lines to journal lines (amount + date + memo similarity), learns
  recurring patterns ("STRIPE PAYOUT" → clearing account).
- Proposes entries for unmatched fees/interest/FX as **draft balanced JEs** for approval.
- Surfaces only true exceptions to the human. Tools: `finance.match_bank_line`,
  `finance.propose_bank_entry`.

### 3.3 Month-End Close Agent (the headline)
A scheduled/triggered agent that **runs the close like a senior accountant**:
1. Works the close checklist: are all banks reconciled? any DRAFT journals? do AR/AP subledgers
   tie to control accounts? are recurring accruals/prepaids booked?
2. **Detects missing entries** — recognizes recurring patterns (rent, subscriptions, payroll
   accruals, depreciation-like schedules) and **drafts the adjusting/accrual journals**.
3. **Variance analysis & flux:** compares this period to prior/budget, flags unusual movements,
   and asks for explanations or proposes them.
4. Produces a **close package**: checklist status, proposed entries (each a balanced draft JE),
   anomalies, and a plain-language summary.
5. Human reviews/approves entry-by-entry; on approval the period closes.
- Tools: `finance.run_close_checklist`, `finance.propose_accrual`, `finance.explain_variance`,
  `finance.close_period`. Mutating ones route through approvals; **`close_period` always needs a human.**

### 3.4 Continuous anomaly & controls (background)
Always-on Insight agent over the GL: duplicate payments, out-of-pattern amounts, round-number
fraud signals, unusual vendor/account combinations, weekend/after-hours postings, split
transactions evading approval thresholds. Raises flags with evidence; never auto-corrects.

### 3.5 Narrative reporting & audit assistant
- **Auto-generated commentary** (MD&A-style) on any statement: "Revenue up 12% MoM driven by…,
  gross margin compressed 2pts due to…", sourced from GL + semantic layer, with figures cited.
- **Ask-the-books:** "Why did utilities expense jump in May?" → drills, explains, links entries.
- **Audit/justification:** explain any number's composition on demand for auditors.

### 3.6 Cash-flow forecasting
Projects cash from open AR (with AI-predicted pay dates per customer), open AP/due bills,
payroll schedule, and recurring patterns. Scenario prompts ("what if our top customer pays 30
days late?"). Tool: `finance.forecast_cash(horizonDays, scenario?)`.

## 4. Tools registered by this module
`suggest_coding`, `create_journal_entry` (draft), `match_bank_line`, `propose_bank_entry`,
`run_close_checklist`, `propose_accrual`, `explain_variance`, `close_period`, `receive_payment`,
`pay_bill`, `forecast_cash`, plus read tools `get_trial_balance`, `get_pnl`, `get_balance_sheet`,
`get_aging`. (All mutating tools obey approval policy; all run through `postJournalEntry`.)

## 5. Acceptance criteria
- Trial Balance nets to zero; Balance Sheet balances on any date; aging ties to control accounts.
- AI-suggested codings are accepted/edited by the user; accuracy tracked via PRD 01 evals.
- The Close Agent's proposed entries are all **balanced drafts**; none post without approval; the
  period only closes on explicit human action.
- Anomaly flags include evidence and never mutate the books.
- Forecast reconciles its starting cash to the GL bank balance.

## 6. Build order
1. Spine: CoA UI, manual journals + reversal, TB/P&L/BS (proves ledger). 2. Payments + aging.
3. Auto-coding suggestions. 4. Bank import + reconciliation agent. 5. Periods + Close Agent.
6. Anomaly Insight agent. 7. Narrative reporting + ask-the-books. 8. Cash-flow forecasting.

---

## 7. Conversational, swarm & twin operation
**Driven by chat (PRD 09):** "close May", "why did utilities jump?", "reconcile the operating
account", "draft the accruals" — the orchestrator dispatches the Finance agents; the close package,
journals, and statements render in the artifact panel for review/hand-edit.

**Long-running & scheduled missions (PRD 01 §4b, PRD 10):**
- *Continuous:* nightly bank-match + anomaly/controls scan; recurring-journal detection.
- *Monthly Close mission:* multi-day, checkpointed — checklist → propose accruals → variance/flux →
  close package; pauses on each approval gate, resumes after.
- *Watchers:* cash-buffer, covenant/KPI thresholds fire alert missions.

**Twins that work here (PRD 11):** Controller's twin drafts the close, accruals, and narrative;
Accountant's twin codes transactions and reconciles; Bookkeeper's twin applies AR/AP. None approve
their own work — an independent human closes the period and approves money movement.

**More AI:** auto-draft recurring journals from learned patterns; AI-generated report footnotes;
elimination/intercompany suggestions; explain-any-number on demand. **Manual + audit always:** every
journal, match, and close is hand-doable and fully attributed (HUMAN vs which agent/twin).

---

## 8. Advanced AI (frontier) — Finance & Accounting
The aim: the books are kept by agents in real time; a human verifies and approves, rarely types.

**Continuous (autonomous) accounting.** Transactions are captured, coded, and posted **as they
arrive** (bank feed, bill email, POS, payroll) rather than in period batches, so a **soft close is
always near-ready** and month-end becomes a verification, not a marathon. The close agent (§3.3)
runs continuously and only surfaces what needs a human.

**Predictive close & accruals.** The agent learns recurring patterns and **pre-books expected
accruals/prepaids before the document arrives**, then trues up — shrinking close time.

**Natural-language & voice journals.** "Accrue 5,000,000 IDR rent for May" or a dictated voice memo
"I paid the landlord 5m cash today" → a **balanced draft entry** with the right accounts, for
approval. **Document-to-ledger:** any financial artifact (PDF/image/email/scan, PRD 01 §13) → coded
draft.

**Reconcile-anything.** Drop in *any* external statement (vendor statement, bank file, intercompany
schedule, a spreadsheet) → the agent reconciles it to the relevant subledger/GL and proposes
corrections. Continuous subledger↔control tie-outs (PRD 12 §3.2).

**Continuous controls & forensic AI.** Always-on monitoring for duplicate payments, split
transactions, unusual vendor/account combos, and policy breaches — SOX-style controls automated, with
evidence; never auto-corrects.

**Multi-entity consolidation.** Across workspaces: currency translation (when enabled),
intercompany eliminations, and a consolidated pack — drafted by a consolidation agent.

**Advanced forecasting & treasury.** Driver-based and Monte-Carlo cash simulation; covenant/KPI
watchers; payment-timing and sweep optimization (PRD 12 §3.6).

**Open & multimodal.** Import/export trial balances, JE batches, CoA, and bank files in **CSV/JSON/MD**
(PRD 15) — MD batches are an agent/human fast-path; **interop** posts to/from **SAP FI/CO** (IDoc/BAPI),
**ISO 20022** payments, and bank feeds (PRD 13/15). Reusable **Skills** (PRD 16): "month-end close",
"e-invoice filing", "intercompany recon".
