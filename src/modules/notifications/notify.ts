import { and, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import type { Database, Transaction } from "@/db/client";
import { eventRoles, notifications, users, type NotificationContent } from "@/db/schema";
import type { Actor, EventRole } from "../auth/authorization";
import { queueTemplateEmail } from "../email/templates";

type Notice = NotificationContent & {
  type: string;
  /** Etkinliğe bağlı olmayan bildirimde `null`. */
  eventId: string | null;
  /** Verilirse aynı olay kişiye ikinci kez bildirilmez. */
  key?: string;
  /** Verilirse e-posta da gider; bağlantıların kökü. */
  emailBaseUrl?: string;
};

/** Uygulama içi bildirim ve istenirse e-posta, işlemle aynı transaction'da yazılır. */
export async function notifyUsers(tx: Transaction, userIds: string[], notice: Notice) {
  const ids = [...new Set(userIds)];
  if (!ids.length) return 0;
  const content = { title: notice.title, body: notice.body, ...(notice.href && { href: notice.href }) };
  const added = await tx.insert(notifications).values(ids.map((userId) => ({
    userId, type: notice.type, content, dedupeKey: notice.key ? `${notice.key}:${userId}` : null,
  }))).onConflictDoNothing({ target: notifications.dedupeKey }).returning({ id: notifications.id, userId: notifications.userId });
  if (notice.emailBaseUrl && added.length) {
    const people = await tx.select({ id: users.id, email: users.email, fullName: users.fullName }).from(users)
      .where(and(inArray(users.id, added.map((a) => a.userId)), eq(users.status, "active")));
    for (const person of people) {
      await queueTemplateEmail(tx, {
        key: "notification", eventId: notice.eventId, recipient: person.email, idempotencyKey: `notification:${added.find((a) => a.userId === person.id)!.id}`,
        variables: { ad: person.fullName, baslik: notice.title, metin: notice.body, baglanti: new URL(notice.href ?? "/bildirimler", notice.emailBaseUrl).toString() },
      });
    }
  }
  return added.length;
}

export async function usersWithRoles(tx: Transaction, eventId: string, roles: EventRole[]) {
  const rows = await tx.selectDistinct({ id: eventRoles.userId }).from(eventRoles).innerJoin(users, eq(users.id, eventRoles.userId))
    .where(and(eq(eventRoles.eventId, eventId), isNull(eventRoles.revokedAt), inArray(eventRoles.role, roles), eq(users.status, "active")));
  return rows.map((r) => r.id);
}

export const NOTIFICATIONS_PER_PAGE = 20;
/** Herkes yalnızca kendi bildirimlerini görür ve işaretler. */
export async function listNotifications(db: Database, actor: Actor, requestedPage: number) {
  const mine = eq(notifications.userId, actor.userId);
  const total = await db.$count(notifications, mine);
  const pageCount = Math.max(1, Math.ceil(total / NOTIFICATIONS_PER_PAGE));
  const page = Math.min(Math.max(1, requestedPage), pageCount);
  const rows = await db.select().from(notifications).where(mine).orderBy(desc(notifications.createdAt)).limit(NOTIFICATIONS_PER_PAGE).offset((page - 1) * NOTIFICATIONS_PER_PAGE);
  return { rows, total, page, pageCount };
}
export const countUnread = (db: Database, actor: Actor) =>
  db.$count(notifications, and(eq(notifications.userId, actor.userId), isNull(notifications.readAt)));

/** Tek bildirim açıldıysa gideceği adresi döndürür; adres yalnızca uygulama içidir. */
export async function markRead(db: Database, actor: Actor, notificationId: string | null) {
  const rows = await db.update(notifications).set({ readAt: sql`coalesce(${notifications.readAt}, now())` })
    .where(and(eq(notifications.userId, actor.userId), notificationId ? eq(notifications.id, notificationId) : isNull(notifications.readAt))).returning({ content: notifications.content });
  const href = notificationId ? rows[0]?.content.href : undefined;
  return href && /^\/(?![/\\])/.test(href) ? href : undefined;
}
