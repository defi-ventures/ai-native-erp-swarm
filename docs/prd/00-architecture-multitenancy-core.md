# PRD 00 — Architecture, Multi-Tenancy & Core

> **Read first.** Defines tenancy, the shared data model, the **Ledger Posting Contract** (§7),
> and the **Tool Registry** (§8) that makes the system agent-native. Every other PRD assumes these.

---

## 1. Architectural decision

**A modular monolith.** One Next.js app, one PostgreSQL database, modules separated by folder
and schema boundary — not by network boundary. The ERP's defining trait is one ledger and one
master-data set updated inside single DB transactions; microservices fight that. Modules stay
logically separate and can be extracted later, but ship as one deployable app.

## 2. Recommended stack
- **Framework:** Next.js (App Router) + TypeScript; Server Actions for mutations.
- **DB:** PostgreSQL (Supabase recommended) + **pgvector** for embeddings (PRD 01).
- **ORM/migrations:** Drizzle or Prisma; migrations committed and immutable once shipped.
- **UI:** Tailwind + shadcn/ui; TanStack Table.
- **Auth & RBAC:** Supabase Auth + Postgres **Row-Level Security**.
- **Money:** `NUMERIC(18,4)` in PG; `decimal.js` or integer minor units in TS. **Never floats.**
- **Validation:** Zod, shared client/server — *also reused as agent tool schemas* (§8).
- **Jobs:** Postgres-backed queue (pg-boss) / Supabase cron for scheduled agents.

### Repo layout
```
/app                      # routes (UI per module)
/modules
  /core                   # this PRD: tenancy, master data, ledger, tool registry
  /ai                     # PRD 01: gateway, agent runtime, RAG, approvals
  /onboarding             # PRD 02
  /finance /order-to-cash /procure-to-pay /inventory /hr-payroll /reporting
/db/schema  /db/migrations
/lib        # money, dates, ids, rbac, tool registration helpers
/docs/prd
```
**Rule:** only `core` owns master data + the ledger. Modules mutate financial state **only**
through `postJournalEntry()` (§7) and expose their service functions as **tools** (§8).

## 3. Multi-tenancy: Account → Workspace

Two levels. This is the central change for the SaaS model.

```
accounts(                       -- the CLIENT who buys (billing/tenant boundary)
  id, name, plan,               -- FREE | STARTER | GROWTH | ENTERPRISE
  billing_status, ai_spend_cap_monthly, created_at
)
account_users(                  -- account-level (billing/admin) membership
  id, account_id, user_id, account_role   -- OWNER | BILLING_ADMIN | MEMBER
)
workspaces(                     -- an isolated ERP environment under an account
  id, account_id, name, slug,
  base_currency, fiscal_year_start_month,
  industry,                     -- drives onboarding templates (PRD 02)
  status,                       -- SETUP | ACTIVE | SUSPENDED
  ai_config_id,                 -- per-workspace AI settings (PRD 01)
  created_at
)
users(id, email, full_name, created_at)        -- mirrors auth provider
memberships(                    -- per-WORKSPACE role (operational access)
  id, workspace_id, user_id, role, created_at
)
```

- **One account → many workspaces** (e.g. separate legal entities, brands, or test vs prod).
- **All business data carries `workspace_id`** and is isolated at the workspace level.
- **Account owners** manage billing, plan, workspace creation, and the account-wide AI spend
  cap; **operational data access** is always via workspace `memberships` + RLS.
- Cross-workspace reporting is opt-in and account-admin-only (e.g. group dashboards).

### RLS model
- Every business table: `workspace_id UUID NOT NULL`.
- Policy: row visible iff `EXISTS (membership where user = auth.uid() and workspace_id = row.workspace_id)`, with role gating per action.
- `current_workspace()` helper resolves the active workspace from session/header.

## 4. Roles
Workspace roles: `OWNER`, `ADMIN`, `ACCOUNTANT`, `SALES`, `PURCHASING`, `INVENTORY`, `HR`,
`ANALYST`, `VIEWER`. Account roles: `OWNER`, `BILLING_ADMIN`, `MEMBER`. Sensitive actions
(post journal, close period, run payroll, **approve an AI-proposed action**) are role-gated.

## 5. Core master data
(Identical financial semantics regardless of AI; AI reads/writes these only via tools.)

```
accounts_coa(id, workspace_id, code, name, type, subtype, normal_balance,
             parent_account_id, is_active)        -- Chart of Accounts
customers(id, workspace_id, name, email, billing_address, tax_id,
          ar_account_id, payment_terms_days, crm_ref, ai_credit_score)
vendors(id, workspace_id, name, email, billing_address, tax_id,
        ap_account_id, payment_terms_days, ai_risk_flag)
items(id, workspace_id, sku, name, description, type, uom,
      sales_price, purchase_cost,
      income_account_id, expense_account_id, inventory_account_id, is_active)
tax_codes(id, workspace_id, name, rate, type, collected_account_id, paid_account_id)
doc_sequences(id, workspace_id, doc_type, prefix, next_number, padding)
```
> `crm_ref` bridges to the existing CRM (CRM owns the relationship; ERP owns the financial
> party). `ai_*` fields are AI-derived signals (see module PRDs), always explainable + overridable.

