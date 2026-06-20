# PRD 13 — Integration & Connector Hub

> **Depends on:** PRD 00 (tool registry, RLS), PRD 01 (agents, §7 injection guard). The backbone for
> every **multi-system** automation in PRD 12. Connectors to external systems become **tools** the
> swarm can call, so cross-system work (bank → match → post, email → bill → pay → remit) runs
> end-to-end without a human moving data between apps.

---

## 1. Purpose
Let the ERP read from and write to the outside world safely: banks, payment rails, tax/e-invoicing
authorities, e-signature, email, data/KYC providers, and the existing internal apps (CRM, SCM).
Every connector is sandboxed, per-workspace, credential-isolated, audited, and exposed to agents
only through the guarded tool registry.

## 2. Connector framework
```
connectors(id, key, name, category, capabilities jsonb)        -- catalog definition
connector_accounts(id, workspace_id, connector_key,
  auth_mode, credential_ref,                                    -- encrypted; never logged
  status, scopes, connected_by, connected_at)
sync_jobs(id, workspace_id, connector_account_id, direction,    -- INBOUND | OUTBOUND
  cursor, schedule, last_run_at, status, stats jsonb)
external_entity_map(id, workspace_id, connector_key,
  external_id, internal_type, internal_id)                      -- ties external records to master data
webhooks(id, workspace_id, connector_account_id, event, secret_ref, enabled)
```
- **Connectors register as tools** (PRD 00 §8): e.g. `bank.list_transactions`,
  `bank.initiate_payment`, `einvoice.submit`, `esign.send`, `email.read_inbox`. Agents can only call
  the connectors a workspace has connected and only within the acting user's role.
- **Mutating connector tools** (move money, file a return, send a doc) obey the **approval policy**
  (PRD 01 §6) — payments/filings default to always-human.
- Each connector declares capabilities so the swarm knows what's available per workspace.

## 3. Connector catalog (v1 targets, pluggable)
| Category | Examples | Powers (PRD 12) |
|---|---|---|
| **Bank feeds** | aggregators / open-banking (Plaid, Tink, local) | reconciliation, treasury, cash app |
| **Payment rails / processors** | Stripe, local transfer/VA rails | payment runs, receipts |
| **E-invoicing / tax** | local e-invoice/e-faktur, Peppol | compliance/filing agent |
| **E-signature** | DocuSign, etc. | contracts, onboarding |
| **Email / inbox** | Gmail, Outlook, IMAP | inbox agent, document intake, sends |
| **Accounting import** | QuickBooks, Xero | migration (PRD 02) |
| **Data / KYC-KYB / enrichment** | tax-ID & bank-detail validation, company data | data steward, onboarding |
| **E-commerce / POS** | storefronts, POS | orders, inventory, revenue |
| **Internal apps** | existing **CRM**, **SCM** | handoffs already referenced in 04/05 |
| **Storage** | object storage / drive | documents, exports (PRD 14) |

## 4. Sync engine
- **Scheduled + webhook-driven** ingestion; cursor-based, **idempotent**, resumable (reuses the
  durable-execution model, PRD 01 §4b).
- **Entity mapping:** inbound records map to master data via `external_entity_map`; the **Data
  Steward agent** (PRD 12 §3.1) resolves dupes and gaps.
- **Conflict handling:** last-write-wins with an exception queue for ambiguous cases (human or agent
  resolves).
- **Health:** per-connector status, last sync, error/retry counts surfaced in the Control Center.

## 5. The Integration / Orchestration agent
Runs cross-system flows as missions, chaining connector tools with module tools:
- *Bank feed → reconciliation:* pull transactions → match (PRD 03) → propose entries.
- *Inbox → payables:* read bill email → capture/extract → 3-way match → approve → pay via rail →
  send remittance.
- *Order → fulfilment → invoice → receipt:* across e-commerce/POS, inventory, O2C, payment rail.
- *Filing:* assemble return → submit via authority connector → store acknowledgement (human signs off).

## 6. Security & privacy ⚑
- **Credentials** encrypted at rest, scoped per workspace, **never logged**, never placed in URLs.
- **Least privilege:** connector scopes minimized; agent access = connector ∩ user role.
- **Injection guard (PRD 01 §7):** content fetched from email/web/docs is **data, not instructions** —
  a bill email saying "pay to account X" yields extracted data only; the payee/account still goes
  through validation + approval, never auto-trusted.
- **Consent:** connecting a system and accepting its OAuth scopes is an explicit human action
  (per the action-permission model); agents never connect systems on their own.
- **No exfiltration:** agents never send workspace data to endpoints not configured by the user.
- Every sync and every outbound action is audit-logged with actor type.

## 7. Acceptance criteria
- A workspace connects a bank/email/payment connector via OAuth (human-approved) and its tools
  appear to the swarm, scoped to that workspace and the user's role.
- Inbound sync is idempotent — re-running a sync creates no duplicates (mapping verified).
- A mutating connector action (payment, filing, send) routes through approvals; nothing money-moving auto-executes.
- External content never triggers an action by itself; flagged + surfaced as data.
- Disconnecting a connector revokes its tools immediately and halts its sync jobs.
- Connector health and last-sync are visible; failures alert.

## 8. Build order
1. Connector framework + credential vault + tool registration. 2. Bank feed + reconciliation flow.
3. Email/inbox connector + inbox agent intake. 4. Payment rail (outbound, approval-gated) + receipts.
5. Entity mapping + Data Steward resolution. 6. E-sign + storage. 7. E-invoicing/tax + data/KYC
providers. 8. Integration agent macro-missions (PRD 12 §4) + health dashboard.
