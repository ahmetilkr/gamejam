import type { Metadata } from "next";
import Link from "next/link";
import { Countdown } from "@/components/countdown";
import { ActionForm, ConfirmButton, Field, SelectField, SubmitButton, TextAreaField } from "@/components/form";
import { getDb } from "@/db/client";
import { toInputValue } from "@/lib/istanbul-time";
import { formatDateTime, GAME_STATUS_LABELS } from "@/lib/labels";
import { can, type Actor } from "@/modules/auth/authorization";
import { getEventSchedule } from "@/modules/events/public-page";
import { getJamProgress, getJamTopic } from "@/modules/jam/jam";
import { findOwnTeam } from "@/modules/teams/team-access";
import { getTeamDeadline } from "@/modules/jam/deadline";
import { requireEventActor } from "@/server/event-page";
import { extendDeadlineAction, publishGameAction, saveTopicAction } from "../competition-actions";

export const metadata: Metadata = { title: "Game Jam" };

export default async function JamPage({ params }: PageProps<"/etkinlikler/[eventId]/yarisma">) {
  const { actor, eventId } = await requireEventActor(params, (a, id) => can(a, "event.view", { eventId: id }));
  const db = getDb();
  const manages = can(actor, "competition.manage", { eventId });
  const [topic, schedule, own] = await Promise.all([getJamTopic(db, actor, eventId), getEventSchedule(db, eventId), findOwnTeam(db, actor, eventId)]);
  const deadline = own ? await getTeamDeadline(db, eventId, own.id) : null;
  const jam = schedule.phases.find((p) => p.type === "jam");
  const end = deadline?.deadline ?? jam?.endsAt;
  const now = new Date();
  return (
    <div className="grid gap-12">
      <section className="grid gap-6" aria-labelledby="tema">
        {!jam || !end ? <p className="panel">Yarışma tarihleri henüz belli değil.</p>
          : now < jam.startsAt ? <Countdown serverNow={now.toISOString()} target={jam.startsAt.toISOString()} label="Yarışmanın başlamasına kalan" />
          : now < end ? <Countdown serverNow={now.toISOString()} target={end.toISOString()} label="Teslime kalan" />
          : <p className="text-lg">Teslim {formatDateTime(end)} tarihinde kapandı.</p>}
        <div>
          <h2 id="tema" className="text-xl font-semibold">Yarışma teması</h2>
          {!topic ? <p className="text-muted">Tema henüz belirlenmedi.</p> : topic.topic
            ? <><p className="text-3xl font-bold text-balance">{topic.topic}</p>{!topic.isRevealed && <p className="text-muted">Yalnızca organizatörler görüyor. {formatDateTime(topic.revealAt)} tarihinde açıklanacak.</p>}</>
            : <p>{formatDateTime(topic.revealAt)} tarihinde açıklanacak.</p>}
        </div>
        {own && <Link href={`/etkinlikler/${eventId}/takimlar/${own.id}`} className="button button-primary justify-self-start">Takımımın çalışma alanı</Link>}
        {schedule.rules && (
          <div><h2 className="mb-2 text-xl font-semibold">Kurallar</h2><ul className="grid max-w-prose list-disc gap-1 pl-5">{schedule.rules.split("\n").filter((r) => r.trim()).map((r, i) => <li key={i}>{r}</li>)}</ul></div>
        )}
      </section>
      {manages && <Management actor={actor} eventId={eventId} topic={topic} />}
    </div>
  );
}

async function Management({ actor, eventId, topic }: { actor: Actor; eventId: string; topic: Awaited<ReturnType<typeof getJamTopic>> }) {
  const { teams, extensions } = await getJamProgress(getDb(), actor, eventId);
  const hidden = <input type="hidden" name="eventId" value={eventId} />;
  return <>
    <section aria-labelledby="ilerleme">
      <h2 id="ilerleme" className="mb-3 text-xl font-semibold">Takımların durumu</h2>
      {teams.length === 0 ? <p className="text-muted">Takımlar henüz kurulmadı.</p> : (
        <ul className="rows">
          {teams.map((t) => (
            <li key={t.id} className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <Link href={`/etkinlikler/${eventId}/takimlar/${t.id}`} className="link text-lg font-semibold">{t.name}</Link>
                <p>{t.gameName ? <>{t.gameName}: {GAME_STATUS_LABELS[t.gameStatus!]}, {t.versionCount} sürüm{t.lastVersion && `, son teslim ${formatDateTime(new Date(t.lastVersion))}`}</> : "Oyun bilgisi girilmedi"}</p>
                <p className="text-muted">
                  Görev {t.tasksDone}/{t.tasksTotal}, günlük {t.logCount}{t.lastLog && ` (son ${formatDateTime(new Date(t.lastLog))})`}{t.openSupport > 0 && `, ${t.openSupport} açık destek talebi`}{t.deadline?.isExtended && `, süresi ${formatDateTime(t.deadline.deadline)} tarihine uzatıldı`}
                </p>
              </div>
              {t.gameId && t.gameStatus !== "draft" && (
                <ActionForm action={publishGameAction} className="grid gap-2">
                  <input type="hidden" name="gameId" value={t.gameId} /><input type="hidden" name="publish" value={t.gameStatus === "published" ? "no" : "yes"} />
                  {t.gameStatus === "published" ? <ConfirmButton question="Oyun sayfası kapanacak." label={`${t.gameName} yayından kaldır`}>Yayından kaldır</ConfirmButton>
                    : t.deadline?.hasEnded ? <SubmitButton label={`${t.gameName} yayınla`}>Yayınla</SubmitButton> : <span className="text-muted">Yayın için teslimin bitmesi gerekir</span>}
                </ActionForm>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
    <div className="grid items-start gap-6 lg:grid-cols-2">
      {!topic?.isRevealed && (
        <section className="panel" aria-labelledby="tema-yaz">
          <h2 id="tema-yaz" className="mb-1 text-xl font-semibold">Temayı hazırla</h2>
          <p className="mb-4 text-muted">Seçtiğin zamana kadar kimse göremez, sonra herkese bildirilir.</p>
          <ActionForm action={saveTopicAction}>{hidden}<TextAreaField label="Tema" name="topic" required rows={2} maxLength={500} defaultValue={topic?.topic ?? ""} /><Field label="Açıklanma zamanı" name="revealAt" type="datetime-local" required defaultValue={toInputValue(topic?.revealAt)} /><SubmitButton>Temayı kaydet</SubmitButton></ActionForm>
        </section>
      )}
      <section className="panel" aria-labelledby="uzat">
        <h2 id="uzat" className="mb-1 text-xl font-semibold">Teslim süresini uzat</h2>
        <p className="mb-4 text-muted">Süre kısaltılamaz, yalnızca uzatılır.</p>
        <ActionForm action={extendDeadlineAction} clearOnSuccess>{hidden}
          <SelectField label="Kime" name="teamId" placeholder="Bütün takımlar" options={teams.map((t) => ({ value: t.id, label: t.name }))} />
          <Field label="Yeni son teslim" name="newDeadline" type="datetime-local" required /><Field label="Gerekçe" name="reason" required minLength={3} maxLength={500} /><SubmitButton>Süreyi uzat</SubmitButton>
        </ActionForm>
        {extensions.length > 0 && <ul className="mt-4 rows">{extensions.map((e) => <li key={e.id}>{e.team ?? "Bütün takımlar"}: {formatDateTime(e.newDeadline)}<p className="text-muted">{e.reason} ({e.grantedBy})</p></li>)}</ul>}
      </section>
    </div>
  </>;
}
