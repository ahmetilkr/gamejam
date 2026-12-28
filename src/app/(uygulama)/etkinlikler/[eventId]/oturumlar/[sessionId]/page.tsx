import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { ActionForm, Field, SubmitButton } from "@/components/form";
import { getDb } from "@/db/client";
import { ATTENDANCE_LABELS, formatDateTime } from "@/lib/labels";
import { getSessionAttendance } from "@/modules/attendance/attendance";
import { can } from "@/modules/auth/authorization";
import { orNotFound, requireEventActor } from "@/server/event-page";
import { saveAttendanceAction } from "../../camp-actions";

export const metadata: Metadata = { title: "Yoklama" };

export default async function SessionPage({ params }: PageProps<"/etkinlikler/[eventId]/oturumlar/[sessionId]">) {
  const { actor, eventId } = await requireEventActor(params, (a, id) => can(a, "event.view", { eventId: id }));
  const { sessionId } = await params;
  if (!z.uuid().safeParse(sessionId).success) notFound();
  const { session, training, rows, changes } = await orNotFound(getSessionAttendance(getDb(), actor, eventId, sessionId));
  const taken = rows.filter((r) => r.status).length;
  return (
    <div className="max-w-3xl">
      <p className="mb-3"><Link className="link" href={`/etkinlikler/${eventId}/egitimler/${training.id}`}>{training.title}</Link></p>
      <h2 className="text-2xl font-bold">Yoklama</h2>
      <p className="mb-5 text-muted">{formatDateTime(session.startsAt)}{session.location && `, ${session.location}`}. {taken}/{rows.length} kişi işlendi.</p>
      <Link className="button button-primary mb-8 inline-flex" href={`/etkinlikler/${eventId}/oturumlar/${sessionId}/qr`}>QR kodu göster</Link>
      {rows.length === 0 ? <p className="panel">Etkinlikte henüz katılımcı yok.</p> : (
        <ActionForm action={saveAttendanceAction} keepMessage>
          <input type="hidden" name="sessionId" value={sessionId} />
          <ul className="rows">
            {rows.map((r) => (
              <li key={`${r.participantId}${r.status}`}>
                <fieldset className="grid gap-2 md:grid-cols-[1fr_auto] md:items-center">
                  <legend className="contents"><span className="font-semibold">{r.fullName}{r.method === "qr" && <span className="font-normal text-muted"> QR ile</span>}</span></legend>
                  <div className="flex flex-wrap gap-x-5">
                    {Object.entries(ATTENDANCE_LABELS).map(([value, label]) => (
                      <label key={value} className="inline-flex min-h-11 items-center gap-2">
                        <input type="radio" name={`durum_${r.participantId}`} value={value} defaultChecked={r.status === value} className="size-5 accent-accent" />{label}
                      </label>
                    ))}
                  </div>
                </fieldset>
              </li>
            ))}
          </ul>
          <Field label="Değişiklik gerekçesi" name="reason" maxLength={500} hint="Yalnızca kayıtlı bir yoklamayı değiştiriyorsan gerekli." />
          <SubmitButton pendingText="Kaydediliyor…">Yoklamayı kaydet</SubmitButton>
        </ActionForm>
      )}
      {changes.length > 0 && (
        <section className="mt-10" aria-labelledby="gecmis">
          <h3 id="gecmis" className="mb-2 text-lg font-semibold">Değişiklik geçmişi</h3>
          <ul className="rows">
            {changes.map((c) => <li key={c.id}>{c.fullName}: {ATTENDANCE_LABELS[c.oldStatus]} yerine {ATTENDANCE_LABELS[c.newStatus]}<p className="text-muted">{c.reason}. {c.changedBy}, {formatDateTime(c.createdAt)}</p></li>)}
          </ul>
        </section>
      )}
    </div>
  );
}
