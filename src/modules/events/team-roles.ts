import { and, asc, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import type { Database } from "@/db/client";
import { eventRoles, events, users } from "@/db/schema";
import { normalizeEmail } from "@/lib/email-address";
import { AppError } from "@/lib/errors";
import { writeAudit } from "../audit/audit-log";
import { authorize, can, type Actor, type EventRole } from "../auth/authorization";
import { lockEditableEvent } from "./event-guard";

const eventSummary = { id: events.id, name: events.name, slug: events.slug, year: events.year, status: events.status, visibility: events.visibility };

/** Sistem yöneticisi hepsini, diğerleri yalnızca rolü olan etkinlikleri görür. */
export async function listAccessibleEvents(db: Database, actor: Actor) {
  const query = db.select(eventSummary).from(events).orderBy(desc(events.year), asc(events.name)).$dynamic();
  if (can(actor, "events.viewAll")) return query;
  const ids = actor.roles.map((r) => r.eventId).filter((eventId) => can(actor, "event.view", { eventId }));
  return ids.length ? query.where(inArray(events.id, ids)) : [];
}

export async function getEventSummary(db: Database, actor: Actor, eventId: string) {
  authorize(actor, "event.view", { eventId });
  const [event] = await db.select(eventSummary).from(events).where(eq(events.id, eventId));
  if (!event) throw new AppError("NOT_FOUND", "Etkinlik bulunamadı.");
  return event;
}

export async function getEventTeam(db: Database, actor: Actor, eventId: string) {
  authorize(actor, "event.team.view", { eventId });
  const [event] = await db.select(eventSummary).from(events).where(eq(events.id, eventId));
  if (!event) throw new AppError("NOT_FOUND", "Etkinlik bulunamadı.");
  const members = await db.select({
    id: eventRoles.id, role: eventRoles.role, fullName: users.fullName, email: users.email, status: users.status,
  }).from(eventRoles).innerJoin(users, eq(users.id, eventRoles.userId))
    .where(and(eq(eventRoles.eventId, eventId), isNull(eventRoles.revokedAt)))
    .orderBy(asc(eventRoles.role), asc(users.fullName), asc(eventRoles.id));
  return { event, members };
}

export async function grantEventRole(
  db: Database, actor: Actor, input: { eventId: string; email: string; role: EventRole },
) {
  authorize(actor, "event.role.manage", input);
  await db.transaction(async (tx) => {
    const [user] = await tx.select({ id: users.id }).from(users)
      .where(and(sql`lower(${users.email}) = ${normalizeEmail(input.email)}`, eq(users.status, "active")));
    if (!user) throw new AppError("NOT_FOUND", "Bu e-postayla etkin bir hesap bulunamadı.");
    await lockEditableEvent(tx, input.eventId);
    const [granted] = await tx.insert(eventRoles)
      .values({ userId: user.id, eventId: input.eventId, role: input.role })
      .onConflictDoUpdate({
        target: [eventRoles.userId, eventRoles.eventId, eventRoles.role],
        set: { revokedAt: null }, setWhere: sql`${eventRoles.revokedAt} is not null`,
      }).returning({ id: eventRoles.id });
    if (!granted) throw new AppError("CONFLICT", "Bu kişide bu rol zaten var.");
    await writeAudit(tx, {
      actorId: actor.userId, eventId: input.eventId, action: "event_role.granted",
      targetTable: "event_roles", targetId: granted.id, changes: { userId: user.id, role: input.role },
    });
  });
}

/** Rol kaydı etkinlikle birlikte aranır; başka etkinliğin kaydı bu adresten kaldırılamaz. */
export async function revokeEventRole(db: Database, actor: Actor, input: { eventId: string; eventRoleId: string }) {
  authorize(actor, "event.team.view", input);
  await db.transaction(async (tx) => {
    await lockEditableEvent(tx, input.eventId);
    const [target] = await tx.select({ role: eventRoles.role, userId: eventRoles.userId }).from(eventRoles)
      .where(and(
        eq(eventRoles.id, input.eventRoleId), eq(eventRoles.eventId, input.eventId), isNull(eventRoles.revokedAt),
      )).for("update");
    if (!target) throw new AppError("NOT_FOUND", "Rol kaydı bulunamadı.");
    authorize(actor, "event.role.manage", { eventId: input.eventId, role: target.role });
    await tx.update(eventRoles).set({ revokedAt: sql`now()` }).where(eq(eventRoles.id, input.eventRoleId));
    await writeAudit(tx, {
      actorId: actor.userId, eventId: input.eventId, action: "event_role.revoked",
      targetTable: "event_roles", targetId: input.eventRoleId, changes: { userId: target.userId, role: target.role },
    });
  });
}
