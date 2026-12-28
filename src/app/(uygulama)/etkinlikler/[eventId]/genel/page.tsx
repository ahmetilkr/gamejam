import type { Metadata } from "next";
import { ActionForm, ConfirmButton, Field, SelectField, SubmitButton, TextAreaField } from "@/components/form";
import { getDb } from "@/db/client";
import { VISIBILITY_LABELS } from "@/lib/labels";
import { can } from "@/modules/auth/authorization";
import { getEventConfiguration } from "@/modules/events/configuration";
import { orNotFound, requireEventActor } from "@/server/event-page";
import { setEventStatusAction, updateDetailsAction } from "../configuration-actions";

export const metadata: Metadata = { title: "Genel bilgiler" };

export default async function EventDetailsPage({ params }: PageProps<"/etkinlikler/[eventId]/genel">) {
  const { actor, eventId } = await requireEventActor(params, (a, id) => can(a, "event.manage", { eventId: id }));
  const { event } = await orNotFound(getEventConfiguration(getDb(), actor, eventId));
  const statusForm = (status: "draft" | "published" | "archived", button: React.ReactNode) => (
    <ActionForm action={setEventStatusAction} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="eventId" value={eventId} />
      <input type="hidden" name="status" value={status} />
      {button}
    </ActionForm>
  );
  return (
    <div className="grid gap-10 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      <ActionForm action={updateDetailsAction}>
        <input type="hidden" name="eventId" value={eventId} />
        <Field label="Etkinlik adı" name="name" defaultValue={event.name} required maxLength={120} />
        <Field label="Yıl" name="year" type="number" defaultValue={event.year} required />
        <TextAreaField label="Açıklama" name="description" defaultValue={event.description ?? ""} rows={6} maxLength={5000} />
        <Field label="Konum" name="location" defaultValue={event.location ?? ""} maxLength={300} />
        <Field label="İletişim e-postası" name="contactEmail" type="email" defaultValue={event.contactEmail ?? ""} />
        <Field label="İletişim telefonu" name="contactPhone" type="tel" defaultValue={event.contactPhone ?? ""} maxLength={40} />
        <TextAreaField label="Kurallar" name="rules" defaultValue={event.rules ?? ""} rows={8} maxLength={20000} hint="Her kuralı ayrı satıra yaz." />
        <SelectField label="Görünürlük" name="visibility" defaultValue={event.visibility} placeholder={null}
          options={Object.entries(VISIBILITY_LABELS).map(([value, label]) => ({ value, label }))} />
        {event.status !== "archived" && <SubmitButton pendingText="Kaydediliyor…">Kaydet</SubmitButton>}
      </ActionForm>
      <section aria-labelledby="durum" className="panel self-start">
        <h2 id="durum" className="mb-3 text-xl font-semibold">Yayın durumu</h2>
        {event.status === "draft" && <>
          <p className="mb-4 text-muted">Taslak. Sayfayı yalnızca yönetenler görür.</p>
          {statusForm("published", <SubmitButton>Yayınla</SubmitButton>)}
        </>}
        {event.status === "published" && <>
          <p className="mb-4 text-muted">Yayında.</p>
          <div className="grid gap-3">
            {statusForm("draft", <SubmitButton variant="quiet">Taslağa al</SubmitButton>)}
            {statusForm("archived", <ConfirmButton question="Arşivlenen etkinlik değiştirilemez. Emin misin?">Arşivle</ConfirmButton>)}
          </div>
        </>}
        {event.status === "archived" && <>
          <p className="mb-4 text-muted">Arşivde. Kayıtlar değiştirilemez.</p>
          {can(actor, "events.create") && statusForm("published", <ConfirmButton question="Kayıtlar yeniden değiştirilebilir olacak. Emin misin?">Arşivden çıkar</ConfirmButton>)}
        </>}
      </section>
    </div>
  );
}
