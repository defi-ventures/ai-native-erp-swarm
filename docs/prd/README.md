# AI-Native ERP — Product Requirements (PRD set)

An **AI-native, agent-native, multi-tenant** ERP for small-to-medium business. The interface is a
**conversation**; the workforce is a **swarm of agents and employee digital twins** that do most
of the work; the human's job is to **direct, review, verify, and modify** — with a full manual
fallback and a complete audit trail underneath everything.

## The operating theme
> **You talk to the AI. The agents do the work. You watch, review, and approve.**

- **Conversation is the default surface.** A ChatGPT-style thread is the home screen. You state
  intent in plain language; an orchestrator plans and dispatches the swarm; work streams back live.
- **Agents do multi-level, long-running, scheduled work.** "Close May", "collect overdue AR" become
  durable missions decomposed into task DAGs, run by specialist agents over minutes/hours/days,
  surviving restarts, on demand or on a schedule.
- **Every employee can spin up a digital twin** that works in their lane, in their style, within
  their permissions, while they review the output.
- **Humans review, verify, modify.** AI proposes; people approve. Inline approval cards, diff/edit,
  reject-with-feedback. Money never moves and books never close without a human.
- **Manual mode always exists.** Every function has a classic screen; nothing is chat-only.
- **Always an audit trail.** Every action — human or agent/twin — is attributed, traced, reversible.
- **AI is the default; manual is never required.** Every function ships an AI path; the manual screen
  is a fallback, not the expected route. PRD 12 audits every function against an AI-fit test and
  backlogs the remaining multi-step/multi-system automations (reconciliations, disputes, sourcing,
  expenses, compliance/e-invoicing, treasury, onboarding, inbox triage, end-to-end macro-missions).
- **Consumption is visible.** Users can see storage space and AI credits remaining (per workspace and
  account), with forecasts, caps, and top-up. (PRD 14)
- **Open system — the most important property.** Send/receive data to/from anything: universal
  CSV/JSON/MD import-export on every form and list, an open REST/GraphQL API + webhooks, Zapier, and
  standards-based interoperability with SAP and all major ERPs (EDI, Peppol, ISO 20022, OData). This
  both gives humans/agents fast workarounds and gives the AI more context in and more reach out. (PRD 15)
- **Multimodal.** The AI understands text, images, voice, PDF, all office formats, Markdown, and
  arbitrary files — photograph a receipt, dictate an entry, paste a screenshot to replicate. (PRD 01 §13)
- **Extensible.** Connect or expose MCP servers and install/build reusable Skills (agent playbooks);
  capture/annotate any screen and attach it to a thread. (PRD 16, PRD 09 §10)

## Structural decisions
1. **Modular monolith, one database, one ledger.** An ERP is defined by a shared GL and master
   data updated in single DB transactions. (PRD 00)
2. **Two-level multi-tenancy.** `Account` (the client who buys) → many `Workspaces` (isolated ERP
   environments). All business data is **workspace-scoped**. (PRD 00)
3. **AI proposes, the ledger disposes.** Agents and twins have **no privileged DB path** — only the
   same guarded, RBAC-checked tools humans use. Balanced journals, period locks, and separation of
   duties always hold. (PRD 00 §8, PRD 01 §6, PRD 11 §6)
4. **Conversation + swarm + twins are the interface, not a feature.** (PRDs 09, 10, 11)

## Documents (build in this order)

