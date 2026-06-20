# PRD 12 — System-Wide AI Coverage Audit & Automation Backlog

> **Purpose:** revisit **every function** in the ERP and verify it has an AI/agent path, so that —
> although a manual option always exists — a user **never needs** to use it. This doc is the
> verification artifact: a repeatable test, a function-by-function audit, and a backlog of the
> remaining multi-step / multi-system automations to build.
> **Depends on:** all prior PRDs. New multi-system items depend on PRD 13 (Integration Hub).

---

## 1. The AI-fit test (run every function through this)

A function is an **AI/agent candidate** if it has **one or more** of these traits. In practice
almost every ERP function scores ≥1, which is the point: the manual path is the fallback, not the
expectation.

| Trait | Signal | AI response |
|---|---|---|
| **Repetitive judgment** | coding, matching, classifying, routing | suggest/auto with confidence |
| **Multi-step coordination** | a process with handoffs/approvals | durable mission (PRD 01 §4b) |
| **Multi-system data gathering** | pulls from bank, email, CRM, external | connector tools + integration agent (PRD 13) |
| **Unstructured input** | documents, emails, images, PDFs | extraction (PRD 01 §3) |
| **Pattern / anomaly detection** | fraud, variance, risk, drift | background insight agents |
| **Drafting / communication** | emails, narratives, letters, reports | draft → approve |
| **Forecasting / optimization** | cash, demand, scheduling, pricing | model + LLM, advisory |
| **Reconciliation / tie-out** | sub-ledgers, cross-system balances | reconciliation agents |

**Verdict rule:** score ≥1 → the function **must** ship an AI default + a manual fallback.
Score 0 → rare (e.g. a static settings toggle); leave manual. Every audited function below scores ≥1.

**"Never need manual" bar (per function):** AI handles the happy path **and** the common
exceptions; a human is asked only to (a) approve a state-changing/financial action, (b) resolve a
genuine edge case the agent flags with evidence, or (c) choose between options the agent surfaces.
If a function still routinely requires manual data entry or cross-system copy-paste, it has a gap —
listed below.

## 2. Coverage audit by module
Legend — **Status:** ✅ covered in an existing PRD · ➕ NEW (in this backlog).

### Onboarding / setup (PRD 02)
| Function | Manual pain today | AI treatment | Multi-sys | Status |
|---|---|---|---|---|
| Initial config | 40-field forms | conversational setup agent | — | ✅ 02 |
| Migrate from QB/Xero | re-keying CoA & balances | import agent + opening JE | ✓ | ✅ 02 |
| Recurring data imports | repeat CSV uploads | scheduled import mission | ✓ | ➕ |
| Master-data quality (dedupe/enrich/validate) | manual cleanup | **Data Steward agent** (§3.1) | ✓ | ➕ |

### Finance & Accounting (PRD 03)
| Function | Manual pain | AI treatment | Multi-sys | Status |
|---|---|---|---|---|
| Transaction coding | per-line GL/tax | auto-coding | — | ✅ 03 |
| Bank reconciliation | line-by-line match | recon agent | ✓ | ✅ 03 |
| Month-end close | checklist marathon | close agent + accruals | — | ✅ 03 |
| Sub-ledger ↔ GL recon (AR/AP/inv/payroll) | manual tie-outs | **Reconciliation suite** (§3.2) | — | ➕ |
| Intercompany / cross-workspace recon | spreadsheet matching | recon agent across workspaces | ✓ | ➕ |
| Cash management / treasury | timing by hand | **Treasury agent** (§3.6) | ✓ | ➕ |
| Audit/evidence prep | gather docs + tie-outs | **Audit-prep agent** (§3.8) | ✓ | ➕ |
| Budgeting & rolling forecast | build in Excel | **Planning agent** (§3.7) | — | ➕ |
| Statutory filing / e-invoicing | portal re-entry | **Compliance agent** (§3.5) + connector | ✓ | ➕ |

### Order-to-Cash (PRD 04)
| Function | Manual pain | AI treatment | Multi-sys | Status |
|---|---|---|---|---|
| Quoting / invoicing | drafting | AI quote/invoice | — | ✅ 04 |
| Collections / dunning | chasing | collections agent | — | ✅ 04 |
| Cash application | matching receipts | cash-app agent | ✓ | ✅ 04 |
| Short-pay / dispute handling | email back-and-forth | **Dispute agent** (§3.3) | ✓ | ➕ |
| Returns / credit notes (RMA) | manual processing | dispute/returns flow | — | ➕ |
| Contract → billing schedule & renewals | calendar reminders | **Contract/obligation agent** (§3.4) | ✓ | ➕ |
| Customer onboarding (KYC/credit) | docs + checks | **Party-onboarding agent** (§3.1) | ✓ | ➕ |

