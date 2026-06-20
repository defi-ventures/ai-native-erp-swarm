# PRD 06 — Inventory (AI-Native)

> **Depends on:** PRD 00, 01, 03 (Finance). Serves O2C fulfillment and P2P receiving.
> Check whether existing SCM already does inventory *accounting* (valuation + COGS) or only
> logistics; if only logistics, this module supplies the financial half plus AI forecasting.

---

## 1. Purpose
Track stock **quantity and value**, post correct GL on every movement (COGS on sale), and use AI to
forecast demand, optimize reorders, and catch shrinkage.

## 2. Traditional spine
`warehouses`, `stock_levels` (on_hand/reserved), `stock_movements` (RECEIPT/ISSUE/ADJUSTMENT/
TRANSFER, signed qty, unit_cost, source doc, `journal_entry_id`), `valuation_layers` (FIFO) or
running average. **v1 = Weighted Average** (simplest correct); FIFO as upgrade. Recipes: receipt →
Dr Inventory / Cr GR-IR; issue → Dr COGS / Cr Inventory; adjustment → Inventory vs adjustment expense.

## 3. AI & Agents in Inventory ⚑

### 3.1 Demand Forecasting & Reorder Agent (background)
Forecasts demand per item from sales history + seasonality + lead times; proposes **reorder points
and quantities**, and can draft POs (handing to P2P `draft_po`) when stock will breach the point.
Execution (the PO/payment) stays human-approved. Tools: `inventory.forecast_demand`,
`inventory.suggest_reorder`.

### 3.2 Shrinkage / anomaly detection
Flags negative drift between expected and counted stock, unusual adjustment patterns, and items
with margin erosion. Evidence attached; never auto-adjusts the books.

### 3.3 Item master intelligence
- **SKU normalization & dedupe:** detect duplicate/variant items from messy data; propose merges.
- **Auto-classification:** category, UoM, and GL account suggestions for new items.
- **Natural-language stock queries** via the Knowledge agent ("what's low and slow-moving in the
  Jakarta warehouse?").

### 3.4 Cycle-count assistant
Prioritizes which items to count (ABC + risk), and reconciles count results into approved
adjustment entries.

## 4. Tools registered
`forecast_demand`, `suggest_reorder`, `record_movement` (receipt/issue/adjust → draft/approval),
`propose_adjustment`, read tools `get_stock`, `get_valuation`. Movements post via the ledger contract.

## 5. Acceptance criteria
- Valuation report total **equals** the Inventory GL account balance at all times.
- Selling stock posts COGS at the correct method-based cost; average-cost recalculation is unit-tested.
- Reorder suggestions are explainable; resulting POs still require approval.
- Stock can't go negative without explicit override; every qty change has a `stock_movements` row.

## 6. Build order
1. Warehouses + stock levels + dashboard. 2. Manual movements + GL posting. 3. Weighted-average
valuation reconciling to GL. 4. Wire P2P receipts / O2C issues. 5. Demand forecast + reorder agent.
6. Shrinkage anomaly + cycle-count assistant. 7. Item-master AI (dedupe/classify). 8. FIFO (optional).

---

## 7. Conversational, swarm & twin operation
**Driven by chat (PRD 09):** "what's low and slow-moving in Jakarta?", "reorder what we need for next
month", "investigate the shrinkage on SKU-123" — forecasts, reorder plans, and adjustment drafts
render for review.

**Long-running & scheduled missions (PRD 01 §4b, PRD 10):**
- *Nightly:* recompute demand forecast and reorder points from sales + lead times.
- *Reorder mission:* when stock will breach the point, draft POs and hand to P2P (`draft_po`) — the
  PO/payment stays human-approved.
- *Cycle-count prioritization* (ABC + risk) on a schedule.

**Twins that work here (PRD 11):** Inventory manager's twin runs reorder planning and count
scheduling; Warehouse lead's twin reconciles counts into draft adjustment entries.

**More AI:** stockout/overstock risk alerts; substitution/kitting suggestions; supplier lead-time
learning; markdown suggestions for slow movers. **Manual + audit always:** every movement and
valuation is hand-doable, ties to the GL, and is fully attributed.

---

## 8. Advanced AI (frontier) — Inventory
The aim: stock plans itself; receiving and counting happen by photo and voice; a human approves POs.

**Autonomous replenishment (closed loop).** Demand-sense → reorder-point breach → **draft PO** →
hand to P2P → (human approves) — a standing mission that keeps stock optimal without manual planning.
**Multi-echelon / multi-warehouse** optimization with **service-level-based safety stock**.

**Demand forecasting with external signals.** Blends sales history with seasonality, promotions,
holidays (e.g. Eid/Lebaran demand spikes), and market signals via connectors (PRD 13/15).

**Vision-based receiving & counting.** Photograph a pallet/shelf or scan barcodes/QR (GS1) →
**count by image** (PRD 01 §13); photo-based **defect/quality checks**; cycle counts from pictures.

**Lot / serial / expiry (FEFO).** Track lots, serials, and shelf-life; **expiry and shelf-life
alerts**; FEFO picking suggestions; recall tracing.

**Dynamic markdown & disposition.** Slow-mover detection → markdown/bundle/transfer suggestions to
clear stock; **landed-cost allocation** across freight/duty.

**Stockout-risk simulation** and supplier **lead-time learning**; continuous **inventory↔GL
reconciliation** (valuation ties to the ledger).

**Open & multimodal.** Import/export item master, stock levels, movements, valuation in
**CSV/JSON/MD** (PRD 15); **interop** with **SAP MM**, **EDI 856 ASN**, GS1, and WMS/3PL; voice stock
moves and photo receiving via multimodal. **Skills** (PRD 16): "reorder planning", "cycle-count run".
