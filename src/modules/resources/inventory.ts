import { and, asc, eq, gt, isNull, lt, sql } from "drizzle-orm";
import type { Database, Transaction } from "@/db/client";
import { allocations, equipment, eventRoles, organizerTasks, teamMembers, teams, users, workspaces } from "@/db/schema";
import { AppError } from "@/lib/errors";
import { formatDateTime } from "@/lib/labels";
import { writeAudit } from "../audit/audit-log";
import { authorize, type Actor } from "../auth/authorization";
import { lockEditableEvent } from "../events/event-guard";
import { notifyUsers } from "../notifications/notify";

type Slot = { startsAt: Date; endsAt: Date; quantity: number };
/** Aynı anda kullanılan en yüksek miktar. Yalnızca birbirine değen süreler toplanır. */
export function peakUsage(slots: Slot[]) {
  const changes = slots.flatMap((s) => [{ at: +s.startsAt, delta: s.quantity }, { at: +s.endsAt, delta: -s.quantity }]).sort((a, b) => a.at - b.at || a.delta - b.delta);
  let current = 0;
  return changes.reduce((peak, c) => Math.max(peak, (current += c.delta)), 0);
}

export async function saveEquipment(db: Database, actor: Actor, eventId: string, equipmentId: string | null, input: { name: string; quantity: number }) {
  authorize(actor, "event.manage", { eventId });
  await db.transaction(async (tx) => {
    await lockEditableEvent(tx, eventId);
    const list = await tx.select().from(equipment).where(eq(equipment.eventId, eventId)).orderBy(asc(equipment.id)).for("update");
    if (equipmentId && !list.some((e) => e.id === equipmentId)) throw new AppError("NOT_FOUND", "Ekipman bulunamadı.");
    if (list.some((e) => e.id !== equipmentId && e.name.toLocaleLowerCase("tr") === input.name.toLocaleLowerCase("tr"))) throw new AppError("CONFLICT", "Bu adda ekipman var.");
    if (equipmentId) {
      const peak = peakUsage(await tx.select().from(allocations).where(eq(allocations.equipmentId, equipmentId)));
      if (input.quantity < peak) throw new AppError("CONFLICT", `Takımlara ayrılmış ${peak} adet var, sayı bunun altına inemez.`);
      await tx.update(equipment).set(input).where(eq(equipment.id, equipmentId));
    } else await tx.insert(equipment).values({ eventId, ...input });
    await writeAudit(tx, { actorId: actor.userId, eventId, action: "equipment.saved", targetTable: "equipment", targetId: equipmentId ?? undefined, changes: { ...input } });
  });
}
export async function saveWorkspace(db: Database, actor: Actor, eventId: string, input: { name: string; capacity: number | null }) {
  authorize(actor, "event.manage", { eventId });
  await db.transaction(async (tx) => {
    await lockEditableEvent(tx, eventId);
    const [saved] = await tx.insert(workspaces).values({ eventId, ...input }).onConflictDoNothing().returning();
    if (!saved) throw new AppError("CONFLICT", "Bu adda bir alan var.");
    await writeAudit(tx, { actorId: actor.userId, eventId, action: "workspace.saved", targetTable: "workspaces", targetId: saved.id });
  });
}
export async function deleteResource(db: Database, actor: Actor, eventId: string, kind: "equipment" | "workspace", id: string) {
  authorize(actor, "event.manage", { eventId });
  await db.transaction(async (tx) => {
    await lockEditableEvent(tx, eventId);
    const used = await tx.$count(allocations, eq(kind === "equipment" ? allocations.equipmentId : allocations.workspaceId, id));
    if (used) throw new AppError("CONFLICT", "Takıma ayrılmış kaynak silinemez. Önce ayırmayı kaldır.");
    const table = kind === "equipment" ? equipment : workspaces;
    const deleted = await tx.delete(table).where(and(eq(table.id, id), eq(table.eventId, eventId))).returning({ id: table.id });
    if (!deleted.length) throw new AppError("NOT_FOUND", "Kayıt bulunamadı.");
    await writeAudit(tx, { actorId: actor.userId, eventId, action: `${kind}.deleted`, targetTable: kind === "equipment" ? "equipment" : "workspaces", targetId: id });
  });
}

const memberCount = (tx: Transaction, teamId: string) => tx.$count(teamMembers, and(eq(teamMembers.teamId, teamId), isNull(teamMembers.leftAt)));

