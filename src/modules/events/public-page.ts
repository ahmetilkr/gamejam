import { and, asc, desc, eq, isNull, ne, sql } from "drizzle-orm";
import type { Database } from "@/db/client";
import { eventFaqs, eventPhases, eventRoles, events, eventSettings, eventThemes, games, mediaPosts, sponsors, users } from "@/db/schema";
import { can, type Actor, type EventRole } from "../auth/authorization";

export type EventRow = typeof events.$inferSelect;

/** Taslak yalnızca yönetenlere ön izleme olarak, özel etkinlik yalnızca rolü olanlara açıktır. */
export function canViewEventPage(actor: Actor | null, event: Pick<EventRow, "id" | "status" | "visibility">) {
  if (event.status === "draft") return can(actor, "event.manage", { eventId: event.id });
  return event.visibility !== "private" || can(actor, "event.view", { eventId: event.id });
}

export async function getEventPage(db: Database, actor: Actor | null, slug: string) {
  const [event] = await db.select().from(events).where(eq(events.slug, slug));
  if (!event || !canViewEventPage(actor, event)) return null;
  const [phases, [theme], faqs, staff, sponsorRows, publishedGames, announced, sharedMedia] = await Promise.all([
    db.select().from(eventPhases).where(eq(eventPhases.eventId, event.id)).orderBy(asc(eventPhases.startsAt)),
    db.select().from(eventThemes).where(eq(eventThemes.eventId, event.id)),
    db.select().from(eventFaqs).where(eq(eventFaqs.eventId, event.id)).orderBy(asc(eventFaqs.position), asc(eventFaqs.createdAt)),
    // Herkese açık sayfada yalnızca ad görünür; e-posta ve telefon seçilmez.
    db.select({ role: eventRoles.role, fullName: users.fullName }).from(eventRoles).innerJoin(users, eq(users.id, eventRoles.userId))
      .where(and(eq(eventRoles.eventId, event.id), isNull(eventRoles.revokedAt), ne(eventRoles.role, "participant"))).orderBy(asc(users.fullName)),
    db.select({ id: sponsors.id, name: sponsors.name, url: sponsors.url, category: sponsors.category, logoFileId: sponsors.logoFileId })
      .from(sponsors).where(eq(sponsors.eventId, event.id)).orderBy(asc(sponsors.category), asc(sponsors.name)),
    db.$count(games, and(eq(games.eventId, event.id), eq(games.status, "published"))),
    db.$count(eventSettings, and(eq(eventSettings.eventId, event.id), sql`${eventSettings.resultsAnnouncedAt} <= now()`)),
    db.$count(mediaPosts, and(eq(mediaPosts.eventId, event.id), eq(mediaPosts.visibility, "public"), eq(mediaPosts.moderationStatus, "approved"))),
  ]);
  const people = (...roles: EventRole[]) => [...new Set(staff.filter((s) => roles.includes(s.role)).map((s) => s.fullName))];
  return {
    hasGames: publishedGames > 0, hasMedia: sharedMedia > 0, hasResults: announced > 0, event, phases, theme, faqs, sponsors: sponsorRows,
    organizers: people("organizer"), instructors: people("instructor", "assistant_instructor"), jury: people("jury"),
    canManage: can(actor, "event.manage", { eventId: event.id }),
  };
}
export type EventPage = NonNullable<Awaited<ReturnType<typeof getEventPage>>>;

/** Ana sayfa listesi: "liste dışı" etkinlikler yalnızca bağlantıyla açılır. */
export async function listPublicEvents(db: Database) {
  return db.select({ id: events.id, name: events.name, slug: events.slug, year: events.year, location: events.location, status: events.status,
    accent: eventThemes.colors, coverFileId: eventThemes.coverFileId })
    .from(events).leftJoin(eventThemes, eq(eventThemes.eventId, events.id))
    .where(and(eq(events.visibility, "public"), eq(events.status, "published"))).orderBy(desc(events.year), asc(events.name));
}

type Phase = Pick<typeof eventPhases.$inferSelect, "type" | "startsAt" | "endsAt">;
/** Geri sayımın hedefi: süren aşamanın bitişi, yoksa sıradaki aşamanın başlangıcı. */
export function nextMilestone(phases: Phase[], now: Date) {
  const running = phases.find((p) => p.startsAt <= now && now < p.endsAt);
  if (running) return { type: running.type, kind: "ends" as const, at: running.endsAt };
  const upcoming = phases.filter((p) => p.startsAt > now).sort((a, b) => +a.startsAt - +b.startsAt)[0];
  return upcoming ? { type: upcoming.type, kind: "starts" as const, at: upcoming.startsAt } : null;
}
export const isPhaseOpen = (phases: Phase[], type: Phase["type"], now: Date) =>
  phases.some((p) => p.type === type && p.startsAt <= now && now < p.endsAt);

export const getEventTheme = async (db: Database, eventId: string) => (await db.select().from(eventThemes).where(eq(eventThemes.eventId, eventId)))[0];

/** Etkinlikte rolü olanların gördüğü tarih ve kurallar; yetkiyi çağıran sayfa denetler. */
export async function getEventSchedule(db: Database, eventId: string) {
  const [[event], phases] = await Promise.all([
    db.select({ rules: events.rules }).from(events).where(eq(events.id, eventId)), db.select().from(eventPhases).where(eq(eventPhases.eventId, eventId)),
  ]);
  return { rules: event?.rules ?? null, phases };
}
