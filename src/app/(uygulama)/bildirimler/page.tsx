import type { Metadata } from "next";
import { ActionForm, SubmitButton } from "@/components/form";
import { PageHeader } from "@/components/page-header";
import { Pagination } from "@/components/pagination";
import { getDb } from "@/db/client";
import { formatDateTime } from "@/lib/labels";
import { readParams } from "@/lib/search-params";
import { listNotifications } from "@/modules/notifications/notify";
import { requireActor } from "@/server/request";
import { openNotificationAction, readAllNotificationsAction } from "../actions";

export const metadata: Metadata = { title: "Bildirimler" };

export default async function NotificationsPage({ searchParams }: PageProps<"/bildirimler">) {
  const actor = await requireActor();
  const { rows, total, page, pageCount } = await listNotifications(getDb(), actor, readParams(await searchParams).page());
  return (
    <div className="max-w-2xl">
      <PageHeader title="Bildirimler" />
      {total === 0 ? <p className="panel">Henüz bildirimin yok.</p> : <>
        <ActionForm action={readAllNotificationsAction} className="mb-4 flex gap-2"><SubmitButton variant="quiet">Hepsini okundu say</SubmitButton></ActionForm>
        <ul className="rows">
          {rows.map((n) => (
            <li key={n.id} className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 flex-1 basis-64">
                <p className={n.readAt ? "" : "font-semibold"}>{n.content.title}{!n.readAt && <span className="ml-2 text-sm text-accent">yeni</span>}</p>
                <p className="whitespace-pre-line break-words text-muted">{n.content.body}</p>
                <p className="text-sm text-muted">{formatDateTime(n.createdAt)}</p>
              </div>
              {(n.content.href || !n.readAt) && (
                <ActionForm action={openNotificationAction} className="flex gap-2">
                  <input type="hidden" name="notificationId" value={n.id} />
                  <SubmitButton variant="quiet" label={`${n.content.title}: ${n.content.href ? "aç" : "okundu say"}`}>{n.content.href ? "Aç" : "Okundu say"}</SubmitButton>
                </ActionForm>
              )}
            </li>
          ))}
        </ul>
        <Pagination path="/bildirimler" query={{}} page={page} pageCount={pageCount} />
      </>}
    </div>
  );
}