### Procure-to-Pay (PRD 05)
| Function | Manual pain | AI treatment | Multi-sys | Status |
|---|---|---|---|---|
| Bill capture & 3-way match | data entry | capture + match agent | ✓ | ✅ 05 |
| Fraud / duplicate detection | eyeballing | fraud sweep | — | ✅ 05 |
| Payment runs | building batches | run assistant | ✓ | ✅ 05 |
| Sourcing / RFQ to multiple vendors | email + compare | **Sourcing agent** (§3.9) | ✓ | ➕ |
| Vendor onboarding (KYB/bank/tax docs) | manual verify | party-onboarding agent | ✓ | ➕ |
| Vendor-credit / debit-memo claims | dispute emails | dispute agent | ✓ | ➕ |
| Expense & reimbursement | receipts + policy | **Expense agent** (§3.10) | ✓ | ➕ |

### Inventory (PRD 06)
| Function | Manual pain | AI treatment | Multi-sys | Status |
|---|---|---|---|---|
| Valuation / COGS | costing | method engine | — | ✅ 06 |
| Demand forecast / reorder | guesswork | forecast + reorder agent | — | ✅ 06 |
| Shrinkage / cycle count | manual counts | anomaly + count agent | — | ✅ 06 |
| Reorder→PO→receipt→bill→pay | hand-offs across modules | **macro-mission** (§4) | — | ➕ |
| Landed-cost allocation | spreadsheet | cost-allocation agent | ✓ | ➕ |

### HR & Payroll (PRD 07)
| Function | Manual pain | AI treatment | Multi-sys | Status |
|---|---|---|---|---|
| Payroll run + checks | assembly | run + anomaly agent | — | ✅ 07 |
| Policy Q&A | searching handbook | RAG | — | ✅ 07 |
| Employee onboarding/offboarding | accounts/payroll/twin setup | **HR-Ops agent** (§3.11) | ✓ | ➕ |
| Expense reimbursement (employee) | manual | expense agent | ✓ | ➕ |
| Statutory payroll filings | portal entry | compliance agent | ✓ | ➕ |

### Reporting (PRD 08)
| Function | Manual pain | AI treatment | Multi-sys | Status |
|---|---|---|---|---|
| Ad-hoc analysis | build queries | conversational analytics | — | ✅ 08 |
| Board/exec pack | assemble monthly | board-pack mission | — | ✅ 08 |
| Proactive insight | nobody watching | insight agents | — | ✅ 08 |
| Scheduled distribution to stakeholders | manual send | distribution agent (email connector) | ✓ | ➕ |

### Cross-cutting
| Function | Manual pain | AI treatment | Multi-sys | Status |
|---|---|---|---|---|
| Inbox/email triage → routing | sorting inbox | **Inbox agent** (§3.12) | ✓ | ➕ |
| Approval chasing / stuck workflows | nagging people | **Workflow agent** (§3.13) | — | ➕ |
| Document generation (contracts, letters, statements) | templates by hand | **Document agent** (§3.14) | — | ➕ |
| Notifications / smart digests | noise | role-aware routing | — | ✅ 08/09 |

## 3. New agents to add (the backlog)

> Each is a specialist agent registered in the swarm (PRD 01/10), callable from chat (PRD 09),
> runnable as a twin's skill (PRD 11), obeying approvals + the ledger contract. Multi-system ones
> depend on connectors (PRD 13).

3.1 **Data Steward / Party-Onboarding agent** — dedupe & enrich master data; validate tax IDs and
bank details against external sources; run KYC/KYB on new customers/vendors; create the record with
correct GL defaults, terms, and a credit/risk score. *Multi-system.*

3.2 **Reconciliation suite** — continuous tie-outs: AR/AP subledger↔control, inventory↔GL,
payroll↔GL, GR-IR clearing, intercompany/cross-workspace. Flags breaks with the offending entries
and proposes correcting drafts.

