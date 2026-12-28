ALTER TABLE "certificates" ADD COLUMN "subject_key" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "certificates" ADD COLUMN "content" jsonb NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "certificates_one_valid_per_subject" ON "certificates" USING btree ("event_id","user_id","type","subject_key") WHERE "certificates"."revoked_at" is null;