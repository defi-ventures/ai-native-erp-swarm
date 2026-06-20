# PRD 16 — MCP & Skills Extensibility

> **Depends on:** PRD 00 (tool registry), PRD 01 (agents, approvals, evals, injection guard), PRD 15
> (open API). Extends the swarm two ways: **MCP servers** add external tools; **Skills** add reusable
> procedures. Both flow through the same guarded path — tools are still the only hands agents have.

---

## 1. Purpose
Let workspaces extend what agents can *do* (connect external MCP servers, and expose the ERP itself
as an MCP server) and *how they work* (install or build reusable Skills — packaged playbooks/SOPs).
This makes the AI layer open and composable rather than fixed.

## 2. MCP registry (two-way) ⚑
```
mcp_servers(id, workspace_id, name, url, auth_ref, trust_level, status)
mcp_tools(id, mcp_server_id, name, schema jsonb, mutates, enabled)
```
- **Consume:** connect an external MCP server per workspace (curated catalog + custom URL). Its tools
  appear to the swarm as registered tools, **scoped to the workspace and the acting user's role**.
  Mutating MCP tools **obey the approval policy** (PRD 01 §6); outputs are treated as data, never
  instructions (injection guard, PRD 01 §7).
- **Expose:** publish the ERP itself as an **MCP server** so external agents/clients (other Claude
  apps, partner tools) can call ERP tools — scoped by API key, role, and approvals (PRD 15 §3).
- **Govern:** per-workspace enable/disable per tool; `trust_level` gates autonomy; everything audited.

## 3. Skills database ⚑
A **Skill** is a packaged, reusable agent procedure — an SOP the swarm can run consistently:
e.g. *month-end close*, *new-vendor onboarding (KYB)*, *e-invoice filing*, *3-way-match exception
handling*, *board-pack build*.
```
skills(id, scope, key, name, description, instructions_ref,   -- scope: PLATFORM | ACCOUNT | WORKSPACE
  required_tools jsonb, inputs jsonb, examples jsonb, eval_set_ref, version, signed_by)
skill_installs(id, workspace_id, skill_id, enabled, autonomy_override)
```
- **Install** from a catalog (platform + account-private + public marketplace) or **build your own**
  with a skill-creator flow; **version** and **evaluate** before enabling (PRD 01 §8 evals).
- Skills **compose tools + missions** (PRD 01 §4b); agents and **employee twins** (PRD 11) invoke
  them. A skill declares its required tools, so it inherits RBAC and approvals automatically.
- Reusable across workspaces in an account; shareable; improvements feed back via evals + feedback.

## 4. SDK & developer surface
Build and publish **custom tools, agents, connectors (PRD 15), and skills** against a typed SDK with a
sandbox. Local test → eval → sign → publish to the workspace/account/marketplace.

## 5. Security & governance
- New tools/skills/MCP servers are **disabled until reviewed**; mutating ones require an eval pass and
  explicit enablement; high-risk capabilities are role-gated.
- **Least privilege:** an MCP/skill tool's reach = its declared tools ∩ the acting user's role.
- Signed skills + provenance; MCP server allowlist per workspace; full audit of installs and calls.
- Injection guard applies to all MCP tool outputs and skill-ingested content.

## 6. Acceptance criteria
- Connecting an external MCP server exposes its tools to the swarm, scoped + approval-gated; disabling revokes them immediately.
- The ERP is reachable as an MCP server by an external client, honoring API-key scope, role, and approvals.
- A Skill can be installed, version-pinned, evaluated, and invoked by an agent/twin; it inherits the required tools' RBAC + approvals.
- A custom tool/skill built via the SDK passes evals before it can run in production.
- Every MCP/skill action is audited with actor type; mutating ones never auto-execute outside policy.

## 7. Build order
1. MCP consume (connect server → tools, scoped + approvals). 2. MCP expose (ERP as MCP server).
3. Skills model + install/run + RBAC inheritance. 4. Skill-creator + versioning + evals. 5. SDK +
sandbox + publish. 6. Catalog/marketplace + signing + governance dashboard.
