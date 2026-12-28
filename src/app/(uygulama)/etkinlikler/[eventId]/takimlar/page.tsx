import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm, ConfirmButton, Field, SelectField, SubmitButton } from "@/components/form";
import { StoredImage } from "@/components/stored-image";
import { getDb } from "@/db/client";
import { CATEGORY_LABELS, formatDateTime, gradeLabel, TEAM_CHANGE_LABELS } from "@/lib/labels";
import { can, type Actor } from "@/modules/auth/authorization";
import { getTeamsOverview } from "@/modules/teams/generation";
import { findOwnTeam } from "@/modules/teams/team-access";
import { listTeamProfiles } from "@/modules/teams/workspace";
import { findOwnParticipant } from "@/modules/trainings/training-access";
import { requireEventActor } from "@/server/event-page";
import { applyTeamsAction, createTeamAction, dissolveTeamsAction, moveMemberAction, previewTeamsAction, withdrawAction } from "../competition-actions";

export const metadata: Metadata = { title: "Takımlar" };
const GENERATION_LABELS = { preview: "Ön izleme", applied: "Uygulandı", cancelled: "Kullanılmadı" };

export default async function TeamsPage({ params }: PageProps<"/etkinlikler/[eventId]/takimlar">) {
  const { actor, eventId } = await requireEventActor(params, (a, id) => can(a, "event.view", { eventId: id }));
  return can(actor, "competition.manage", { eventId }) ? <Management actor={actor} eventId={eventId} /> : <Profiles actor={actor} eventId={eventId} />;
}

async function Profiles({ actor, eventId }: { actor: Actor; eventId: string }) {
  const [teams, own, participant] = await Promise.all([listTeamProfiles(getDb(), actor, eventId), findOwnTeam(getDb(), actor, eventId), findOwnParticipant(getDb(), actor, eventId)]);
  const seesWorkspaces = can(actor, "support.answer", { eventId });
  return (
    <>
      {own && <Link href={`/etkinlikler/${eventId}/takimlar/${own.id}`} className="button button-primary mb-6 inline-flex">Takımımın çalışma alanı</Link>}
      {teams.length === 0 ? <p className="panel">Takımlar henüz kurulmadı.</p> : (
        <ul className="grid gap-5 md:grid-cols-2">
          {teams.map((t) => (
            <li key={t.id} className="panel grid content-start gap-2">
              {t.logoFileId && <StoredImage fileId={t.logoFileId} alt="" sizes="80px" className="size-16 object-contain" />}
              <h2 className="text-xl font-semibold">{seesWorkspaces ? <Link href={`/etkinlikler/${eventId}/takimlar/${t.id}`} className="link">{t.name}</Link> : t.name}</h2>
              {t.profile && <p className="whitespace-pre-line">{t.profile}</p>}
              <ul className="text-muted">{t.members.map((m, i) => <li key={i}>{m.fullName}, {CATEGORY_LABELS[m.category]}</li>)}</ul>
            </li>
          ))}
        </ul>
      )}
      {participant && (
        <details className="mt-12 max-w-xl">
          <summary className="min-h-11 cursor-pointer py-2 text-muted">Etkinlikten ayrılmak istiyorum</summary>
          <ActionForm action={withdrawAction} className="panel grid gap-4">
            <input type="hidden" name="participantId" value={participant.id} />
            <p>Ayrılınca takımına ve etkinlik sayfalarına erişimin kapanır.</p>
            <Field label="Neden" name="reason" required minLength={3} maxLength={500} />
            <ConfirmButton question="Etkinlikten ayrılıyorsun. Emin misin?">Etkinlikten ayrıl</ConfirmButton>
          </ActionForm>
        </details>
      )}
    </>
  );
}

