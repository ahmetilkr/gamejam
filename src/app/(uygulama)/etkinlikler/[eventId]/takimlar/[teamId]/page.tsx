import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { Countdown } from "@/components/countdown";
import { FileField } from "@/components/file-field";
import { ActionForm, CheckboxField, Field, SelectField, SubmitButton, TextAreaField } from "@/components/form";
import { StoredImage } from "@/components/stored-image";
import { SupportThread } from "@/components/support-thread";
import { getDb } from "@/db/client";
import { CATEGORY_LABELS, formatDateTime, GAME_STATUS_LABELS, INPUT_KIND_LABELS, TASK_STATUS_LABELS } from "@/lib/labels";
import { can } from "@/modules/auth/authorization";
import { getTeamGame } from "@/modules/games/games";
import { getTeamDeadline } from "@/modules/jam/deadline";
import { getJamTopic } from "@/modules/jam/jam";
import { listSupportRequests } from "@/modules/jam/support";
import { listTeamFeedback } from "@/modules/jury/results";
import { listTeamInputs } from "@/modules/teams/creative-inputs";
import { listTeamAllocations } from "@/modules/resources/inventory";
import { getWorkspace } from "@/modules/teams/workspace";
import { orNotFound, requireEventActor } from "@/server/event-page";
import { addDevlogAction, deleteTaskAction, openSupportAction, saveTaskAction, updateTeamAction } from "../../competition-actions";

export const metadata: Metadata = { title: "Takım" };
const statusOptions = Object.entries(TASK_STATUS_LABELS).map(([value, label]) => ({ value, label }));

