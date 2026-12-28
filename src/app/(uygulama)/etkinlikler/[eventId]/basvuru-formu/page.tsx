import type { Metadata } from "next";
import { ActionForm, SubmitButton } from "@/components/form";
import { RowsEditor } from "@/components/rows-editor";
import { getDb } from "@/db/client";
import { can } from "@/modules/auth/authorization";
import { listSelectionCriteria } from "@/modules/applications/criteria";
import { CUSTOM_FIELD_TYPES, isBuiltIn, listFormFields } from "@/modules/applications/form-fields";
import { getEventSummary } from "@/modules/events/team-roles";
import { requireEventActor } from "@/server/event-page";
import { saveFormFieldsAction, saveSelectionCriteriaAction } from "../application-actions";

export const metadata: Metadata = { title: "Başvuru formu" };

export default async function ApplicationFormPage({ params }: PageProps<"/etkinlikler/[eventId]/basvuru-formu">) {
  const { actor, eventId } = await requireEventActor(params, (a, id) => can(a, "event.manage", { eventId: id }));
  const [event, fields, criteria] = await Promise.all([
    getEventSummary(getDb(), actor, eventId), listFormFields(getDb(), eventId, { onlyVisible: false }), listSelectionCriteria(getDb(), eventId),
  ]);
  const editable = event.status !== "archived";
  return (
    <div className="grid gap-10">
      <section aria-labelledby="alanlar">
        <h2 id="alanlar" className="mb-2 text-xl font-semibold">Ek alanlar</h2>
        <p className="mb-5 max-w-prose text-muted">Ad soyad, öğrenci numarası, telefon, e-posta, bölüm, sınıf, ortalama, kategori ve transkript her zaman sorulur. Aşağıdakileri değiştirebilirsin.</p>
        <ActionForm action={saveFormFieldsAction}>
          <input type="hidden" name="eventId" value={eventId} />
          <RowsEditor key={fields.map((f) => f.id).join()} name="fields" itemLabel="alan" addLabel="Alan ekle" lockedIds={fields.filter((f) => isBuiltIn(f.key)).map((f) => f.id)}
            rows={fields.map((f) => ({ id: f.id, label: f.label, type: f.type, isRequired: f.isRequired, isVisible: f.isVisible, options: f.options.join("\n") }))}
            empty={{ label: "", type: "short_text", isRequired: false, isVisible: true, options: "" }}
            columns={[
              { key: "label", label: "Soru", kind: "text", width: "sm:w-72" },
              { key: "type", label: "Tür", kind: "select", width: "sm:w-36", fixedAfterSave: true, options: Object.entries(CUSTOM_FIELD_TYPES).map(([value, label]) => ({ value, label })) },
              { key: "options", label: "Seçenekler (her satıra bir)", kind: "lines", width: "sm:w-56", onlyWhen: { key: "type", values: ["single_choice", "multiple_choice"] } },
              { key: "isRequired", label: "Zorunlu", kind: "checkbox" }, { key: "isVisible", label: "Görünür", kind: "checkbox" },
            ]} />
          {editable && <SubmitButton pendingText="Kaydediliyor…">Formu kaydet</SubmitButton>}
        </ActionForm>
      </section>
      <section aria-labelledby="kriterler" className="border-t border-rule pt-8">
        <h2 id="kriterler" className="mb-2 text-xl font-semibold">Değerlendirme kriterleri</h2>
        <p className="mb-5 max-w-prose text-muted">Her organizatör adayları bu kriterlere göre ayrı puanlar. Ağırlıkların toplamı 100 olmalı.</p>
        <ActionForm action={saveSelectionCriteriaAction}>
          <input type="hidden" name="eventId" value={eventId} />
          <RowsEditor key={criteria.map((c) => c.id).join()} name="criteria" itemLabel="kriter" addLabel="Kriter ekle" isOrdered={false} total={{ key: "weight", label: "Ağırlık toplamı", expected: 100 }}
            rows={criteria.map((c) => ({ id: c.id, name: c.name, minScore: Number(c.minScore), maxScore: Number(c.maxScore), weight: Number(c.weight) }))}
            empty={{ name: "", minScore: 0, maxScore: 10, weight: 0 }}
            columns={[
              { key: "name", label: "Kriter", kind: "text", width: "sm:w-64" }, { key: "minScore", label: "En düşük", kind: "number" },
              { key: "maxScore", label: "En yüksek", kind: "number" }, { key: "weight", label: "Ağırlık (%)", kind: "number" },
            ]} />
          {editable && <SubmitButton pendingText="Kaydediliyor…">Kriterleri kaydet</SubmitButton>}
        </ActionForm>
      </section>
    </div>
  );
}
