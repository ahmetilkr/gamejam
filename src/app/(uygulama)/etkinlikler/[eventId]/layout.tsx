import Link from "next/link";
import { TabLinks } from "@/components/tab-links";
import { getDb } from "@/db/client";
import { EVENT_STATUS_LABELS } from "@/lib/labels";
import { can } from "@/modules/auth/authorization";
import { getEventSummary } from "@/modules/events/team-roles";
import { requireEventActor, orNotFound } from "@/server/event-page";
import { eventNavigation } from "./event-navigation";

export default async function EventLayout({ children, params }: LayoutProps<"/etkinlikler/[eventId]">) {
  const { actor, eventId } = await requireEventActor(params, (a, id) => can(a, "event.view", { eventId: id }));
  const event = await orNotFound(getEventSummary(getDb(), actor, eventId));
  return (
    <>
      <header className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-muted">{event.year}, {EVENT_STATUS_LABELS[event.status]}</p>
          <h1 className="text-3xl font-bold tracking-tight text-balance">{event.name}</h1>
        </div>
        <Link href={`/etkinlik/${event.slug}`} className="button button-quiet">
          {event.status === "draft" ? "Ön izle" : "Etkinlik sayfası"}
        </Link>
      </header>
      {event.status === "archived" && <p className="notice mb-5">Bu etkinlik arşivde. Kayıtlar okunabilir ama değiştirilemez.</p>}
      <TabLinks items={eventNavigation(actor, eventId)} label="Etkinlik menüsü" />
      {children}
    </>
  );
}
