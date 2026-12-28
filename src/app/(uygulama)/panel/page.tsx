import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/page-header";
import { getDb } from "@/db/client";
import { EVENT_STATUS_LABELS, ROLE_LABELS } from "@/lib/labels";
import { can } from "@/modules/auth/authorization";
import { listAccessibleEvents } from "@/modules/events/team-roles";
import { requireActor } from "@/server/request";
import { InvitationList } from "./invitation-list";

export const metadata: Metadata = { title: "Etkinliklerim" };

export default async function DashboardPage() {
  const actor = await requireActor();
  const events = await listAccessibleEvents(getDb(), actor);
  return (
    <>
      <PageHeader title={`Merhaba, ${actor.fullName}`}>
        {can(actor, "events.viewAll") ? "Sistem yöneticisi olarak bütün etkinlikleri görüyorsun." : "Rolünün olduğu etkinlikler."}
      </PageHeader>
      <InvitationList actor={actor} />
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
                  <h2 className="text-lg font-semibold">{event.name}</h2>
                  <p className="text-muted">{[event.year, EVENT_STATUS_LABELS[event.status], ...roles].join(", ")}</p>
                </div>
                <Link href={`/etkinlikler/${event.id}`} className="button button-quiet" aria-label={`${event.name} etkinliğini aç`}>Aç</Link>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
