import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { ActionForm, SelectField, SubmitButton, TextAreaField } from "@/components/form";
import { ScoreField } from "@/components/score-field";
import { getDb } from "@/db/client";
import { APPLICATION_STATUS_LABELS, CATEGORY_LABELS, formatDateTime, gradeLabel, INVITATION_STATUS_LABELS } from "@/lib/labels";
import { can } from "@/modules/auth/authorization";
import { getApplicationForReview } from "@/modules/applications/evaluation";
import { githubLogin, type GithubProfile } from "@/modules/applications/github";
import { orNotFound, requireEventActor } from "@/server/event-page";
import { decideManuallyAction, requestGithubAction, saveReviewAction, setStudentVerifiedAction } from "../../application-actions";

export const metadata: Metadata = { title: "Başvuru" };
const OUTCOMES = { selected: "Asil", waitlisted: "Yedek", rejected: "Seçilmedi" };
const points = (value: string | null) => (value === null ? "-" : Number(value).toLocaleString("tr-TR"));

export default async function ApplicationPage({ params }: PageProps<"/etkinlikler/[eventId]/basvurular/[applicationId]">) {
  const { actor, eventId } = await requireEventActor(params, (a, id) => can(a, "applications.review", { eventId: id }));
  const { applicationId } = await params;
  if (!z.uuid().safeParse(applicationId).success) notFound();
  const v = await orNotFound(getApplicationForReview(getDb(), actor, eventId, applicationId));
  const a = v.application;
  const github = v.github?.data as GithubProfile | null | undefined;
  const link = (url: string | null) => url && <a href={url} className="link break-all" rel="noopener noreferrer nofollow" target="_blank">{url}</a>;
  const facts: [string, React.ReactNode][] = [
    ["Öğrenci numarası", a.studentNo], ["E-posta", <>{a.email}{!a.emailVerifiedAt && <strong className="text-danger"> doğrulanmadı</strong>}</>], ["Telefon", a.phone],
    ["Bölüm", `${v.faculty}, ${v.department}`], ["Sınıf", gradeLabel(a.gradeYear)], ["Ortalama", a.gpa?.replace(".", ",") ?? "-"], ["Kategori", CATEGORY_LABELS[a.category]],
    ["Başvuru", formatDateTime(a.createdAt)], ["GitHub", link(a.githubUrl)], ["Portfolyo", link(a.portfolioUrl)], ["Deneyim", a.experience], ["Araçlar", a.tools], ["Motivasyon", a.motivation],
    ...v.answers.map(({ label, value }): [string, React.ReactNode] => [label, Array.isArray(value) ? value.join(", ") : value === true ? "Evet" : String(value)]),
  ];
  return (
    <>
      <p className="mb-4"><Link href={`/etkinlikler/${eventId}/basvurular`} className="link">Bütün başvurular</Link></p>
      <h2 className="text-2xl font-bold">{a.fullName}</h2>
      <p className="mb-6 text-muted">{APPLICATION_STATUS_LABELS[a.status]}{v.invitation && `, davet: ${INVITATION_STATUS_LABELS[v.invitation.status]}`}{v.previouslyRejected && ", önceki yıl reddedildi"}</p>
      <div className="grid gap-8 lg:grid-cols-[3fr_2fr]">
        <div className="grid content-start gap-8">
          <dl className="grid gap-3">
            {facts.filter(([, value]) => value).map(([label, value]) => (
              <div key={label} className="grid gap-x-4 sm:grid-cols-[10rem_1fr]"><dt className="text-muted">{label}</dt><dd className="whitespace-pre-line break-words">{value}</dd></div>
            ))}
          </dl>
          <section className="panel grid gap-3" aria-labelledby="ogrencilik">
            <h3 id="ogrencilik" className="text-lg font-semibold">Öğrencilik doğrulaması</h3>
            {v.transcript?.id ? <a className="link" href={`/api/dosyalar/${v.transcript.id}`}>{v.transcript.name} indir</a> : <p>Transkript yok.</p>}
            <p className="text-muted">{a.studentVerifiedAt ? `${formatDateTime(a.studentVerifiedAt)} tarihinde onaylandı.` : "Transkriptteki ad ve numarayı başvuruyla karşılaştır, sonra onayla."}</p>
            <ActionForm action={setStudentVerifiedAction} className="flex flex-wrap gap-2">
              <input type="hidden" name="applicationId" value={applicationId} />
              <input type="hidden" name="verified" value={a.studentVerifiedAt ? "no" : "yes"} />
              <SubmitButton variant={a.studentVerifiedAt ? "quiet" : "primary"}>{a.studentVerifiedAt ? "Onayı kaldır" : "Öğrenciliği onayla"}</SubmitButton>
            </ActionForm>
          </section>
          {githubLogin(a.githubUrl) && (
            <section className="panel grid gap-3" aria-labelledby="github">
              <h3 id="github" className="text-lg font-semibold">GitHub</h3>
              {!v.github && <p className="text-muted">Bilgi henüz alınmadı.</p>}
              {v.github?.status === "failed" && <p className="text-danger">{formatDateTime(v.github.fetchedAt)} denemesinde GitHub&apos;a ulaşılamadı. Puanlamaya elle devam edebilirsin.</p>}
              {github && <>
                <p>{github.publicRepos} depo, {github.followers} takipçi, {new Date(github.memberSince).getFullYear()} yılından beri üye.</p>
                {github.languages.length > 0 && <p>Diller: {github.languages.map((l) => `${l.name} (${l.count})`).join(", ")}</p>}
                <ul className="list-disc pl-5">{github.repos.map((r) => <li key={r.name}>{r.name}, {r.stars} yıldız{r.language && `, ${r.language}`}</li>)}</ul>
                <p className="text-sm text-muted">{formatDateTime(v.github!.fetchedAt)} tarihinde alındı.</p>
              </>}
              <ActionForm action={requestGithubAction} className="flex flex-wrap gap-2">
                <input type="hidden" name="applicationId" value={applicationId} />
                <SubmitButton variant="quiet">{v.github ? "Yeniden al" : "GitHub bilgisini al"}</SubmitButton>
              </ActionForm>
            </section>
          )}
          {v.decisions.length > 0 && (
            <section aria-labelledby="kararlar">
              <h3 id="kararlar" className="mb-2 text-lg font-semibold">Karar geçmişi</h3>
              <ul className="rows">
                {v.decisions.map((d) => <li key={d.id}>{OUTCOMES[d.outcome]}{d.rank && ` (${d.rank}. sıra)`}, {formatDateTime(d.createdAt)}, {d.decidedBy}{d.reason && <p className="text-muted">Gerekçe: {d.reason}</p>}</li>)}
              </ul>
            </section>
          )}
        </div>
        <div className="grid content-start gap-8">
          <section className="panel" aria-labelledby="puanim">
            <h3 id="puanim" className="mb-4 text-lg font-semibold">Değerlendirmem</h3>
            {v.criteria.length === 0 ? <p>Önce <Link className="link" href={`/etkinlikler/${eventId}/basvuru-formu`}>değerlendirme kriterlerini</Link> ekle.</p> : (
              <ActionForm action={saveReviewAction}>
                <input type="hidden" name="applicationId" value={applicationId} />
                {v.criteria.map((c) => (
                  <ScoreField key={c.id} title={c.name} label={`${c.name} (${Number(c.minScore)}-${Number(c.maxScore)}, ağırlık %${Number(c.weight)})`} name={`puan_${c.id}`} required
                    min={Number(c.minScore)} max={Number(c.maxScore)} defaultValue={v.own.scores[c.id] === undefined ? undefined : Number(v.own.scores[c.id])} />
                ))}
                <TextAreaField label="Özel notum" name="note" defaultValue={v.own.note} rows={3} maxLength={3000} hint="Yalnızca sen görürsün." />
                <SubmitButton pendingText="Kaydediliyor…">Puanımı kaydet</SubmitButton>
              </ActionForm>
            )}
          </section>
          <section className="panel" aria-labelledby="toplam">
            <h3 id="toplam" className="mb-2 text-lg font-semibold">Toplam puan</h3>
            {!v.isOwnComplete ? <p className="text-muted">Bağımsız kalman için toplam ve diğer puanlar, sen puanladıktan sonra görünür.</p> : <>
              <p className="text-3xl font-bold tabular-nums">{points(v.totalScore)}</p>
              <p className="text-muted">Ortalama {points(v.reviewScore)}, sınıf önceliği +{points(v.gradeBonus)}, önceki ret +{points(v.rejectionBonus)}</p>
              {v.others.length > 0 && <ul className="mt-3">{v.others.map((o) => <li key={o.reviewer}>{o.reviewer}: {points(o.total)}</li>)}</ul>}
            </>}
          </section>
          <section className="panel" aria-labelledby="elle">
            <h3 id="elle" className="mb-4 text-lg font-semibold">Elle karar</h3>
            <ActionForm action={decideManuallyAction} clearOnSuccess>
              <input type="hidden" name="applicationId" value={applicationId} />
              <SelectField label="Karar" name="outcome" required options={Object.entries(OUTCOMES).map(([value, label]) => ({ value, label }))} />
              <TextAreaField label="Gerekçe" name="reason" required minLength={5} maxLength={1000} rows={2} hint="Karar geçmişinde görünür." />
              <SubmitButton variant="quiet">Kararı kaydet</SubmitButton>
            </ActionForm>
          </section>
        </div>
      </div>
    </>
  );
}
