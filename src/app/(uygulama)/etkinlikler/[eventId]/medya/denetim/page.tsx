import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm, SubmitButton } from "@/components/form";
import { StoredImage } from "@/components/stored-image";
import { getDb } from "@/db/client";
import { formatDateTime } from "@/lib/labels";
import { can } from "@/modules/auth/authorization";
import { listReports } from "@/modules/media/media";
import { requireEventActor } from "@/server/event-page";
import { moderatePostAction } from "../../support-actions";

export const metadata: Metadata = { title: "Bildirilen paylaşımlar" };

export default async function ReportsPage({ params }: PageProps<"/etkinlikler/[eventId]/medya/denetim">) {
  const { actor, eventId } = await requireEventActor(params, (a, id) => can(a, "event.manage", { eventId: id }));
  const reports = await listReports(getDb(), actor, eventId);
  return (
    <div className="grid gap-6">
      <p><Link className="link" href={`/etkinlikler/${eventId}/medya`}>Bütün paylaşımlar</Link></p>
      <h2 className="text-2xl font-bold">Bildirilen paylaşımlar</h2>
      {reports.length === 0 ? <p className="panel">Bekleyen bildirim yok.</p> : (
        <ul className="rows">
          {reports.map((r) => (
            <li key={r.id} className="grid gap-4 sm:grid-cols-[10rem_1fr]">
              {r.fileId && <StoredImage fileId={r.fileId} alt={r.caption ?? "Bildirilen paylaşım"} sizes="160px" className="w-full rounded-md object-cover" />}
              <div className="grid content-start gap-2">
                <p className="font-semibold">{r.reason}</p>
                <p className="text-muted">{r.reporter}, {formatDateTime(r.createdAt)}{r.caption && `. Paylaşım: ${r.caption}`}</p>
                <div className="flex flex-wrap gap-3">
                  {([["rejected", "Paylaşımı kaldır"], ["approved", "Sorun yok, yayında kalsın"]] as const).map(([decision, label]) => (
                    <ActionForm key={decision} action={moderatePostAction}><input type="hidden" name="postId" value={r.postId} /><input type="hidden" name="decision" value={decision} /><SubmitButton variant={decision === "rejected" ? "danger" : "quiet"}>{label}</SubmitButton></ActionForm>
                  ))}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
