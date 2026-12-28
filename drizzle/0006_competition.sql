CREATE TYPE "public"."jury_tie_breaker" AS ENUM('criterion', 'public_votes', 'shared');--> statement-breakpoint
ALTER TABLE "event_settings" ADD COLUMN "jury_due_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "event_settings" ADD COLUMN "jury_tie_breaker" "jury_tie_breaker" DEFAULT 'criterion' NOT NULL;--> statement-breakpoint
ALTER TABLE "event_settings" ADD COLUMN "public_vote_starts_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "event_settings" ADD COLUMN "public_vote_ends_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "teams" ADD COLUMN "repository_url" text;--> statement-breakpoint
ALTER TABLE "game_versions" ADD COLUMN "html5_root" text;--> statement-breakpoint
ALTER TABLE "game_versions" ADD COLUMN "note" text;--> statement-breakpoint
ALTER TABLE "event_settings" ADD CONSTRAINT "event_settings_vote_window_valid" CHECK (("event_settings"."public_vote_starts_at" is null) = ("event_settings"."public_vote_ends_at" is null) and ("event_settings"."public_vote_ends_at" is null or "event_settings"."public_vote_ends_at" > "event_settings"."public_vote_starts_at"));