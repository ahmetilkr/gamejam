import { and, desc, eq, sql } from "drizzle-orm";
import type { Database } from "@/db/client";
import { auditLogs, events, users } from "@/db/schema";
import { authorize, type Actor } from "../auth/authorization";

const PER_PAGE = 50;
/** Denetim kayıtlarını yalnızca sistem yöneticisi okur; kayıtlar değiştirilemez ve silinemez. */
export async function listAuditLogs(db: Database, actor: Actor, filter: { query: string; eventId?: string; page: number }) {
  authorize(actor, "users.manage");
  const pattern = `%${filter.query.replace(/[\\%_]/g, "\\$&")}%`;
  const where = and(filter.eventId ? eq(auditLogs.eventId, filter.eventId) : undefined,
    filter.query ? sql`(${auditLogs.action} ilike ${pattern} or lower(${users.fullName} collate "tr-x-icu") like lower(${pattern} collate "tr-x-icu"))` : undefined);
  const [{ total }] = await db.select({ total: sql<number>`count(*)::int` }).from(auditLogs).leftJoin(users, eq(users.id, auditLogs.actorId)).where(where);
  const pageCount = Math.max(1, Math.ceil(total / PER_PAGE));
  const page = Math.min(Math.max(1, filter.page), pageCount);
  const [rows, eventList] = await Promise.all([
    db.select({ id: auditLogs.id, action: auditLogs.action, targetTable: auditLogs.targetTable, targetId: auditLogs.targetId, changes: auditLogs.changes, createdAt: auditLogs.createdAt, actor: users.fullName, event: events.name })
      .from(auditLogs).leftJoin(users, eq(users.id, auditLogs.actorId)).leftJoin(events, eq(events.id, auditLogs.eventId)).where(where).orderBy(desc(auditLogs.createdAt), desc(auditLogs.id)).limit(PER_PAGE).offset((page - 1) * PER_PAGE),
    db.select({ id: events.id, name: events.name, year: events.year }).from(events).orderBy(desc(events.year), events.name),
  ]);
  return { rows, total, page, pageCount, events: eventList };
}
