import { cookies } from "next/headers";
import { StreetMap } from "@/components/street/street-map";
import { readWalker, WALKER_COOKIE } from "@/components/street/walker";
import { EVENT_STATUS_LABELS } from "@/lib/labels";
import { can } from "@/modules/auth/authorization";
import { canViewEventPage } from "@/modules/events/public-page";
import { requireEventActor } from "@/server/event-page";
import { loadStreet } from "./event-street";

export default async function EventLayout({ children, params }: LayoutProps<"/etkinlikler/[eventId]">) {
  const { actor, eventId } = await requireEventActor(params, (a, id) => can(a, "event.view", { eventId: id }));
  const { event, stops, groups, base } = await loadStreet(actor, eventId);
  return (
    <>
      <StreetMap base={base} title={event.name} note={`${event.year}, ${EVENT_STATUS_LABELS[event.status]}`} stops={stops} groups={groups}
        publicLink={canViewEventPage(actor, event) ? { href: `/etkinlik/${event.slug}`, label: event.status === "draft" ? "Ön izle" : "Etkinlik sayfası" } : undefined}
        walker={readWalker((await cookies()).get(WALKER_COOKIE)?.value, actor.userId)} />
      {event.status === "archived" && <p className="notice my-5">Bu etkinlik arşivde. Kayıtlar okunabilir ama değiştirilemez.</p>}
      {children}
    </>
  );
}
