import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { FileField } from "@/components/file-field";
import { ActionForm, ConfirmButton, Field, SelectField, SubmitButton, TextAreaField } from "@/components/form";
import { getDb } from "@/db/client";
import { formatBytes, formatDateTime, formatMinutes, MATERIAL_TYPE_LABELS, ROLE_LABELS } from "@/lib/labels";
import { can } from "@/modules/auth/authorization";
import { getTrainingContent } from "@/modules/trainings/content";
import { getTraining, listAssignableStaff } from "@/modules/trainings/program";
import { orNotFound, requireEventActor } from "@/server/event-page";
import { addMaterialAction, answerQuestionAction, askQuestionAction, cancelSessionAction, deleteTrainingAction, removeMaterialAction, saveFeedbackAction } from "../../camp-actions";
import { TrainingForm } from "../training-form";
import { SessionForm } from "./session-form";

export const metadata: Metadata = { title: "Eğitim" };

export default async function TrainingPage({ params }: PageProps<"/etkinlikler/[eventId]/egitimler/[trainingId]">) {
  const { actor, eventId } = await requireEventActor(params, (a, id) => can(a, "event.view", { eventId: id }));
  const { trainingId } = await params;
  if (!z.uuid().safeParse(trainingId).success) notFound();
  const { training, sessions, staff } = await orNotFound(getTraining(getDb(), actor, eventId, trainingId));
  const content = await getTrainingContent(getDb(), actor, trainingId);
  const manages = can(actor, "training.manage", { eventId });
  const people = manages ? await listAssignableStaff(getDb(), actor, eventId) : [];
  return (
    <div className="grid max-w-3xl gap-10">
      <header>
        <p className="mb-3"><Link className="link" href={`/etkinlikler/${eventId}/egitimler`}>Bütün eğitimler</Link></p>
        <h2 className="text-2xl font-bold">{training.title}</h2>
        {staff.length > 0 && <p className="text-muted">{staff.map((s) => `${s.fullName} (${ROLE_LABELS[s.role].toLocaleLowerCase("tr")})`).join(", ")}</p>}
        {training.description && <p className="mt-3 whitespace-pre-line">{training.description}</p>}
        {manages && (
          <details className="mt-4">
            <summary className="link min-h-11 cursor-pointer py-2">Eğitimi düzenle</summary>
            <div className="panel mt-2 grid gap-5">
              <TrainingForm eventId={eventId} people={people} training={training} staff={staff} />
              <ActionForm action={deleteTrainingAction} className="flex flex-wrap gap-2">
                <input type="hidden" name="eventId" value={eventId} /><input type="hidden" name="trainingId" value={trainingId} />
                <ConfirmButton question="Eğitim silinsin mi?">Eğitimi sil</ConfirmButton>
              </ActionForm>
            </div>
          </details>
        )}
      </header>

      <section aria-labelledby="oturumlar">
        <h3 id="oturumlar" className="mb-2 text-xl font-semibold">Oturumlar</h3>
        {sessions.length === 0 && <p className="text-muted">Henüz oturum yok.</p>}
        <ul className="rows">
          {sessions.map((s) => (
            <li key={s.id}>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p><strong>{formatDateTime(s.startsAt)}</strong>, {formatMinutes(s.plannedMinutes)}{s.location && `, ${s.location}`}{s.cancelledAt && <strong className="text-danger"> iptal edildi</strong>}</p>
                {content.isTeam && !s.cancelledAt && <Link className="button button-quiet" href={`/etkinlikler/${eventId}/oturumlar/${s.id}`}>Yoklama</Link>}
              </div>
              {manages && !s.cancelledAt && (
                <details>
                  <summary className="link min-h-11 cursor-pointer py-2">Oturumu düzenle</summary>
                  <SessionForm trainingId={trainingId} session={s} />
                  <ActionForm action={cancelSessionAction} className="mt-3 flex flex-wrap gap-2">
                    <input type="hidden" name="sessionId" value={s.id} />
                    <ConfirmButton question="Oturum iptal edilip herkese bildirilsin mi?">Oturumu iptal et</ConfirmButton>
                  </ActionForm>
                </details>
              )}
            </li>
          ))}
        </ul>
        {manages && <div className="mt-6"><h4 className="font-semibold">Yeni oturum</h4><SessionForm trainingId={trainingId} /></div>}
      </section>

      <section aria-labelledby="materyaller">
        <h3 id="materyaller" className="mb-2 text-xl font-semibold">Materyaller</h3>
        {content.materials.length === 0 && <p className="text-muted">Henüz materyal yok.</p>}
        <ul className="rows">
          {content.materials.map(({ material: m, fileName, sizeBytes }) => (
            <li key={m.id} className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="font-semibold">{m.title}</p>
                <p className="text-muted">{MATERIAL_TYPE_LABELS[m.type]}</p>
                {m.url && <a className="link break-all" href={m.url} target="_blank" rel="noopener noreferrer">{m.url}</a>}
                {m.fileId && <a className="link break-all" href={`/api/dosyalar/${m.fileId}`}>{fileName} ({formatBytes(sizeBytes ?? 0)})</a>}
                {m.body && <p className="mt-2 whitespace-pre-line break-words">{m.body}</p>}
              </div>
              {content.isTeam && (
                <ActionForm action={removeMaterialAction} className="flex flex-wrap gap-2">
                  <input type="hidden" name="materialId" value={m.id} />
                  <ConfirmButton question="Materyal silinsin mi?" label={`${m.title} materyalini sil`}>Sil</ConfirmButton>
                </ActionForm>
              )}
            </li>
          ))}
        </ul>
        {content.isTeam && (
          <details className="mt-4">
            <summary className="link min-h-11 cursor-pointer py-2">Materyal ekle</summary>
            <div className="panel mt-2">
              <ActionForm action={addMaterialAction} clearOnSuccess>
                <input type="hidden" name="trainingId" value={trainingId} />
                <SelectField label="Tür" name="type" required options={Object.entries(MATERIAL_TYPE_LABELS).map(([value, label]) => ({ value, label }))} />
                <Field label="Başlık" name="title" required minLength={2} maxLength={150} />
                <p className="text-muted">Aşağıdakilerden birini doldur.</p>
                <FileField label="Dosya" name="fileToken" purpose="training_material" eventId={eventId} accept=".pdf,.pptx,.docx,.xlsx,.zip,.txt,.md,.mp4,.webm,.png,.jpg,.jpeg,.webp" hint="En fazla 200 MB." />
                <Field label="Bağlantı" name="url" type="url" placeholder="https://" maxLength={500} />
                <TextAreaField label="Not" name="body" rows={4} maxLength={20000} />
                <SubmitButton>Materyali ekle</SubmitButton>
              </ActionForm>
            </div>
          </details>
        )}
      </section>

      <section aria-labelledby="sorular">
        <h3 id="sorular" className="mb-2 text-xl font-semibold">Sorular</h3>
        {content.questions.length === 0 && <p className="text-muted">Henüz soru sorulmadı.</p>}
        <ul className="rows">
          {content.questions.map((q) => (
            <li key={q.id}>
              <p className="whitespace-pre-line break-words font-semibold">{q.body}</p>
              <p className="text-sm text-muted">{q.author}, {formatDateTime(q.createdAt)}</p>
              {q.answers.map((a) => <div key={a.id} className="mt-3 border-l-2 border-accent pl-4"><p className="whitespace-pre-line break-words">{a.body}</p><p className="text-sm text-muted">{a.author}, {formatDateTime(a.createdAt)}</p></div>)}
              {content.isTeam && (
                <ActionForm action={answerQuestionAction} clearOnSuccess className="mt-3 grid gap-3">
                  <input type="hidden" name="questionId" value={q.id} />
                  <TextAreaField label="Cevabın" name="body" rows={2} required maxLength={3000} />
                  <SubmitButton variant="quiet">Cevapla</SubmitButton>
                </ActionForm>
              )}
            </li>
          ))}
        </ul>
        {content.isParticipant && (
          <ActionForm action={askQuestionAction} clearOnSuccess className="mt-4 grid gap-3">
            <input type="hidden" name="trainingId" value={trainingId} />
            <TextAreaField label="Sorun" name="body" rows={3} required minLength={3} maxLength={2000} />
            <SubmitButton>Soruyu gönder</SubmitButton>
          </ActionForm>
        )}
      </section>

      {(content.isParticipant || content.isTeam) && (
        <section aria-labelledby="degerlendirme">
          <h3 id="degerlendirme" className="mb-2 text-xl font-semibold">Değerlendirme</h3>
          {content.isParticipant && (
            <ActionForm action={saveFeedbackAction}>
              <input type="hidden" name="trainingId" value={trainingId} />
              <SelectField label="Puanın" name="rating" required defaultValue={String(content.ownFeedback?.rating ?? "")}
                options={["1, zayıf", "2", "3", "4", "5, çok iyi"].map((label, i) => ({ value: String(i + 1), label }))} />
              <TextAreaField label="Yorumun" name="comment" rows={3} maxLength={2000} defaultValue={content.ownFeedback?.comment ?? ""} hint="Eğitmene adsız gösterilir." />
              <SubmitButton>Değerlendirmeyi kaydet</SubmitButton>
            </ActionForm>
          )}
          {content.rating && (content.rating.count === 0 ? <p className="text-muted">Henüz değerlendirme yok.</p> : <>
            <p>{content.rating.count} değerlendirme, ortalama <strong>{content.rating.average?.toLocaleString("tr-TR")}</strong> / 5</p>
            <ul className="rows mt-3">{content.comments.filter((c) => c.comment).map((c, i) => <li key={i}>{c.rating}/5: {c.comment}</li>)}</ul>
          </>)}
        </section>
      )}
    </div>
  );
}
