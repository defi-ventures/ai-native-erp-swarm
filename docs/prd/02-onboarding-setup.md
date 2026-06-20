# PRD 02 — AI-Native Onboarding & Setup

> **Depends on:** PRD 00, PRD 01. Goal: a non-accountant gets a correctly-configured workspace
> with chart of accounts, taxes, items, opening balances, and roles in **minutes, by talking and
> uploading — not by filling a 40-field form.**

---

## 1. Purpose

Collapse the hardest part of ERP adoption — initial configuration — into a guided, AI-driven
flow. Three on-ramps, usable together: **conversational setup**, **import from prior system**,
and **document-driven discovery**. The output is a ready-to-operate workspace plus a punch list
of anything that needs human confirmation.

## 2. The on-ramps

### 2.1 Conversational setup agent
A chat-style wizard (the **Setup Agent**) interviews the business:
- "What does your business do? Service, retail, distribution, mix?" → infers `industry`.
- Country/base currency, fiscal year start, team size, whether they hold inventory, whether they
  run payroll.
From the answers it **generates a tailored configuration** and explains each choice:
- A **Chart of Accounts** from an industry template, pruned/extended to fit.
- **Tax codes** for the jurisdiction (rates as editable config, with a "verify with your
  accountant" flag — never assert statutory correctness).
- **Roles** to invite (suggests who needs ACCOUNTANT vs SALES, drafts invite emails).
- **Enabled modules** (e.g. skip Inventory for a pure-services firm).
- Sensible **doc number formats** and **payment terms**.
Everything is presented as a reviewable plan the user approves (uses PRD 01 approval pattern).

### 2.2 Import-from-prior-system agent
Most SMBs migrate from QuickBooks/Xero/spreadsheets.
- Upload a **trial balance / CoA export / customer & vendor lists / item lists** (CSV/Excel) or a
  PDF financial statement.
- The **Migration Agent** maps columns, **classifies each account** to a type/subtype, matches to
  the template CoA, and detects customers, vendors, and items.
- Proposes **opening balances** as a single balanced opening journal entry (with a suspense
  account for anything that doesn't tie), shown for approval before posting.
- Flags ambiguities ("3 accounts look like 'Bank' — which is your main operating account?").

### 2.3 Document-driven discovery
- Drop in a batch of **recent invoices, bills, bank statements, contracts**.
- Extraction agent (PRD 01 §3 `ai.extract`) populates **vendors, customers, items, and typical
  GL coding** from real documents, so the workspace is pre-seeded with the entities the business
  actually uses — not an empty shell.

## 3. Data model
```
onboarding_sessions(id, workspace_id, status, mode, transcript jsonb,
                    proposed_config jsonb, created_at)
setup_templates(id, industry, coa jsonb, tax_defaults jsonb, modules jsonb, metrics jsonb)
import_jobs(id, workspace_id, source_kind, file_ref, mapping jsonb,
            detected jsonb, status, opening_journal_entry_id)
setup_checklist(id, workspace_id, item, status, owner_role, ai_assisted)
```

## 4. Flow
1. **Create account → create first workspace** (name, industry guess).
2. Pick an on-ramp (or let the Setup Agent run all three: ask a few questions, then "upload
   anything you have").
3. AI assembles `proposed_config` → user reviews a **clear summary** (CoA tree, taxes, roles,
   opening balances) → approves.
4. System provisions: seed CoA, tax codes, sequences, master data, opening JE (posted on approval
   via the ledger contract), invites.
5. **Guided first tasks:** the Setup Agent hands off to a checklist — "create your first invoice",
   "import last month's bank statement", "invite your accountant" — each with an AI assist button.
6. Workspace flips `SETUP → ACTIVE`.

## 5. AI capabilities summary
- Industry inference → template selection.
- Column mapping + account classification on import (with confidence + review).
- Opening-balance reconciliation into a balanced entry, suspense for the remainder.
- Entity extraction from real documents.
- Natural-language config edits afterward ("add a class for the Jakarta branch", "we also sell
  services now") that translate to master-data tool calls under approval.

## 6. Acceptance criteria
- A services business reaches an ACTIVE workspace with a usable CoA and at least one customer in
  under ~10 minutes, mostly by chatting/uploading.
- Imported opening balances post as **one balanced** opening journal entry; any imbalance lands in
  a clearly-labeled suspense account for follow-up.
- Every AI-proposed configuration is reviewable and editable before anything is provisioned.
- Tax rates are presented as editable with an explicit "confirm with your accountant" notice.
- Re-running setup never silently overwrites existing data; changes go through approvals.

## 7. Build order
1. Account/workspace creation + industry templates (static CoA seeds).
2. Conversational Setup Agent (questions → proposed_config → provision).
3. Import Agent (CSV/Excel mapping + account classification + opening JE).
4. Document discovery (extraction → master data).
5. Guided first-tasks checklist + NL config edits.

---

## 8. Conversational setup, swarm & first twins
Onboarding happens in the same conversational shell (PRD 09) — the **Setup Agent** is the user's
first taste of "describe it and watch it happen." Setup work runs as a short **mission** (PRD 01
§4b) visible in the Control Center (PRD 10). Inviting teammates includes a one-click prompt for each
to **create their digital twin** (PRD 11) from their role, so the workspace comes online already
staffed by AI workers under their owners' review. Every setup action is a reviewable proposal and is
audit-logged.
