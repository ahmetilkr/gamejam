import type { Metadata } from "next";
import { ActionForm, Field, SelectField, SubmitButton } from "@/components/form";
import { getDb } from "@/db/client";
import { istanbulDay } from "@/lib/istanbul-time";
import { EARNING_STATUS_LABELS, formatDate, formatDateTime, formatMinutes, formatMoney, PAY_UNIT_LABELS, ROLE_LABELS } from "@/lib/labels";
import { can } from "@/modules/auth/authorization";
import { getPayroll } from "@/modules/payroll/payroll";
import { listTrainings } from "@/modules/trainings/program";
import { requireEventActor } from "@/server/event-page";
import { adjustEarningAction, approveEarningAction, approveMinutesAction, payEarningAction, reportMinutesAction, savePayRateAction } from "../camp-actions";

export const metadata: Metadata = { title: "Hakediş" };

export default async function PayrollPage({ params }: PageProps<"/etkinlikler/[eventId]/hakedis">) {
  const { actor, eventId } = await requireEventActor(params, (a, id) => can(a, "payroll.manage", { eventId: id }) || can(a, "training.teach", { eventId: id }));
  const [{ manages, entries, rates, totals, totalCost }, trainings] = await Promise.all([getPayroll(getDb(), actor, eventId), listTrainings(getDb(), actor, eventId)]);
  const now = new Date();
  const today = istanbulDay(now);
  const people = [...new Map(entries.map((e) => [`${e.role}:${e.userId}`, `${e.fullName}, ${ROLE_LABELS[e.role].toLocaleLowerCase("tr")}`])).entries()];
  const held = entries.filter((e) => e.startsAt <= now);
  const waiting = held.filter((e) => !e.earningId);
  const earned = held.filter((e) => e.earningId);
  const own = totals.find((t) => t.userId === actor.userId);
  return (
    <div className="grid gap-12">
      <section aria-labelledby="ozet">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h2 id="ozet" className="text-2xl font-bold">{manages ? "Eğitim maliyeti" : "Hakedişin"}</h2>
          {earned.length > 0 && <a className="button button-quiet" href={`/etkinlikler/${eventId}/hakedis/disa-aktar`} download>CSV indir</a>}
        </div>
        <p className="text-3xl font-bold tabular-nums">{formatMoney(manages ? totalCost : own?.amount ?? 0)}</p>
        {!manages && <p className="text-muted">{formatMinutes(own?.minutes ?? 0)} onaylandı, {formatMoney(own?.paid ?? 0)} ödendi</p>}
        {manages && totals.length > 0 && (
          <ul className="rows mt-4 max-w-2xl">{totals.map((t) => <li key={t.userId} className="flex flex-wrap justify-between gap-2"><span>{t.fullName}, {formatMinutes(t.minutes)}</span><span className="tabular-nums"><strong>{formatMoney(t.amount)}</strong>, {formatMoney(t.paid)} ödendi</span></li>)}</ul>
        )}
      </section>

      <section aria-labelledby="bekleyen">
        <h2 id="bekleyen" className="mb-3 text-xl font-semibold">Onay bekleyen süreler</h2>
        {waiting.length === 0 && <p className="text-muted">Bekleyen süre yok.</p>}
        <ul className="rows">
          {waiting.map((e) => (
            <li key={`${e.sessionId}${e.userId}`} className="grid gap-3 md:grid-cols-[1fr_auto] md:items-end">
              <div>
                <p className="font-semibold">{e.fullName}, {e.title}</p>
                <p className="text-muted">{formatDateTime(e.startsAt)}. Planlanan {formatMinutes(e.plannedMinutes)}, bildirilen {e.reportedMinutes === null ? "yok" : formatMinutes(e.reportedMinutes)}</p>
              </div>
              <ActionForm action={manages && e.userId !== actor.userId ? approveMinutesAction : reportMinutesAction} className="flex flex-wrap items-end gap-3">
                <input type="hidden" name="sessionId" value={e.sessionId} />
                {manages && <input type="hidden" name="userId" value={e.userId} />}
                <Field label="Gerçekleşen dakika" name="minutes" type="number" min={0} max={1440} required defaultValue={e.reportedMinutes ?? e.plannedMinutes} />
                <SubmitButton>{manages && e.userId !== actor.userId ? "Süreyi onayla" : "Süremi bildir"}</SubmitButton>
              </ActionForm>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="hakedisler">
        <h2 id="hakedisler" className="mb-3 text-xl font-semibold">Hakedişler</h2>
        {earned.length === 0 && <p className="text-muted">Henüz onaylanan süre yok.</p>}
        <ul className="rows">
          {earned.map((e) => (
            <li key={e.earningId}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-semibold">{e.fullName}, {e.title}</p>
                  <p className="text-muted">{formatDateTime(e.startsAt)}, {formatMinutes(e.minutes ?? 0)}, {formatMoney(e.unitRate!)} / {PAY_UNIT_LABELS[e.unit!]}</p>
                  {e.paidAt && <p className="text-muted">{formatDate(e.paidAt)} tarihinde ödendi{e.note && `: ${e.note}`}</p>}
                  {e.adjustments.map((a, i) => <p key={i} className="text-sm">Düzeltme {a.minutes > 0 ? "+" : ""}{a.minutes} dk, {formatMoney(a.amount)}: {a.reason}</p>)}
                </div>
                <p className="text-right"><strong className="text-lg tabular-nums">{formatMoney(e.amount!)}</strong><br />{EARNING_STATUS_LABELS[e.status!]}</p>
              </div>
              {manages && e.userId !== actor.userId && (
                <details>
                  <summary className="link min-h-11 cursor-pointer py-2">İşlemler</summary>
                  <div className="panel grid gap-6 sm:grid-cols-2">
                    {e.status === "pending" && <ActionForm action={approveEarningAction}><input type="hidden" name="earningId" value={e.earningId!} /><SubmitButton>Hakedişi onayla</SubmitButton></ActionForm>}
                    {e.status === "approved" && (
                      <ActionForm action={payEarningAction}>
                        <input type="hidden" name="earningId" value={e.earningId!} />
                        <Field label="Ödeme tarihi" name="paidAt" type="date" max={today} defaultValue={today} required />
                        <Field label="Açıklama" name="note" maxLength={500} />
                        <SubmitButton>Ödendi olarak işaretle</SubmitButton>
                      </ActionForm>
                    )}
                    <ActionForm action={adjustEarningAction}>
                      <input type="hidden" name="earningId" value={e.earningId!} />
                      <Field label="Doğru süre (dakika)" name="minutes" type="number" min={0} max={1440} defaultValue={e.minutes ?? 0} required />
                      <Field label="Düzeltme gerekçesi" name="reason" required minLength={5} maxLength={500} />
                      <SubmitButton variant="quiet">Düzeltmeyi kaydet</SubmitButton>
                    </ActionForm>
                  </div>
                </details>
              )}
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="tarifeler">
        <h2 id="tarifeler" className="mb-3 text-xl font-semibold">Tarifeler</h2>
        {rates.length === 0 && <p className="text-muted">Henüz tarife yok.</p>}
        <ul className="rows mb-6">
          {rates.map(({ rate, fullName, training }) => (
            <li key={rate.id} className="flex flex-wrap justify-between gap-2">
              <span>{fullName}, {ROLE_LABELS[rate.role].toLocaleLowerCase("tr")}, {training ?? "bütün eğitimler"}<span className="text-muted">. {formatDate(rate.validFrom)} tarihinden beri</span></span>
              <strong className="tabular-nums">{formatMoney(rate.unitRate)} / {PAY_UNIT_LABELS[rate.unit]}</strong>
            </li>
          ))}
        </ul>
        {manages && (people.length === 0 ? <p className="text-muted">Tarife eklemek için önce bir eğitime oturum ve eğitmen ekle.</p> : (
          <div className="panel max-w-2xl">
            <h3 className="mb-4 font-semibold">Tarife ekle</h3>
            <ActionForm action={savePayRateAction} clearOnSuccess>
              <input type="hidden" name="eventId" value={eventId} />
              <SelectField label="Kişi ve görev" name="person" required options={people.map(([value, label]) => ({ value, label }))} />
              <SelectField label="Eğitim" name="trainingId" placeholder="Bütün eğitimler" options={trainings.map((t) => ({ value: t.id, label: t.title }))} />
              <Field label="Ücret (TL)" name="unitRate" inputMode="decimal" required />
              <SelectField label="Birim" name="unit" placeholder={null} defaultValue="hour" options={[{ value: "hour", label: "Saat başına" }, { value: "session", label: "Oturum başına" }]} />
              <Field label="Geçerlilik başlangıcı" name="validFrom" type="date" defaultValue={today} required hint="Bu günden sonraki oturumlara uygulanır. Onaylanmış hakedişler değişmez." />
              <SubmitButton>Tarifeyi kaydet</SubmitButton>
            </ActionForm>
          </div>
        ))}
      </section>
    </div>
  );
}
