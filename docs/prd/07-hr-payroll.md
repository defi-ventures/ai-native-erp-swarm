# PRD 07 — HR & Payroll (AI-Native, Lite)

> **Depends on:** PRD 00, 01, 03 (Finance). Keep v1 thin. ERP-critical part: payroll posts to the
> GL. Statutory tax is region-specific — keep the tax engine **pluggable/configurable**, never
> hardcoded, and tell the user to validate against local rules / a licensed provider for real filings.

---

## 1. Purpose
Hold employee records, capture time, run payroll, post labor cost to the books, and use AI to catch
payroll errors, answer policy questions, and explain pay.

## 2. Traditional spine
`employees` (pay_type, base_pay, tax_profile), `time_entries`, `leave_balances`, `pay_components`
(EARNING/DEDUCTION/EMPLOYER_CONTRIBUTION/TAX with `calc_method` incl. RATE_TABLE/FORMULA),
`payroll_runs`, `payslips/payslip_lines`. Run **POST** posts one balanced JE: **Dr Wage Expense +
Employer-contribution Expense / Cr Wages Payable (net) + Tax Payable + deduction liabilities.** Net
pay + remittances paid via Finance. **Rates live in config/RATE_TABLE or an external service.**

## 3. AI & Agents in HR/Payroll ⚑

### 3.1 Payroll Run Anomaly Check (pre-post)
Before a run posts, the agent compares it to prior runs and flags outliers — a salary 10× normal, a
missing employee, an unusual overtime spike, a new bank account on a payee. Drafts an exception list;
**posting always requires human approval.** Tool: `payroll.check_run`.

### 3.2 HR Policy Q&A (RAG)
Employees/managers ask the Knowledge agent about leave, benefits, and policy; answers cite the
handbook (PRD 01 RAG), workspace-scoped. No PII leakage across employees (role-aware retrieval).

### 3.3 Payslip explainer
Plain-language "why is my net pay different this month?" → itemized, sourced from payslip lines.

### 3.4 Onboarding & time assistance
Drafts onboarding checklists; nudges missing timesheets; classifies/normalizes time entries;
suggests leave approvals based on balances + policy (manager approves).

### 3.5 Labor-cost insight
Feeds Reporting: cost by department, overtime trends, labor as % of revenue, leave liability — with
narrative ("overtime up 18% in Ops, concentrated in two weeks").

## 4. Tools registered
`run_payroll` (draft), `check_run`, `post_payroll` (approval — always human), `answer_policy`,
`explain_payslip`, read tools `get_headcount_cost`, `get_leave_liability`. Posting via ledger contract.

## 5. Acceptance criteria
- Posted run produces a balanced JE; labor cost hits the P&L for the period.
- Net pay per payslip = gross − deductions − tax; run totals = sum of payslips.
- Rates come from configuration, not hardcoded constants; UI shows a "validate locally" disclaimer.
- Anomaly check runs before posting; nothing posts without approval; paying net clears Wages Payable to zero.
- Policy Q&A respects role-based access; no cross-employee PII leakage.

## 6. Build order
1. Employee master. 2. Pay components + configurable rates. 3. Run calc engine + review.
4. Anomaly check. 5. GL posting (approval). 6. Payslip PDFs + explainer. 7. Time/leave + approvals.
8. Policy RAG + labor-cost insights.

---

## 7. Conversational, swarm & twin operation
**Driven by chat (PRD 09):** "run payroll for this period", "explain my payslip", "how much leave do
I have left?" — the draft run and exceptions render for review; **posting payroll is always an
explicit human approval** (no autonomous payroll, PRD 11 §6).

**Long-running & scheduled missions (PRD 01 §4b, PRD 10):**
- *Pre-payroll anomaly check* scheduled before each run (variance vs prior, missing/extra staff,
  changed payee bank details).
- *Onboarding mission* per new hire (checklist, doc generation drafts).
- *Timesheet-nudge sweep* for missing entries.

**Twins that work here (PRD 11):** Payroll admin's twin assembles the run and flags anomalies (a
human posts); HR generalist's twin answers policy (RAG) and drafts onboarding; a manager's twin
drafts leave approvals. Role-aware retrieval prevents cross-employee PII leakage.

**More AI:** comp-benchmark suggestions; document generation (offer letters, contracts) as drafts;
attrition-risk signals (privacy-guarded, advisory only). **Manual + audit always:** runs are
hand-doable; rates stay configurable with a "validate locally" disclaimer; every action attributed.

---

## 8. Advanced AI (frontier) — HR & Payroll
The aim: employees self-serve by chat/voice; payroll assembles and checks itself; a human posts.
**Privacy and fairness are first-class** — see guardrails below.

**Conversational HR self-service.** Employees ask (chat or voice, PRD 01 §13): "how much leave do I
have?", "explain my payslip", "request 3 days off next week" → answered/actioned within policy
(manager approves where needed), with role-aware retrieval so no cross-employee PII leaks.

**Self-maintaining payroll.** The run assembles from time + master data; the anomaly agent checks it;
a **statutory-change watcher** flags rate/threshold updates from regulatory feeds (human confirms
before rates change — never silent). **Posting is always an explicit human approval** (no autonomous
payroll, PRD 11 §6).

**Document & ID understanding.** Extract from contracts, certificates, and ID documents
(employee KYC) via multimodal; photographed/dictated timesheets and receipts.

**Recruiting & onboarding orchestration.** Draft JDs, screen applications, and run end-to-end
onboarding/offboarding across systems (accounts, payroll, benefits, **twin create/disable**, PRD 12
§3.11). **Bias guardrails apply** to any screening/ranking.

**Workforce analytics (guarded).** Attrition-risk and skills-gap signals as **advisory, aggregate,
privacy-preserving** insights — never automated adverse actions on individuals.

**Open & multimodal.** Import/export employees, time, and payroll registers in **CSV/JSON/MD**
(PRD 15); **interop** with **SAP SuccessFactors / HCM**, payroll providers, and statutory portals
(PRD 13/15). **Skills** (PRD 16): "onboarding", "payroll pre-flight check".

**Guardrails ⚑** — sensitive-data minimization and role-scoped access; **no autonomous adverse
employment decisions**; bias monitoring on any AI ranking; statutory calculations stay configurable
with a "validate locally / licensed provider" disclaimer; consent for any personal-data learning
(ties to twin governance, PRD 11 §6).
