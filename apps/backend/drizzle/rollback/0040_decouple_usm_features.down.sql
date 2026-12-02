-- Rollback 0040_decouple_usm_features (only safe when all rows have a non-null step_id).
ALTER TABLE "usm_step_features" DROP CONSTRAINT IF EXISTS "usm_step_features_project_step_fk";--> statement-breakpoint
ALTER TABLE "usm_step_features" ADD CONSTRAINT "usm_step_features_project_step_fk" FOREIGN KEY ("step_id","project_id") REFERENCES "public"."usm_steps"("id","project_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "usm_step_features" DROP CONSTRAINT IF EXISTS "usm_step_features_step_id_usm_steps_id_fk";--> statement-breakpoint
ALTER TABLE "usm_step_features" ADD CONSTRAINT "usm_step_features_step_id_usm_steps_id_fk" FOREIGN KEY ("step_id") REFERENCES "public"."usm_steps"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "usm_step_features" ALTER COLUMN "step_id" SET NOT NULL;
