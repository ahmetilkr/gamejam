CREATE TYPE "public"."file_purpose" AS ENUM('transcript', 'theme_image', 'sponsor_logo', 'training_material', 'team_logo', 'game_image', 'game_build', 'media', 'certificate');--> statement-breakpoint
ALTER TYPE "public"."attempt_kind" ADD VALUE 'upload';--> statement-breakpoint
ALTER TABLE "event_themes" ALTER COLUMN "home_layout" SET DEFAULT '{}'::jsonb;--> statement-breakpoint
ALTER TABLE "files" ADD COLUMN "purpose" "file_purpose" NOT NULL;--> statement-breakpoint
ALTER TABLE "files" ADD COLUMN "event_id" uuid;--> statement-breakpoint
ALTER TABLE "files" ADD COLUMN "claim_hash" text;--> statement-breakpoint
ALTER TABLE "files" ADD COLUMN "claim_expires_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "files" ADD CONSTRAINT "files_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "files_event_id_idx" ON "files" USING btree ("event_id");--> statement-breakpoint
CREATE INDEX "files_claim_expires_at_idx" ON "files" USING btree ("claim_expires_at") WHERE "files"."claim_expires_at" is not null;--> statement-breakpoint
ALTER TABLE "files" ADD CONSTRAINT "files_claim_hash_unique" UNIQUE("claim_hash");--> statement-breakpoint
ALTER TABLE "files" ADD CONSTRAINT "files_claim_complete" CHECK (("files"."claim_hash" is null) = ("files"."claim_expires_at" is null));