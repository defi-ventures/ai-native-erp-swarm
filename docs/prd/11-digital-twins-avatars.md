# PRD 11 — Digital Twins & AI Avatars

> **Depends on:** PRD 00 (RBAC, tools, audit), PRD 01 (agents, autonomy, approvals), PRD 10
> (fleet management). Lets **every employee create a digital twin** — an AI avatar that works in
> their lane, on their behalf, within their permissions and in their style, while they review,
> verify, and modify. Twins are first-class agents in the swarm.

---

## 1. Purpose
Turn each role into an always-available worker. An employee's twin handles the routine of their
job — the way *they* would — picking up assigned tasks, running long and scheduled work, and
escalating when unsure. The human stays the owner, reviewer, and accountable party.

## 2. What a twin is
A workspace-scoped agent **bound to one employee**, with:
- **Persona:** role, responsibilities, and communication style (tone for emails, how they phrase things).
- **Knowledge:** the documents/policies/history that employee can access (RLS-scoped; no broader).
- **Allowed tools ⊆ the owner's own role permissions** — a twin can never do what its human can't.
- **Autonomy** the owner sets within workspace policy (defaults to SUGGEST/APPROVE).
- **Accountability:** the human owner is responsible for the twin's actions.

```
digital_twins(id, workspace_id, employee_id, agent_key,
  persona jsonb, knowledge_scope jsonb,
  allowed_tools jsonb,            -- validated as a subset of the owner's role grants
  autonomy, disclosure_policy, status,   -- DRAFT | ACTIVE | PAUSED | DISABLED
  created_at)
twin_training_sources(id, twin_id, source_type, source_ref, consent_by, consented_at)
twin_activity(id, twin_id, agent_run_id, summary, owner_reviewed, at)
```

## 3. Creating a twin (super easy)
1. Employee clicks **"Create my twin"** → starts from their role template (sensible defaults for
   lane, tools, autonomy).
2. Optionally **learn from me:** with explicit consent, the twin studies that employee's own
   history — how they code transactions, who they route approvals to, their email tone — to match
   their judgment and voice. Consent is per-source and revocable; recorded in `twin_training_sources`.
3. **Tune in plain language:** "always cc my manager on quotes over $50k", "never approve, just
   draft", "use a warm but brief tone". These become persona instructions.
4. Review a few sample outputs, then **activate**. Adjust anytime; feedback improves it (PRD 01 evals).

## 4. What twins do
Operate as specialist agents in the swarm (PRD 01/10):
- **AP clerk's twin** captures and codes bills the way the clerk does; **controller's twin** drafts
  the monthly close; **sales rep's twin** drafts quotes and follow-ups in the rep's voice;
  **analyst's twin** answers data questions and builds the weekly pack.
- Pick up tasks assigned by the orchestrator or a manager; run **long-running and scheduled** work
  (e.g. overnight); **escalate or delegate up** when confidence is low or an action exceeds their lane.
- Work while the human is away (after-hours, vacation coverage) within their set autonomy.

## 5. Delegation & collaboration
- A manager can **delegate a task to a report's twin** (within that report's permissions).
- Twins **hand off** to each other and to module agents through the same task/handoff model.
- A manager sees their team's twins' activity in the Control Center; an owner sees their own twin's
  full work queue and history.

## 6. Governance & guardrails ⚑ (non-negotiable)
- **Least privilege:** `allowed_tools` is enforced as a subset of the owner's role grants at every call.
- **Separation of duties:** a twin **cannot approve its own or its owner's proposed actions**;
  approvals require an independent human. Twins never both create and approve a financial action.
- **No autonomous money movement:** payments, payroll, and period close always require a human,
  regardless of twin autonomy (inherits PRD 01 §6 ceilings).
- **Disclosure & no deception:** twin-generated communications are **labeled as AI acting on behalf
  of <employee>** per the disclosure policy; twins must not impersonate the human to deceive
  counterparties. External-facing sends still follow the approval rules of their module (e.g. PRD 04
  dunning).
- **Consent & privacy:** training on an employee's personal data requires consent; the employee can
  inspect, export, or delete what their twin learned; data stays workspace-scoped.
- **Offboarding:** suspending/removing an employee **auto-disables their twin**; in-flight tasks are
  reassigned; the twin can't outlive the person's access.
- **Full audit:** every twin action is logged as `actorType=AGENT` with the twin + owner identity
  and its `agent_run` trace.

## 7. Avatar presentation
Optional name, voice, and visual avatar plus a **persona card** (role, lane, autonomy, owner) shown
wherever the twin acts. Presentation never overrides disclosure — a twin is always identifiable as AI.

## 8. Acceptance criteria
- An employee creates an ACTIVE twin from their role in minutes; its tools are provably a subset of theirs.
- A twin's attempt to use a tool outside the owner's permissions is rejected.
- A twin cannot approve an action it (or its owner) proposed; an independent human is required.
- Twin-sent communications carry the AI/on-behalf-of disclosure; money-movement still needs a human.
- Disabling/removing the employee disables the twin and reassigns its open tasks.
- All twin activity is attributed and traceable; the owner can review and override any output.

## 9. Build order
1. `digital_twins` + subset-permission enforcement + role templates. 2. Create-my-twin flow
(template + plain-language persona). 3. Twin as a swarm agent (assignable, schedulable). 4. Separation-
of-duties + disclosure + ceilings. 5. Consent-based "learn from me" + revocation. 6. Delegation/
handoff + manager visibility. 7. Offboarding automation. 8. Avatar presentation + feedback tuning.
