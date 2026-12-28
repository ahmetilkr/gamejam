import { sql } from "drizzle-orm";
import {
  type AnyPgColumn, bigint, check, index, pgEnum, pgTable, text, uuid,
} from "drizzle-orm/pg-core";
import { createdAt, id } from "./_shared";
import { users } from "./accounts";

export const fileVisibility = pgEnum("file_visibility", ["private", "public"]);
export const fileScanStatus = pgEnum("file_scan_status", ["pending", "clean", "rejected"]);

export const files = pgTable("files", {
  id: id(),
  storageKey: text("storage_key").notNull().unique(),
  originalName: text("original_name").notNull(),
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
  index("files_uploaded_by_idx").on(t.uploadedBy),
]);
