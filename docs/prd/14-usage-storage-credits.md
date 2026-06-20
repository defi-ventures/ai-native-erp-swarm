# PRD 14 — Usage, Storage & AI Credits

> **Depends on:** PRD 00 (account/workspace, plans), PRD 01 §3 (AI gateway cost metering), PRD 13
> (storage connector), PRD 10 (Control Center surfaces). Gives the user a clear, always-visible
> answer to **"how much storage do I have left, and how many AI credits can I use?"** — plus the
> controls to manage both.

---

## 1. Purpose
Make consumption legible and controllable. Two metered resources matter to users:
**storage space** (documents, attachments, embeddings, exports) and **AI credits** (the spend that
powers agents, missions, and analytics). Both are shown per workspace and rolled up to the account,
with entitlements, forecasts, alerts, caps, and top-up.

## 2. AI credits

### 2.1 Model
Abstract token cost into **credits** so users reason in one currency, not tokens-per-model.
- The account holds a **credit balance** = plan allotment (monthly) + purchased top-ups + rollover
  (per plan rules).
- **Gateway meters every call** (PRD 01 §3 `ai_requests`) → converts model token cost to credits →
  debits the account ledger, tagged to the workspace, agent/mission, and module that spent them.
- **BYO-key** (PRD 01 §3): calls on a workspace's own provider key **don't consume platform
  credits** (or consume at a reduced platform fee) — shown explicitly so the saving is visible.

```
credit_ledger(id, account_id, workspace_id?, delta,        -- + grant/top-up, - consumption
  reason, ref_type, ref_id, model, tokens, created_at)     -- ref => agent_run/mission/request
credit_balances(account_id, period, granted, consumed, purchased, rollover, remaining)  -- view
plan_entitlements(plan, monthly_credits, storage_gb, rollover_pct, overage_policy)
```

### 2.2 What the user sees
- **Balance & burn:** credits remaining this period, consumed so far, and a **forecast** —
  "at current burn, credits last ~12 days."
- **Breakdown:** by workspace, by module, by agent/mission, over time; **"most expensive missions"**
  so cost has a face.
- **Per-workspace allocation:** an account admin can cap or allocate a slice of the pool to each
  workspace (defaults to shared pool).

### 2.3 Controls
- Monthly/period **spend cap** per workspace (reuses `ai_spend_cap`, PRD 00/01) and optional
  per-agent caps.
- **Auto-top-up** toggle (buy N credits when balance < threshold) with a hard monthly ceiling.
- **Threshold alerts** at 75 / 90 / 100% to the right roles.
- **Graceful degradation** when low/empty: route to the cheaper `fast_model`, queue non-urgent
  missions, or block new agent work — never silently fail a financial action mid-flight. The user is
  told clearly and offered top-up.

## 3. Storage

### 3.1 What counts
Uploaded documents & attachments, AI-extracted artifacts, generated files/exports (PDFs, packs),
the **embedding/vector index** (PRD 01 §5), and retained audit/trace data (per retention policy).

```
storage_objects(id, workspace_id, kind, bytes, source_module, created_at)   -- rollup source
storage_usage(workspace_id, period, bytes_used, by_kind jsonb)              -- view
```

### 3.2 What the user sees
- **Used vs available** against the plan's `storage_gb`, per workspace and per account, with a
  simple bar and a by-type breakdown (documents / embeddings / exports / audit).
- **Trend** and a forecast to the limit.

### 3.3 Controls
- **Retention policies** per kind (e.g. auto-archive raw scans after N months; keep extracted data).
- **AI-assisted cleanup:** a steward suggestion — "12 GB of duplicate scanned bills; archive the
  originals, keep the extracted records?" — actioned with approval.
- **Archive / cold tier** for old documents (cheaper, slower) to stay under the cap without deletion.
- Alerts at thresholds; near-limit, suggest cleanup or upgrade rather than blocking ingestion.

## 4. Plans & entitlements
Each plan (FREE / STARTER / GROWTH / ENTERPRISE, PRD 00) maps to `monthly_credits`, `storage_gb`,
`rollover_pct`, and an `overage_policy` (block vs auto-top-up vs metered overage). Usage is always
shown **against entitlement** so the value/limit is obvious.

## 5. Visibility surfaces
- **Top-bar glance:** a compact "credits • storage" indicator in the workspace shell (PRD 09),
  turning amber/red near limits.
- **Usage dashboard:** full breakdowns + forecasts + controls, in the **Control Center** (PRD 10)
  and in **Account → Billing** (account-level rollup, plan, top-ups, invoices).
- **Inline nudges:** when a mission would exceed the cap, the chat says so up front and offers
  options (proceed within budget, top up, or downgrade model).

## 6. Acceptance criteria
- A user can see, for the current period: credits granted / consumed / remaining (with forecast) and
  storage used / available — per workspace and rolled up to the account.
- Every credit debit traces to the agent_run/mission/request that caused it; the ledger sums to the
  displayed balance.
- BYO-key usage is excluded from (or discounted in) platform credit consumption and shown as such.
- Hitting a cap degrades gracefully (cheaper model / queue / block) with a clear message and top-up
  path; no financial action is left half-done.
- Storage breakdown by type reconciles to the rollup; cleanup/archive actions are approval-gated and audited.
- Entitlements display against the active plan; overage follows the plan's policy.

## 7. Build order
1. Credit ledger + gateway → credit conversion + per-period balances. 2. Usage breakdown (by
workspace/module/agent) + forecast. 3. Caps, alerts, graceful degradation, auto-top-up. 4. Storage
rollup + used/available + by-type. 5. Retention/archive + AI cleanup suggestions. 6. Plan
entitlements mapping. 7. Visibility surfaces (top-bar glance, Control Center dashboard, Billing).
