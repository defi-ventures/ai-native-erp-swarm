# PRD 08 — Reporting & Conversational Analytics (AI-Native)

> **Depends on:** all modules (reads, never writes) + PRD 01 §9 (semantic layer). The payoff layer:
> ask the ERP anything in plain language, get GL-correct answers, and let proactive agents surface
> what matters without being asked.

---

## 1. Purpose
Turn the integrated data into decisions: conversational analytics grounded in the ledger, proactive
insight agents, auto-generated executive/board packs, and scenario modeling — all role-scoped and
multi-tenant.

## 2. Design principles
- **Read-only.** Reporting queries; it never mutates.
- **GL-sourced truth.** Financial figures come from `journal_lines` via governed metrics
  (PRD 01 §9), never recomputed or hallucinated — every answer ties to the books.
- **Drill-down + citations everywhere.** Each KPI/answer links to source records.
- **Role-scoped** via the same RBAC/RLS; account-admins can opt into **cross-workspace** group views.
- **Performance:** SQL/materialized views; index `workspace_id`, `date`, `account_id`, `party_id`.

## 3. Conversational analytics ⚑ (headline)
A chat surface where anyone asks "what was gross margin by product last quarter?" or "which
customers are slipping on payments?":
1. The NL→metric agent maps the question to **governed metrics + dimensions** (PRD 01 §9), not raw
   SQL, eliminating a class of wrong answers.
2. Returns a **number + chart + plain-language narrative + drill-through**, and shows the metric
   definition used.
3. Free-form text-to-SQL is available only to ANALYST+ in a **sandboxed, read-only, row-limited**
   mode that always displays the generated SQL for inspection.
Tools: `report.answer_metric`, `report.build_chart`, `report.run_sandbox_sql` (gated).

## 4. Dashboards (curated)
- **Executive overview:** cash, revenue (MTD/QTD/YTD vs prior), gross margin, AR/AP outstanding,
  net income trend, inventory value, headcount cost.
- **Financial** (P&L, BS, Cash Flow, TB, aging — surfaced from Finance with comparatives).
- **Sales** (revenue by customer/item, quote→cash conversion, DSO, open orders).
- **Purchasing** (spend by vendor/category, open POs, match exceptions, DPO).
- **Inventory** (stock value, turnover, slow/low stock, valuation-to-GL tie-out).
- **People** (headcount, labor % of revenue, cost by dept, leave liability).

## 5. Proactive Insight Agents (background)
Scheduled agents that **push** findings instead of waiting to be asked:
- **Daily/weekly digest:** "3 things to know" — anomalies, trends, things needing attention,
  written in plain language with links.
- **Threshold watchers:** cash below X, margin drop, AR aging deterioration, budget overrun →
  notify the right role.
- **Auto board/exec pack:** generate a monthly narrative pack (commentary + charts + variance
  explanations) as a draft for review/export (PDF/slides). Tool: `report.generate_board_pack`.

## 6. Cross-module KPIs (only an integrated ERP can compute)
Cash conversion cycle (DSO + DIO − DPO), gross margin by product (O2C + Inventory), revenue per
employee (O2C + HR), working capital. These prove true integration.

## 7. Scenario & what-if
LLM + model: "what if our top customer pays 30 days late and we hire two engineers?" → projects
cash/P&L impact from current data + the forecasting tools (Finance §3.6). Clearly labeled as a
projection, with assumptions shown.

## 8. Data approach
1. SQL views per report (`v_pnl`, `v_ar_aging`, `v_inventory_valuation`, `v_sales_by_customer`, …)
   feeding the governed `metrics` registry.
2. Materialize expensive views; scheduled refresh; show "as of" timestamps.
3. Reporting reads views/metrics only.

## 9. Acceptance criteria
- Every financial figure reconciles to the GL (dashboard revenue == P&L revenue for the same range).
- Conversational answers cite the metric definition + source records and respect role/workspace scope.
- Sandbox SQL is read-only, row-limited, and never crosses workspace boundaries.
- Proactive digests link to evidence; thresholds notify the correct roles.
- Board pack is generated as a reviewable draft, not auto-published.

## 10. Build order
1. SQL views + governed metrics for core financials. 2. Executive dashboard. 3. Conversational
analytics over metrics. 4. Sales/Purchasing/Inventory/People dashboards. 5. Proactive insight +
threshold agents. 6. Auto board pack + scenario modeling. 7. Export/scheduling + sandbox SQL.

---

## 11. Swarm & twin operation
The conversational analytics surface (§3) is the same chat shell as PRD 09 — answers come from
governed GL metrics, with drill-through and citations. **Proactive insight agents** (§5) run as
**scheduled swarm missions** (PRD 01 §4b, PRD 10): the daily digest, threshold watchers, and the
**monthly board-pack mission** generate reviewable drafts. **Analyst twins** (PRD 11) build recurring
packs and answer data questions in their owner's voice, within that owner's data access. Everything
is read-only, role/workspace-scoped, and fully attributed; the auto board pack is always a draft for
human review, never auto-published.

---

## 12. Advanced AI (frontier) — Reporting & Conversational Analytics
The aim: an autonomous analyst that not only answers but **investigates, explains, recommends, and
distributes** — by voice or chat — across internal and external data.

**Autonomous "why" investigation (root-cause).** Beyond "what happened": the analyst agent chains
queries across modules to find drivers ("margin fell 2pts → driven by SKU-123 COGS up 9% → supplier
X price increase on 12 May"), all GL-sourced and cited.

**Prescriptive, not just descriptive.** Pairs findings with **recommended actions** ("offer Acme a
deposit term", "reorder SKU-123 now") that can be launched as missions (PRD 01/10) with approval.

**Blended internal + external data.** Joins ERP metrics with imported datasets and external feeds
(benchmarks, market, FX) via connectors (PRD 13/15) for richer context.

**Voice & multimodal.** Ask by voice; get a **spoken daily brief** (PRD 01 §13). Paste a **screenshot
of a report from another tool** → "replicate this against our data" → rebuilt natively.

**Audience-tailored, auto-distributed packs.** Generate board / bank / investor / ops versions of a
report and **export to PDF, PPTX, MD, CSV, JSON** (PRD 15); scheduled distribution to stakeholders via
the email connector; embeddable analytics + share links.

**Open & extensible.** Push governed metrics to BI tools (Power BI / Tableau / Looker) and expose an
**OData feed**; **expose analytics as an MCP server** (PRD 16) so external agents can query the
business in natural language. **Skills** (PRD 16): "board-pack build", "weekly KPI brief".