CoA `normal_balance`: ASSET & EXPENSE = DEBIT; LIABILITY, EQUITY, INCOME = CREDIT.

## 6. Cross-cutting requirements
- **Audit log** for every create/update/post/void/approve — **including the actor type**
  (`HUMAN | AGENT`) and, for agents, the `agent_run_id`.
- **No hard deletes** of financial documents; posted journals immutable (reverse, don't edit).
- **Idempotency keys** on all posting functions (retried Server Action ≠ double post).
- Accounting events use `date` (period governs the books, not wall clock).
- **Single base currency per workspace** in v1; design the field, defer FX.

## 7. The Ledger Posting Contract ⚑

Every financial event — whether triggered by a human click or an approved agent action —
becomes a **balanced journal entry** through one function. **No module and no agent writes
`journal_lines` directly.**

```
journal_entries(id, workspace_id, entry_no, date, memo,
  source_module, source_doc_type, source_doc_id,
  status,                 -- DRAFT | POSTED | VOID
  created_by_type,        -- HUMAN | AGENT
  created_by, agent_run_id,
  posted_at, posted_by)
journal_lines(id, journal_entry_id, workspace_id, account_id,
  debit NUMERIC(18,4) DEFAULT 0, credit NUMERIC(18,4) DEFAULT 0,
  party_type, party_id, item_id, memo)
```

```ts
// modules/core/ledger.ts
async function postJournalEntry(tx, {
  workspaceId, date, memo, sourceModule, sourceDocType, sourceDocId,
  createdByType, createdBy, agentRunId?,
  lines: Array<{ accountId, debit?, credit?, partyType?, partyId?, itemId?, memo? }>
}): Promise<JournalEntry>
```
**Invariants (reject otherwise):** (1) `sum(debit)==sum(credit)` to 4 dp; (2) each line debit-XOR-credit, non-zero; (3) ≥2 lines; (4) `date` in an **open** period; (5) runs **inside the same transaction** as the originating document.

**Standard recipes** (referenced by every module): invoice raised → Dr AR / Cr Income+Tax;
payment received → Dr Bank / Cr AR; bill received → Dr Expense/Inventory+Tax / Cr AP; bill paid
→ Dr AP / Cr Bank; goods received → Dr Inventory / Cr GR-IR; sale shipped → Dr COGS / Cr
Inventory; payroll → Dr Wage/Employer-tax exp / Cr Wages+Tax payable.

## 8. The Tool Registry ⚑ (what makes the system agent-native)

Every meaningful operation is registered as a **tool**: a typed, RBAC-checked, auditable
function that **both humans (via UI) and agents (via the LLM) invoke through the same path.**
This is the security spine of the AI layer — agents can do *only* what tools allow.

```ts
registerTool({
  name: 'finance.create_invoice',
  description: 'Create a draft customer invoice from line items',
  input: z.object({ customerId: z.string(), lines: z.array(...) }),  // Zod = LLM schema
  output: z.object({ invoiceId: z.string(), total: z.number() }),
  requiredRole: 'SALES',
  mutates: true,                 // mutating tools obey the approval policy (PRD 01 §6)
  sideEffects: ['gl_post'],      // declares ledger impact
  handler: async (ctx, input) => { /* runs inside workspace + RLS + ledger contract */ },
});
```
Registry rules:
- Tool handlers **always** receive `ctx` = `{ workspaceId, actorType, actorId, agentRunId? }` and run under that workspace's RLS + role checks. Same code path for UI and agent.
- `mutates: true` tools, when called **by an agent**, produce a **proposed action** for approval
  unless the workspace policy auto-approves them (PRD 01 §6). Called by a human in the UI, they
  execute directly (still RBAC-gated).
- Read tools (`mutates:false`) power querying/analytics with no approval friction.
- Every tool invocation is traced (PRD 01 §8) and audit-logged with actor type.

Each module PRD lists the tools and agents it contributes. PRD 01 defines how they run.

## 9. Build order
1. accounts / workspaces / users / memberships + Supabase Auth.
2. RLS + `current_workspace()`; account vs workspace role checks.
3. Chart of Accounts + seedable default CoA.
4. `journal_entries`/`journal_lines` + `postJournalEntry()` + invariant tests.
5. Master data CRUD (customers, vendors, items, tax codes) **registered as tools** from day one.
6. Tool registry + audit log with actor type. (PRD 01 consumes it next.)

## 10. Acceptance criteria
- One account can create ≥2 workspaces; data in one is invisible from the other (RLS proven).
- Unbalanced / closed-period journal entries are rejected (human or agent origin).
- A tool called by an agent and the same tool called by a human hit identical validation/RLS.
- Audit log distinguishes HUMAN vs AGENT actors and links agent actions to their run.
