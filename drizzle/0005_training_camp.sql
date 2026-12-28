ALTER TYPE "public"."training_material_type" ADD VALUE 'note';--> statement-breakpoint
ALTER TYPE "public"."training_material_type" ADD VALUE 'source_code';--> statement-breakpoint
ALTER TABLE "training_materials" DROP CONSTRAINT "training_materials_file_or_url";--> statement-breakpoint
ALTER TABLE "event_settings" ADD COLUMN "late_after_minutes" smallint DEFAULT 15 NOT NULL;--> statement-breakpoint
ALTER TABLE "event_settings" ADD COLUMN "qr_valid_seconds" smallint DEFAULT 90 NOT NULL;--> statement-breakpoint
ALTER TABLE "training_materials" ADD COLUMN "body" text;--> statement-breakpoint
ALTER TABLE "training_sessions" ADD COLUMN "cancelled_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "notifications" ADD COLUMN "dedupe_key" text;--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_dedupe_key_unique" UNIQUE("dedupe_key");--> statement-breakpoint
ALTER TABLE "event_settings" ADD CONSTRAINT "event_settings_late_after_range" CHECK ("event_settings"."late_after_minutes" between 0 and 240);--> statement-breakpoint
ALTER TABLE "event_settings" ADD CONSTRAINT "event_settings_qr_seconds_range" CHECK ("event_settings"."qr_valid_seconds" between 20 and 600);--> statement-breakpoint
ALTER TABLE "training_materials" ADD CONSTRAINT "training_materials_one_source" CHECK (num_nonnulls("training_materials"."file_id", "training_materials"."url", "training_materials"."body") = 1);