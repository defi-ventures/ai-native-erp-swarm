CREATE TABLE IF NOT EXISTS "digital_twins" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"employee_id" uuid NOT NULL,
	"agent_key" varchar(100) NOT NULL,
	"persona" jsonb DEFAULT '{}' NOT NULL,
	"knowledge_scope" jsonb DEFAULT '{}' NOT NULL,
	"allowed_tools" jsonb DEFAULT '[]' NOT NULL,
	"autonomy" varchar(50) DEFAULT 'APPROVE' NOT NULL,
	"disclosure_policy" varchar(100) DEFAULT 'AI_ACTING_ON_BEHALF' NOT NULL,
	"status" varchar(50) DEFAULT 'DRAFT' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "twin_activity" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"twin_id" uuid NOT NULL,
	"agent_run_id" uuid NOT NULL,
	"summary" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "twin_training_sources" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"twin_id" uuid NOT NULL,
	"source_type" varchar(100) NOT NULL,
	"source_ref" text NOT NULL,
	"consent_by" uuid NOT NULL,
	"consented_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "employees" ADD COLUMN "status" varchar(50) DEFAULT 'ACTIVE' NOT NULL;--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "digital_twins" ADD CONSTRAINT "digital_twins_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "digital_twins" ADD CONSTRAINT "digital_twins_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "twin_activity" ADD CONSTRAINT "twin_activity_twin_id_digital_twins_id_fk" FOREIGN KEY ("twin_id") REFERENCES "public"."digital_twins"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "twin_activity" ADD CONSTRAINT "twin_activity_agent_run_id_agent_runs_id_fk" FOREIGN KEY ("agent_run_id") REFERENCES "public"."agent_runs"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "twin_training_sources" ADD CONSTRAINT "twin_training_sources_twin_id_digital_twins_id_fk" FOREIGN KEY ("twin_id") REFERENCES "public"."digital_twins"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "twin_training_sources" ADD CONSTRAINT "twin_training_sources_consent_by_users_id_fk" FOREIGN KEY ("consent_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
