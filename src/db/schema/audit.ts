import { index, jsonb, pgTable, text, uuid } from "drizzle-orm/pg-core";
import { createdAt, id } from "./_shared";
import { users } from "./accounts";
import { events } from "./events";

/** Yalnızca eklenir; UPDATE ve DELETE tetikleyiciyle engellenir. Gizli veri yazılmaz. */
export const auditLogs = pgTable("audit_logs", {
  id: id(),
  /** Sistem işlemlerinde boştur. */
  actorId: uuid("actor_id").references(() => users.id),
  eventId: uuid("event_id").references(() => events.id),
  action: text("action").notNull(),
  targetTable: text("target_table").notNull(),
  targetId: uuid("target_id"),
  changes: jsonb("changes").notNull().default({}),
  createdAt: createdAt(),
}, (t) => [
  index("audit_logs_event_created_at_idx").on(t.eventId, t.createdAt),
  index("audit_logs_actor_id_idx").on(t.actorId),
  index("audit_logs_target_idx").on(t.targetTable, t.targetId),
]);
