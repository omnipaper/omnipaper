CREATE TYPE "public"."ai_run_status" AS ENUM('succeeded', 'partial', 'no_result', 'failed');--> statement-breakpoint
ALTER TYPE "public"."ai_suggestion_status" ADD VALUE 'superseded';--> statement-breakpoint
ALTER TYPE "public"."field_source" ADD VALUE 'workflow';--> statement-breakpoint
CREATE TABLE "ai_runs" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"feature" text NOT NULL,
	"document_id" text,
	"workflow_run_id" text,
	"provider" text NOT NULL,
	"model" text NOT NULL,
	"status" "ai_run_status" NOT NULL,
	"input_tokens" integer,
	"output_tokens" integer,
	"steps" integer,
	"duration_ms" integer NOT NULL,
	"result" jsonb,
	"error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "workflow_runs" DROP CONSTRAINT "workflow_runs_workflow_id_workflows_id_fk";
--> statement-breakpoint
DROP INDEX "ai_suggestions_doc_field_idx";--> statement-breakpoint
DROP INDEX "ai_suggestions_doc_field_def_idx";--> statement-breakpoint
ALTER TABLE "workflow_runs" ALTER COLUMN "workflow_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "ai_suggestions" ADD COLUMN "ai_run_id" text;--> statement-breakpoint
ALTER TABLE "document_field_changes" ADD COLUMN "ai_run_id" text;--> statement-breakpoint
ALTER TABLE "document_field_changes" ADD COLUMN "workflow_run_id" text;--> statement-breakpoint
ALTER TABLE "workflow_runs" ADD COLUMN "workflow_name" text;--> statement-breakpoint
ALTER TABLE "ai_runs" ADD CONSTRAINT "ai_runs_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_runs" ADD CONSTRAINT "ai_runs_document_id_documents_id_fk" FOREIGN KEY ("document_id") REFERENCES "public"."documents"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_runs" ADD CONSTRAINT "ai_runs_workflow_run_id_workflow_runs_id_fk" FOREIGN KEY ("workflow_run_id") REFERENCES "public"."workflow_runs"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ai_runs_org_created_at_idx" ON "ai_runs" USING btree ("organization_id","created_at");--> statement-breakpoint
CREATE INDEX "ai_runs_document_idx" ON "ai_runs" USING btree ("document_id");--> statement-breakpoint
ALTER TABLE "ai_suggestions" ADD CONSTRAINT "ai_suggestions_ai_run_id_ai_runs_id_fk" FOREIGN KEY ("ai_run_id") REFERENCES "public"."ai_runs"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "document_field_changes" ADD CONSTRAINT "document_field_changes_ai_run_id_ai_runs_id_fk" FOREIGN KEY ("ai_run_id") REFERENCES "public"."ai_runs"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "document_field_changes" ADD CONSTRAINT "document_field_changes_workflow_run_id_workflow_runs_id_fk" FOREIGN KEY ("workflow_run_id") REFERENCES "public"."workflow_runs"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workflow_runs" ADD CONSTRAINT "workflow_runs_workflow_id_workflows_id_fk" FOREIGN KEY ("workflow_id") REFERENCES "public"."workflows"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "ai_suggestions_doc_field_idx" ON "ai_suggestions" USING btree ("document_id","field") WHERE "ai_suggestions"."custom_property_definition_id" is null and "ai_suggestions"."status" = 'pending';--> statement-breakpoint
CREATE UNIQUE INDEX "ai_suggestions_doc_field_def_idx" ON "ai_suggestions" USING btree ("document_id","field","custom_property_definition_id") WHERE "ai_suggestions"."custom_property_definition_id" is not null and "ai_suggestions"."status" = 'pending';