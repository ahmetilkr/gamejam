import { sql } from "drizzle-orm";
import {
  type AnyPgColumn, bigint, check, index, pgEnum, pgTable, text, uuid,
} from "drizzle-orm/pg-core";
import { createdAt, id, timestamptz } from "./_shared";
import { users } from "./accounts";
import { events } from "./events";

export const fileVisibility = pgEnum("file_visibility", ["private", "public"]);
export const fileScanStatus = pgEnum("file_scan_status", ["pending", "clean", "rejected"]);

export const filePurpose = pgEnum("file_purpose", [
  "transcript", "theme_image", "sponsor_logo", "training_material", "team_logo", "game_image", "game_build", "media", "certificate",
]);

export const files = pgTable("files", {
  id: id(),
  storageKey: text("storage_key").notNull().unique(),
  originalName: text("original_name").notNull(),
  purpose: filePurpose("purpose").notNull(),
  eventId: uuid("event_id").references((): AnyPgColumn => events.id),
  /** Dosya bir kayda bağlanana kadar doludur; bağlama hakkı yalnızca belirteci bilendedir. */
  claimHash: text("claim_hash").unique(),
  claimExpiresAt: timestamptz("claim_expires_at"),
  uploadedBy: uuid("uploaded_by").references((): AnyPgColumn => users.id),
  mimeType: text("mime_type").notNull(),
  sizeBytes: bigint("size_bytes", { mode: "number" }).notNull(),
  sha256: text("sha256").notNull(),
  visibility: fileVisibility("visibility").notNull().default("private"),
  scanStatus: fileScanStatus("scan_status").notNull().default("pending"),
  createdAt: createdAt(),
}, (t) => [
  check("files_size_bytes_positive", sql`${t.sizeBytes} > 0`),
  check("files_sha256_format", sql`${t.sha256} ~ '^[0-9a-f]{64}$'`),
  check("files_claim_complete", sql`(${t.claimHash} is null) = (${t.claimExpiresAt} is null)`),
  index("files_uploaded_by_idx").on(t.uploadedBy),
  index("files_event_id_idx").on(t.eventId),
  index("files_claim_expires_at_idx").on(t.claimExpiresAt).where(sql`${t.claimExpiresAt} is not null`),
]);
