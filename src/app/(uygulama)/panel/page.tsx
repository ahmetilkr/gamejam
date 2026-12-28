import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/page-header";
import { getDb } from "@/db/client";
import { EVENT_STATUS_LABELS, ROLE_LABELS } from "@/lib/labels";
import { can } from "@/modules/auth/authorization";
import { listPanelTasks } from "@/modules/events/panel";
import { listAccessibleEvents } from "@/modules/events/team-roles";
import { requireActor } from "@/server/request";
import { InvitationList } from "./invitation-list";

export const metadata: Metadata = { title: "Etkinliklerim" };

export default async function DashboardPage() {
  const actor = await requireActor();
  const events = await listAccessibleEvents(getDb(), actor);
  const tasks = await listPanelTasks(getDb(), actor, events.map((e) => e.id));
  return (
    <>
      <PageHeader title={`Merhaba, ${actor.fullName}`}>
        {can(actor, "events.viewAll") ? "Sistem yöneticisi olarak bütün etkinlikleri görüyorsun." : "Rolünün olduğu etkinlikler."}
      </PageHeader>
      <InvitationList actor={actor} />
      {tasks.length > 0 && (
        <section className="mb-10" aria-labelledby="isler">
          <h2 id="isler" className="mb-2 text-2xl font-bold">Bekleyen işlerin</h2>
          <ul className="rows">
            {tasks.map((t) => (
              <li key={t.href + t.text} className="flex flex-wrap items-center justify-between gap-3">
                <div><p className="font-semibold">{t.text}</p><p className="text-muted">{events.find((e) => e.id === t.eventId)?.name}</p></div>
                <Link href={t.href} className="button button-primary" aria-label={`${t.action}: ${t.text}`}>{t.action}</Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      <h2 className="mb-2 text-2xl font-bold">Etkinlikler</h2>
      {can(actor, "events.create") && <Link href="/yonetim/etkinlik-ekle" className="button button-primary mb-6">Etkinlik ekle</Link>}
      {events.length === 0 ? (
        <p className="panel">Henüz bir etkinlikte rolün yok. Bir organizatör sana rol verince etkinlik burada görünür.</p>
      ) : (
        <ul className="rows">
          {events.map((event) => {
            const roles = actor.roles.filter((r) => r.eventId === event.id).map((r) => ROLE_LABELS[r.role]);
            return (
              <li key={event.id} className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-lg font-semibold">{event.name}</h3>
                  <p className="text-muted">{[event.year, EVENT_STATUS_LABELS[event.status], ...roles].join(", ")}</p>
                </div>
                <Link href={`/etkinlikler/${event.id}`} className="button button-quiet" aria-label={`Aç: ${event.name}`}>Aç</Link>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