3.3 **Dispute / Exception agent** — handles short-pays, overpayments, chargebacks, billing disputes,
vendor-credit claims, and returns: gathers evidence across systems, drafts the response, proposes the
credit/adjustment, tracks promise-to-pay. *Multi-system.*

3.4 **Contract / Obligation agent** — reads contracts/SOWs → extracts obligations, billing
milestones, renewal dates, price escalators → builds the billing schedule and renewal reminders →
drafts renewal/upsell outreach. *Multi-system (e-sign, calendar).*

3.5 **Compliance / Filing agent** — computes tax positions, prepares returns and **e-invoicing**
submissions, files via the relevant authority connector (e.g. local e-invoice/e-faktur, Peppol),
keeps a filing calendar and evidence pack. Always human sign-off; rates stay configurable +
"validate locally." *Multi-system.*

3.6 **Treasury / Cash agent** — daily cash position across bank accounts, payment-timing and sweep
suggestions, short-horizon liquidity forecast, low-cash alerts with options. *Multi-system.*

3.7 **Planning / FP&A agent** — builds budgets from history + drivers, tracks variance, maintains a
rolling forecast, runs what-if scenarios (ties to PRD 08 §7).

3.8 **Audit-Prep agent** — assembles tie-outs, supporting documents, and variance narratives into an
auditor-ready package on demand; answers PBC-list-style requests.

3.9 **Sourcing / RFQ agent** — turns a requisition into RFQs to multiple vendors, collects and
normalizes quotes, compares on price/lead-time/terms, recommends, drafts the PO. *Multi-system.*

3.10 **Expense agent** — receipt capture → policy check → approval routing → reimbursement →
GL posting; corporate-card feed matching. *Multi-system.*

3.11 **HR-Ops agent** — end-to-end onboarding/offboarding: provision accounts, payroll, benefits,
**create or disable the employee's twin** (PRD 11), and the checklist across systems. *Multi-system.*

3.12 **Inbox agent** — watches a shared mailbox, classifies each message (bill, remittance, order,
customer query, dispute), and launches the right mission or routes to the right module/owner.
*Multi-system.*

3.13 **Workflow / Chaser agent** — detects stuck approvals and blocked tasks, nudges/escalates,
summarizes the decision for the approver, and tracks SLAs.

3.14 **Document-Generation agent** — drafts contracts, POs, customer statements, dunning letters,
remittance advices, and confirmations from templates + live data; routes to e-sign where needed.

## 4. End-to-end macro-missions (the biggest wins)

Multi-module chains that today require a human to carry work across teams. Each becomes one durable,
observable mission (PRD 01 §4b, PRD 10) with approval gates only where money or risk demands.

- **Procure-to-Pay chain:** reorder signal → sourcing/RFQ → PO → goods receipt → bill capture →
  3-way match → payment run → remittance. (Inventory → P2P → Finance)
- **Order-to-Cash chain:** CRM win → quote → order → fulfilment → invoice → cash application →
  collections → dispute handling. (CRM → O2C → Inventory → Finance)
- **Record-to-Report (close) chain:** continuous recon → accruals → close → consolidation →
  statements → board pack → distribution. (all → Finance → Reporting)
- **Hire-to-Retire chain:** onboarding → time → payroll → expenses → offboarding (+ twin lifecycle).
  (HR → Payroll → Finance)

## 5. Acceptance criteria
- Every function in §2 has a documented AI default and a manual fallback; none requires routine
  manual data entry or cross-system copy-paste on the happy path.
- Each ➕ item maps to a named agent (§3) or macro-mission (§4) and a home module.
- Multi-system items declare their connector dependency (PRD 13).
- A "coverage" view (in the Control Center) shows, per function, whether AI is enabled, its
  human-override rate, and any remaining manual-only steps — so gaps stay visible over time.

## 6. Build order (backlog priority)
1. Reconciliation suite (3.2) + Inbox agent (3.12) — highest daily toil, mostly internal.
2. Expense (3.10) + Document-gen (3.14) + Workflow chaser (3.13).
3. Party-onboarding/Data-steward (3.1) + Dispute (3.3) — need connectors (PRD 13).
4. Contract/obligation (3.4) + Sourcing (3.9) + Treasury (3.6).
5. Compliance/filing (3.5) + HR-Ops (3.11) — connector + statutory care.
6. Planning (3.7) + Audit-prep (3.8).
7. Wire the four macro-missions (§4) as reusable, schedulable templates.
