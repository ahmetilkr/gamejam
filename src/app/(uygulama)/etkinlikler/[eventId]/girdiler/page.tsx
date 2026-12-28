import type { Metadata } from "next";
import { ColorField } from "@/components/color-field";
import { ActionForm, Field, SubmitButton, TextAreaField } from "@/components/form";
import { getDb } from "@/db/client";
import { toInputValue } from "@/lib/istanbul-time";
import { formatDateTime, INPUT_KIND_LABELS } from "@/lib/labels";
import { can } from "@/modules/auth/authorization";
import { getOwnInputs, INPUT_KINDS, inputName, listInputProgress } from "@/modules/teams/creative-inputs";
import { requireEventActor } from "@/server/event-page";
import { saveInputTypesAction, saveOwnInputsAction } from "../competition-actions";

export const metadata: Metadata = { title: "Yaratıcı girdiler" };

export default async function CreativeInputsPage({ params }: PageProps<"/etkinlikler/[eventId]/girdiler">) {
  const { actor, eventId } = await requireEventActor(params, (a, id) => can(a, "competition.manage", { eventId: id }) || can(a, "event.participate", { eventId: id }));
  const manages = can(actor, "competition.manage", { eventId });
  const [own, progress] = await Promise.all([getOwnInputs(getDb(), actor, eventId), manages ? listInputProgress(getDb(), actor, eventId) : null]);
  const now = new Date();
  const isOpen = own?.every((t) => t.dueAt > now);
  return (
    <div className="grid gap-10">
      {own && (own.length === 0 ? <p className="panel">Bu etkinlikte henüz girdi istenmiyor.</p> : (
        <section className="panel max-w-2xl" aria-labelledby="girdilerim">
          <h2 id="girdilerim" className="text-xl font-semibold">Girdilerim</h2>
          <p className="mb-5 text-muted">Son gün {formatDateTime(own[0].dueAt)}. Yalnızca takım arkadaşların görür.</p>
          {isOpen ? (
            <ActionForm action={saveOwnInputsAction}>
              <input type="hidden" name="eventId" value={eventId} />
              {own.flatMap((type) => type.values.map((value, i) => {
                const name = inputName(type.id, i + 1);
                const label = type.requiredCount > 1 ? `${i + 1}. ${INPUT_KIND_LABELS[type.kind].toLocaleLowerCase("tr")}` : INPUT_KIND_LABELS[type.kind];
                if (type.kind === "color") return <ColorField key={name} label={label} name={name} defaultValue={value} />;
                if (type.kind === "sentence") return <TextAreaField key={name} label={label} name={name} defaultValue={value} rows={2} maxLength={300} />;
                return <Field key={name} label={label} name={name} defaultValue={value} maxLength={60} />;
              }))}
              <SubmitButton pendingText="Kaydediliyor…">Girdilerimi kaydet</SubmitButton>
            </ActionForm>
          ) : (
            <dl className="grid gap-3">{own.map((t) => <div key={t.id}><dt className="text-muted">{INPUT_KIND_LABELS[t.kind]}</dt><dd>{t.values.filter(Boolean).join(", ") || "Verilmedi"}</dd></div>)}</dl>
          )}
        </section>
      ))}
      {progress && <>
        <section className="panel max-w-2xl" aria-labelledby="girdi-ayar">
          <h2 id="girdi-ayar" className="text-xl font-semibold">İstenen girdiler</h2>
          <p className="mb-5 text-muted">Katılımcı başına kaç tane isteneceğini yaz. İstemediğin türe 0 yaz.</p>
          <ActionForm action={saveInputTypesAction}>
            <input type="hidden" name="eventId" value={eventId} />
            <div className="grid gap-5 sm:grid-cols-3">
              {INPUT_KINDS.map((kind) => <Field key={kind} label={INPUT_KIND_LABELS[kind]} name={kind} type="number" min={0} max={5} required defaultValue={progress.types.find((t) => t.kind === kind)?.requiredCount ?? 0} />)}
            </div>
            <Field label="Son gün" name="dueAt" type="datetime-local" required defaultValue={toInputValue(progress.types[0]?.dueAt)} />
            <SubmitButton pendingText="Kaydediliyor…">Ayarları kaydet</SubmitButton>
          </ActionForm>
        </section>
        {progress.expected > 0 && (
          <section aria-labelledby="eksikler">
            <h2 id="eksikler" className="text-xl font-semibold">Eksik girdiler</h2>
            <p className="mb-3 text-muted">{progress.rows.filter((r) => r.given >= progress.expected).length} / {progress.rows.length} katılımcı tamamladı. İçerikleri yalnızca takımlar kurulunca takım sayfasında görünür.</p>
            <ul className="rows">
              {progress.rows.filter((r) => r.given < progress.expected).map((r) => <li key={r.id} className="flex justify-between gap-4"><span>{r.fullName}</span><span className="tabular-nums text-muted">{r.given} / {progress.expected}</span></li>)}
            </ul>
          </section>
        )}
      </>}
    </div>
  );
}
