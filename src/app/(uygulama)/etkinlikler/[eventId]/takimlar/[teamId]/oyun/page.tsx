import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { FileField } from "@/components/file-field";
import { ActionForm, CheckboxField, ConfirmButton, Field, SubmitButton, TextAreaField } from "@/components/form";
import { StoredImage } from "@/components/stored-image";
import { getDb } from "@/db/client";
import { formatBytes, formatDateTime } from "@/lib/labels";
import { can } from "@/modules/auth/authorization";
import { getTeamGame, MAX_SCREENSHOTS } from "@/modules/games/games";
import { getTeamDeadline } from "@/modules/jam/deadline";
import { getWorkspace } from "@/modules/teams/workspace";
import { orNotFound, requireEventActor } from "@/server/event-page";
import { addScreenshotAction, chooseVersionAction, removeScreenshotAction, saveGameAction, submitVersionAction } from "../../../competition-actions";

export const metadata: Metadata = { title: "Oyun teslimi" };

export default async function SubmissionPage({ params }: PageProps<"/etkinlikler/[eventId]/takimlar/[teamId]/oyun">) {
  const { actor, eventId } = await requireEventActor(params, (a, id) => can(a, "event.view", { eventId: id }));
  const { teamId } = await params;
  if (!z.uuid().safeParse(teamId).success) notFound();
  const db = getDb();
  const { team, members, isMember } = await orNotFound(getWorkspace(db, actor, eventId, teamId));
  const [entry, deadline] = await Promise.all([getTeamGame(db, actor, teamId), getTeamDeadline(db, eventId, teamId)]);
  const game = entry?.game;
  const editable = isMember && Boolean(deadline?.isOpen) && game?.status !== "published";
  const hidden = <input type="hidden" name="teamId" value={teamId} />;
  return (
    <>
      <p className="mb-4"><Link href={`/etkinlikler/${eventId}/takimlar/${teamId}`} className="link">{team.name} çalışma alanı</Link></p>
      <h2 className="text-2xl font-bold">{game?.name ?? "Oyun teslimi"}</h2>
      <p className="mb-8 text-muted">
        {!deadline ? "Yarışma tarihleri henüz belli değil." : !deadline.hasStarted ? `Teslim ${formatDateTime(deadline.startsAt)} tarihinde açılacak.`
          : deadline.hasEnded ? `Teslim ${formatDateTime(deadline.deadline)} tarihinde kapandı.` : `Son teslim ${formatDateTime(deadline.deadline)}. Bu zamana kadar her şeyi değiştirebilirsin.`}
      </p>
      <div className="grid gap-10 lg:grid-cols-2">
        <section aria-labelledby="bilgiler">
          <h3 id="bilgiler" className="mb-4 text-xl font-semibold">1. Oyun bilgileri</h3>
          {editable ? (
            <ActionForm action={saveGameAction}>
              {hidden}
              <Field label="Oyunun adı" name="name" required minLength={2} maxLength={100} defaultValue={game?.name} />
              <TextAreaField label="Açıklama" name="description" required minLength={10} maxLength={5000} rows={4} defaultValue={game?.description ?? ""} />
              <TextAreaField label="Nasıl oynanır" name="howToPlay" required minLength={3} maxLength={3000} rows={3} defaultValue={game?.howToPlay ?? ""} />
              <div className="grid gap-5 sm:grid-cols-2">
                <Field label="Tür" name="genre" required maxLength={60} placeholder="Platform, bulmaca…" defaultValue={game?.genre ?? ""} />
                <Field label="Oyun motoru" name="engine" required maxLength={60} placeholder="Unity, Godot…" defaultValue={game?.engine ?? ""} />
              </div>
              <Field label="Kullanılan teknolojiler" name="technologies" maxLength={500} hint="Virgülle ayır." defaultValue={game?.technologies.join(", ")} />
              <Field label="Video bağlantısı" name="videoUrl" type="url" defaultValue={game?.videoUrl ?? ""} />
              <Field label="Kaynak kodu bağlantısı" name="repositoryUrl" type="url" defaultValue={game?.repositoryUrl ?? team.repositoryUrl ?? ""} />
              <fieldset className="grid gap-4">
                <legend className="mb-2 font-medium">Kim ne yaptı?</legend>
                {members.map((m) => <Field key={m.participantId} label={m.fullName} name={`katki_${m.participantId}`} maxLength={200} placeholder="Oynanış kodu, karakter çizimi…" defaultValue={entry?.credits.find((c) => c.participantId === m.participantId)?.contribution} />)}
              </fieldset>
              {game?.coverFileId && <StoredImage fileId={game.coverFileId} alt="Şu anki kapak" sizes="240px" className="w-60 rounded-md" />}
              <FileField key={game?.coverFileId} label={game?.coverFileId ? "Kapağı değiştir" : "Kapak görseli"} name="coverToken" purpose="game_image" eventId={eventId} accept="image/png,image/jpeg,image/webp" />
              <SubmitButton pendingText="Kaydediliyor…">Bilgileri kaydet</SubmitButton>
            </ActionForm>
          ) : game ? <p><Link href={`/oyun/${game.slug}`} className="link">Bilgiler oyun sayfasında</Link></p> : <p className="panel">Bilgi girilmedi.</p>}
        </section>
        <div className="grid content-start gap-10">
          <section aria-labelledby="gorseller">
            <h3 id="gorseller" className="mb-4 text-xl font-semibold">2. Ekran görüntüleri</h3>
            {!game ? <p className="text-muted">Önce oyun bilgilerini kaydet.</p> : <>
              <ul className="grid grid-cols-2 gap-4">
                {entry.media.map((m) => (
                  <li key={m.id} className="grid content-start gap-2">
                    <StoredImage fileId={m.fileId} alt={m.caption ?? "Ekran görüntüsü"} sizes="240px" className="w-full rounded-md" />
                    {editable && <ActionForm action={removeScreenshotAction}>{hidden}<input type="hidden" name="mediaId" value={m.id} /><SubmitButton variant="quiet" label={`${m.caption ?? "Görseli"} sil`}>Sil</SubmitButton></ActionForm>}
                  </li>
                ))}
              </ul>
              {entry.media.length === 0 && <p className="text-muted">Henüz görsel yok.</p>}
              {editable && entry.media.length < MAX_SCREENSHOTS && (
                <ActionForm action={addScreenshotAction} clearOnSuccess className="mt-4 grid gap-4">{hidden}
                  <FileField label="Görsel" name="token" purpose="game_image" eventId={eventId} accept="image/png,image/jpeg,image/webp" required />
                  <Field label="Görsel açıklaması" name="caption" maxLength={150} /><SubmitButton variant="quiet">Görseli ekle</SubmitButton>
                </ActionForm>
              )}
            </>}
          </section>
          <section aria-labelledby="surumler">
            <h3 id="surumler" className="mb-4 text-xl font-semibold">3. Sürümler</h3>
            {game && editable && (
              <ActionForm key={entry.versions.length} action={submitVersionAction} className="panel mb-5 grid gap-4">
                {hidden}
                <FileField label="Oyun dosyası (ZIP)" name="fileToken" purpose="game_build" eventId={eventId} accept=".zip" hint="En fazla 500 MB. Bağlantı vereceksen boş bırak." />
                <Field label="veya indirme bağlantısı" name="url" type="url" />
                <CheckboxField label="Tarayıcıda oynanır (HTML5)" name="isHtml5" hint="ZIP'in kökünde index.html olmalı." />
                <TextAreaField label="Bu sürümde ne değişti" name="note" rows={2} maxLength={1000} />
                <SubmitButton pendingText="Teslim ediliyor…">Sürümü teslim et</SubmitButton>
              </ActionForm>
            )}
            {!entry?.versions.length ? <p className="text-muted">Henüz sürüm teslim edilmedi.</p> : (
              <ul className="rows">
                {entry.versions.map(({ version: v, fileName, sizeBytes, submitter }) => (
                  <li key={v.id} className="grid gap-1">
                    <p><strong>{v.versionNo}. sürüm</strong>{v.isFinal && ", jüriye giden sürüm"}{v.isHtml5 && ", tarayıcıda oynanır"}</p>
                    <p className="text-muted">{formatDateTime(v.submittedAt)}, {submitter}</p>
                    {v.note && <p className="whitespace-pre-line">{v.note}</p>}
                    <p>{v.fileId ? <a href={`/api/dosyalar/${v.fileId}`} className="link">{fileName} indir ({formatBytes(sizeBytes ?? 0)})</a> : <a href={v.url!} className="link break-all" rel="noopener noreferrer nofollow" target="_blank">{v.url}</a>}</p>
                    {editable && !v.isFinal && <ActionForm action={chooseVersionAction}>{hidden}<input type="hidden" name="versionId" value={v.id} /><ConfirmButton question={`Jüri ${v.versionNo}. sürümü görecek.`} label={`Jüriye bunu gönder: ${v.versionNo}. sürüm`}>Jüriye bunu gönder</ConfirmButton></ActionForm>}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </>
  );
}
