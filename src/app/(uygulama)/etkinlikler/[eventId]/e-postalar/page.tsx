import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm, SubmitButton } from "@/components/form";
import { Pagination } from "@/components/pagination";
import { TemplateList } from "@/components/template-list";
import { getDb } from "@/db/client";
import { emailStatus } from "@/db/schema";
import { EMAIL_STATUS_LABELS, formatDateTime } from "@/lib/labels";
import { readParams } from "@/lib/search-params";
import { can } from "@/modules/auth/authorization";
import { listEventEmails } from "@/modules/email/outbox";
import { listTemplates } from "@/modules/email/templates";
import { requireEventActor } from "@/server/event-page";
import { retryEmailsAction } from "../application-actions";

export const metadata: Metadata = { title: "E-postalar" };

export default async function EventEmailsPage({ params, searchParams }: PageProps<"/etkinlikler/[eventId]/e-postalar">) {
  const { actor, eventId } = await requireEventActor(params, (a, id) => can(a, "event.manage", { eventId: id }));
  const p = readParams(await searchParams);
  const status = p.oneOf("durum", emailStatus.enumValues);
  const [{ rows, total, page, pageCount }, templates] = await Promise.all([listEventEmails(getDb(), actor, eventId, { status, page: p.page() }), listTemplates(getDb(), actor, eventId)]);
  const path = `/etkinlikler/${eventId}/e-postalar`;
  return (
    <div className="grid gap-12">
      <section aria-labelledby="gonderimler">
        <h2 id="gonderimler" className="mb-4 text-2xl font-bold">Gönderimler</h2>
        <nav aria-label="Duruma göre süz" className="mb-4 flex flex-wrap gap-2">
          {[undefined, ...emailStatus.enumValues].map((s) => (
            <Link key={s ?? "hepsi"} href={s ? `${path}?durum=${s}` : path} aria-current={s === status ? "page" : undefined} className={`button ${s === status ? "button-primary" : "button-quiet"}`}>{s ? EMAIL_STATUS_LABELS[s] : "Hepsi"}</Link>
          ))}
        </nav>
        {total === 0 ? <p className="panel">Bu durumda ileti yok.</p> : (
          <ul className="rows">
            {rows.map((e) => (
              <li key={e.id} className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-semibold">{e.subject}</p>
                  <p className="break-all text-muted">{e.recipient}</p>
                  <p className="text-sm">{EMAIL_STATUS_LABELS[e.status]}, {formatDateTime(e.sentAt ?? e.createdAt)}{e.attempts > 1 && `, ${e.attempts}. deneme`}{e.lastError && <span className="text-danger">. {e.lastError}</span>}</p>
                </div>
                {e.status === "failed" && (
                  <ActionForm action={retryEmailsAction} className="flex gap-2">
                    <input type="hidden" name="eventId" value={eventId} /><input type="hidden" name="emailId" value={e.id} />
                    <SubmitButton variant="quiet">Yeniden gönder</SubmitButton>
                  </ActionForm>
                )}
              </li>
            ))}
          </ul>
        )}
        <Pagination path={path} query={{ durum: status }} page={page} pageCount={pageCount} />
      </section>
      <section aria-labelledby="metinler">
        <h2 id="metinler" className="mb-2 text-2xl font-bold">E-posta metinleri</h2>
        <p className="mb-4 text-muted">Değişiklik yalnızca bu etkinliğin iletilerini etkiler.</p>
        <TemplateList eventId={eventId} templates={templates} />
      </section>
    </div>
  );
}
