import {
  pgTable,
  uuid,
  text,
  varchar,
  numeric,
  timestamp,
  integer,
  boolean,
  jsonb,
  vector,
  uniqueIndex,
} from "drizzle-orm/pg-core";

// --- 1. Account & Workspace Tenancy ---

export const accounts = pgTable("accounts", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  plan: varchar("plan", { length: 50 }).notNull().default("FREE"), // FREE | STARTER | GROWTH | ENTERPRISE
  billingStatus: varchar("billing_status", { length: 50 }).notNull().default("ACTIVE"),
  aiSpendCapMonthly: numeric("ai_spend_cap_monthly", { precision: 18, scale: 4 }).notNull().default("100.0000"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const accountUsers = pgTable("account_users", {
  id: uuid("id").primaryKey().defaultRandom(),
  accountId: uuid("account_id").notNull().references(() => accounts.id),
  userId: uuid("user_id").notNull(), // references users.id (or supabase auth.users)
  accountRole: varchar("account_role", { length: 50 }).notNull().default("MEMBER"), // OWNER | BILLING_ADMIN | MEMBER
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const workspaces = pgTable("workspaces", {
  id: uuid("id").primaryKey().defaultRandom(),
  accountId: uuid("account_id").notNull().references(() => accounts.id),
  name: text("name").notNull(),
  slug: varchar("slug", { length: 100 }).notNull(),
  baseCurrency: varchar("base_currency", { length: 10 }).notNull().default("USD"),
  fiscalYearStartMonth: integer("fiscal_year_start_month").notNull().default(1),
  industry: text("industry"),
  status: varchar("status", { length: 50 }).notNull().default("SETUP"), // SETUP | ACTIVE | SUSPENDED
  aiConfigId: uuid("ai_config_id"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: varchar("email", { length: 255 }).notNull().unique(),
  fullName: text("full_name"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const memberships = pgTable("memberships", {
  id: uuid("id").primaryKey().defaultRandom(),
  workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id),
  userId: uuid("user_id").notNull().references(() => users.id),
  role: varchar("role", { length: 50 }).notNull().default("VIEWER"), // OWNER | ADMIN | ACCOUNTANT | SALES | PURCHASING | INVENTORY | HR | ANALYST | VIEWER
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

// --- 2. Chart of Accounts & Master Data ---

export const accountsCoa = pgTable("accounts_coa", {
  id: uuid("id").primaryKey().defaultRandom(),
  workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id),
  code: varchar("code", { length: 50 }).notNull(),
  name: text("name").notNull(),
  type: varchar("type", { length: 50 }).notNull(), // ASSET | LIABILITY | EQUITY | INCOME | EXPENSE
  subtype: varchar("subtype", { length: 50 }),
  normalBalance: varchar("normal_balance", { length: 10 }).notNull(), // DEBIT | CREDIT
  parentAccountId: uuid("parent_account_id"),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const customers = pgTable("customers", {
  id: uuid("id").primaryKey().defaultRandom(),
  workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id),
  name: text("name").notNull(),
  email: varchar("email", { length: 255 }),
  billingAddress: text("billing_address"),
  taxId: varchar("tax_id", { length: 50 }),
  arAccountId: uuid("ar_account_id").references(() => accountsCoa.id),
  paymentTermsDays: integer("payment_terms_days").notNull().default(30),
  crmRef: varchar("crm_ref", { length: 100 }),
  aiCreditScore: integer("ai_credit_score"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const vendors = pgTable("vendors", {
  id: uuid("id").primaryKey().defaultRandom(),
  workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id),
  name: text("name").notNull(),
  email: varchar("email", { length: 255 }),
  billingAddress: text("billing_address"),
  taxId: varchar("tax_id", { length: 50 }),
  apAccountId: uuid("ap_account_id").references(() => accountsCoa.id),
  paymentTermsDays: integer("payment_terms_days").notNull().default(30),
  aiRiskFlag: boolean("ai_risk_flag").notNull().default(false),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const items = pgTable("items", {
  id: uuid("id").primaryKey().defaultRandom(),
  workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id),
  sku: varchar("sku", { length: 100 }).notNull(),
  name: text("name").notNull(),
  description: text("description"),
  type: varchar("type", { length: 50 }).notNull().default("INVENTORY"), // INVENTORY | SERVICE | NON_INVENTORY
  uom: varchar("uom", { length: 50 }).notNull().default("PCS"),
  salesPrice: numeric("sales_price", { precision: 18, scale: 4 }).notNull().default("0.0000"),
  purchaseCost: numeric("purchase_cost", { precision: 18, scale: 4 }).notNull().default("0.0000"),
  incomeAccountId: uuid("income_account_id").references(() => accountsCoa.id),
  expenseAccountId: uuid("expense_account_id").references(() => accountsCoa.id),
  inventoryAccountId: uuid("inventory_account_id").references(() => accountsCoa.id),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const taxCodes = pgTable("tax_codes", {
  id: uuid("id").primaryKey().defaultRandom(),
  workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id),
  name: varchar("name", { length: 100 }).notNull(),
  rate: numeric("rate", { precision: 18, scale: 4 }).notNull().default("0.0000"),
  type: varchar("type", { length: 50 }).notNull(), // SALES | PURCHASE
  collectedAccountId: uuid("collected_account_id").references(() => accountsCoa.id),
  paidAccountId: uuid("paid_account_id").references(() => accountsCoa.id),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const docSequences = pgTable("doc_sequences", {
  id: uuid("id").primaryKey().defaultRandom(),
  workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id),
  docType: varchar("doc_type", { length: 100 }).notNull(), // e.g., INVOICE, BILL, JOURNAL
  prefix: varchar("prefix", { length: 20 }).notNull().default(""),
  nextNumber: integer("next_number").notNull().default(1),
  padding: integer("padding").notNull().default(6),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const accountingPeriods = pgTable("accounting_periods", {
  id: uuid("id").primaryKey().defaultRandom(),
  workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id),
  startDate: timestamp("start_date").notNull(),
  endDate: timestamp("end_date").notNull(),
  status: varchar("status", { length: 50 }).notNull().default("OPEN"), // OPEN | CLOSED | LOCKED
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

// --- 3. Ledger (Immutable Balanced Journals) ---

export const journalEntries = pgTable("journal_entries", {
  id: uuid("id").primaryKey().defaultRandom(),
  workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id),
  entryNo: varchar("entry_no", { length: 100 }).notNull(),
  date: timestamp("date").notNull(),
  memo: text("memo").notNull(),
  sourceModule: varchar("source_module", { length: 50 }).notNull(), // core | finance | sales | purchase | inventory | hr
  sourceDocType: varchar("source_doc_type", { length: 50 }),
  sourceDocId: uuid("source_doc_id"),
  status: varchar("status", { length: 50 }).notNull().default("POSTED"), // DRAFT | POSTED | VOID
  createdByType: varchar("created_by_type", { length: 10 }).notNull().default("HUMAN"), // HUMAN | AGENT
  createdBy: uuid("created_by"), // links to users.id or agent_runs.id
  agentRunId: uuid("agent_run_id"), // links to agent_runs.id
  postedAt: timestamp("posted_at").notNull().defaultNow(),
  postedBy: uuid("posted_by"), // links to users.id
});

export const journalLines = pgTable("journal_lines", {
  id: uuid("id").primaryKey().defaultRandom(),
  journalEntryId: uuid("journal_entry_id").notNull().references(() => journalEntries.id),
  workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id),
  accountId: uuid("account_id").notNull().references(() => accountsCoa.id),
  debit: numeric("debit", { precision: 18, scale: 4 }).notNull().default("0.0000"),
  credit: numeric("credit", { precision: 18, scale: 4 }).notNull().default("0.0000"),
  partyType: varchar("party_type", { length: 50 }), // CUSTOMER | VENDOR
  partyId: uuid("party_id"),
  itemId: uuid("item_id").references(() => items.id),
  memo: text("memo"),
});

// --- 4. Audit Log ---

export const auditLogs = pgTable("audit_logs", {
  id: uuid("id").primaryKey().defaultRandom(),
  workspaceId: uuid("workspace_id").references(() => workspaces.id),
  action: varchar("action", { length: 100 }).notNull(),
  entityType: varchar("entity_type", { length: 100 }).notNull(),
  entityId: uuid("entity_id").notNull(),
  actorType: varchar("actor_type", { length: 20 }).notNull(), // HUMAN | AGENT
  actorId: uuid("actor_id"), // user_id or agent_run_id
  agentRunId: uuid("agent_run_id"),
  payload: jsonb("payload"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

// --- 5. AI Platform & Gateway Configuration ---

export const aiProviders = pgTable("ai_providers", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  kind: varchar("kind", { length: 50 }).notNull().default("OPENAI"), // OPENAI | ANTHROPIC | COMPATIBLE
  baseUrl: text("base_url"),
  authMode: varchar("auth_mode", { length: 50 }).notNull().default("PLATFORM_KEY"), // PLATFORM_KEY | BYO_KEY
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const aiWorkspaceConfig = pgTable("ai_workspace_config", {
  id: uuid("id").primaryKey().defaultRandom(),
  workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id),
  defaultModel: varchar("default_model", { length: 100 }).notNull().default("gpt-4o"),
  fastModel: varchar("fast_model", { length: 100 }).notNull().default("gpt-4o-mini"),
  embeddingModel: varchar("embedding_model", { length: 100 }).notNull().default("text-embedding-3-small"),
  providerId: uuid("provider_id").references(() => aiProviders.id),
  byoKeyRef: text("byo_key_ref"), // encrypted/reference to vault
  autonomyLevel: varchar("autonomy_level", { length: 50 }).notNull().default("APPROVE"), // OFF | SUGGEST | APPROVE | AUTO
  monthlyTokenBudget: integer("monthly_token_budget").notNull().default(10000000),
  spendCapUsd: numeric("spend_cap_usd", { precision: 18, scale: 4 }).notNull().default("100.0000"),
  enabledAgents: jsonb("enabled_agents").notNull().default("[]"),
  killSwitchActive: boolean("kill_switch_active").notNull().default(false),
  redactionPolicy: text("redaction_policy"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const aiRequests = pgTable("ai_requests", {
  id: uuid("id").primaryKey().defaultRandom(),
  workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id),
  agentRunId: uuid("agent_run_id"),
  model: varchar("model", { length: 100 }).notNull(),
  providerId: uuid("provider_id").references(() => aiProviders.id),
  promptTokens: integer("prompt_tokens").notNull().default(0),
  completionTokens: integer("completion_tokens").notNull().default(0),
  costUsd: numeric("cost_usd", { precision: 18, scale: 4 }).notNull().default("0.0000"),
  latencyMs: integer("latency_ms").notNull().default(0),
  status: varchar("status", { length: 50 }).notNull().default("SUCCESS"), // SUCCESS | FAILED
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

// --- 6. Agent Runtime, Missions, Tasks, Schedules ---

export const agents = pgTable("agents", {
  id: uuid("id").primaryKey().defaultRandom(),
  workspaceId: uuid("workspace_id").references(() => workspaces.id), // null means platform default
  key: varchar("key", { length: 100 }).notNull(),
  name: text("name").notNull(),
  description: text("description"),
  systemPromptRef: text("system_prompt_ref").notNull(),
  allowedTools: jsonb("allowed_tools").notNull().default("[]"), // array of tool names
  defaultAutonomy: varchar("default_autonomy", { length: 50 }).notNull().default("APPROVE"), // OFF | SUGGEST | APPROVE | AUTO
  maxSteps: integer("max_steps").notNull().default(10),
  costCapUsd: numeric("cost_cap_usd", { precision: 18, scale: 4 }).notNull().default("5.0000"),
  schedule: text("schedule"), // cron expression if any
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const agentRuns = pgTable("agent_runs", {
  id: uuid("id").primaryKey().defaultRandom(),
  workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id),
  agentKey: varchar("agent_key", { length: 100 }).notNull(),
  trigger: varchar("trigger", { length: 50 }).notNull().default("USER"), // USER | SCHEDULE | EVENT
  input: jsonb("input").notNull(),
  status: varchar("status", { length: 50 }).notNull().default("RUNNING"), // RUNNING | COMPLETED | FAILED | PAUSED
  stepCount: integer("step_count").notNull().default(0),
  costUsd: numeric("cost_usd", { precision: 18, scale: 4 }).notNull().default("0.0000"),
  startedByType: varchar("started_by_type", { length: 20 }).notNull().default("HUMAN"), // HUMAN | SYSTEM | AGENT
  startedBy: uuid("started_by"), // user_id or agent_run_id
  result: jsonb("result"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const agentSteps = pgTable("agent_steps", {
  id: uuid("id").primaryKey().defaultRandom(),
  agentRunId: uuid("agent_run_id").notNull().references(() => agentRuns.id),
  idx: integer("idx").notNull(),
  type: varchar("type", { length: 50 }).notNull(), // THOUGHT | TOOL_CALL | TOOL_RESULT | MESSAGE
  toolName: varchar("tool_name", { length: 100 }),
  toolInput: jsonb("tool_input"),
  toolOutput: jsonb("tool_output"),
  tokens: integer("tokens"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const agentMemory = pgTable("agent_memory", {
  id: uuid("id").primaryKey().defaultRandom(),
  workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id),
  agentKey: varchar("agent_key", { length: 100 }).notNull(),
  scope: varchar("scope", { length: 50 }).notNull().default("GLOBAL"), // GLOBAL | USER | MISSION
  key: text("key").notNull(),
  value: jsonb("value").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const missions = pgTable("missions", {
  id: uuid("id").primaryKey().defaultRandom(),
  workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id),
  goal: text("goal").notNull(),
  status: varchar("status", { length: 50 }).notNull().default("PLANNED"), // PLANNED | RUNNING | WAITING_APPROVAL | PAUSED | DONE | FAILED
  trigger: varchar("trigger", { length: 50 }).notNull().default("USER"),
  ownerUserId: uuid("owner_user_id").notNull().references(() => users.id),
  leadAgentKey: varchar("lead_agent_key", { length: 100 }).notNull().default("orchestrator"),
  priority: varchar("priority", { length: 20 }).notNull().default("MEDIUM"), // LOW | MEDIUM | HIGH | URGENT
  costCapUsd: numeric("cost_cap_usd", { precision: 18, scale: 4 }).notNull().default("10.0000"),
  deadline: timestamp("deadline"),
  blackboard: jsonb("blackboard").notNull().default("{}"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const tasks = pgTable("tasks", {
  id: uuid("id").primaryKey().defaultRandom(),
  missionId: uuid("mission_id").notNull().references(() => missions.id),
  parentTaskId: uuid("parent_task_id"),
  agentKey: varchar("agent_key", { length: 100 }).notNull(),
  goal: text("goal").notNull(),
  status: varchar("status", { length: 50 }).notNull().default("PENDING"), // PENDING | RUNNING | BLOCKED | WAITING_APPROVAL | DONE | FAILED
  dependsOn: jsonb("depends_on").notNull().default("[]"), // array of task IDs
  agentRunId: uuid("agent_run_id").references(() => agentRuns.id),
  scheduledFor: timestamp("scheduled_for"),
  checkpoint: jsonb("checkpoint"),
  attempts: integer("attempts").notNull().default(0),
  result: jsonb("result"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const schedules = pgTable("schedules", {
  id: uuid("id").primaryKey().defaultRandom(),
  workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id),
  agentKey: varchar("agent_key", { length: 100 }),
  missionTemplate: jsonb("mission_template"),
  cron: varchar("cron", { length: 100 }).notNull(),
  eventTrigger: varchar("event_trigger", { length: 100 }),
  enabled: boolean("enabled").notNull().default(true),
  nextRunAt: timestamp("next_run_at"),
  lastRunAt: timestamp("last_run_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const missionEvents = pgTable("mission_events", {
  id: uuid("id").primaryKey().defaultRandom(),
  missionId: uuid("mission_id").notNull().references(() => missions.id),
  type: varchar("type", { length: 100 }).notNull(), // e.g. TASK_START, TASK_DONE, HANDOFF, APPROVAL_PENDING
  payload: jsonb("payload").notNull().default("{}"),
  actorType: varchar("actor_type", { length: 20 }).notNull(), // HUMAN | AGENT
  at: timestamp("at").notNull().defaultNow(),
});

// --- 7. Proposed Actions & Approvals ---

export const proposedActions = pgTable("proposed_actions", {
  id: uuid("id").primaryKey().defaultRandom(),
  workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id),
  agentRunId: uuid("agent_run_id").notNull().references(() => agentRuns.id),
  toolName: varchar("tool_name", { length: 100 }).notNull(),
  toolInput: jsonb("tool_input").notNull(),
  rationale: text("rationale"),
  confidence: numeric("confidence", { precision: 5, scale: 4 }).notNull().default("1.0000"),
  risk: varchar("risk", { length: 20 }).notNull().default("LOW"), // LOW | MEDIUM | HIGH
  estImpact: text("est_impact"),
  status: varchar("status", { length: 50 }).notNull().default("PENDING"), // PENDING | APPROVED | REJECTED | EXECUTED | EXPIRED
  reviewedBy: uuid("reviewed_by").references(() => users.id),
  reviewedAt: timestamp("reviewed_at"),
  executedJournalEntryId: uuid("executed_journal_entry_id").references(() => journalEntries.id),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const approvalPolicies = pgTable("approval_policies", {
  id: uuid("id").primaryKey().defaultRandom(),
  workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id),
  toolName: varchar("tool_name", { length: 100 }).notNull(),
  condition: jsonb("condition").notNull().default("{}"), // e.g. { amount_max: 10.00 }
  action: varchar("action", { length: 50 }).notNull().default("APPROVE"), // APPROVE | AUTO
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

// --- 8. Knowledge & RAG Layer ---

export const documents = pgTable("documents", {
  id: uuid("id").primaryKey().defaultRandom(),
  workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id),
  kind: varchar("kind", { length: 50 }).notNull(), // CONTRACT | BILL | STATEMENT | POLICY
  filename: text("filename").notNull(),
  storageRef: text("storage_ref").notNull(),
  extracted: jsonb("extracted"),
  status: varchar("status", { length: 50 }).notNull().default("UPLOADED"), // UPLOADED | PROCESSING | PROCESSED | FAILED
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const embeddings = pgTable("embeddings", {
  id: uuid("id").primaryKey().defaultRandom(),
  workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id),
  sourceType: varchar("source_type", { length: 50 }).notNull(), // TRANSACTION | DOCUMENT | POLICY | MASTER_DATA
  sourceId: uuid("source_id").notNull(),
  chunk: text("chunk").notNull(),
  embedding: vector("embedding", { dimensions: 1536 }),
  metadata: jsonb("metadata").notNull().default("{}"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

// --- 9. Semantic Layer ( NL -> Metrics ) ---

export const metrics = pgTable("metrics", {
  id: uuid("id").primaryKey().defaultRandom(),
  workspaceId: uuid("workspace_id").references(() => workspaces.id), // null = default platform-level metrics
  key: varchar("key", { length: 100 }).notNull(),
  name: text("name").notNull(),
  definitionSql: text("definition_sql").notNull(),
  grain: varchar("grain", { length: 50 }), // DAILY | MONTHLY | QUARTERLY | YEARLY
  filtersAllowed: jsonb("filters_allowed").notNull().default("[]"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

// --- 10. Conversational UX & Business Objects (Invoices) ---

export const chatThreads = pgTable("chat_threads", {
  id: uuid("id").primaryKey().defaultRandom(),
  workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id),
  title: text("title").notNull(),
  createdBy: uuid("created_by").notNull().references(() => users.id),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const chatMessages = pgTable("chat_messages", {
  id: uuid("id").primaryKey().defaultRandom(),
  threadId: uuid("thread_id").notNull().references(() => chatThreads.id),
  workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id),
  role: varchar("role", { length: 20 }).notNull(), // system | user | assistant
  content: text("content").notNull(),
  agentRunId: uuid("agent_run_id"), // links to agent_runs.id if message was produced by an agent step
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const invoices = pgTable("invoices", {
  id: uuid("id").primaryKey().defaultRandom(),
  workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id),
  invoiceNo: varchar("invoice_no", { length: 100 }).notNull(),
  customerId: uuid("customer_id").notNull().references(() => customers.id),
  date: timestamp("date").notNull(),
  dueDate: timestamp("due_date").notNull(),
  status: varchar("status", { length: 50 }).notNull().default("DRAFT"), // DRAFT | SUBMITTED | PAID | VOID
  totalAmount: numeric("total_amount", { precision: 18, scale: 4 }).notNull().default("0.0000"),
  journalEntryId: uuid("journal_entry_id").references(() => journalEntries.id),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const invoiceLines = pgTable("invoice_lines", {
  id: uuid("id").primaryKey().defaultRandom(),
  invoiceId: uuid("invoice_id").notNull().references(() => invoices.id),
  workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id),
  itemId: uuid("item_id").notNull().references(() => items.id),
  quantity: numeric("quantity", { precision: 18, scale: 4 }).notNull().default("1.0000"),
  unitPrice: numeric("unit_price", { precision: 18, scale: 4 }).notNull().default("0.0000"),
  amount: numeric("amount", { precision: 18, scale: 4 }).notNull().default("0.0000"),
});

// --- 11. AI-Native Onboarding & Setup (Onboarding) ---

export const onboardingSessions = pgTable("onboarding_sessions", {
  id: uuid("id").primaryKey().defaultRandom(),
  workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id),
  status: varchar("status", { length: 50 }).notNull().default("IN_PROGRESS"), // IN_PROGRESS | PROPOSED | COMPLETED | FAILED
  mode: varchar("mode", { length: 50 }).notNull().default("CONVERSATIONAL"), // CONVERSATIONAL | IMPORT | DOCUMENT
  transcript: jsonb("transcript").notNull().default("[]"), // Array of { role: string, content: string }
  proposedConfig: jsonb("proposed_config"), // Proposed CoA, tax codes, etc.
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const setupTemplates = pgTable("setup_templates", {
  id: uuid("id").primaryKey().defaultRandom(),
  industry: varchar("industry", { length: 100 }).notNull(), // e.g., SERVICES | RETAIL | DISTRIBUTION
  coa: jsonb("coa").notNull().default("[]"), // Array of default accounts { code, name, type, normalBalance }
  taxDefaults: jsonb("tax_defaults").notNull().default("[]"), // Default tax rates
  modules: jsonb("modules").notNull().default("[]"), // Enabled modules list
  metrics: jsonb("metrics").notNull().default("[]"), // Default semantic layer metrics
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const importJobs = pgTable("import_jobs", {
  id: uuid("id").primaryKey().defaultRandom(),
  workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id),
  sourceKind: varchar("source_kind", { length: 50 }).notNull(), // QBO | XERO | SPREADSHEET
  fileRef: text("file_ref").notNull(),
  mapping: jsonb("mapping").notNull().default("{}"), // User-approved column mappings
  detected: jsonb("detected").notNull().default("{}"), // Raw extracted lines, confidence, classification
  status: varchar("status", { length: 50 }).notNull().default("PENDING"), // PENDING | MAPPED | RECONCILED | POSTED | FAILED
  openingJournalEntryId: uuid("opening_journal_entry_id").references(() => journalEntries.id),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const setupChecklist = pgTable("setup_checklist", {
  id: uuid("id").primaryKey().defaultRandom(),
  workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id),
  item: text("item").notNull(),
  status: varchar("status", { length: 50 }).notNull().default("PENDING"), // PENDING | DONE
  ownerRole: varchar("owner_role", { length: 50 }).notNull().default("OWNER"),
  aiAssisted: boolean("ai_assisted").notNull().default(false),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

// --- 12. Finance & Accounting Tables ---

export const bankAccounts = pgTable("bank_accounts", {
  id: uuid("id").primaryKey().defaultRandom(),
  workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id),
  name: varchar("name", { length: 255 }).notNull(),
  accountNo: varchar("account_no", { length: 100 }).notNull(),
  bankName: varchar("bank_name", { length: 255 }).notNull(),
  ledgerAccountId: uuid("ledger_account_id").notNull().references(() => accountsCoa.id),
  balance: numeric("balance", { precision: 18, scale: 4 }).notNull().default("0.0000"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const bankStatementLines = pgTable("bank_statement_lines", {
  id: uuid("id").primaryKey().defaultRandom(),
  workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id),
  bankAccountId: uuid("bank_account_id").notNull().references(() => bankAccounts.id),
  date: timestamp("date").notNull(),
  memo: text("memo").notNull(),
  amount: numeric("amount", { precision: 18, scale: 4 }).notNull().default("0.0000"),
  status: varchar("status", { length: 50 }).notNull().default("PENDING"), // PENDING | MATCHED
  matchedJournalLineId: uuid("matched_journal_line_id").references(() => journalLines.id),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const payments = pgTable("payments", {
  id: uuid("id").primaryKey().defaultRandom(),
  workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id),
  type: varchar("type", { length: 50 }).notNull(), // RECEIPT | DISBURSEMENT
  bankAccountId: uuid("bank_account_id").notNull().references(() => bankAccounts.id),
  amount: numeric("amount", { precision: 18, scale: 4 }).notNull().default("0.0000"),
  date: timestamp("date").notNull(),
  partyType: varchar("party_type", { length: 50 }).notNull(), // CUSTOMER | VENDOR
  partyId: uuid("party_id").notNull(),
  journalEntryId: uuid("journal_entry_id").references(() => journalEntries.id),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const paymentAllocations = pgTable("payment_allocations", {
  id: uuid("id").primaryKey().defaultRandom(),
  workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id),
  paymentId: uuid("payment_id").notNull().references(() => payments.id),
  invoiceId: uuid("invoice_id").references(() => invoices.id),
  billId: uuid("bill_id"), // placeholder for bills if procurement exists
  allocatedAmount: numeric("allocated_amount", { precision: 18, scale: 4 }).notNull().default("0.0000"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});
export const quotes = pgTable("quotes", {
  id: uuid("id").primaryKey().defaultRandom(),
  workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id),
  quoteNo: varchar("quote_no", { length: 100 }).notNull(),
  customerId: uuid("customer_id").notNull().references(() => customers.id),
  date: timestamp("date").notNull(),
  expiryDate: timestamp("expiry_date").notNull(),
  status: varchar("status", { length: 50 }).notNull().default("DRAFT"), // DRAFT | SENT | ACCEPTED | EXPIRED
  totalAmount: numeric("total_amount", { precision: 18, scale: 4 }).notNull().default("0.0000"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const quoteLines = pgTable("quote_lines", {
  id: uuid("id").primaryKey().defaultRandom(),
  quoteId: uuid("quote_id").notNull().references(() => quotes.id),
  workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id),
  itemId: uuid("item_id").notNull().references(() => items.id),
  quantity: numeric("quantity", { precision: 18, scale: 4 }).notNull().default("1.0000"),
  unitPrice: numeric("unit_price", { precision: 18, scale: 4 }).notNull().default("0.0000"),
  amount: numeric("amount", { precision: 18, scale: 4 }).notNull().default("0.0000"),
});

export const salesOrders = pgTable("sales_orders", {
  id: uuid("id").primaryKey().defaultRandom(),
  workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id),
  orderNo: varchar("order_no", { length: 100 }).notNull(),
  customerId: uuid("customer_id").notNull().references(() => customers.id),
  quoteId: uuid("quote_id").references(() => quotes.id),
  date: timestamp("date").notNull(),
  status: varchar("status", { length: 50 }).notNull().default("DRAFT"), // DRAFT | CONFIRMED | FULFILLED | CANCELLED
  totalAmount: numeric("total_amount", { precision: 18, scale: 4 }).notNull().default("0.0000"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const salesOrderLines = pgTable("sales_order_lines", {
  id: uuid("id").primaryKey().defaultRandom(),
  salesOrderId: uuid("sales_order_id").notNull().references(() => salesOrders.id),
  workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id),
  itemId: uuid("item_id").notNull().references(() => items.id),
  quantity: numeric("quantity", { precision: 18, scale: 4 }).notNull().default("1.0000"),
  unitPrice: numeric("unit_price", { precision: 18, scale: 4 }).notNull().default("0.0000"),
  amount: numeric("amount", { precision: 18, scale: 4 }).notNull().default("0.0000"),
});

export const creditNotes = pgTable("credit_notes", {
  id: uuid("id").primaryKey().defaultRandom(),
  workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id),
  creditNoteNo: varchar("credit_note_no", { length: 100 }).notNull(),
  customerId: uuid("customer_id").notNull().references(() => customers.id),
  invoiceId: uuid("invoice_id").references(() => invoices.id),
  date: timestamp("date").notNull(),
  status: varchar("status", { length: 50 }).notNull().default("DRAFT"), // DRAFT | POSTED
  totalAmount: numeric("total_amount", { precision: 18, scale: 4 }).notNull().default("0.0000"),
  journalEntryId: uuid("journal_entry_id").references(() => journalEntries.id),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const creditNoteLines = pgTable("credit_note_lines", {
  id: uuid("id").primaryKey().defaultRandom(),
  creditNoteId: uuid("credit_note_id").notNull().references(() => creditNotes.id),
  workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id),
  itemId: uuid("item_id").notNull().references(() => items.id),
  quantity: numeric("quantity", { precision: 18, scale: 4 }).notNull().default("1.0000"),
  unitPrice: numeric("unit_price", { precision: 18, scale: 4 }).notNull().default("0.0000"),
  amount: numeric("amount", { precision: 18, scale: 4 }).notNull().default("0.0000"),
});

export const dunningMessages = pgTable("dunning_messages", {
  id: uuid("id").primaryKey().defaultRandom(),
  workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id),
  customerId: uuid("customer_id").notNull().references(() => customers.id),
  invoiceId: uuid("invoice_id").notNull().references(() => invoices.id),
  subject: text("subject").notNull(),
  body: text("body").notNull(),
  status: varchar("status", { length: 50 }).notNull().default("PENDING"), // PENDING_APPROVAL | SENT | REJECTED
  proposedActionId: uuid("proposed_action_id"), // links to proposed_actions.id if approval queue is used
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

// --- 13. Procure-to-Pay (P2P) Tables ---

export const purchaseOrders = pgTable("purchase_orders", {
  id: uuid("id").primaryKey().defaultRandom(),
  workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id),
  poNo: varchar("po_no", { length: 100 }).notNull(),
  vendorId: uuid("vendor_id").notNull().references(() => vendors.id),
  date: timestamp("date").notNull(),
  status: varchar("status", { length: 50 }).notNull().default("DRAFT"), // DRAFT | CONFIRMED | RECEIVED | BILLED | CANCELLED
  totalAmount: numeric("total_amount", { precision: 18, scale: 4 }).notNull().default("0.0000"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const purchaseOrderLines = pgTable("purchase_order_lines", {
  id: uuid("id").primaryKey().defaultRandom(),
  purchaseOrderId: uuid("purchase_order_id").notNull().references(() => purchaseOrders.id),
  workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id),
  itemId: uuid("item_id").notNull().references(() => items.id),
  quantity: numeric("quantity", { precision: 18, scale: 4 }).notNull().default("1.0000"),
  qtyReceived: numeric("qty_received", { precision: 18, scale: 4 }).notNull().default("0.0000"),
  qtyBilled: numeric("qty_billed", { precision: 18, scale: 4 }).notNull().default("0.0000"),
  unitPrice: numeric("unit_price", { precision: 18, scale: 4 }).notNull().default("0.0000"),
  amount: numeric("amount", { precision: 18, scale: 4 }).notNull().default("0.0000"),
});

export const goodsReceipts = pgTable("goods_receipts", {
  id: uuid("id").primaryKey().defaultRandom(),
  workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id),
  grNo: varchar("gr_no", { length: 100 }).notNull(),
  purchaseOrderId: uuid("purchase_order_id").notNull().references(() => purchaseOrders.id),
  date: timestamp("date").notNull(),
  journalEntryId: uuid("journal_entry_id").references(() => journalEntries.id),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const goodsReceiptLines = pgTable("goods_receipt_lines", {
  id: uuid("id").primaryKey().defaultRandom(),
  goodsReceiptId: uuid("goods_receipt_id").notNull().references(() => goodsReceipts.id),
  workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id),
  itemId: uuid("item_id").notNull().references(() => items.id),
  quantity: numeric("quantity", { precision: 18, scale: 4 }).notNull().default("1.0000"),
  unitPrice: numeric("unit_price", { precision: 18, scale: 4 }).notNull().default("0.0000"),
  amount: numeric("amount", { precision: 18, scale: 4 }).notNull().default("0.0000"),
});

export const vendorBills = pgTable("vendor_bills", {
  id: uuid("id").primaryKey().defaultRandom(),
  workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id),
  billNo: varchar("bill_no", { length: 100 }).notNull(),
  vendorId: uuid("vendor_id").notNull().references(() => vendors.id),
  purchaseOrderId: uuid("purchase_order_id").references(() => purchaseOrders.id),
  date: timestamp("date").notNull(),
  dueDate: timestamp("due_date").notNull(),
  status: varchar("status", { length: 50 }).notNull().default("DRAFT"), // DRAFT | SUBMITTED | PAID | VOID
  totalAmount: numeric("total_amount", { precision: 18, scale: 4 }).notNull().default("0.0000"),
  journalEntryId: uuid("journal_entry_id").references(() => journalEntries.id),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const vendorBillLines = pgTable("vendor_bill_lines", {
  id: uuid("id").primaryKey().defaultRandom(),
  vendorBillId: uuid("vendor_bill_id").notNull().references(() => vendorBills.id),
  workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id),
  itemId: uuid("item_id").notNull().references(() => items.id),
  quantity: numeric("quantity", { precision: 18, scale: 4 }).notNull().default("1.0000"),
  unitPrice: numeric("unit_price", { precision: 18, scale: 4 }).notNull().default("0.0000"),
  amount: numeric("amount", { precision: 18, scale: 4 }).notNull().default("0.0000"),
});

// --- 14. Inventory Tables ---

export const warehouses = pgTable("warehouses", {
  id: uuid("id").primaryKey().defaultRandom(),
  workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id),
  name: varchar("name", { length: 255 }).notNull(),
  code: varchar("code", { length: 100 }).notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const stockLevels = pgTable("stock_levels", {
  id: uuid("id").primaryKey().defaultRandom(),
  workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id),
  warehouseId: uuid("warehouse_id").notNull().references(() => warehouses.id),
  itemId: uuid("item_id").notNull().references(() => items.id),
  onHand: numeric("on_hand", { precision: 18, scale: 4 }).notNull().default("0.0000"),
  reserved: numeric("reserved", { precision: 18, scale: 4 }).notNull().default("0.0000"),
  weightedAverageCost: numeric("weighted_average_cost", { precision: 18, scale: 4 }).notNull().default("0.0000"),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const stockMovements = pgTable("stock_movements", {
  id: uuid("id").primaryKey().defaultRandom(),
  workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id),
  warehouseId: uuid("warehouse_id").notNull().references(() => warehouses.id),
  itemId: uuid("item_id").notNull().references(() => items.id),
  type: varchar("type", { length: 50 }).notNull(), // RECEIPT | ISSUE | ADJUSTMENT | TRANSFER
  quantity: numeric("quantity", { precision: 18, scale: 4 }).notNull(),
  unitCost: numeric("unit_cost", { precision: 18, scale: 4 }).notNull(),
  totalCost: numeric("total_cost", { precision: 18, scale: 4 }).notNull(),
  sourceDocType: varchar("source_doc_type", { length: 100 }), // GOODS_RECEIPT | INVOICE | ADJUSTMENT
  sourceDocId: uuid("source_doc_id"),
  journalEntryId: uuid("journal_entry_id").references(() => journalEntries.id),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

// --- 15. HR & Payroll Tables ---

export const employees = pgTable("employees", {
  id: uuid("id").primaryKey().defaultRandom(),
  workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id),
  name: varchar("name", { length: 255 }).notNull(),
  email: varchar("email", { length: 255 }).notNull(),
  role: varchar("role", { length: 100 }).notNull().default("STAFF"), // e.g., SALES, OPERATOR, STAFF
  payType: varchar("pay_type", { length: 50 }).notNull(), // SALARY | HOURLY
  basePay: numeric("base_pay", { precision: 18, scale: 4 }).notNull().default("0.0000"),
  taxProfile: jsonb("tax_profile").notNull().default("{}"), // Configurable tax structure (with statutory references)
  status: varchar("status", { length: 50 }).notNull().default("ACTIVE"), // ACTIVE | SUSPENDED | TERMINATED
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const payComponents = pgTable("pay_components", {
  id: uuid("id").primaryKey().defaultRandom(),
  workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id),
  name: varchar("name", { length: 100 }).notNull(),
  type: varchar("type", { length: 50 }).notNull(), // EARNING | DEDUCTION | EMPLOYER_CONTRIBUTION | TAX
  calcMethod: varchar("calc_method", { length: 50 }).notNull(), // FLAT_AMOUNT | RATE_PERCENT
  value: numeric("value", { precision: 18, scale: 4 }).notNull().default("0.0000"), // flat amount or percent (e.g. 0.05 for 5%)
});

export const payrollRuns = pgTable("payroll_runs", {
  id: uuid("id").primaryKey().defaultRandom(),
  workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id),
  periodId: uuid("period_id").notNull().references(() => accountingPeriods.id),
  status: varchar("status", { length: 50 }).notNull().default("DRAFT"), // DRAFT | POSTED
  grossPay: numeric("gross_pay", { precision: 18, scale: 4 }).notNull().default("0.0000"),
  deductions: numeric("deductions", { precision: 18, scale: 4 }).notNull().default("0.0000"),
  tax: numeric("tax", { precision: 18, scale: 4 }).notNull().default("0.0000"),
  netPay: numeric("net_pay", { precision: 18, scale: 4 }).notNull().default("0.0000"),
  journalEntryId: uuid("journal_entry_id").references(() => journalEntries.id),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const payslips = pgTable("payslips", {
  id: uuid("id").primaryKey().defaultRandom(),
  workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id),
  payrollRunId: uuid("payroll_run_id").notNull().references(() => payrollRuns.id),
  employeeId: uuid("employee_id").notNull().references(() => employees.id),
  grossPay: numeric("gross_pay", { precision: 18, scale: 4 }).notNull().default("0.0000"),
  deductions: numeric("deductions", { precision: 18, scale: 4 }).notNull().default("0.0000"),
  tax: numeric("tax", { precision: 18, scale: 4 }).notNull().default("0.0000"),
  netPay: numeric("net_pay", { precision: 18, scale: 4 }).notNull().default("0.0000"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const payslipLines = pgTable("payslip_lines", {
  id: uuid("id").primaryKey().defaultRandom(),
  payslipId: uuid("payslip_id").notNull().references(() => payslips.id),
  workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id),
  payComponentId: uuid("pay_component_id").references(() => payComponents.id),
  name: varchar("name", { length: 100 }).notNull(),
  type: varchar("type", { length: 50 }).notNull(), // EARNING | DEDUCTION | EMPLOYER_CONTRIBUTION | TAX
  amount: numeric("amount", { precision: 18, scale: 4 }).notNull().default("0.0000"),
});

export const timeEntries = pgTable("time_entries", {
  id: uuid("id").primaryKey().defaultRandom(),
  workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id),
  employeeId: uuid("employee_id").notNull().references(() => employees.id),
  date: timestamp("date").notNull(),
  hours: numeric("hours", { precision: 18, scale: 4 }).notNull().default("0.0000"),
  status: varchar("status", { length: 50 }).notNull().default("APPROVED"), // DRAFT | SUBMITTED | APPROVED
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const leaveBalances = pgTable("leave_balances", {
  id: uuid("id").primaryKey().defaultRandom(),
  workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id),
  employeeId: uuid("employee_id").notNull().references(() => employees.id),
  category: varchar("category", { length: 50 }).notNull(), // e.g. ANNUAL, SICK
  balanceDays: numeric("balance_days", { precision: 18, scale: 4 }).notNull().default("0.0000"),
});

// --- 16. Digital Twins & AI Avatars Tables ---

export const digitalTwins = pgTable("digital_twins", {
  id: uuid("id").primaryKey().defaultRandom(),
  workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id),
  employeeId: uuid("employee_id").notNull().references(() => employees.id),
  agentKey: varchar("agent_key", { length: 100 }).notNull(),
  persona: jsonb("persona").notNull().default("{}"),
  knowledgeScope: jsonb("knowledge_scope").notNull().default("{}"),
  allowedTools: jsonb("allowed_tools").notNull().default("[]"), // Array of tool names: subset of owner permissions
  autonomy: varchar("autonomy", { length: 50 }).notNull().default("APPROVE"), // SUGGEST | APPROVE | AUTO
  disclosurePolicy: varchar("disclosure_policy", { length: 100 }).notNull().default("AI_ACTING_ON_BEHALF"),
  status: varchar("status", { length: 50 }).notNull().default("DRAFT"), // DRAFT | ACTIVE | PAUSED | DISABLED
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const twinTrainingSources = pgTable("twin_training_sources", {
  id: uuid("id").primaryKey().defaultRandom(),
  twinId: uuid("twin_id").notNull().references(() => digitalTwins.id),
  sourceType: varchar("source_type", { length: 100 }).notNull(), // EMAIL | SLACK | TRANSACTIONS
  sourceRef: text("source_ref").notNull(),
  consentBy: uuid("consent_by").notNull().references(() => users.id),
  consentedAt: timestamp("consented_at").notNull().defaultNow(),
});

export const twinActivity = pgTable("twin_activity", {
  id: uuid("id").primaryKey().defaultRandom(),
  twinId: uuid("twin_id").notNull().references(() => digitalTwins.id),
  agentRunId: uuid("agent_run_id").notNull().references(() => agentRuns.id),
  summary: text("summary").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

// --- 17. System-Wide AI Coverage Audit & Backlog Tables ---

export const expenses = pgTable("expenses", {
  id: uuid("id").primaryKey().defaultRandom(),
  workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id),
  merchantName: varchar("merchant_name", { length: 255 }).notNull(),
  amount: numeric("amount", { precision: 18, scale: 4 }).notNull().default("0.0000"),
  date: timestamp("date").notNull(),
  category: varchar("category", { length: 100 }).notNull(), // TRAVEL | MEALS | SOFTWARE | OFFICE
  status: varchar("status", { length: 50 }).notNull().default("DRAFT"), // DRAFT | PENDING_APPROVAL | APPROVED | REJECTED | REIMBURSED
  policyCheckPassed: boolean("policy_check_passed").notNull().default(true),
  policyViolationReason: text("policy_ some_reason"),
  employeeId: uuid("employee_id").references(() => employees.id),
  journalEntryId: uuid("journal_entry_id").references(() => journalEntries.id),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const inboundMessages = pgTable("inbound_messages", {
  id: uuid("id").primaryKey().defaultRandom(),
  workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id),
  sender: varchar("sender", { length: 255 }).notNull(),
  subject: text("subject").notNull(),
  body: text("body").notNull(),
  classifiedType: varchar("classified_type", { length: 100 }), // BILL | REMITTANCE | ORDER | CUSTOMER_QUERY | DISPUTE
  routingStatus: varchar("routing_status", { length: 50 }).notNull().default("RECEIVED"), // RECEIVED | ROUTED | IGNORED
  routedToModule: varchar("routed_to_module", { length: 100 }),
  routedRecordId: uuid("routed_record_id"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const generatedDocuments = pgTable("generated_documents", {
  id: uuid("id").primaryKey().defaultRandom(),
  workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id),
  docType: varchar("doc_type", { length: 100 }).notNull(), // STATEMENT | PO | Dun | CONTRACT | REMITTANCE
  title: text("title").notNull(),
  content: text("content").notNull(), // Draft content compiled from live data
  metadata: jsonb("metadata").notNull().default("{}"), // details like target customerId or vendorId
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

// --- 18. Integration & Connector Hub Tables ---

export const connectors = pgTable("connectors", {
  id: uuid("id").primaryKey().defaultRandom(),
  key: varchar("key", { length: 100 }).notNull().unique(), // e.g. bank_wells_fargo, gmail, stripe
  name: varchar("name", { length: 255 }).notNull(),
  category: varchar("category", { length: 100 }).notNull(), // e.g. BANK, EMAIL, PAYMENT, ESIGN
  capabilities: jsonb("capabilities").notNull().default("[]"), // array of capabilities
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const connectorAccounts = pgTable("connector_accounts", {
  id: uuid("id").primaryKey().defaultRandom(),
  workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id),
  connectorKey: varchar("connector_key", { length: 100 }).notNull().references(() => connectors.key),
  authMode: varchar("auth_mode", { length: 50 }).notNull().default("OAUTH2"), // OAUTH2 | API_KEY | BASIC
  credentialRef: text("credential_ref").notNull(), // encrypted credential (e.g. JSON string)
  status: varchar("status", { length: 50 }).notNull().default("CONNECTED"), // CONNECTED | DISCONNECTED | SUSPENDED
  scopes: jsonb("scopes").notNull().default("[]"),
  connectedBy: uuid("connected_by").notNull().references(() => users.id),
  connectedAt: timestamp("connected_at").notNull().defaultNow(),
});

export const syncJobs = pgTable("sync_jobs", {
  id: uuid("id").primaryKey().defaultRandom(),
  workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id),
  connectorAccountId: uuid("connector_account_id").notNull().references(() => connectorAccounts.id),
  direction: varchar("direction", { length: 20 }).notNull(), // INBOUND | OUTBOUND
  cursor: text("cursor"), // cursor for incremental sync
  schedule: varchar("schedule", { length: 100 }), // cron schedule if scheduled
  lastRunAt: timestamp("last_run_at"),
  status: varchar("status", { length: 50 }).notNull().default("IDLE"), // IDLE | RUNNING | COMPLETED | FAILED
  stats: jsonb("stats").notNull().default("{}"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const externalEntityMap = pgTable("external_entity_map", {
  id: uuid("id").primaryKey().defaultRandom(),
  workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id),
  connectorKey: varchar("connector_key", { length: 100 }).notNull().references(() => connectors.key),
  externalId: varchar("external_id", { length: 255 }).notNull(),
  internalType: varchar("internal_type", { length: 100 }).notNull(), // e.g. CUSTOMER, VENDOR, INVOICE, BANK_STATEMENT_LINE
  internalId: uuid("internal_id").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const connectorWebhooks = pgTable("connector_webhooks", {
  id: uuid("id").primaryKey().defaultRandom(),
  workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id),
  connectorAccountId: uuid("connector_account_id").notNull().references(() => connectorAccounts.id),
  event: varchar("event", { length: 100 }).notNull(),
  secretRef: text("secret_ref").notNull(),
  enabled: boolean("enabled").notNull().default(true),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

// --- 19. Usage, Storage & AI Credits Tables ---

export const creditLedger = pgTable("credit_ledger", {
  id: uuid("id").primaryKey().defaultRandom(),
  accountId: uuid("account_id").notNull().references(() => accounts.id),
  workspaceId: uuid("workspace_id").references(() => workspaces.id), // Nullable for account-level transactions
  delta: numeric("delta", { precision: 18, scale: 4 }).notNull(), // positive for grant/top-up, negative for consumption
  reason: varchar("reason", { length: 255 }).notNull(), // e.g., MONTHLY_ALLOTMENT, TOP_UP, AI_REQUEST_CONSUMPTION
  refType: varchar("ref_type", { length: 100 }), // e.g., AGENT_RUN, MISSION, AI_REQUEST
  refId: uuid("ref_id"),
  model: varchar("model", { length: 100 }),
  tokens: integer("tokens"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const storageObjects = pgTable("storage_objects", {
  id: uuid("id").primaryKey().defaultRandom(),
  workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id),
  kind: varchar("kind", { length: 100 }).notNull(), // DOCUMENTS | EMBEDDINGS | EXPORTS | AUDIT
  bytes: numeric("bytes", { precision: 18, scale: 0 }).notNull(),
  sourceModule: varchar("source_module", { length: 100 }).notNull(), // e.g., invoice, p2p, reporting
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

// --- 20. Open Data Exchange & Interoperability Tables ---

export const apiKeys = pgTable("api_keys", {
  id: uuid("id").primaryKey().defaultRandom(),
  workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id),
  name: varchar("name", { length: 255 }).notNull(),
  keyHash: varchar("key_hash", { length: 255 }).notNull().unique(), // SHA-256 hash of API key
  prefix: varchar("prefix", { length: 20 }).notNull(), // e.g. "sk_live_"
  scopes: jsonb("scopes").notNull().default("[]"), // array of allowed tools/capabilities
  rateLimitPerMin: integer("rate_limit_per_min").notNull().default(60),
  status: varchar("status", { length: 50 }).notNull().default("ACTIVE"), // ACTIVE | REVOKED
  createdAt: timestamp("created_at").notNull().defaultNow(),
  expiresAt: timestamp("expires_at"),
});

export const interopImportJobs = pgTable("interop_import_jobs", {
  id: uuid("id").primaryKey().defaultRandom(),
  workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id),
  entity: varchar("entity", { length: 100 }).notNull(), // e.g., INVOICE, JOURNAL, CUSTOMER
  format: varchar("format", { length: 20 }).notNull(), // CSV | JSON | MD
  mapping: jsonb("mapping").notNull().default("{}"),
  dryRun: boolean("dry_run").notNull().default(true),
  rowsTotal: integer("rows_total").notNull().default(0),
  rowsOk: integer("rows_ok").notNull().default(0),
  rowsError: integer("rows_error").notNull().default(0),
  errorReport: jsonb("error_report").notNull().default("[]"),
  status: varchar("status", { length: 50 }).notNull().default("PENDING"), // PENDING | COMPLETED | FAILED
  createdByType: varchar("created_by_type", { length: 50 }).notNull().default("HUMAN"), // HUMAN | AGENT
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const interopExportJobs = pgTable("interop_export_jobs", {
  id: uuid("id").primaryKey().defaultRandom(),
  workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id),
  entity: varchar("entity", { length: 100 }).notNull(),
  format: varchar("format", { length: 20 }).notNull(), // CSV | JSON | MD
  filter: jsonb("filter").notNull().default("{}"),
  fileRef: text("file_ref"), // mock generated filepath or S3 URL
  status: varchar("status", { length: 50 }).notNull().default("PENDING"), // PENDING | COMPLETED | FAILED
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

// --- 21. MCP & Skills Extensibility Tables ---

export const mcpServers = pgTable("mcp_servers", {
  id: uuid("id").primaryKey().defaultRandom(),
  workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id),
  name: varchar("name", { length: 255 }).notNull(),
  url: varchar("url", { length: 500 }).notNull(),
  authRef: text("auth_ref"), // credentials reference
  trustLevel: varchar("trust_level", { length: 50 }).notNull().default("SANDBOX"), // SANDBOX | HIGH_TRUST
  status: varchar("status", { length: 50 }).notNull().default("ACTIVE"), // ACTIVE | DISABLED
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const mcpTools = pgTable("mcp_tools", {
  id: uuid("id").primaryKey().defaultRandom(),
  mcpServerId: uuid("mcp_server_id").notNull().references(() => mcpServers.id),
  workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id),
  name: varchar("name", { length: 255 }).notNull(), // e.g. "external_tool_key"
  schema: jsonb("schema").notNull().default("{}"), // Tool input/output parameters
  mutates: boolean("mutates").notNull().default(false),
  enabled: boolean("enabled").notNull().default(true),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const skills = pgTable("skills", {
  id: uuid("id").primaryKey().defaultRandom(),
  scope: varchar("scope", { length: 50 }).notNull().default("WORKSPACE"), // PLATFORM | ACCOUNT | WORKSPACE
  key: varchar("key", { length: 100 }).notNull().unique(), // e.g. "month_end_close"
  name: varchar("name", { length: 255 }).notNull(),
  description: text("description").notNull(),
  instructionsRef: text("instructions_ref").notNull(), // playbook instructions markdown or text
  requiredTools: jsonb("required_tools").notNull().default("[]"), // array of tool names, e.g. ["finance.create_journal", "finance.get_trial_balance"]
  inputs: jsonb("inputs").notNull().default("{}"),
  examples: jsonb("examples").notNull().default("[]"),
  version: varchar("version", { length: 50 }).notNull().default("1.0.0"),
  signedBy: uuid("signed_by").references(() => users.id),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const skillInstalls = pgTable("skill_installs", {
  id: uuid("id").primaryKey().defaultRandom(),
  workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id),
  skillId: uuid("skill_id").notNull().references(() => skills.id),
  enabled: boolean("enabled").notNull().default(true),
  autonomyOverride: varchar("autonomy_override", { length: 50 }), // OFF | SUGGEST | APPROVE | AUTO
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

// --- 22. External Agents & Swarms via MCP ---

export const externalAgentConnections = pgTable("external_agent_connections", {
  id: uuid("id").primaryKey().defaultRandom(),
  workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id),
  kind: varchar("kind", { length: 100 }).notNull(), // NATIVE | PAPERCLIP_HOSTED | PAPERCLIP_BYO | DIRECT_AGENT
  displayName: varchar("display_name", { length: 255 }).notNull(),
  authMode: varchar("auth_mode", { length: 50 }).notNull(), // OAUTH | API_KEY
  clientRef: text("client_ref"), // key hash or client_id
  role: varchar("role", { length: 50 }).notNull(), // e.g., VIEWER, ACCOUNTANT, OWNER
  exposedTools: jsonb("exposed_tools").notNull().default("[]"), // allowlist subset of tools
  maxAutonomy: varchar("max_autonomy", { length: 50 }).notNull().default("APPROVE"), // OFF | SUGGEST | APPROVE | AUTO
  spendCapUsd: numeric("spend_cap_usd", { precision: 18, scale: 4 }).notNull().default("0.0000"),
  status: varchar("status", { length: 50 }).notNull().default("ACTIVE"), // ACTIVE | PAUSED | REVOKED
  credentialHash: varchar("credential_hash", { length: 255 }), // SHA-256 key hash if API_KEY
  credentialShownOnceAt: timestamp("credential_shown_once_at"),
  setupState: varchar("setup_state", { length: 50 }).notNull().default("DRAFT"), // DRAFT | TESTED | LIVE
  lastTestAt: timestamp("last_test_at"),
  lastTestResult: text("last_test_result"),
  createdBy: uuid("created_by").references(() => users.id),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const connectionGuides = pgTable("connection_guides", {
  id: uuid("id").primaryKey().defaultRandom(),
  platform: varchar("platform", { length: 100 }).notNull(), // generic | openclaw | hermes | paperclip
  version: varchar("version", { length: 50 }).notNull().default("1.0.0"),
  templateMd: text("template_md").notNull(),
  fields: jsonb("fields").notNull().default("{}"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});


