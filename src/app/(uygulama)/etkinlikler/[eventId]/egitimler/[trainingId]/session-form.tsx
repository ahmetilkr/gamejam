import { ActionForm, Field, SubmitButton } from "@/components/form";
import { toInputValue } from "@/lib/istanbul-time";
import { saveSessionAction } from "../../camp-actions";

export function SessionForm({ trainingId, session }: { trainingId: string; session?: { id: string; startsAt: Date; plannedMinutes: number; location: string | null } }) {
  return (
    <ActionForm action={saveSessionAction} clearOnSuccess={!session} className="mt-3 grid items-start gap-4 sm:grid-cols-3">
      <input type="hidden" name="trainingId" value={trainingId} />
      <input type="hidden" name="sessionId" value={session?.id ?? ""} />
      <Field label="Başlangıç" name="startsAt" type="datetime-local" required defaultValue={toInputValue(session?.startsAt)} />
      <Field label="Süre (dakika)" name="plannedMinutes" type="number" min={1} max={1440} required defaultValue={session?.plannedMinutes ?? 90} />
      <Field label="Konum" name="location" maxLength={200} defaultValue={session?.location ?? ""} />
      <SubmitButton variant={session ? "quiet" : "primary"}>{session ? "Oturumu kaydet" : "Oturum ekle"}</SubmitButton>
    </ActionForm>
  );
}
