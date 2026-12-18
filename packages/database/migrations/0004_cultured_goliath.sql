ALTER TYPE "public"."email_ingest_processed_status" ADD VALUE 'retrying' BEFORE 'failed';--> statement-breakpoint
ALTER TABLE "email_ingest_processed" ADD COLUMN "attempts" integer DEFAULT 1 NOT NULL;