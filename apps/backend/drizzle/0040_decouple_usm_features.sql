-- Allow usm_step_features to be detached from a step when moved across projects.
-- Idempotent and non-destructive: relaxes step_id NOT NULL and switches FK to ON DELETE SET NULL.
ALTER TABLE "usm_step_features" ALTER COLUMN "step_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "usm_step_features" DROP CONSTRAINT IF EXISTS "usm_step_features_step_id_usm_steps_id_fk";--> statement-breakpoint
ALTER TABLE "usm_step_features" ADD CONSTRAINT "usm_step_features_step_id_usm_steps_id_fk" FOREIGN KEY ("step_id") REFERENCES "public"."usm_steps"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "usm_step_features" DROP CONSTRAINT IF EXISTS "usm_step_features_project_step_fk";--> statement-breakpoint
ALTER TABLE "usm_step_features" ADD CONSTRAINT "usm_step_features_project_step_fk" FOREIGN KEY ("step_id","project_id") REFERENCES "public"."usm_steps"("id","project_id") ON DELETE set null ON UPDATE no action;
