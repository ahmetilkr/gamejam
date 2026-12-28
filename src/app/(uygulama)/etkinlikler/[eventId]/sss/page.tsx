import type { Metadata } from "next";
import { ActionForm, ConfirmButton, Field, SubmitButton, TextAreaField } from "@/components/form";
import { getDb } from "@/db/client";
import { can } from "@/modules/auth/authorization";
import { getEventConfiguration } from "@/modules/events/configuration";
import { orNotFound, requireEventActor } from "@/server/event-page";
import { deleteFaqAction, saveFaqAction } from "../configuration-actions";

export const metadata: Metadata = { title: "Sık sorulan sorular" };

export default async function EventFaqPage({ params }: PageProps<"/etkinlikler/[eventId]/sss">) {
  const { actor, eventId } = await requireEventActor(params, (a, id) => can(a, "event.manage", { eventId: id }));
  const { event, faqs } = await orNotFound(getEventConfiguration(getDb(), actor, eventId));
  const editable = event.status !== "archived";
  const form = (faq?: (typeof faqs)[number]) => (
    <ActionForm action={saveFaqAction} clearOnSuccess={!faq}>
      <input type="hidden" name="eventId" value={eventId} />
      <input type="hidden" name="faqId" value={faq?.id ?? ""} />
      <Field label="Soru" name="question" defaultValue={faq?.question} required maxLength={300} />
      <TextAreaField label="Cevap" name="answer" defaultValue={faq?.answer} rows={3} required maxLength={3000} />
      <Field label="Sıra" name="position" type="number" min={0} max={999} defaultValue={faq?.position ?? faqs.length + 1} />
      {editable && <SubmitButton pendingText="Kaydediliyor…">{faq ? "Kaydet" : "Soruyu ekle"}</SubmitButton>}
    </ActionForm>
  );
  return (
    <div className="grid max-w-3xl gap-8">
      {faqs.length === 0 && <p className="panel">Henüz soru yok. İlk soruyu aşağıdan ekle.</p>}
      {faqs.length > 0 && (
        <ul className="rows">
          {faqs.map((faq) => (
            <li key={faq.id}>
              <details>
                <summary className="min-h-11 cursor-pointer py-2 font-semibold">{faq.question}</summary>
                <div className="mt-4 grid gap-4">
                  {form(faq)}
                  {editable && (
                    <ActionForm action={deleteFaqAction} className="flex flex-wrap items-center gap-2">
                      <input type="hidden" name="eventId" value={eventId} />
                      <input type="hidden" name="faqId" value={faq.id} />
                      <ConfirmButton question="Soru silinsin mi?">Sil</ConfirmButton>
                    </ActionForm>
                  )}
                </div>
              </details>
            </li>
          ))}
        </ul>
      )}
      {editable && <section className="panel" aria-labelledby="yeni-soru"><h2 id="yeni-soru" className="mb-4 text-xl font-semibold">Yeni soru</h2>{form()}</section>}
    </div>
  );
}
