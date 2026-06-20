# Start here

This folder is your project. Two things matter:
- AGENTS.md  → the rules your AI coding agent reads automatically.
- docs/prd/  → the 17 specs (00–16) + README index.

## What to type in Goose (copy-paste)

### 1) First message (run once — builds the foundation)
Read AGENTS.md, then docs/prd/README.md, then docs/prd/00-architecture-multitenancy-core.md
and docs/prd/01-ai-agent-platform.md.

Build ONLY Phase 0 — the foundation as enforceable code, not features:
1. Scaffold the repo per the stack in AGENTS.md (Next.js + TypeScript, Drizzle, Postgres/Supabase,
   Tailwind + shadcn, Zod, pg-boss).
2. Two-level tenancy schema (Account -> Workspace) + memberships + RLS helpers (docs/prd/00 §3-4).
3. Master-data + chart-of-accounts schema (docs/prd/00 §5).
4. Ledger: journal tables + postJournalEntry() with ALL invariants (docs/prd/00 §7).
5. Tool registry (docs/prd/00 §8): registerTool, ctx threading, RBAC + audit.
6. AI gateway skeleton (OpenAI/Anthropic-compatible) + agent runtime + approval queue (docs/prd/01 §3,§4,§6).
Then write tests for every Acceptance Criteria in docs/prd/00 §10 and docs/prd/01 §11 and make them pass.
Do NOT build any business module yet. When done, run the tests and summarize what passes.

### 2) Each later module (new session each time; change the two marked lines)
Read AGENTS.md, then docs/prd/00 §7 and §8, then docs/prd/01 §4, §6 and §7.
Then read docs/prd/03-finance-accounting.md.                    <-- change: target PRD file
Build ONLY the Finance & Accounting module.                     <-- change: module name
Import the existing postJournalEntry, tool registry, schema, RLS helpers, and AI gateway — do NOT
reimplement them. Every financial write goes through postJournalEntry in one transaction; every
operation is a registered tool; mutating agent actions route to the approval queue; money movement
and period close always need a human. Build schema additions, tools, agents, AND manual UI screens.
Then write tests from this module's Acceptance Criteria (incl. a smoke test: an invoice posts and
the trial balance still nets to zero) and make them pass. Summarize what passes.

## Module order
00+01 (first message) -> 09 -> 02 -> 03 -> 10 -> 04 -> 05 -> 06 -> 07 -> 08 -> 11 -> 12 -> 13 -> 14 -> 15 -> 16
