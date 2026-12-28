import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm, ConfirmButton, Field, SelectField, SubmitButton } from "@/components/form";
import { getDb } from "@/db/client";
import { istanbulDay, parseIstanbul } from "@/lib/istanbul-time";
import { DIRECTION_LABELS, formatDate, formatMoney, MEAL_LABELS, toOptions } from "@/lib/labels";
import { can } from "@/modules/auth/authorization";
import { getBudget } from "@/modules/resources/budget";
import { requireEventActor } from "@/server/event-page";
import { deleteBudgetEntryAction, deleteMealAction, saveBudgetEntryAction, saveMealAction } from "../support-actions";

export const metadata: Metadata = { title: "Bütçe" };
type Entry = Awaited<ReturnType<typeof getBudget>>["entries"][number];
const toInput = (amount: string | null | undefined) => (amount == null ? "" : amount.replace(".", ","));

function EntryForm({ eventId, entry, today }: { eventId: string; entry?: Entry; today: string }) {
  return (
    <ActionForm action={saveBudgetEntryAction} clearOnSuccess={!entry}>
      <input type="hidden" name="eventId" value={eventId} /><input type="hidden" name="entryId" value={entry?.id ?? ""} />
      <SelectField label="Tür" name="direction" placeholder={null} defaultValue={entry?.direction ?? "expense"} options={toOptions(DIRECTION_LABELS)} />
      <Field label="Kategori" name="category" list="kategoriler" defaultValue={entry?.category} required maxLength={60} autoComplete="off" hint="Yeni bir ad yazarsan kategori eklenir." />
      <Field label="Açıklama" name="description" defaultValue={entry?.description} required maxLength={200} />
      <Field label="Planlanan (TL)" name="plannedAmount" inputMode="decimal" defaultValue={toInput(entry?.plannedAmount) || "0"} required />
      <Field label="Gerçekleşen (TL)" name="actualAmount" inputMode="decimal" defaultValue={toInput(entry?.actualAmount)} hint="Henüz belli değilse boş bırak." />
      <Field label="Tarih" name="entryDate" type="date" defaultValue={entry?.entryDate ?? today} required />
      <SubmitButton>{entry ? "Kaydet" : "Kayıt ekle"}</SubmitButton>
    </ActionForm>
  );
}