/** Kaynak satırı kilitlenir; aynı anda gelen iki ayırma toplamı aşamaz. Kapasitesi yazılmamış alan tek takımındır. */
export async function allocate(db: Database, actor: Actor, eventId: string, input: { teamId: string; resource: { kind: "equipment" | "workspace"; id: string }; quantity: number; startsAt: Date; endsAt: Date }) {
  authorize(actor, "event.manage", { eventId });
  const { teamId, resource, quantity, startsAt, endsAt } = input;
  if (endsAt <= startsAt) throw new AppError("INVALID_INPUT", "Bitiş başlangıçtan sonra olmalı.");
  await db.transaction(async (tx) => {
    await lockEditableEvent(tx, eventId);
    if (!(await tx.$count(teams, and(eq(teams.id, teamId), eq(teams.eventId, eventId))))) throw new AppError("NOT_FOUND", "Takım bulunamadı.");
    const overlapping = (column: typeof allocations.equipmentId | typeof allocations.workspaceId) => tx.select().from(allocations).where(and(eq(column, resource.id), lt(allocations.startsAt, endsAt), gt(allocations.endsAt, startsAt)));
    const during = (rows: Slot[]) => rows.map((r) => ({ quantity: r.quantity, startsAt: new Date(Math.max(+r.startsAt, +startsAt)), endsAt: new Date(Math.min(+r.endsAt, +endsAt)) }));
    if (resource.kind === "equipment") {
      const [item] = await tx.select().from(equipment).where(and(eq(equipment.id, resource.id), eq(equipment.eventId, eventId))).for("update");
      if (!item) throw new AppError("NOT_FOUND", "Ekipman bulunamadı.");
      const free = item.quantity - peakUsage(during(await overlapping(allocations.equipmentId)));
      if (quantity > free) throw new AppError("CONFLICT", `Bu saatlerde ${item.name} için ${free} adet boş.`);
    } else {
      const [space] = await tx.select().from(workspaces).where(and(eq(workspaces.id, resource.id), eq(workspaces.eventId, eventId))).for("update");
      if (!space) throw new AppError("NOT_FOUND", "Alan bulunamadı.");
      const others = await overlapping(allocations.workspaceId);
      if (others.some((o) => o.teamId === teamId)) throw new AppError("CONFLICT", "Bu alan bu saatlerde zaten takıma ayrılmış.");
      if (space.capacity === null && others.length) throw new AppError("CONFLICT", `${space.name} bu saatlerde dolu.`);
      if (space.capacity !== null) {
        const people: Slot[] = [];
        for (const o of others) people.push({ ...o, quantity: await memberCount(tx, o.teamId) });
        const free = space.capacity - peakUsage(during(people));
        if ((await memberCount(tx, teamId)) > free) throw new AppError("CONFLICT", `${space.name} bu saatlerde ${free} kişi daha alır.`);
      }
    }
    const [saved] = await tx.insert(allocations).values({ eventId, teamId, quantity: resource.kind === "equipment" ? quantity : 1, startsAt, endsAt, ...(resource.kind === "equipment" ? { equipmentId: resource.id } : { workspaceId: resource.id }) }).returning();
    await writeAudit(tx, { actorId: actor.userId, eventId, action: "resource.allocated", targetTable: "allocations", targetId: saved.id, changes: { teamId, quantity } });
  });
}
export async function removeAllocation(db: Database, actor: Actor, eventId: string, allocationId: string) {
  authorize(actor, "event.manage", { eventId });
  await db.transaction(async (tx) => {
    await lockEditableEvent(tx, eventId);
    const [deleted] = await tx.delete(allocations).where(and(eq(allocations.id, allocationId), eq(allocations.eventId, eventId))).returning();
    if (!deleted) throw new AppError("NOT_FOUND", "Ayırma bulunamadı.");
    await writeAudit(tx, { actorId: actor.userId, eventId, action: "resource.released", targetTable: "allocations", targetId: allocationId, changes: { teamId: deleted.teamId } });
  });
}
const allocationRows = (db: Database, eventId: string, teamId?: string) => db.select({
  id: allocations.id, team: teams.name, equipment: equipment.name, workspace: workspaces.name, quantity: allocations.quantity, startsAt: allocations.startsAt, endsAt: allocations.endsAt,
}).from(allocations).innerJoin(teams, eq(teams.id, allocations.teamId)).leftJoin(equipment, eq(equipment.id, allocations.equipmentId)).leftJoin(workspaces, eq(workspaces.id, allocations.workspaceId))
  .where(and(eq(allocations.eventId, eventId), teamId ? eq(allocations.teamId, teamId) : undefined)).orderBy(asc(allocations.startsAt), asc(teams.name));
