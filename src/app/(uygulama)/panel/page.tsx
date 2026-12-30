import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { EventList } from "@/components/street/event-list";
import { StreetGreeting } from "@/components/street/street-greeting";
import { readWalker, WALKER_COOKIE } from "@/components/street/walker";
import { getDb } from "@/db/client";
import { firstName } from "@/lib/first-name";
import { EVENT_STATUS_LABELS, ROLE_LABELS } from "@/lib/labels";
import { can } from "@/modules/auth/authorization";
import { seasonOf } from "@/modules/events/home-page";
import { listPanelTasks } from "@/modules/events/panel";
import { currentStop, listPhases } from "@/modules/events/street";
import { listAccessibleEvents } from "@/modules/events/team-roles";
import { requireActor } from "@/server/request";
import { TaskList } from "../task-list";
import { InvitationList } from "./invitation-list";

export const metadata: Metadata = { title: "Etkinliklerim" };

export default async function DashboardPage() {
  const actor = await requireActor();
  const db = getDb();
  const events = await listAccessibleEvents(db, actor);
  const ids = events.map((e) => e.id);
  const [tasks, phases, store] = await Promise.all([listPanelTasks(db, actor, ids), listPhases(db, ids), cookies()]);
  const now = new Date();
  const greeting = events.length === 0 ? "Etkinliklerin burada görünecek."
    : can(actor, "events.viewAll") ? "Bütün etkinlikler burada. Hangisine bakmak istersin?"
    : actor.roles.every((r) => r.role === "participant") ? "Hangi etkinliğe girmek istersin?" : "Hangi etkinlikle ilgilenmek istersin?";
  return (
    <>
      <StreetGreeting title={`Merhaba, ${firstName(actor.fullName)}!`} walker={readWalker(store.get(WALKER_COOKIE)?.value, actor.userId)}>
        {greeting}
      </StreetGreeting>
      <InvitationList actor={actor} />
      {tasks.length > 0 && (
        <section className="mb-14" aria-labelledby="isler">
          <h2 id="isler" className="mb-3">Bekleyen işlerin</h2>
          <TaskList tasks={tasks} eventNames={new Map(events.map((e) => [e.id, e.name]))} />
        </section>
      )}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h2>Etkinlikler</h2>
        {can(actor, "events.create") && <Link href="/yonetim/etkinlik-ekle" prefetch={false} className="button button-primary">Etkinlik ekle</Link>}
      </div>
      {events.length === 0 ? (
        <p className="panel">Henüz bir etkinlikte rolün yok. Bir organizatör sana rol verince etkinlik burada görünür.</p>
      ) : (
        <EventList events={events.map((event) => {
          const own = phases.filter((p) => p.eventId === event.id);
          const roles = actor.roles.filter((r) => r.eventId === event.id).map((r) => ROLE_LABELS[r.role]);
          return {
            id: event.id, name: event.name, note: [event.year, EVENT_STATUS_LABELS[event.status], ...roles].join(", "),
            season: seasonOf(event.name, own.find((p) => p.type === "jam")?.startsAt), current: currentStop(event.status, own, now),
          };
        })} />
      )}
    </>
  );
}
