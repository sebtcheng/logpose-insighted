-- Decouple RAID mitigating actions, Kano revision specs, and OST solutions from mandatory parent records.
-- Idempotent and non-destructive: adds project_id & created_by_id where needed, backfills from parents,
-- relaxes parent FK nullability, switches parent FKs to ON DELETE SET NULL, and adds composite indexes.

ALTER TABLE "raid_mitigating_actions" ADD COLUMN IF NOT EXISTS "project_id" uuid;--> statement-breakpoint
ALTER TABLE "raid_mitigating_actions" ADD COLUMN IF NOT EXISTS "created_by_id" uuid;--> statement-breakpoint
UPDATE "raid_mitigating_actions" a
SET
  "project_id" = COALESCE(a."project_id", r."project_id"),
  "created_by_id" = COALESCE(a."created_by_id", r."created_by_id")
FROM "raid_items" r
WHERE a."raid_item_id" = r."id"
  AND (a."project_id" IS NULL OR a."created_by_id" IS NULL);--> statement-breakpoint
ALTER TABLE "raid_mitigating_actions" ALTER COLUMN "project_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "raid_mitigating_actions" ALTER COLUMN "created_by_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "raid_mitigating_actions" ALTER COLUMN "raid_item_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "raid_mitigating_actions" DROP CONSTRAINT IF EXISTS "raid_mitigating_actions_project_id_projects_id_fk";--> statement-breakpoint
ALTER TABLE "raid_mitigating_actions" ADD CONSTRAINT "raid_mitigating_actions_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "raid_mitigating_actions" DROP CONSTRAINT IF EXISTS "raid_mitigating_actions_created_by_id_users_id_fk";--> statement-breakpoint
ALTER TABLE "raid_mitigating_actions" ADD CONSTRAINT "raid_mitigating_actions_created_by_id_users_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "raid_mitigating_actions" DROP CONSTRAINT IF EXISTS "raid_mitigating_actions_raid_item_id_raid_items_id_fk";--> statement-breakpoint
ALTER TABLE "raid_mitigating_actions" ADD CONSTRAINT "raid_mitigating_actions_raid_item_id_raid_items_id_fk" FOREIGN KEY ("raid_item_id") REFERENCES "public"."raid_items"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "raid_mitigating_actions_project_raid_item_idx" ON "raid_mitigating_actions" USING btree ("project_id","raid_item_id");--> statement-breakpoint

ALTER TABLE "kano_request_specs" ADD COLUMN IF NOT EXISTS "project_id" uuid;--> statement-breakpoint
ALTER TABLE "kano_request_specs" ADD COLUMN IF NOT EXISTS "created_by_id" uuid;--> statement-breakpoint
UPDATE "kano_request_specs" s
SET
  "project_id" = COALESCE(s."project_id", r."project_id"),
  "created_by_id" = COALESCE(s."created_by_id", r."created_by_id")
FROM "kano_requests" r
WHERE s."kano_request_id" = r."id"
  AND (s."project_id" IS NULL OR s."created_by_id" IS NULL);--> statement-breakpoint
ALTER TABLE "kano_request_specs" ALTER COLUMN "project_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "kano_request_specs" ALTER COLUMN "created_by_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "kano_request_specs" ALTER COLUMN "kano_request_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "kano_request_specs" DROP CONSTRAINT IF EXISTS "kano_request_specs_project_id_projects_id_fk";--> statement-breakpoint
ALTER TABLE "kano_request_specs" ADD CONSTRAINT "kano_request_specs_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "kano_request_specs" DROP CONSTRAINT IF EXISTS "kano_request_specs_created_by_id_users_id_fk";--> statement-breakpoint
ALTER TABLE "kano_request_specs" ADD CONSTRAINT "kano_request_specs_created_by_id_users_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "kano_request_specs" DROP CONSTRAINT IF EXISTS "kano_request_specs_kano_request_id_kano_requests_id_fk";--> statement-breakpoint
ALTER TABLE "kano_request_specs" ADD CONSTRAINT "kano_request_specs_kano_request_id_kano_requests_id_fk" FOREIGN KEY ("kano_request_id") REFERENCES "public"."kano_requests"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "kano_request_specs_project_request_idx" ON "kano_request_specs" USING btree ("project_id","kano_request_id");--> statement-breakpoint

ALTER TABLE "ost_solutions" ALTER COLUMN "opportunity_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "ost_solutions" DROP CONSTRAINT IF EXISTS "ost_solutions_opportunity_id_ost_opportunities_id_fk";--> statement-breakpoint
ALTER TABLE "ost_solutions" ADD CONSTRAINT "ost_solutions_opportunity_id_ost_opportunities_id_fk" FOREIGN KEY ("opportunity_id") REFERENCES "public"."ost_opportunities"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "ost_solutions_project_opportunity_idx" ON "ost_solutions" USING btree ("project_id","opportunity_id");