async function Management({ actor, eventId }: { actor: Actor; eventId: string }) {
  const { people, teams, generations, changes, settings, preview } = await getTeamsOverview(getDb(), actor, eventId);
  const count = (list: typeof people) => `${list.filter((p) => p.category === "programmer").length} programcı, ${list.filter((p) => p.category === "designer").length} tasarımcı`;
  const person = (id: string) => people.find((p) => p.id === id);
  const memberLine = (p: (typeof people)[number]) => `${p.fullName}, ${CATEGORY_LABELS[p.category]}${p.gradeYear === null ? "" : `, ${gradeLabel(p.gradeYear)}`}`;
  const unassigned = people.filter((p) => !p.teamId);
  const personOptions = people.map((p) => ({ value: p.id, label: p.fullName, group: teams.find((t) => t.id === p.teamId)?.name ?? "Takımsız" }));
  const hidden = <input type="hidden" name="eventId" value={eventId} />;
  return (
    <div className="grid gap-10">
      {teams.length === 0 && (
        <section aria-labelledby="uretim">
          <h2 id="uretim" className="text-xl font-semibold">Takım oluştur</h2>
          <p className="mb-4 max-w-prose text-muted">
            {count(people)} var. {settings?.teamCount ? `Kural: ${settings.teamCount} takım, her birinde ${settings.programmersPerTeam} programcı ve ${settings.designersPerTeam} tasarımcı.` : "Takım kuralı henüz girilmedi."}{" "}
            <Link href={`/etkinlikler/${eventId}/ayarlar`} className="link">Kuralı değiştir</Link>
          </p>
          <ActionForm action={previewTeamsAction}>{hidden}<SubmitButton variant={preview ? "quiet" : "primary"} pendingText="Üretiliyor…">{preview ? "Yeniden üret" : "Ön izleme üret"}</SubmitButton></ActionForm>
          {preview && <>
            <h3 className="mb-3 mt-8 text-lg font-semibold">Ön izleme</h3>
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {preview.result.map((t) => (
                <li key={t.name} className="panel"><strong>{t.name}</strong><ul>{t.memberIds.map((id) => { const p = person(id); return <li key={id}>{p ? memberLine(p) : "Ayrılan katılımcı"}</li>; })}</ul></li>
              ))}
            </ul>
            <ActionForm action={applyTeamsAction} className="mt-5"><input type="hidden" name="generationId" value={preview.id} /><SubmitButton pendingText="Kuruluyor…">Bu takımları kur</SubmitButton></ActionForm>
          </>}
        </section>
      )}
      {teams.length > 0 && (
        <section aria-labelledby="takimlar">
          <h2 id="takimlar" className="mb-4 text-xl font-semibold">{teams.length} takım</h2>
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {teams.map((t) => {
              const members = people.filter((p) => p.teamId === t.id);
              return (
                <li key={t.id} className="panel">
                  <Link href={`/etkinlikler/${eventId}/takimlar/${t.id}`} className="link text-lg font-semibold">{t.name}</Link>
                  <ul>{members.map((p) => <li key={p.id}>{memberLine(p)}</li>)}</ul>
                  {members.length === 0 && <p className="text-muted">Üyesi yok.</p>}
                </li>
              );
            })}
          </ul>
          {unassigned.length > 0 && <p className="mt-4">Takımsız: {unassigned.map((p) => p.fullName).join(", ")}</p>}
        </section>
      )}
      {people.length > 0 && (
        <div className="grid items-start gap-6 lg:grid-cols-2">
          {teams.length > 0 && (
            <section className="panel" aria-labelledby="tasi">
              <h2 id="tasi" className="mb-4 text-xl font-semibold">Üyeyi taşı</h2>
              <ActionForm action={moveMemberAction} clearOnSuccess>
                {hidden}
                <SelectField label="Kişi" name="participantId" required options={personOptions} />
                <SelectField label="Yeni takım" name="teamId" placeholder="Takımsız kalsın" options={teams.map((t) => ({ value: t.id, label: t.name }))} />
                <Field label="Gerekçe" name="reason" required minLength={3} maxLength={500} hint="Takım geçmişinde görünür." />
                <SubmitButton>Değişikliği kaydet</SubmitButton>
              </ActionForm>
            </section>
          )}
          <section className="panel" aria-labelledby="ayrilma">
            <h2 id="ayrilma" className="mb-4 text-xl font-semibold">Ayrılan katılımcı</h2>
            <ActionForm action={withdrawAction} clearOnSuccess>
              <SelectField label="Kişi" name="participantId" required options={personOptions} />
              <Field label="Gerekçe" name="reason" required minLength={3} maxLength={500} hint="Takımdaysa yeri boş kalır, değilse yedekten sıradaki aday çağrılır." />
              <ConfirmButton question="Kişinin etkinliğe erişimi kapanacak. Emin misin?">Etkinlikten çıkar</ConfirmButton>
            </ActionForm>
          </section>
          <section className="panel" aria-labelledby="takim-ekle">
            <h2 id="takim-ekle" className="mb-4 text-xl font-semibold">Elle takım ekle</h2>
            <ActionForm action={createTeamAction} clearOnSuccess>{hidden}<Field label="Takım adı" name="name" required minLength={2} maxLength={60} /><SubmitButton variant="quiet">Takım ekle</SubmitButton></ActionForm>
          </section>
          {teams.length > 0 && (
            <section className="panel" aria-labelledby="dagit">
              <h2 id="dagit" className="mb-2 text-xl font-semibold">Takımları dağıt</h2>
              <p className="mb-4 text-muted">Takımlar çalışmaya başlamadıysa hepsini dağıtıp yeniden üretebilirsin.</p>
              <ActionForm action={dissolveTeamsAction}>{hidden}<ConfirmButton question="Bütün takımlar dağıtılacak. Emin misin?">Takımları dağıt</ConfirmButton></ActionForm>
            </section>
          )}
        </div>
      )}
      {(changes.length > 0 || generations.length > 0) && (
        <section aria-labelledby="gecmis">
          <h2 id="gecmis" className="mb-2 text-xl font-semibold">Geçmiş</h2>
          <ul className="rows">
            {changes.map((c) => <li key={c.id}>{c.fullName} {TEAM_CHANGE_LABELS[c.action]} ({c.team}). {c.reason}<p className="text-muted">{formatDateTime(c.createdAt)}, {c.changedBy}</p></li>)}
            {generations.map((g) => <li key={g.id}>{g.result.length} takımlık üretim: {GENERATION_LABELS[g.status]}<p className="text-muted">{formatDateTime(g.createdAt)}, {g.createdBy}</p></li>)}
          </ul>
        </section>
      )}
    </div>
  );
}
