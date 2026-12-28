import { redirect } from "next/navigation";
import { can } from "@/modules/auth/authorization";
import { requireEventActor } from "@/server/event-page";
import { eventNavigation } from "./event-navigation";

/** Kişiyi rolüne göre ilk sayfasına götürür. */
export default async function EventPage({ params }: PageProps<"/etkinlikler/[eventId]">) {
  const { actor, eventId } = await requireEventActor(params, (a, id) => can(a, "event.view", { eventId: id }));
  const [first] = eventNavigation(actor, eventId);
  if (first) redirect(first.href);
  return <p className="panel">Bu etkinlikte rolün var. Sana açık bölümler hazır olunca burada görünecek.</p>;
}
