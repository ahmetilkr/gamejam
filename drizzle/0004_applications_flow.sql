ALTER TYPE "public"."attempt_kind" ADD VALUE 'application';--> statement-breakpoint
ALTER TYPE "public"."attempt_kind" ADD VALUE 'application_link';--> statement-breakpoint
ALTER TABLE "event_settings" ADD COLUMN "selection_announced_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "applications" ADD COLUMN "privacy_accepted_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "applications" ADD COLUMN "updated_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "email_outbox" ADD COLUMN "event_id" uuid;--> statement-breakpoint
ALTER TABLE "email_outbox" ADD COLUMN "template_key" text;--> statement-breakpoint
ALTER TABLE "email_outbox" ADD CONSTRAINT "email_outbox_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "email_outbox_event_created_at_idx" ON "email_outbox" USING btree ("event_id","created_at");--> statement-breakpoint
-- Hazır isteğe bağlı alanlar, var olan etkinliklere de eklenir.
INSERT INTO "form_fields" ("event_id", "key", "label", "type", "position")
SELECT e."id", f."key", f."label", f."type"::"form_field_type", f."position"
FROM "events" e
CROSS JOIN (VALUES
  ('github_url', 'GitHub adresi', 'url', 1),
  ('portfolio_url', 'Portfolyo adresi', 'url', 2),
  ('experience', 'Önceki oyun geliştirme deneyimin', 'long_text', 3),
  ('tools', 'Bildiğin teknoloji ve araçlar', 'long_text', 4),
  ('motivation', 'Neden katılmak istiyorsun?', 'long_text', 5)
) AS f("key", "label", "type", "position")
ON CONFLICT ("event_id", "key") DO NOTHING;