export default async function TeamPage({ params }: PageProps<"/etkinlikler/[eventId]/takimlar/[teamId]">) {
  const { actor, eventId } = await requireEventActor(params, (a, id) => can(a, "event.view", { eventId: id }));
  const { teamId } = await params;
  if (!z.uuid().safeParse(teamId).success) notFound();
  const db = getDb();
  const { team, members, tasks, logs, isMember, manages } = await orNotFound(getWorkspace(db, actor, eventId, teamId));
  const [inputs, topic, deadline, support, game, resources] = await Promise.all([
    listTeamInputs(db, actor, teamId), getJamTopic(db, actor, eventId), getTeamDeadline(db, eventId, teamId), listSupportRequests(db, actor, eventId, teamId), getTeamGame(db, actor, teamId), listTeamAllocations(db, eventId, teamId),
  ]);
  const feedback = game ? await listTeamFeedback(db, eventId, game.game.id) : [];
  const now = new Date();
  const hidden = <input type="hidden" name="teamId" value={teamId} />;
  const assignees = members.map((m) => ({ value: m.participantId, label: m.fullName }));
  return (
    <>
      <header className="mb-8 flex flex-wrap items-center gap-5">
        {team.logoFileId && <StoredImage fileId={team.logoFileId} alt={`${team.name} logosu`} sizes="96px" className="size-20 object-contain" />}
        <div>
          <h2 className="text-2xl font-bold">{team.name}</h2>
          <p className="text-muted">{members.map((m) => `${m.fullName} (${CATEGORY_LABELS[m.category].toLocaleLowerCase("tr")})`).join(", ")}</p>
        </div>
      </header>
      <div className="grid gap-10 lg:grid-cols-[3fr_2fr]">
        <div className="grid content-start gap-10">
          <section className="panel grid gap-4" aria-labelledby="oyun">
            <h3 id="oyun" className="text-xl font-semibold">Oyun teslimi</h3>
            {topic && <p>{topic.isRevealed ? <>Yarışma teması: <strong>{topic.topic}</strong></> : `Tema ${formatDateTime(topic.revealAt)} tarihinde açıklanacak.`}</p>}
            {!deadline ? <p className="text-muted">Yarışma tarihleri henüz belli değil.</p>
              : deadline.hasEnded ? <p>Teslim {formatDateTime(deadline.deadline)} tarihinde kapandı.</p>
              : <Countdown serverNow={now.toISOString()} target={(deadline.hasStarted ? deadline.deadline : deadline.startsAt).toISOString()} label={deadline.hasStarted ? `Teslime kalan${deadline.isExtended ? " (uzatıldı)" : ""}` : "Yarışmanın başlamasına kalan"} />}
            {game ? <p>{game.game.name}: {GAME_STATUS_LABELS[game.game.status]}{game.final && `, ${game.final.version.versionNo}. sürüm`}. <Link href={`/oyun/${game.game.slug}`} className="link">Oyun sayfası</Link></p> : <p className="text-muted">Henüz oyun bilgisi girilmedi.</p>}
            <Link href={`/etkinlikler/${eventId}/takimlar/${teamId}/oyun`} className="button button-primary justify-self-start">{isMember && deadline?.isOpen ? "Oyunu düzenle ve teslim et" : "Teslimi gör"}</Link>
          </section>
          {resources.length > 0 && (
            <section aria-labelledby="kaynaklar"><h3 id="kaynaklar" className="mb-3 text-xl font-semibold">Size ayrılanlar</h3><ul className="rows">{resources.map((r) => <li key={r.id}>{r.workspace ?? `${r.quantity} × ${r.equipment}`}<span className="text-muted">, {formatDateTime(r.startsAt)} – {formatDateTime(r.endsAt)}</span></li>)}</ul></section>
          )}
          {feedback.length > 0 && (
            <section aria-labelledby="juri-notu"><h3 id="juri-notu" className="mb-3 text-xl font-semibold">Jüri geri bildirimi</h3><ul className="rows">{feedback.map((f, i) => <li key={i} className="whitespace-pre-line">{f}</li>)}</ul></section>
          )}
          <section aria-labelledby="gorevler">
            <h3 id="gorevler" className="mb-3 text-xl font-semibold">Görevler</h3>
            {tasks.length === 0 && <p className="text-muted">Henüz görev yok.</p>}
            <ul className="rows">
              {tasks.map((t) => (
                <li key={t.id} className="flex flex-wrap items-end justify-between gap-3">
                  <div><p className={t.status === "done" ? "text-muted line-through" : "font-medium"}>{t.title}</p><p className="text-muted">{TASK_STATUS_LABELS[t.status]}{t.assignee && `, ${t.assignee}`}</p></div>
                  {isMember && (
                    <details>
                      <summary className="min-h-11 cursor-pointer py-2" aria-label={`${t.title} görevini düzenle`}>Düzenle</summary>
                      <ActionForm action={saveTaskAction} className="grid gap-3">
                        {hidden}<input type="hidden" name="taskId" value={t.id} />
                        <Field label="Görev" name="title" defaultValue={t.title} required maxLength={200} />
                        <SelectField label="Durum" name="status" placeholder={null} defaultValue={t.status} options={statusOptions} />
                        <SelectField label="Sorumlu" name="assigneeId" placeholder="Kimse" defaultValue={t.assigneeId ?? ""} options={assignees} />
                        <SubmitButton>Kaydet</SubmitButton>
                      </ActionForm>
                      <ActionForm action={deleteTaskAction} className="mt-2"><input type="hidden" name="taskId" value={t.id} /><SubmitButton variant="quiet" label={`${t.title} görevini sil`}>Sil</SubmitButton></ActionForm>
                    </details>
                  )}
                </li>
              ))}
            </ul>
            {isMember && (
              <ActionForm action={saveTaskAction} clearOnSuccess className="mt-4 grid gap-4 sm:grid-cols-[2fr_1fr_auto] sm:items-end">
                {hidden}<input type="hidden" name="taskId" value="" /><input type="hidden" name="status" value="todo" />
                <Field label="Yeni görev" name="title" required maxLength={200} />
                <SelectField label="Sorumlu" name="assigneeId" placeholder="Kimse" options={assignees} />
                <SubmitButton variant="quiet">Görev ekle</SubmitButton>
              </ActionForm>
            )}
          </section>
          <section aria-labelledby="gunluk">
            <h3 id="gunluk" className="mb-3 text-xl font-semibold">Geliştirme günlüğü</h3>
            {isMember && <ActionForm action={addDevlogAction} clearOnSuccess className="mb-4 grid gap-3">{hidden}<TextAreaField label="Bugün ne yaptınız?" name="body" rows={3} required maxLength={5000} /><SubmitButton variant="quiet">Günlüğe ekle</SubmitButton></ActionForm>}
            {logs.length === 0 && <p className="text-muted">Günlük boş.</p>}
            <ul className="rows">{logs.map((l) => <li key={l.id}><p className="whitespace-pre-line">{l.body}</p><p className="text-sm text-muted">{l.author}, {formatDateTime(l.createdAt)}</p></li>)}</ul>
          </section>
        </div>
        <div className="grid content-start gap-8">
          {inputs.length > 0 && (
            <section className="panel" aria-labelledby="girdiler">
              <h3 id="girdiler" className="mb-3 text-xl font-semibold">Takımın girdileri</h3>
              <ul className="grid gap-2">
                {inputs.map((i) => (
                  <li key={i.id} className="flex items-center gap-3">
                    {i.kind === "color" && <span aria-hidden className="size-8 shrink-0 rounded border border-rule" style={{ background: i.value }} />}
                    <span>{i.value} <span className="text-sm text-muted">{INPUT_KIND_LABELS[i.kind]}, {i.fullName}</span></span>
                  </li>
                ))}
              </ul>
            </section>
          )}
          <section className="panel" aria-labelledby="profil">
            <h3 id="profil" className="mb-3 text-xl font-semibold">Takım profili</h3>
            {team.profile && <p className="mb-3 whitespace-pre-line">{team.profile}</p>}
            {team.repositoryUrl && <p className="mb-3"><a href={team.repositoryUrl} className="link break-all" rel="noopener noreferrer nofollow" target="_blank">{team.repositoryUrl}</a></p>}
            {(isMember || manages) && (
              <details>
                <summary className="min-h-11 cursor-pointer py-2">Takım bilgilerini düzenle</summary>
                <ActionForm action={updateTeamAction} className="mt-2 grid gap-4">
                  {hidden}
                  <Field label="Takım adı" name="name" defaultValue={team.name} required minLength={2} maxLength={60} />
                  <TextAreaField label="Tanıtım" name="profile" defaultValue={team.profile ?? ""} rows={3} maxLength={3000} />
                  <Field label="Depo adresi (GitHub, GitLab)" name="repositoryUrl" type="url" defaultValue={team.repositoryUrl ?? ""} />
                  <FileField key={team.logoFileId} label="Logo" name="logoToken" purpose="team_logo" eventId={eventId} accept="image/png,image/jpeg,image/webp" />
                  {team.logoFileId && <CheckboxField label="Logoyu kaldır" name="removeLogo" />}
                  <SubmitButton pendingText="Kaydediliyor…">Takımı kaydet</SubmitButton>
                </ActionForm>
              </details>
            )}
          </section>
          <section aria-labelledby="destek">
            <h3 id="destek" className="mb-3 text-xl font-semibold">Destek</h3>
            {isMember && (
              <details className="mb-4">
                <summary className="min-h-11 cursor-pointer py-2">Eğitmenden destek iste</summary>
                <ActionForm action={openSupportAction} clearOnSuccess className="panel mt-2 grid gap-4">{hidden}<Field label="Konu" name="subject" required minLength={3} maxLength={150} /><TextAreaField label="Açıklama" name="body" required minLength={3} rows={3} maxLength={4000} /><SubmitButton>Talep aç</SubmitButton></ActionForm>
              </details>
            )}
            {support.length === 0 ? <p className="text-muted">Destek talebi yok.</p> : <ul className="grid gap-4">{support.map((r) => <SupportThread key={r.id} request={r} canReply />)}</ul>}
          </section>
        </div>
      </div>
    </>
  );
}
