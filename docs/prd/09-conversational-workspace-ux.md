# PRD 09 — Conversational Workspace & UX (the central interface)

> **Depends on:** PRD 00 (tools), PRD 01 (agents, missions, approvals). This is the **redesigned
> primary interface**: a ChatGPT-style conversation is the center of gravity. Users *talk to the
> agents and watch them work*; classic screens still exist as a manual fallback. Same tools
> underneath whether you type or click.

---

## 1. Purpose & theme
Make conversation the default way to operate the ERP. The user states intent in plain language;
the **Chief-of-Staff orchestrator** (PRD 01 §10) plans and dispatches the swarm; the work streams
back live; the user reviews, verifies, and modifies. Forms and tables remain for manual work and
deep editing, but the *theme is "describe it and watch it happen."*

## 2. Layout — three zones
A persistent, fast, keyboard-driven shell:

- **Left rail — Navigate & agents.** Conversation threads (durable, topic-scoped: "May close",
  "Acme account"), pinned dashboards, module nav, and a live list of **active missions/agents**
  with status. Collapsible.
- **Center — Conversation (the work surface).** The chat thread with the orchestrator. This is
  where intent goes in and agent work streams out: thoughts, tool calls, results, proposals,
  approvals — all inline. Not just Q&A; it's where work happens.
- **Right — Context / Artifact panel.** Renders the **actual ERP object** the conversation is
  about — a draft invoice, a close package, a P&L, a payment run — fully **editable by hand**.
  Talk to change it, or click to change it; both hit the same tools (PRD 00 §8). Closable for a
  full-width chat or full-width classic screen.

Responsive: on mobile the chat is full-screen with the artifact panel as a sheet — chat-first
works naturally on small screens.

## 3. Core interactions

### 3.1 Intent → work
"Create an invoice for Acme for the May retainer and email it." → orchestrator drafts the invoice
(renders in the artifact panel), shows its plan, and surfaces the send step as an **inline
approval card**. User edits the amount by hand if needed, approves the send.

### 3.2 Watch-it-work (live agent transcript)
Agent steps stream inline as a **collapsible "show work" trace**: each thought, tool call, and
result is visible and inspectable (links to the records touched). For long missions, a compact
**live progress strip** (e.g. "Close: 6/9 tasks · 1 waiting on you") expands to the full mission
view (PRD 10).

### 3.3 Inline approvals (review · verify · modify)
Proposed actions (PRD 01 §6) appear as cards in the thread: **Approve · Modify · Reject**, each
showing the proposed change (e.g. a balanced draft journal), rationale, confidence, and source
evidence. "Modify" opens the artifact panel for hand-editing before approving. Approvals also
aggregate in a dedicated queue (PRD 10) for batch review.

### 3.4 Multi-modal input
Type, paste, **drag a document into the thread** (a PDF bill → extraction → draft bill appears),
or voice. Uploaded content is data, never instructions (PRD 01 §7).

### 3.5 Steering long work
Mid-mission the user can add instructions ("also exclude intercompany items"), pause, redirect, or
**take over a task manually**. The agent incorporates the steer and continues.

### 3.6 Proactive messages
Background insight/threshold agents (PRD 01, PRD 08) post into a thread or an **inbox**:
"Heads-up: cash projects below buffer in 12 days — here's the driver and two options."

## 4. Manual mode (always available)
Every function has a classic screen (lists, forms, editors) reachable from nav, the artifact
panel's "open full view", or ⌘K. Nothing is *only* doable by chat. Users who prefer clicking get a
complete traditional ERP; the conversation is an accelerant, not a gate. A per-user preference sets
the default landing (chat-first vs dashboard-first).

## 5. Command palette (⌘K)
Natural-language or structured commands from anywhere ("new bill", "show overdue AR", "run close
for May"). Routes to a tool, a screen, or a mission.

## 6. Trust, transparency & audit in the UI
- Every agent message is labeled with **which agent/avatar** produced it and is linked to its trace.
- Approvals, edits, and overrides are visible in the thread and written to the audit log
  (actor type HUMAN/AGENT, PRD 00 §6).
- A "why did you do that?" affordance on any agent action opens its reasoning + sources.
- Confidence and risk are shown on proposals so users calibrate how closely to check.

## 7. Design language
Calm, fast, restrained — the agent's work should feel **alive but not noisy**. Streaming with
clear state, minimal chrome, keyboard-first, generous use of the artifact panel for real objects
rather than walls of text. When building the UI, apply the installed design skills
(`impeccable-design`, `taste-skill`, `emil-kowalski-design`, `frontend-design`) for motion,
typography, and polish; avoid generic chatbot UI clichés.

## 8. Acceptance criteria
- A user can complete a full task (e.g. create + send an invoice) entirely via conversation, with
  the object rendered and editable in the artifact panel, and the send gated by an inline approval.
- The same task is completable entirely manually via classic screens — identical result and audit.
- Agent work streams live with an inspectable trace; long missions show progress and can be steered.
- Proposals are approvable/modifiable/rejectable inline; modifications hand-edit the real object.
- Every agent action in the UI is attributed and links to its audit trail.
- Mobile chat-first flow is fully functional.

## 9. Build order
1. Shell (3-zone layout, threads, nav) + ⌘K. 2. Chat ↔ orchestrator with streaming + tool calls.
3. Artifact panel rendering/editing core objects (invoice, JE, dashboard). 4. Inline "show work"
trace. 5. Inline approval cards + queue link. 6. Multi-modal input (drag-drop docs). 7. Mission
progress strip + steering. 8. Proactive inbox. 9. Design polish pass with the design skills.

---

## 10. Capture, annotate & universal data portability
**Screen capture & annotate.** Capture any view/screen → save as image → **annotate** (draw,
highlight, text, redact) → attach to a thread, record, or mission, or share. Use it to point an agent
at a problem ("fix this line on the P&L"), document an issue, or build support evidence. Captures are
stored as documents (counts toward storage, PRD 14) and are audit-linked.

**Universal export/import in the UI (PRD 15).** Every list and record has **Export** (CSV · JSON ·
MD) and **Import** (CSV · JSON · MD) entry points; ⌘K offers "export…/import…"; **dragging a file into
a thread imports it** (with an AI-mapped dry-run preview). MD records can be hand-edited and
re-imported as a fast path for humans and agents alike.

**Multimodal input (PRD 01 §13).** The composer accepts typed text, **pasted images**, **dragged
documents** (PDF/office/CSV), and **voice** — and can read a **spoken daily brief** back. All
uploaded/captured content is data, never instructions (PRD 01 §7).
