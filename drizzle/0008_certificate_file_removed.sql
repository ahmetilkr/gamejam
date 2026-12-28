ALTER TYPE "public"."certificate_type" ADD VALUE 'assistant_instructor';--> statement-breakpoint
ALTER TABLE "certificates" DROP CONSTRAINT "certificates_pdf_file_id_files_id_fk";
--> statement-breakpoint
DROP INDEX "certificates_pdf_file_id_idx";--> statement-breakpoint
ALTER TABLE "announcements" ALTER COLUMN "publish_at" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "event_settings" ADD COLUMN "media_requires_approval" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "announcements" ADD COLUMN "sends_email" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "certificates" DROP COLUMN "pdf_file_id";