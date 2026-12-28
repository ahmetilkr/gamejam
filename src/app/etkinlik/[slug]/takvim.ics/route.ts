import { getDb } from "@/db/client";
import { calendarResponse, createCalendar } from "@/lib/ics";
import { PHASE_LABELS } from "@/lib/labels";
import { getEventPage } from "@/modules/events/public-page";
import { getActor } from "@/server/request";

export async function GET(_request: Request, { params }: RouteContext<"/etkinlik/[slug]/takvim.ics">) {
  const page = await getEventPage(getDb(), await getActor(), (await params).slug);
  if (!page) return new Response("Bulunamadı", { status: 404 });
  return calendarResponse(createCalendar(page.phases.map((p) => ({
    uid: p.id, title: `${page.event.name}: ${PHASE_LABELS[p.type]}`, startsAt: p.startsAt, endsAt: p.endsAt, location: page.event.location,
  }))));
}