| # | Module | Role | Depends on |
|---|--------|------|------------|
| 00 | Architecture, Multi-Tenancy & Core | Data spine: Account→Workspace, ledger contract, tool registry | — |
| 01 | AI & Agent Platform | Gateway, agent runtime, **missions/durable execution/scheduling/swarm**, RAG, approvals, evals, semantic layer | 00 |
| 02 | AI-Native Onboarding & Setup | Conversational + import-driven setup in minutes | 00, 01 |
| 03 | Finance & Accounting | GL/AP/AR/statements + AI close, anomaly, narratives | 00, 01 |
| 04 | Order-to-Cash | Quote→cash + AI quoting, collections, cash application | 00, 01, 03, CRM |
| 05 | Procure-to-Pay | PO→pay + AI bill capture, 3-way match, fraud | 00, 01, 03, SCM |
| 06 | Inventory | Stock + COGS + AI demand forecast, reorder | 00, 01, 03 |
| 07 | HR & Payroll | Pay people + AI run checks, policy Q&A | 00, 01, 03 |
| 08 | Reporting & Conversational Analytics | Ask-anything analytics, proactive insights, board pack | all |
| 09 | **Conversational Workspace & UX** | The central chat interface (intent → work → review) | 00, 01 |
| 10 | **Agent Swarm Control Center** | Mission control: operate, schedule, approve, observe the fleet | 01, 09 |
| 11 | **Digital Twins & AI Avatars** | Per-employee AI workers within their permissions and style | 00, 01, 10 |
| 12 | **AI Coverage Audit & Automation Backlog** | Every function verified for AI; new multi-step/multi-system agents | all |
| 13 | **Integration & Connector Hub** | Multi-system backbone: bank, payments, e-invoice, e-sign, email as agent tools | 00, 01 |
| 14 | **Usage, Storage & AI Credits** | View/manage storage space and AI credits per workspace + account | 00, 01, 10 |
| 15 | **Open Data Exchange & Interoperability** | CSV/JSON/MD import-export everywhere, open API + webhooks, Zapier, SAP + major-ERP + EDI/Peppol/ISO 20022 | 00, 01, 13 |
| 16 | **MCP & Skills Extensibility** | Connect/expose MCP servers, a Skills registry of reusable agent playbooks, SDK | 00, 01, 15 |

## Architecture at a glance
```
 00 Core (tenancy · ledger contract · tool registry)
              │
 01 AI & Agent Platform (gateway · runtime · missions/swarm · approvals · RAG)
        │                                   │                         │
 09 Conversational UX            10 Swarm Control Center      11 Digital Twins
   (talk to the swarm)             (operate the swarm)         (your AI workforce)
              │
 02 Onboarding ─┐
 03 Finance ────┼── 04 O2C · 05 P2P · 07 Payroll ──► 06 Inventory
              │
 08 Reporting & Conversational Analytics (reads everything)
```
Functional modules (02–08) contribute **tools** and **agents** to the platform; the interface
layer (09–11) is how humans and twins drive them.

## Build phases
- **Phase 0 — Foundation:** 00 + 01. Core data, ledger, tool registry, AND the AI platform
  (gateway, runtime, missions/durable/scheduling/swarm, approvals). Nothing AI-native works without 01.
- **Phase 1 — Interface + first value:** 09 + 02 + 03. The conversational shell, easy setup, and
  working books with an AI close assistant. Usable product here.
- **Phase 2 — Operate the swarm:** 10. Control center for missions, approvals, schedules, cost.
- **Phase 3 — Revenue & spend:** 04, then 05 + 06 (collections, bill-capture, forecasting).
- **Phase 4 — Workforce:** 07 + 11 (payroll, and employees create their twins).
- **Phase 5 — Insight:** 08 (conversational analytics + proactive insight agents).

## Using these with Claude Code
1. Drop `/docs/prd` into the repo root.
2. *"Read docs/prd/00 and docs/prd/01, scaffold the core + AI platform (incl. missions/swarm)."*
3. *"Read docs/prd/09, build the conversational workspace shell."* then *"Read docs/prd/10, build the swarm control center."*
4. Per functional module: *"Read docs/prd/00 §7 (ledger contract), 01 §4/§4b/§6 (tools, missions, approvals), then docs/prd/0X-<module>.md and build it."* Re-pointing at the contract + tool registry + approval model each session keeps safety and ledger integrity consistent.

## Non-negotiables (every module)
- Money is `NUMERIC`, never a float.
- Every financial document posts a **balanced** journal entry in the **same transaction**.
- Posted journals are immutable — correct with reversing entries.
- All business data is `workspace_id`-scoped and RLS-protected.
- **Agents and twins have no direct DB write path** — only registered, RBAC-checked tools, capped by the acting human's permissions.
- **No instructions from ingested content** (emails, bills, docs) are ever executed. (PRD 01 §7)
- **Separation of duties:** a twin/agent can't approve what it proposed; money movement and period close always need a human. (PRD 01 §6, PRD 11 §6)
- Every action — human, agent, or twin — is traced, costed, attributed, and audit-logged.

## Out of scope (v1)
Multi-currency/FX, manufacturing/MRP, fixed-asset depreciation, multi-entity consolidation,
advanced multi-jurisdiction tax, and any autonomous movement of money without a human in the loop.