export default async function BudgetPage({ params }: PageProps<"/etkinlikler/[eventId]/butce">) {
  const { actor, eventId } = await requireEventActor(params, (a, id) => can(a, "event.manage", { eventId: id }));
  const { entries, meals, lines, income, expense, paidToInstructors, inKind } = await getBudget(getDb(), actor, eventId);
  const today = istanbulDay(new Date());
  const event = <input type="hidden" name="eventId" value={eventId} />;
  const money = "py-3 text-right tabular-nums";
  return (
    <div className="grid gap-12">
      <datalist id="kategoriler">{[...new Set(entries.map((e) => e.category))].map((c) => <option key={c} value={c} />)}</datalist>
      <section aria-labelledby="rapor">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 id="rapor" className="text-2xl font-bold">Maliyet raporu</h2>
          <a className="button button-quiet" href={`/etkinlikler/${eventId}/butce/disa-aktar`} download>CSV indir</a>
        </div>
        <p className="text-3xl font-bold tabular-nums">{formatMoney(income.actual - expense.actual)}</p>
        <p className="mb-6 text-muted">Gerçekleşen gelir ile gider farkı. Planlanan fark {formatMoney(income.planned - expense.planned)}.</p>
        <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Maliyet raporu tablosu">
          <table className="w-full min-w-md">
            <thead><tr className="border-b border-rule text-left"><th className="py-2" scope="col">Kategori</th><th className="py-2 text-right" scope="col">Planlanan</th><th className="py-2 text-right" scope="col">Gerçekleşen</th></tr></thead>
            {(["income", "expense"] as const).map((direction) => {
              const total = direction === "income" ? income : expense;
              return (
                <tbody key={direction}>
                  {lines.filter((l) => l.direction === direction).map((l) => <tr key={l.label} className="border-b border-rule"><th scope="row" className="py-3 text-left font-normal">{l.label}</th><td className={money}>{formatMoney(l.planned)}</td><td className={money}>{formatMoney(l.actual)}</td></tr>)}
                  <tr className="border-b-2 border-rule font-semibold"><th scope="row" className="py-3 text-left">Toplam {DIRECTION_LABELS[direction].toLocaleLowerCase("tr")}</th><td className={money}>{formatMoney(total.planned)}</td><td className={money}>{formatMoney(total.actual)}</td></tr>
                </tbody>
              );
            })}
          </table>
        </div>
        <p className="mt-4 max-w-prose text-muted">
          Eğitmen ücreti <Link className="link" href={`/etkinlikler/${eventId}/hakedis`}>hakedişten</Link>, nakdi destek <Link className="link" href={`/etkinlikler/${eventId}/sponsorlar`}>sponsorlardan</Link> gelir; buraya ayrıca yazma.
          Eğitmenlere {formatMoney(paidToInstructors)} ödendi. Ayni desteğin karşılığı {formatMoney(inKind)}, toplama katılmaz.
        </p>
      </section>

      <section aria-labelledby="kayitlar">
        <h2 id="kayitlar" className="mb-3 text-xl font-semibold">Gelir ve gider kayıtları</h2>
        {entries.length === 0 && <p className="text-muted">Henüz kayıt yok.</p>}
        <ul className="rows mb-6">
          {entries.map((e) => (
            <li key={e.id}>
              <div className="flex flex-wrap justify-between gap-3">
                <div><p className="font-medium">{e.description}</p><p className="text-muted">{DIRECTION_LABELS[e.direction]}, {e.category}, {formatDate(parseIstanbul(e.entryDate))}</p></div>
                <p className="text-right tabular-nums"><strong>{e.actualAmount === null ? "Gerçekleşmedi" : formatMoney(e.actualAmount)}</strong><br /><span className="text-muted">Plan {formatMoney(e.plannedAmount)}</span></p>
              </div>
              <details>
                <summary className="link min-h-11 cursor-pointer py-2" aria-label={`${e.description} kaydını düzenle`}>Düzenle</summary>
                <div className="panel grid max-w-xl gap-4"><EntryForm eventId={eventId} entry={e} today={today} />
                  <ActionForm action={deleteBudgetEntryAction}>{event}<input type="hidden" name="entryId" value={e.id} /><ConfirmButton question="Kayıt silinsin mi?">Sil</ConfirmButton></ActionForm></div>
              </details>
            </li>
          ))}
        </ul>
        <div className="panel max-w-xl"><h3 className="mb-4 font-semibold">Gelir veya gider ekle</h3><EntryForm eventId={eventId} today={today} /></div>
      </section>

      <section aria-labelledby="ikram">
        <h2 id="ikram" className="mb-3 text-xl font-semibold">Yemek ve ikram</h2>
        {meals.length === 0 && <p className="text-muted">Henüz plan yok.</p>}
        <ul className="rows mb-6">
          {meals.map((m) => (
            <li key={m.id} className="flex flex-wrap items-center justify-between gap-3">
              <span>{formatDate(parseIstanbul(m.mealDate))}, {MEAL_LABELS[m.meal].toLocaleLowerCase("tr")}, {m.headcount} kişi, <strong className="tabular-nums">{formatMoney(m.cost)}</strong></span>
              <ActionForm action={deleteMealAction}>{event}<input type="hidden" name="mealId" value={m.id} /><ConfirmButton question="Plan silinsin mi?" label={`${formatDate(parseIstanbul(m.mealDate))} ${MEAL_LABELS[m.meal]} planını sil`}>Sil</ConfirmButton></ActionForm>
            </li>
          ))}
        </ul>
        <div className="panel max-w-xl">
          <h3 className="mb-4 font-semibold">Öğün planla</h3>
          <ActionForm action={saveMealAction} clearOnSuccess>
            {event}
            <Field label="Gün" name="mealDate" type="date" required hint="Aynı günün aynı öğününü yeniden kaydedersen eskisi değişir." />
            <SelectField label="Öğün" name="meal" placeholder={null} defaultValue="lunch" options={toOptions(MEAL_LABELS)} />
            <Field label="Kişi sayısı" name="headcount" type="number" min={0} max={10000} required />
            <Field label="Toplam tutar (TL)" name="cost" inputMode="decimal" required />
            <SubmitButton>Planı kaydet</SubmitButton>
          </ActionForm>
        </div>
      </section>
    </div>
  );
}
