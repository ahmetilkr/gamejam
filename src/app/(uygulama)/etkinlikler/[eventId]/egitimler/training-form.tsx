import { ActionForm, CheckboxField, Field, SubmitButton, TextAreaField } from "@/components/form";
import { ROLE_LABELS } from "@/lib/labels";
import type { listAssignableStaff } from "@/modules/trainings/program";
import { saveTrainingAction } from "../camp-actions";

type Props = {
  eventId: string; people: Awaited<ReturnType<typeof listAssignableStaff>>;
  training?: { id: string; title: string; description: string | null }; staff?: { userId: string; role: string }[];
};
export function TrainingForm({ eventId, people, training, staff = [] }: Props) {
  return (
    <ActionForm action={saveTrainingAction}>
      <input type="hidden" name="eventId" value={eventId} />
      <input type="hidden" name="trainingId" value={training?.id ?? ""} />
      <Field label="Başlık" name="title" required minLength={3} maxLength={150} defaultValue={training?.title} />
      <TextAreaField label="Açıklama" name="description" maxLength={5000} rows={4} defaultValue={training?.description ?? ""} />
      <fieldset className="grid gap-2">
        <legend className="mb-2 font-medium">Eğitmenler ve yardımcılar</legend>
        {people.length === 0 && <p className="text-muted">Önce Ekip sayfasından eğitmen veya yardımcı eğitmen rolü ver.</p>}
        {people.map((p) => (
          <CheckboxField key={`${p.role}${p.userId}`} label={`${p.fullName}, ${ROLE_LABELS[p.role].toLocaleLowerCase("tr")}`} name="staff[]" value={`${p.role}:${p.userId}`}
            defaultChecked={staff.some((s) => s.userId === p.userId && s.role === p.role)} />
        ))}
      </fieldset>
      <SubmitButton pendingText="Kaydediliyor…">{training ? "Eğitimi kaydet" : "Eğitimi oluştur"}</SubmitButton>
    </ActionForm>
  );
}
