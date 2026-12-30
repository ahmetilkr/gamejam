import type { Metadata } from "next";
import { ActionForm, SubmitButton } from "@/components/form";
import { Pagination } from "@/components/pagination";
import { Inbox } from "@/components/street/inbox";
import menu from "@/components/street/menu.module.css";
import { getDb } from "@/db/client";
import { formatDateTime } from "@/lib/labels";
import { readParams } from "@/lib/search-params";
import { seasonOf } from "@/modules/events/home-page";
import { listPhases } from "@/modules/events/street";
import { listAccessibleEvents } from "@/modules/events/team-roles";
import { eventOfNotification } from "@/modules/notifications/inbox";
import { listNotifications } from "@/modules/notifications/notify";
import { requireActor } from "@/server/request";
import { markNotificationReadAction, openNotificationAction, readAllNotificationsAction } from "../actions";

export const metadata: Metadata = { title: "Bildirimler" };

export default async function NotificationsPage({ searchParams }: PageProps<"/bildirimler">) {
  const actor = await requireActor();
  const db = getDb();
  const [{ rows, page, pageCount }, events] = await Promise.all([listNotifications(db, actor, readParams(await searchParams).page()), listAccessibleEvents(db, actor)]);
  const found = rows.map((n) => eventOfNotification(n.content, events));
  const phases = await listPhases(db, [...new Set(found.flatMap((e) => e?.id ?? []))]);
  const items = rows.map(({ id, content, readAt, createdAt }, i) => {
    const event = found[i];
    return {
      id, title: content.title, body: content.body, date: formatDateTime(createdAt), isUnread: !readAt, hasLink: Boolean(content.href), eventName: event?.name,
      season: event ? seasonOf(event.name, phases.find((p) => p.eventId === event.id && p.type === "jam")?.startsAt) : seasonOf("", createdAt),
    };
  });
  return (
    <>
      <div className={menu.head}>
        <h1>Bildirimler</h1>
        {items.length > 0 && <ActionForm action={readAllNotificationsAction}><SubmitButton variant="quiet">Hepsini okundu say</SubmitButton></ActionForm>}
      </div>
      {items.length === 0 ? <p className="panel">Henüz bildirimin yok.</p> : <>
        <Inbox key={page} items={items} openAction={openNotificationAction} readAction={markNotificationReadAction} />
        <Pagination path="/bildirimler" query={{}} page={page} pageCount={pageCount} />
      </>}
    </>
  );
}
