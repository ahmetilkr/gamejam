import { and, desc, eq, inArray, sql } from "drizzle-orm";
import type { Database } from "@/db/client";
import { announcementRoles, announcements, eventRole, users } from "@/db/schema";
import { AppError } from "@/lib/errors";
import { writeAudit } from "../audit/audit-log";
import { authorize, can, type Actor, type EventRole } from "../auth/authorization";
import { lockEditableEvent } from "../events/event-guard";
import { enqueueJob } from "../jobs/queue";
import { notifyUsers, usersWithRoles } from "../notifications/notify";

const isPublished = sql<boolean>`${announcements.publishAt} <= now()`;

/** `publishAt` boşsa hemen yayınlanır. Rol seçilmezse etkinlikteki herkes görür. Yayınlanan duyuru değiştirilemez. */
export async function saveAnnouncement(
  db: Database, actor: Actor, eventId: string, announcementId: string | null, input: { title: string; body: string; roles: EventRole[]; publishAt: Date | null; sendsEmail: boolean },
) {
  authorize(actor, "event.manage", { eventId });
  return db.transaction(async (tx) => {
    await lockEditableEvent(tx, eventId);
    const values = { title: input.title, body: input.body, publishAt: input.publishAt ?? new Date(), sendsEmail: input.sendsEmail };
    let id = announcementId;
    if (id) {
      const [updated] = await tx.update(announcements).set(values).where(and(eq(announcements.id, id), eq(announcements.eventId, eventId), sql`not (${isPublished})`)).returning();
      if (!updated) throw new AppError("CONFLICT", "Yayınlanan duyuru değiştirilemez. Yeni bir duyuru yaz.");
      await tx.delete(announcementRoles).where(eq(announcementRoles.announcementId, id));
    } else {
      [{ id }] = await tx.insert(announcements).values({ eventId, createdBy: actor.userId, ...values }).returning({ id: announcements.id });
    }
    const roles = [...new Set(input.roles)];
    if (roles.length) await tx.insert(announcementRoles).values(roles.map((role) => ({ announcementId: id, role })));
    await enqueueJob(tx, "announcement.publish", { announcementId: id }, { runAt: values.publishAt, key: `announcement.publish:${id}` });
    await writeAudit(tx, { actorId: actor.userId, eventId, action: "announcement.saved", targetTable: "announcements", targetId: id, changes: { roles, publishAt: values.publishAt.toISOString() } });
    return id;
  });
}

export async function deleteAnnouncement(db: Database, actor: Actor, eventId: string, announcementId: string) {
  authorize(actor, "event.manage", { eventId });
  await db.transaction(async (tx) => {
    await lockEditableEvent(tx, eventId);
    const own = and(eq(announcements.id, announcementId), eq(announcements.eventId, eventId));
    if (!(await tx.$count(announcements, own))) throw new AppError("NOT_FOUND", "Duyuru bulunamadı.");
    await tx.delete(announcementRoles).where(eq(announcementRoles.announcementId, announcementId));
    await tx.delete(announcements).where(own);
    await writeAudit(tx, { actorId: actor.userId, eventId, action: "announcement.deleted", targetTable: "announcements", targetId: announcementId });
  });
}

/** Yayın bildirimi. Duyurunun görünmesi buna bağlı değildir; iş gecikse de sayfada zamanında açılır. */
export async function publishAnnouncement(db: Database, announcementId: string, appUrl: string) {
  await db.transaction(async (tx) => {
    const [item] = await tx.select().from(announcements).where(and(eq(announcements.id, announcementId), isPublished));
    if (!item) return;
    const roles = (await tx.select({ role: announcementRoles.role }).from(announcementRoles).where(eq(announcementRoles.announcementId, announcementId))).map((r) => r.role);
    await notifyUsers(tx, await usersWithRoles(tx, item.eventId, roles.length ? roles : [...eventRole.enumValues]), {
      type: "announcement", eventId: item.eventId, title: item.title, body: item.body.slice(0, 500), href: `/etkinlikler/${item.eventId}/duyurular`, key: `announcement:${item.id}`,
      ...(item.sendsEmail && { emailBaseUrl: appUrl }),
    });
  });
}

/** Yöneten bütün duyuruları, diğerleri yalnızca yayınlanmış ve kendi rolüne açık olanları görür. */
export async function listAnnouncements(db: Database, actor: Actor, eventId: string) {
  authorize(actor, "event.view", { eventId });
  const manages = can(actor, "event.manage", { eventId });
  const own = actor.roles.filter((r) => r.eventId === eventId).map((r) => r.role);
  const rows = await db.select({
    id: announcements.id, title: announcements.title, body: announcements.body, publishAt: announcements.publishAt, sendsEmail: announcements.sendsEmail, author: users.fullName, isPublished,
  }).from(announcements).innerJoin(users, eq(users.id, announcements.createdBy)).where(and(eq(announcements.eventId, eventId), manages ? undefined : and(isPublished, own.length
    ? sql`(not exists (select 1 from announcement_roles r where r.announcement_id = ${announcements.id}) or exists (select 1 from announcement_roles r where r.announcement_id = ${announcements.id} and r.role in (${sql.join(own.map((r) => sql`${r}::event_role`), sql`, `)})))`
    : sql`false`))).orderBy(desc(announcements.publishAt)).limit(200);
  const roles = rows.length ? await db.select().from(announcementRoles).where(inArray(announcementRoles.announcementId, rows.map((r) => r.id))) : [];
  return rows.map((row) => ({ ...row, roles: roles.filter((r) => r.announcementId === row.id).map((r) => r.role) }));
}
