import "server-only";
import { cache } from "react";
import type { StreetGroup, StreetPage, StreetStop } from "@/components/street/street-map";
import { getDb } from "@/db/client";
import type { Actor } from "@/modules/auth/authorization";
import { listPanelTasks } from "@/modules/events/panel";
import { currentStop, listPhases, STOPS, stopState } from "@/modules/events/street";
import { getEventSummary } from "@/modules/events/team-roles";
import { orNotFound } from "@/server/event-page";
import { eventNavigation } from "./event-navigation";

/** Sokağın durakları, sayfaları ve bekleyen işleri. Yetkiyi çağıran denetler; yerleşim ile etkinliğin ana ekranı aynı istekte bir kez okur. */
export const loadStreet = cache(async (actor: Actor, eventId: string) => {
  const db = getDb();
  const event = await orNotFound(getEventSummary(db, actor, eventId));
  const [phases, tasks] = await Promise.all([listPhases(db, [eventId]), listPanelTasks(db, actor, [eventId])]);
  const now = new Date();
  const items = eventNavigation(actor, eventId);
  const waiting = (href: string) => tasks.reduce((sum, t) => sum + (t.count && (t.href === href || t.href.startsWith(`${href}/`)) ? t.count : 0), 0);
  const pagesOf = (group: string): StreetPage[] => items.filter((i) => i.group === group).map(({ href, label }) => ({ href, label, count: waiting(href) || undefined }));
  const current = currentStop(event.status, phases, now);
  const stops: StreetStop[] = STOPS.map(({ slug, name }, i) => ({ slug, name, state: stopState(i, current), pages: pagesOf(name) }));
  const names = new Set<string>(STOPS.map((s) => s.name));
  const groups: StreetGroup[] = [...new Set(items.map((i) => i.group))].filter((g) => !names.has(g)).map((name) => ({ name, pages: pagesOf(name) }));
  return { event, phases, tasks, now, stops, groups, base: `/etkinlikler/${eventId}` };
});
