# PRD 10 — Agent Swarm Control Center

> **Depends on:** PRD 01 (missions, tasks, agents, schedules, approvals, traces), PRD 09 (lives
> inside the workspace shell). This is **mission control for the agent fleet** — the second pillar
> of the interface alongside the conversation. The chat is where you *direct* the swarm; the
> Control Center is where you *see and operate* it.

---

## 1. Purpose
Give a human a single place to watch every agent and avatar, follow long-running missions task by
task, approve work, run and schedule recurring jobs, control cost, and hit a kill switch — so a
swarm doing most of the work stays observable, steerable, and safe.

## 2. The fleet board (home of the Control Center)
A live, at-a-glance view of the whole swarm:
- **Agents & avatars** with status — `IDLE | WORKING | WAITING_APPROVAL | BLOCKED | SCHEDULED |
  PAUSED` — current task, time-in-state, and cost-so-far.
- **Active missions** with a progress bar ("May Close — 6/9 tasks · 1 waiting on you"), owner,
  priority, deadline, and spend vs cap.
- **Live activity feed** streaming events from `mission_events` across the workspace: started,
  handed off, produced artifact, hit approval, completed, failed.
- **"Needs you" rail** — the count and list of approvals, blocked tasks, and decisions awaiting a
  human, sorted by risk × age.

## 3. Mission view (drill-in)
For any mission:
- **Task DAG** visualized — nodes are tasks (status-colored), edges are `depends_on`; parallel
  branches and fan-in are visible; click a task to inspect.
- **Per-task detail:** owning agent/avatar, goal, the `agent_run` trace ("show work": thoughts →
  tool calls → results), checkpoints, attempts, artifacts produced, cost, and time.
- **Timeline** of `mission_events`; **artifacts** panel (the draft JEs, invoices, packs produced).
- Everything ties to the audit log with actor type (HUMAN vs which AGENT/avatar).

## 4. Controls (steer & override) ⚑
From the board or a mission:
- **Start / schedule** a mission (from a goal or a template), **run-now**.
- **Pause · Resume · Cancel** a mission or a single task.
- **Add instruction / steer** mid-flight ("exclude intercompany"); **reprioritize**; **change deadline**.
- **Take over** a task and complete it manually; or **reassign** it to another agent or avatar.
- **Adjust autonomy** per agent/mission (OFF/SUGGEST/APPROVE/AUTO, PRD 01 §6) and per-mission cost cap.
- **Global kill switch** — pause the entire swarm instantly (role-gated, audit-logged).
All controls are role-gated; who may change autonomy, approve, or kill is configurable.

## 5. Approvals hub
The aggregated queue of every `proposed_action` across all missions:
- Filter/sort by module, risk, amount, confidence, age/SLA.
- Each item shows the **proposed change** (e.g. a balanced draft journal), rationale, confidence,
  and source evidence, with **Approve · Modify · Reject** (Modify opens the artifact for hand-edit).
- **Batch actions** for low-risk items; high-risk items (payments, payroll, period close) always
  individual + human. Approving executes via the normal transactional tool path.

## 6. Scheduling & automation
- **Schedule calendar** of recurring missions (nightly close-prep, daily collections sweep, weekly
  board pack, hourly bank-feed match) with next-run, last-run, enable/disable, run-now, and history.
- **Event triggers** registry (new bill → capture+match mission; cash < buffer → alert mission;
  invoice overdue → collections task) with on/off and audit of every fire.

## 7. Fleet configuration
- Enable/disable agents per workspace; set each agent's **tool allowlist**, autonomy, model, and
  cost cap. Manage **employee avatars** here (link to PRD 11): who has one, its lane, its limits.
- Templates: package a mission ("month-end close") as a reusable, schedulable template.

## 8. Cost & observability
- **Cost dashboard:** spend by agent / mission / module / workspace, rolled up to the account, vs
  caps and budget; token usage; trendlines.
- **Performance:** throughput (tasks/day), success vs failure/retry rates, time-to-complete, **eval
  scores** (PRD 01 §8), human-override rate (a quality signal — high overrides = retrain/tune).
- **Alerts:** spend nearing cap, mission stalled/blocked too long, failure spikes, eval regression.

## 9. Safety & audit
- Hard ceilings the swarm cannot exceed (spend, and money-movement always-approve).
- Kill switch + per-agent disable; least-privilege tool allowlists.
- Every control action (pause, takeover, autonomy change, approval, kill) is audit-logged with actor.

## 10. Acceptance criteria
- The board shows real-time status of every agent/avatar and active mission for the workspace.
- A long mission can be opened to its task DAG, with each task's trace and artifacts inspectable.
- A human can pause, steer, reassign, take over, and cancel missions/tasks; all are audit-logged.
- The kill switch halts all agent activity immediately; resuming is explicit.
- Approvals from every mission aggregate into one hub with batch + individual handling and correct risk gating.
- Schedules and triggers are visible, toggleable, and runnable on demand; every fire is logged.
- Cost and override-rate dashboards reconcile with `ai_requests` and audit data.

## 11. Build order
1. Fleet board (agent/mission status + activity feed + "needs you"). 2. Mission view (DAG + task
trace + artifacts + timeline). 3. Core controls (pause/resume/cancel/steer/takeover/reassign).
4. Approvals hub (aggregate + batch + risk gating). 5. Kill switch + autonomy/cost controls.
6. Schedule calendar + trigger registry. 7. Fleet config + mission templates + avatar management.
8. Cost/performance/eval dashboards + alerts.
