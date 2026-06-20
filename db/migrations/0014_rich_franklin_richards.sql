CREATE TABLE IF NOT EXISTS "connection_guides" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"platform" varchar(100) NOT NULL,
	"version" varchar(50) DEFAULT '1.0.0' NOT NULL,
	"template_md" text NOT NULL,
	"fields" jsonb DEFAULT '{}' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "external_agent_connections" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"kind" varchar(100) NOT NULL,
	"display_name" varchar(255) NOT NULL,
	"auth_mode" varchar(50) NOT NULL,
	"client_ref" text,
	"role" varchar(50) NOT NULL,
	"exposed_tools" jsonb DEFAULT '[]' NOT NULL,
	"max_autonomy" varchar(50) DEFAULT 'APPROVE' NOT NULL,
	"spend_cap_usd" numeric(18, 4) DEFAULT '0.0000' NOT NULL,
	"status" varchar(50) DEFAULT 'ACTIVE' NOT NULL,
	"credential_hash" varchar(255),
	"credential_shown_once_at" timestamp,
	"setup_state" varchar(50) DEFAULT 'DRAFT' NOT NULL,
	"last_test_at" timestamp,
	"last_test_result" text,
	"created_by" uuid,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "external_agent_connections" ADD CONSTRAINT "external_agent_connections_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "external_agent_connections" ADD CONSTRAINT "external_agent_connections_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
