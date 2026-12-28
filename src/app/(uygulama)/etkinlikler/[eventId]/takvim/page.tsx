import type { Metadata } from "next";
import { ActionForm, Field, SubmitButton } from "@/components/form";
import { getDb } from "@/db/client";
import { eventPhaseType } from "@/db/schema";
import { toInputValue } from "@/lib/istanbul-time";
import { PHASE_LABELS } from "@/lib/labels";
import { can } from "@/modules/auth/authorization";
import { getEventConfiguration } from "@/modules/events/configuration";
import { orNotFound, requireEventActor } from "@/server/event-page";
import { updatePhasesAction } from "../configuration-actions";

export const metadata: Metadata = { title: "Tarihler" };
const HINTS = {
  application: "Form yalnızca bu aralıkta açıktır.", training: "Eğitim oturumları bu aralıkta planlanır.",
  jam: "Oyun teslimi bitişte kapanır.", results: "Sonuçlar başlangıçta açıklanır, halk oylaması bitişe kadar sürer.",
};

export default async function EventDatesPage({ params }: PageProps<"/etkinlikler/[eventId]/takvim">) {
  const { actor, eventId } = await requireEventActor(params, (a, id) => can(a, "event.manage", { eventId: id }));
  const { event, phases } = await orNotFound(getEventConfiguration(getDb(), actor, eventId));
  return (
    <div className="max-w-2xl">
      <p className="mb-6 text-muted">Saatler Türkiye saatidir. Henüz belli olmayan aşamayı boş bırakabilirsin.</p>
      <ActionForm action={updatePhasesAction} className="grid gap-6">
        <input type="hidden" name="eventId" value={eventId} />
        {eventPhaseType.enumValues.map((type) => {
          const phase = phases.find((p) => p.type === type);
          return (
            <fieldset key={type} className="panel">
              <legend className="px-2 text-lg font-semibold">{PHASE_LABELS[type]}</legend>
              <p className="mb-4 text-muted">{HINTS[type]}</p>
              <div className="grid gap-5 sm:grid-cols-2">
                <Field label="Başlangıç" name={`${type}Start`} type="datetime-local" defaultValue={toInputValue(phase?.startsAt)} />
                <Field label="Bitiş" name={`${type}End`} type="datetime-local" defaultValue={toInputValue(phase?.endsAt)} />
              </div>
            </fieldset>
          );
        })}
        {event.status !== "archived" && <SubmitButton pendingText="Kaydediliyor…">Tarihleri kaydet</SubmitButton>}
      </ActionForm>
    </div>
  );
}