export async function getInventory(db: Database, actor: Actor, eventId: string) {
  authorize(actor, "event.manage", { eventId });
  const [items, spaces, rows, teamRows] = await Promise.all([
    db.select().from(equipment).where(eq(equipment.eventId, eventId)).orderBy(asc(equipment.name)), db.select().from(workspaces).where(eq(workspaces.eventId, eventId)).orderBy(asc(workspaces.name)),
    allocationRows(db, eventId), db.select({ id: teams.id, name: teams.name }).from(teams).where(eq(teams.eventId, eventId)).orderBy(asc(teams.name)),
  ]);
  return { equipment: items, workspaces: spaces, allocations: rows, teams: teamRows };
}
/** Takımın çalışma alanında gösterilir; yetkiyi çağıran sayfa denetler. */
export const listTeamAllocations = (db: Database, eventId: string, teamId: string) => allocationRows(db, eventId, teamId);

export type OrganizerTaskStatus = (typeof organizerTasks.$inferSelect)["status"];
export async function saveOrganizerTask(db: Database, actor: Actor, eventId: string, taskId: string | null, input: { title: string; assigneeId: string | null; dueAt: Date | null; status: OrganizerTaskStatus }) {
  authorize(actor, "event.manage", { eventId });
  await db.transaction(async (tx) => {
    await lockEditableEvent(tx, eventId);
    const { assigneeId } = input;
    if (assigneeId && !(await tx.$count(eventRoles, and(eq(eventRoles.eventId, eventId), eq(eventRoles.userId, assigneeId), eq(eventRoles.role, "organizer"), isNull(eventRoles.revokedAt))))) throw new AppError("INVALID_INPUT", "Görev yalnızca etkinliğin organizatörüne verilir.");
    const own = and(eq(organizerTasks.id, taskId ?? ""), eq(organizerTasks.eventId, eventId));
    const [before] = taskId ? await tx.select().from(organizerTasks).where(own) : [];
    const [saved] = taskId ? await tx.update(organizerTasks).set(input).where(own).returning() : await tx.insert(organizerTasks).values({ eventId, ...input }).returning();
    if (!saved) throw new AppError("NOT_FOUND", "Görev bulunamadı.");
    if (assigneeId && assigneeId !== actor.userId && before?.assigneeId !== assigneeId) {
      await notifyUsers(tx, [assigneeId], { type: "task", eventId, title: `Yeni görev: ${input.title}`, body: input.dueAt ? `Son gün ${formatDateTime(input.dueAt)}.` : "", href: `/etkinlikler/${eventId}/gorevler` });
    }
  });
}
export async function deleteOrganizerTask(db: Database, actor: Actor, eventId: string, taskId: string) {
  authorize(actor, "event.manage", { eventId });
  await db.transaction(async (tx) => {
    await lockEditableEvent(tx, eventId);
    const deleted = await tx.delete(organizerTasks).where(and(eq(organizerTasks.id, taskId), eq(organizerTasks.eventId, eventId))).returning();
    if (!deleted.length) throw new AppError("NOT_FOUND", "Görev bulunamadı.");
  });
}
export async function listOrganizerTasks(db: Database, actor: Actor, eventId: string) {
  authorize(actor, "event.manage", { eventId });
  const [tasks, organizers] = await Promise.all([
    db.select({ id: organizerTasks.id, title: organizerTasks.title, status: organizerTasks.status, dueAt: organizerTasks.dueAt, assigneeId: organizerTasks.assigneeId, assignee: users.fullName }).from(organizerTasks)
      .leftJoin(users, eq(users.id, organizerTasks.assigneeId)).where(eq(organizerTasks.eventId, eventId)).orderBy(sql`${organizerTasks.status} = 'done'`, sql`${organizerTasks.dueAt} nulls last`, asc(organizerTasks.createdAt)),
    db.select({ id: users.id, fullName: users.fullName }).from(eventRoles).innerJoin(users, eq(users.id, eventRoles.userId)).where(and(eq(eventRoles.eventId, eventId), eq(eventRoles.role, "organizer"), isNull(eventRoles.revokedAt))).orderBy(asc(users.fullName)),
  ]);
  return { tasks, organizers };
}
