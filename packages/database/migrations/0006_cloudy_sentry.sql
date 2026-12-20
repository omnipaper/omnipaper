CREATE TYPE "public"."catalog_kind" AS ENUM('documentType', 'storagePath', 'tag', 'customProperty');--> statement-breakpoint
CREATE TYPE "public"."description_author" AS ENUM('human', 'ai');--> statement-breakpoint
CREATE TYPE "public"."description_status" AS ENUM('applied', 'proposed', 'rejected');--> statement-breakpoint
CREATE TABLE "catalog_descriptions" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"kind" "catalog_kind" NOT NULL,
	"entry_id" text NOT NULL,
	"text" text,
	"author" "description_author" NOT NULL,
	"status" "description_status" DEFAULT 'applied' NOT NULL,
	"document_count" integer NOT NULL,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "catalog_descriptions" ADD CONSTRAINT "catalog_descriptions_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "catalog_descriptions" ADD CONSTRAINT "catalog_descriptions_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "catalog_descriptions_entry_idx" ON "catalog_descriptions" USING btree ("kind","entry_id","created_at");