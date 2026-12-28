import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm, CheckboxField, ConfirmButton, Field, SelectField, SubmitButton } from "@/components/form";
import { RowsEditor } from "@/components/rows-editor";
import { getDb } from "@/db/client";
import { toInputValue } from "@/lib/istanbul-time";
import { formatDateTime, formatScore, TIE_BREAKER_LABELS } from "@/lib/labels";
import { can } from "@/modules/auth/authorization";
import { getJuryProgress } from "@/modules/jury/evaluations";
import { listJuryCriteria } from "@/modules/jury/jury-criteria";
import { getResults } from "@/modules/jury/results";
import { requireEventActor } from "@/server/event-page";
import {
  calculateResultsAction, clearResultsAction, reopenEvaluationAction, saveAwardsAction, saveJuryCriteriaAction, scheduleResultsAction, setJuryDueAction, setVoteWindowAction,
} from "../competition-actions";

export const metadata: Metadata = { title: "Jüri ve sonuçlar" };

export default async function JuryManagementPage({ params }: PageProps<"/etkinlikler/[eventId]/juri">) {
  const { actor, eventId } = await requireEventActor(params, (a, id) => can(a, "competition.manage", { eventId: id }));
  const db = getDb();
  const [criteria, progress, results] = await Promise.all([listJuryCriteria(db, eventId), getJuryProgress(db, actor, eventId), getResults(db, actor, eventId)]);
  const settings = results?.settings;
  const isCalculated = Boolean(results?.ranking.length);
  const hidden = <input type="hidden" name="eventId" value={eventId} />;
  const submitted = progress.rows.flatMap((r) => r.evaluations.flatMap((e) => (e.evaluation?.status === "submitted" ? [{ value: e.evaluation.id, label: `${r.fullName}: ${e.game.name}` }] : [])));
  return (
    <div className="grid gap-12">
      <section aria-labelledby="kriter">
        <h2 id="kriter" className="mb-2 text-xl font-semibold">Jüri kriterleri</h2>
        <p className="mb-5 max-w-prose text-muted">Ağırlıkların toplamı 100 olmalı. Puanlama başladıktan sonra yalnızca ad ve ağırlık değişir.</p>
        <ActionForm action={saveJuryCriteriaAction}>
          {hidden}
          <RowsEditor key={criteria.map((c) => c.id).join()} name="criteria" itemLabel="kriter" addLabel="Kriter ekle" isOrdered={false} total={{ key: "weight", label: "Ağırlık toplamı", expected: 100 }}
            rows={criteria.map((c) => ({ id: c.id, name: c.name, minScore: Number(c.minScore), maxScore: Number(c.maxScore), weight: Number(c.weight) }))} empty={{ name: "", minScore: 0, maxScore: 10, weight: 0 }}
            columns={[{ key: "name", label: "Kriter", kind: "text", width: "sm:w-64" }, { key: "minScore", label: "En düşük", kind: "number" }, { key: "maxScore", label: "En yüksek", kind: "number" }, { key: "weight", label: "Ağırlık (%)", kind: "number" }]} />
          <SubmitButton pendingText="Kaydediliyor…">Kriterleri kaydet</SubmitButton>
        </ActionForm>
      </section>
      <section aria-labelledby="takip" className="border-t border-rule pt-8">
        <h2 id="takip" className="mb-2 text-xl font-semibold">Değerlendirme takibi</h2>
        {progress.rows.length === 0 ? <p>Jüri üyesi yok. <Link href={`/etkinlikler/${eventId}/ekip`} className="link">Ekip sayfasından ekle</Link></p>
          : progress.games.length === 0 ? <p className="text-muted">Teslimi kapanan oyun yok.</p> : <>
          <p className="mb-4 text-muted">{progress.missing ? `${progress.missing} değerlendirme eksik.` : "Bütün değerlendirmeler gönderildi."}</p>
          <ul className="rows">
            {progress.rows.map((r) => {
              const missing = r.evaluations.filter((e) => e.evaluation?.status !== "submitted");
              return <li key={r.id}><strong>{r.fullName}</strong>: {r.evaluations.length - missing.length} / {r.evaluations.length}{missing.length > 0 && <p className="text-muted">Eksik: {missing.map((e) => `${e.game.name}${e.evaluation ? " (taslak)" : ""}`).join(", ")}</p>}</li>;
            })}
          </ul>
        </>}
        <div className="mt-6 grid items-start gap-6 lg:grid-cols-2">
          <ActionForm action={setJuryDueAction} className="panel grid gap-4">{hidden}<Field label="Jüri için son gün" name="juryDueAt" type="datetime-local" defaultValue={toInputValue(settings?.juryDueAt)} hint="Bir gün kala eksiği olanlara hatırlatma gider." /><SubmitButton variant="quiet">Son günü kaydet</SubmitButton></ActionForm>
          {submitted.length > 0 && !isCalculated && (
            <ActionForm action={reopenEvaluationAction} clearOnSuccess className="panel grid gap-4">
              <SelectField label="Yeniden açılacak değerlendirme" name="evaluationId" required options={submitted} /><Field label="Gerekçe" name="reason" required minLength={3} maxLength={500} hint="Jüri üyesine gider. Puanı yalnızca kendisi değiştirir." /><SubmitButton variant="quiet">Yeniden aç</SubmitButton>
            </ActionForm>
          )}
        </div>
      </section>
      <section aria-labelledby="oylama" className="border-t border-rule pt-8">
        <h2 id="oylama" className="mb-2 text-xl font-semibold">Halk oylaması</h2>
        <p className="mb-5 max-w-prose text-muted">Oylar yayınlanan oyunlara verilir ve jüri puanından ayrı gösterilir. Tarihleri boş bırakırsan oylama kapalı olur.</p>
        <ActionForm action={setVoteWindowAction} className="grid max-w-2xl gap-5">{hidden}
          <div className="grid gap-5 sm:grid-cols-2"><Field label="Başlangıç" name="startsAt" type="datetime-local" defaultValue={toInputValue(settings?.publicVoteStartsAt)} /><Field label="Bitiş" name="endsAt" type="datetime-local" defaultValue={toInputValue(settings?.publicVoteEndsAt)} /></div>
          <SubmitButton variant="quiet">Oylama tarihlerini kaydet</SubmitButton>
        </ActionForm>
        {results && results.votes.length > 0 && <ol className="mt-5 grid max-w-md gap-1">{results.votes.map((v) => <li key={v.gameId} className="flex justify-between gap-4"><span>{v.name}</span><span className="tabular-nums">{v.count} oy</span></li>)}</ol>}
      </section>
      <section aria-labelledby="sonuc" className="border-t border-rule pt-8">
        <h2 id="sonuc" className="mb-2 text-xl font-semibold">Sonuçlar</h2>
        <p className="mb-5 max-w-prose text-muted">Puanlar 100 üzerinden hesaplanır. Eşitlikte: {TIE_BREAKER_LABELS[settings?.juryTieBreaker ?? "criterion"].toLocaleLowerCase("tr")}.</p>
        {results?.announced ? <p className="notice notice-success mb-5">Sonuçlar {formatDateTime(results.announcedAt!)} tarihinde açıklandı ve kilitlendi.</p>
          : results?.announcedAt && <p className="notice mb-5">{formatDateTime(results.announcedAt)} tarihinde kendiliğinden açıklanacak.</p>}
        {isCalculated && <ol className="rows mb-6 max-w-2xl">{results!.ranking.map((r) => <li key={r.gameId} className="flex justify-between gap-4"><span><strong>{r.rank}.</strong> {r.name}, {r.team}</span><span className="tabular-nums">{formatScore(r.finalScore)}</span></li>)}</ol>}
        {!results?.announced && (
          <div className="flex flex-wrap items-start gap-6">
            <ActionForm action={calculateResultsAction} className="grid gap-3">{hidden}{progress.missing > 0 && <CheckboxField label="Eksik değerlendirmelere rağmen hesapla" name="allowMissing" />}<SubmitButton variant={isCalculated ? "quiet" : "primary"} pendingText="Hesaplanıyor…">{isCalculated ? "Yeniden hesapla" : "Sonuçları hesapla"}</SubmitButton></ActionForm>
            {isCalculated && <ActionForm action={clearResultsAction}>{hidden}<ConfirmButton question="Sonuçlar silinip puanlama yeniden açılacak.">Sonuçları geri al</ConfirmButton></ActionForm>}
          </div>
        )}
      </section>
      <section aria-labelledby="oduller" className="border-t border-rule pt-8">
        <h2 id="oduller" className="mb-2 text-xl font-semibold">Ödüller</h2>
        <p className="mb-5 max-w-prose text-muted">Birincilik dışındaki ödülleri de ekleyebilirsin: en iyi görsel tasarım, en yenilikçi oyun gibi.</p>
        <ActionForm action={saveAwardsAction}>{hidden}
          <RowsEditor name="awards" itemLabel="ödül" addLabel="Ödül ekle" isOrdered={false} rows={(results?.awards ?? []).map((a, i) => ({ id: String(i), category: a.category, gameId: a.gameId, rank: a.rank }))} empty={{ category: "", gameId: "", rank: 1 }}
            columns={[{ key: "category", label: "Ödül", kind: "text", width: "sm:w-64" }, { key: "gameId", label: "Oyun", kind: "select", width: "sm:w-64", options: [{ value: "", label: "Seç" }, ...progress.games.map((g) => ({ value: g.id, label: g.name }))] }, { key: "rank", label: "Sıra", kind: "number" }]} />
          {!results?.announced && <SubmitButton variant="quiet">Ödülleri kaydet</SubmitButton>}
        </ActionForm>
      </section>
      {isCalculated && !results?.announced && (
        <section className="panel max-w-2xl" aria-labelledby="acikla">
          <h2 id="acikla" className="mb-1 text-xl font-semibold">Sonuçları açıkla</h2>
          <p className="mb-4 text-muted">Açıklandıktan sonra sıralama ve ödüller değiştirilemez.</p>
          <ActionForm action={scheduleResultsAction}>{hidden}<Field label="Açıklama zamanı" name="at" type="datetime-local" defaultValue={toInputValue(results?.announcedAt)} hint="Boş bırakırsan hemen açıklanır." /><ConfirmButton question="Sonuçlar açıklanınca kilitlenir.">Açıklamayı onayla</ConfirmButton></ActionForm>
        </section>
      )}
    </div>
  );
}
