import { sql } from "drizzle-orm";
import { check, foreignKey, index, pgEnum, pgTable, text, unique, uuid } from "drizzle-orm/pg-core";
import { createdAt, id, timestamptz } from "./_shared";
import { users } from "./accounts";
import { participants } from "./applications";
import { trainingSessions } from "./trainings";

export const attendanceStatus = pgEnum("attendance_status", ["present", "late", "excused", "absent"]);
export const attendanceMethod = pgEnum("attendance_method", ["qr", "manual"]);

export const attendanceQrCodes = pgTable("attendance_qr_codes", {
  id: id(),
  sessionId: uuid("session_id").notNull().references(() => trainingSessions.id),
  tokenHash: text("token_hash").notNull().unique(),
  expiresAt: timestamptz("expires_at").notNull(),
  createdAt: createdAt(),
}, (t) => [index("attendance_qr_codes_session_id_idx").on(t.sessionId)]);

export const attendanceRecords = pgTable("attendance_records", {
  id: id(),
  eventId: uuid("event_id").notNull(),
  sessionId: uuid("session_id").notNull(),
  participantId: uuid("participant_id").notNull(),
  status: attendanceStatus("status").notNull(),
  method: attendanceMethod("method").notNull(),
  createdAt: createdAt(),
}, (t) => [
  unique("attendance_records_session_participant_unique").on(t.sessionId, t.participantId),
  foreignKey({
    name: "attendance_records_session_event_fk",
    columns: [t.sessionId, t.eventId], foreignColumns: [trainingSessions.id, trainingSessions.eventId],
  }),
  foreignKey({
    name: "attendance_records_participant_event_fk",
    columns: [t.participantId, t.eventId], foreignColumns: [participants.id, participants.eventId],
  }),
  index("attendance_records_participant_id_idx").on(t.participantId),
]);

/** Yalnızca eklenir; UPDATE ve DELETE tetikleyiciyle engellenir. */
export const attendanceChanges = pgTable("attendance_changes", {
  id: id(),
  attendanceRecordId: uuid("attendance_record_id").notNull().references(() => attendanceRecords.id),
  oldStatus: attendanceStatus("old_status").notNull(),
  newStatus: attendanceStatus("new_status").notNull(),
  reason: text("reason").notNull(),
  changedBy: uuid("changed_by").notNull().references(() => users.id),
  createdAt: createdAt(),
}, (t) => [
  check("attendance_changes_status_differs", sql`${t.oldStatus} <> ${t.newStatus}`),
  check("attendance_changes_reason_not_blank", sql`length(btrim(${t.reason})) > 0`),
  index("attendance_changes_record_id_idx").on(t.attendanceRecordId),
  index("attendance_changes_changed_by_idx").on(t.changedBy),
]);
