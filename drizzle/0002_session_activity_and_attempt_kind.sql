CREATE TYPE "public"."attempt_kind" AS ENUM('login', 'password_reset', 'password_change');--> statement-breakpoint
DROP INDEX "login_attempts_email_created_at_idx";--> statement-breakpoint
DROP INDEX "login_attempts_ip_created_at_idx";--> statement-breakpoint
ALTER TABLE "login_attempts" ADD COLUMN "kind" "attempt_kind" DEFAULT 'login' NOT NULL;--> statement-breakpoint
ALTER TABLE "sessions" ADD COLUMN "last_seen_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "sessions" ADD COLUMN "ip" "inet";--> statement-breakpoint
ALTER TABLE "sessions" ADD COLUMN "user_agent" text;--> statement-breakpoint
CREATE INDEX "login_attempts_kind_email_created_at_idx" ON "login_attempts" USING btree ("kind",lower("email"),"created_at");--> statement-breakpoint
CREATE INDEX "login_attempts_kind_ip_created_at_idx" ON "login_attempts" USING btree ("kind","ip","created_at");