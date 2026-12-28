import { resetTemplateAction, saveTemplateAction } from "@/app/(uygulama)/etkinlikler/[eventId]/application-actions";
import type { listTemplates } from "@/modules/email/templates";
import { ActionForm, Field, SubmitButton, TextAreaField } from "./form";

export function TemplateList({ eventId, templates }: { eventId: string | null; templates: Awaited<ReturnType<typeof listTemplates>> }) {
  return (
    <ul className="rows">
      {templates.map((t) => (
        <li key={t.key}>
          <details>
            <summary className="min-h-11 cursor-pointer py-2 font-semibold">{t.label}{t.isCustom && <span className="font-normal text-muted"> (değiştirildi)</span>}</summary>
            <ActionForm action={saveTemplateAction} className="mt-3 grid max-w-2xl gap-4">
              <input type="hidden" name="eventId" value={eventId ?? ""} />
              <input type="hidden" name="key" value={t.key} />
              <Field label="Konu" name="subject" defaultValue={t.subject} required maxLength={200} />
              <TextAreaField label="Metin" name="body" defaultValue={t.body} required rows={9} maxLength={5000} hint={`Kullanabileceğin alanlar: ${t.variables.map((v) => `{{${v}}}`).join(", ")}`} />
              <SubmitButton pendingText="Kaydediliyor…">Metni kaydet</SubmitButton>
            </ActionForm>
            {t.isCustom && (
              <ActionForm action={resetTemplateAction} className="mt-3 flex gap-2">
                <input type="hidden" name="eventId" value={eventId ?? ""} />
                <input type="hidden" name="key" value={t.key} />
                <SubmitButton variant="quiet">Hazır metne dön</SubmitButton>
              </ActionForm>
            )}
          </details>
        </li>
      ))}
    </ul>
  );
}
