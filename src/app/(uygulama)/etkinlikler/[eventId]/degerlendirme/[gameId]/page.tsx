import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm, TextAreaField } from "@/components/form";
import { ScoreField } from "@/components/score-field";
import { getDb } from "@/db/client";
import { formatDateTime, formatScore } from "@/lib/labels";
import { can } from "@/modules/auth/authorization";
import { listOwnEvaluations } from "@/modules/jury/evaluations";
import { orNotFound, requireEventActor } from "@/server/event-page";
import { saveEvaluationAction } from "../../competition-actions";
import { EvaluationButtons } from "./evaluation-buttons";

export const metadata: Metadata = { title: "Oyunu değerlendir" };

export default async function EvaluationPage({ params }: PageProps<"/etkinlikler/[eventId]/degerlendirme/[gameId]">) {
  const { actor, eventId } = await requireEventActor(params, (a, id) => can(a, "jury.evaluate", { eventId: id }));
  const { gameId } = await params;
  const { criteria, games } = await orNotFound(listOwnEvaluations(getDb(), actor, eventId));
  const game = games.find((g) => g.id === gameId);
  if (!game) notFound();
  const isSubmitted = game.evaluation?.status === "submitted";
  return (
    <div className="max-w-xl">
      <p className="mb-4"><Link href={`/etkinlikler/${eventId}/degerlendirme`} className="link">Bütün oyunlar</Link></p>
      <h2 className="text-2xl font-bold">{game.name}</h2>
      <p className="mb-6 text-muted">{game.team}. <Link href={`/oyun/${game.slug}`} className="link" target="_blank">Oyun sayfasını yeni sekmede aç</Link></p>
      {criteria.length === 0 ? <p className="panel">Jüri kriterleri henüz belirlenmedi.</p> : isSubmitted ? (
        <div className="panel grid gap-3">
          <p>{formatDateTime(game.evaluation!.submittedAt!)} tarihinde gönderdin. Yanlışlık varsa organizatörden yeniden açmasını iste.</p>
          <dl>{criteria.map((c) => <div key={c.id} className="flex justify-between gap-4"><dt>{c.name}</dt><dd className="font-semibold tabular-nums">{formatScore(game.scores[c.id])}</dd></div>)}</dl>
          {game.evaluation!.feedback && <p className="whitespace-pre-line">{game.evaluation!.feedback}</p>}
        </div>
      ) : (
        <ActionForm action={saveEvaluationAction}>
          <input type="hidden" name="gameId" value={gameId} />
          {criteria.map((c) => (
            <ScoreField key={c.id} title={c.name} label={c.name} hint={`${formatScore(c.minScore)}-${formatScore(c.maxScore)} arası, ağırlık %${formatScore(c.weight)}`} name={`puan_${c.id}`} min={Number(c.minScore)} max={Number(c.maxScore)}
              defaultValue={game.scores[c.id] === undefined ? undefined : Number(game.scores[c.id])} />
          ))}
          <TextAreaField label="Takıma geri bildirim" name="feedback" rows={5} maxLength={5000} defaultValue={game.evaluation?.feedback ?? ""} hint="Sonuçlar açıklanınca takım adını görmeden okur." />
          <EvaluationButtons />
        </ActionForm>
      )}
    </div>
  );
}
