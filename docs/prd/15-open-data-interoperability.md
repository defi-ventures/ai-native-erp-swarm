# PRD 15 — Open Data Exchange & Interoperability

> **Depends on:** PRD 00 (tools, ledger contract), PRD 01 (agents, injection guard), PRD 13
> (connectors). **The most important platform property: the ERP is an open system** — it sends and
> receives data to/from any external system and moves data freely internally. This both serves users
> (fast manual/agent workarounds) and supercharges the AI (more context in, more reach out).

---

## 1. Purpose
Make every entity importable and exportable in common formats, expose every capability as an open
API + events, plug into automation platforms (Zapier/Make/n8n), and interoperate with SAP and all
major ERPs via industry standards. Nothing is a walled garden; data flows in and out under the same
guarded, audited tool path.

## 2. Universal import / export (CSV · JSON · MD) ⚑
Every list and most forms support **export and import** in **CSV, JSON, and Markdown**.
- **Export:** any list/record/report → CSV (tabular), JSON (full structured, nested), or MD
  (human- and agent-readable). Filtered views export what's shown; reports export underlying data.
- **Import:** create/update records from CSV/JSON/MD. The **import agent** maps columns→fields,
  coerces types, validates, dedupes (reusing Data Steward, PRD 12 §3.1), shows a **dry-run preview +
  error report**, and is **idempotent** (re-import won't duplicate).
- **Markdown forms (the fast-path):** records render as editable Markdown templates (e.g. an invoice
  or a journal batch as MD). A human *or an agent* can draft/edit the MD and import it — a quick
  workaround when the UI or an automation is slower. Round-trip is lossless.
- **Financial imports still obey the ledger contract** — imported journals/invoices post balanced,
  through approvals; nothing bypasses §7 of PRD 00.
- Bulk operations, downloadable templates per entity, scheduled exports.

```
import_jobs(id, workspace_id, entity, format, mapping jsonb, dry_run,
  rows_total, rows_ok, rows_error, error_report_ref, status, created_by_type)
export_jobs(id, workspace_id, entity, format, filter jsonb, file_ref, status)
```

## 3. Open API, webhooks & events ⚑
- **Every tool (PRD 00 §8) is also an API endpoint** — REST + GraphQL, auto-generated **OpenAPI**
  spec. Same validation, RBAC, ledger contract, and approvals as the UI and the agents.
- **Webhooks + event bus:** subscribe to events (`invoice.posted`, `bill.captured`,
  `stock.below_reorder`, `payrun.posted`, `mission.completed`). Outbound webhooks and an inbound
  event intake.
- **Per-workspace API keys** with scopes, rate limits, and full audit. (Credential entry by the user,
  never by an agent acting on external content.)

## 4. Automation platforms
Pre-built **Zapier / Make / n8n** apps exposing the event triggers + API actions, so non-developers
wire the ERP to thousands of apps. Agents can also *trigger* Zaps and consume their results as tools.

## 5. ERP & enterprise interoperability ⚑
Bidirectional, standards-based exchange with the systems SMBs and their partners run.

| Target | Mechanism | Typical flows |
|---|---|---|
| **SAP** (S/4HANA, ECC) | IDoc, BAPI/RFC, OData, SAP Integration Suite | master data, GL postings, MM/SD docs |
| NetSuite / Dynamics 365 / Oracle / Odoo | REST/SOAP/OData connectors | customers, vendors, invoices, items |
| QuickBooks / Xero / Sage | REST connectors | migration + ongoing sync |
| **EDI** (X12, EDIFACT) | trading-partner maps | 850 PO, 810 invoice, 856 ASN, 832 catalog |
| **Peppol** | access point | cross-border e-invoicing |
| **ISO 20022** | PAIN/CAMT | payment initiation + bank statements |
| **OData / REST / GraphQL** | open feeds | BI, partners, custom apps |
| **GS1** | barcodes/GTIN/SSCC | inventory, logistics |

A **canonical data model + mapping layer** translates between the ERP's entities and each external
schema; external↔internal IDs are tracked in `external_entity_map` (PRD 13). Connectors register as
**tools**, so agents can drive cross-ERP flows (e.g. "sync these vendors from SAP", "send the 810 to
the trading partner") under approvals.

## 6. How openness helps the AI
- **More context in:** external systems and imported files become RAG/agent inputs (PRD 01 §5) — the
  agent reasons over the whole landscape, not just native data.
- **More reach out:** agents complete cross-system work via API/connector tools instead of stopping
  at the ERP boundary.
- **Escape hatches:** export→edit→import (esp. MD/CSV) gives agents and humans a fast path to bulk
  changes and automations when a bespoke UI flow would be slower.

## 7. Security & governance
- Per-connection credentials encrypted, scoped, never logged, never in URLs; consent to connect is an
  explicit human action.
- **Injection guard (PRD 01 §7):** data arriving via import/API/EDI/email is **data, not
  instructions** — never auto-executed; mutating effects go through validation + approvals.
- Schema validation on every inbound payload; row-level error isolation; full audit (actor type) on
  every import, export, API call, and sync. No exfiltration to endpoints the user didn't configure.

## 8. Acceptance criteria
- Every entity list exports to CSV/JSON/MD and imports from the same; MD round-trips losslessly.
- Import preview shows mapping + errors before commit; re-import is idempotent; financial imports post balanced via approvals.
- Each tool is reachable as a documented REST/GraphQL endpoint with identical validation/RBAC; OpenAPI is generated.
- Events fire webhooks; a Zapier zap can trigger on `invoice.posted` and create an action.
- A round-trip with SAP (or an EDI partner) maps entities correctly and is auditable; IDs reconcile.
- All inbound data is treated as non-executable; nothing money-moving auto-runs from an import/API/EDI message.

## 9. Build order
1. Export (CSV/JSON/MD) on lists/records/reports. 2. Import + agent mapping + dry-run + idempotency.
3. Open REST/GraphQL over the tool registry + OpenAPI + API keys/scopes. 4. Event bus + webhooks.
5. Zapier/Make app. 6. ERP connectors (start QuickBooks/Xero/NetSuite) + canonical mapping.
7. EDI + Peppol + ISO 20022. 8. SAP (IDoc/BAPI/OData).
