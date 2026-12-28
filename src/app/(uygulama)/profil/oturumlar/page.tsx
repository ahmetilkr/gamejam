import type { Metadata } from "next";
import { ActionForm, ConfirmButton, SubmitButton } from "@/components/form";
import { PageHeader } from "@/components/page-header";
import { getDb } from "@/db/client";
import { formatDateTime } from "@/lib/labels";
import { listOwnSessions } from "@/modules/auth/sessions";
import { requireActor } from "@/server/request";
import { revokeSessionAction, revokeSessionsAction } from "../../actions";

export const metadata: Metadata = { title: "Açık oturumlar" };

function describeDevice(userAgent: string | null) {
  if (!userAgent) return "Bilinmeyen cihaz";
  const browser = [["Edg/", "Edge"], ["OPR/", "Opera"], ["Firefox/", "Firefox"], ["Chrome/", "Chrome"], ["Safari/", "Safari"]]
    .find(([mark]) => userAgent.includes(mark))?.[1] ?? "Tarayıcı";
  const system = [["Android", "Android"], ["iPhone", "iPhone"], ["iPad", "iPad"], ["Windows", "Windows"], ["Mac OS", "Mac"], ["Linux", "Linux"]]
    .find(([mark]) => userAgent.includes(mark))?.[1];
  return system ? `${browser}, ${system}` : browser;
}

export default async function SessionsPage() {
  const actor = await requireActor();
  const sessions = await listOwnSessions(getDb(), actor);
  return (
    <>
      <PageHeader title="Açık oturumlar">Tanımadığın bir cihaz görürsen oturumu kapat ve şifreni değiştir.</PageHeader>
      <ul className="rows mb-8">
        {sessions.map((session) => {
          const device = describeDevice(session.userAgent);
          return (
            <li key={session.id} className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="font-semibold">{device}{session.id === actor.sessionId && " (bu cihaz)"}</p>
                <p className="text-muted">Son kullanım {formatDateTime(session.lastSeenAt)}{session.ip && `, IP ${session.ip}`}</p>
              </div>
              {session.id !== actor.sessionId && (
                <ActionForm action={revokeSessionAction} className="flex flex-wrap items-center gap-2">
                  <input type="hidden" name="sessionId" value={session.id} />
                  <SubmitButton variant="quiet" label={`${device} oturumunu kapat`}>Oturumu kapat</SubmitButton>
                </ActionForm>
              )}
            </li>
          );
        })}
      </ul>
      <div className="flex flex-wrap gap-3">
        {sessions.length > 1 && (
          <ActionForm action={revokeSessionsAction} className="flex flex-wrap items-center gap-2">
            <input type="hidden" name="scope" value="others" />
            <SubmitButton variant="quiet">Diğer oturumları kapat</SubmitButton>
          </ActionForm>
        )}
        <ActionForm action={revokeSessionsAction} className="flex flex-wrap items-center gap-2">
          <input type="hidden" name="scope" value="all" />
          <ConfirmButton question="Bu cihazdan da çıkılacak. Devam edilsin mi?">Hepsini kapat</ConfirmButton>
        </ActionForm>
      </div>
    </>
  );
}
