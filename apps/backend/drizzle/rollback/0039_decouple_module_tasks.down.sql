-- Rollback for 0039_decouple_module_tasks.sql. Run in one transaction. Not applied automatically.
-- WARNING: Only run after ensuring no standalone/untagged rows exist (raid_item_id IS NULL,
-- kano_request_id IS NULL, or opportunity_id IS NULL), otherwise SET NOT NULL will fail.
BEGIN;
DROP INDEX IF EXISTS "ost_solutions_project_opportunity_idx";
ALTER TABLE "ost_solutions" DROP CONSTRAINT IF EXISTS "ost_solutions_opportunity_id_ost_opportunities_id_fk";
ALTER TABLE "ost_solutions" ADD CONSTRAINT "ost_solutions_opportunity_id_ost_opportunities_id_fk" FOREIGN KEY ("opportunity_id") REFERENCES "public"."ost_opportunities"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "ost_solutions" ALTER COLUMN "opportunity_id" SET NOT NULL;

DROP INDEX IF EXISTS "kano_request_specs_project_request_idx";
ALTER TABLE "kano_request_specs" DROP CONSTRAINT IF EXISTS "kano_request_specs_kano_request_id_kano_requests_id_fk";
ALTER TABLE "kano_request_specs" ADD CONSTRAINT "kano_request_specs_kano_request_id_kano_requests_id_fk" FOREIGN KEY ("kano_request_id") REFERENCES "public"."kano_requests"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "kano_request_specs" ALTER COLUMN "kano_request_id" SET NOT NULL;
ALTER TABLE "kano_request_specs" DROP CONSTRAINT IF EXISTS "kano_request_specs_created_by_id_users_id_fk";
ALTER TABLE "kano_request_specs" DROP CONSTRAINT IF EXISTS "kano_request_specs_project_id_projects_id_fk";
ALTER TABLE "kano_request_specs" DROP COLUMN IF EXISTS "created_by_id";
ALTER TABLE "kano_request_specs" DROP COLUMN IF EXISTS "project_id";

DROP INDEX IF EXISTS "raid_mitigating_actions_project_raid_item_idx";
ALTER TABLE "raid_mitigating_actions" DROP CONSTRAINT IF EXISTS "raid_mitigating_actions_raid_item_id_raid_items_id_fk";
ALTER TABLE "raid_mitigating_actions" ADD CONSTRAINT "raid_mitigating_actions_raid_item_id_raid_items_id_fk" FOREIGN KEY ("raid_item_id") REFERENCES "public"."raid_items"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "raid_mitigating_actions" ALTER COLUMN "raid_item_id" SET NOT NULL;
ALTER TABLE "raid_mitigating_actions" DROP CONSTRAINT IF EXISTS "raid_mitigating_actions_created_by_id_users_id_fk";
ALTER TABLE "raid_mitigating_actions" DROP CONSTRAINT IF EXISTS "raid_mitigating_actions_project_id_projects_id_fk";
ALTER TABLE "raid_mitigating_actions" DROP COLUMN IF EXISTS "created_by_id";
ALTER TABLE "raid_mitigating_actions" DROP COLUMN IF EXISTS "project_id";

DELETE FROM drizzle.__drizzle_migrations WHERE created_at = 1796025000000;
COMMIT;
