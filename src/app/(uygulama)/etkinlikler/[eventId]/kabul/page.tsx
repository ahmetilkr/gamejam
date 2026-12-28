import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm, ConfirmButton, Field, SubmitButton } from "@/components/form";
import { getDb } from "@/db/client";
import { CATEGORY_LABELS, formatDateTime, INVITATION_STATUS_LABELS } from "@/lib/labels";
import { getSelectionOverview } from "@/modules/admissions/selection";
import { can } from "@/modules/auth/authorization";
import { requireEventActor } from "@/server/event-page";
import { announceSelectionAction, buildListAction } from "../application-actions";

export const metadata: Metadata = { title: "Kabul" };

export default async function AdmissionsPage({ params }: PageProps<"/etkinlikler/[eventId]/kabul">) {
  const { actor, eventId } = await requireEventActor(params, (a, id) => can(a, "applications.review", { eventId: id }));
  const { quotas, settings, rows } = await getSelectionOverview(getDb(), actor, eventId);
  const announcedAt = settings?.selectionAnnouncedAt;
  return (
    <>
      <section className="mb-10 max-w-prose">
        {announcedAt ? <p className="notice">Sonuçlar {formatDateTime(announcedAt)} tarihinde duyuruldu. Boşalan yere yedekler sırayla çağrılır.</p> : <>
          <p className="mb-4">Listeler, e-postası ve öğrenciliği doğrulanmış, puanı tamam adaylardan kurulur. Duyurana kadar yeniden kurabilirsin; elle verdiğin kararlar korunur.</p>
          <ActionForm action={announceSelectionAction} className="flex flex-wrap items-center gap-2">
            <input type="hidden" name="eventId" value={eventId} />
            <ConfirmButton question="Bütün adaylara sonuç e-postası gidecek ve listeler kilitlenecek. Emin misin?">Sonuçları duyur</ConfirmButton>
          </ActionForm>
        </>}
      </section>
      <div className="grid gap-12">
        {(["programmer", "designer"] as const).map((category) => {
          const quota = quotas.find((q) => q.category === category);
          const list = rows.filter((r) => r.category === category);
          return (
            <section key={category} aria-labelledby={category}>
              <h2 id={category} className="text-2xl font-bold">{CATEGORY_LABELS[category]}</h2>
              <p className="mb-4 text-muted">Kontenjan {quota?.capacity ?? 0}, ayrılan yer {quota?.filled ?? 0}</p>
              {!announcedAt && (
                <ActionForm action={buildListAction} className="mb-6 flex flex-wrap items-end gap-3">
                  <input type="hidden" name="eventId" value={eventId} />
                  <input type="hidden" name="category" value={category} />
                  <Field label="Yedek sayısı" name="waitlistSize" type="number" min={0} max={1000} defaultValue={quota?.capacity ?? 5} required />
                  <SubmitButton variant="quiet" label={`${CATEGORY_LABELS[category]} listesini kur`}>Listeyi kur</SubmitButton>
                </ActionForm>
              )}
              {list.length === 0 ? <p className="panel">Henüz liste kurulmadı.</p> : (
                <div className="grid gap-8 md:grid-cols-2">
                  {([["selected", "Asil liste"], ["waitlisted", "Yedek liste"]] as const).map(([outcome, title]) => {
                    const people = list.filter((r) => r.outcome === outcome);
                    return (
                      <div key={outcome}>
                        <h3 className="mb-2 font-semibold">{title} ({people.length})</h3>
                        <ol className="rows">
                          {people.map((p) => (
                            <li key={p.id}>
                              <Link className="link" href={`/etkinlikler/${eventId}/basvurular/${p.id}`}>{p.rank ? `${p.rank}. ` : ""}{p.fullName}</Link>
                              {p.isManual && <span className="text-muted"> elle seçildi</span>}
                              {p.invitation && <p className="text-sm text-muted">{INVITATION_STATUS_LABELS[p.invitation.status]}{p.invitation.status === "pending" && `, son gün ${formatDateTime(p.invitation.expiresAt)}`}</p>}
                            </li>
                          ))}
                        </ol>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          );
        })}
      </div>
    </>
  );
}
