import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { ActionForm, ConfirmButton, Field, SelectField, SubmitButton } from "@/components/form";
import { PageHeader } from "@/components/page-header";
import { getDb } from "@/db/client";
import { eventRole } from "@/db/schema";
import { AppError } from "@/lib/errors";
import { ROLE_LABELS } from "@/lib/labels";
import { can } from "@/modules/auth/authorization";
import { getEventTeam } from "@/modules/events/team-roles";
import { requireActorWho } from "@/server/request";
import { grantRoleAction, revokeRoleAction } from "../../../actions";

export const metadata: Metadata = { title: "Ekip" };

export default async function EventTeamPage({ params }: PageProps<"/etkinlikler/[eventId]/ekip">) {
  const { eventId } = await params;
  const actor = await requireActorWho((a) => z.uuid().safeParse(eventId).success && can(a, "event.team.view", { eventId }));
  const { event, members } = await getEventTeam(getDb(), actor, eventId).catch((error) => {
    if (error instanceof AppError && error.code === "NOT_FOUND") notFound();
    throw error;
  });
  const grantable = eventRole.enumValues.filter((role) => can(actor, "event.role.manage", { eventId, role }));
  const groups = eventRole.enumValues
    .map((role) => ({ role, people: members.filter((m) => m.role === role) })).filter((g) => g.people.length);

  return (
    <>
      <PageHeader title="Ekip">{event.name}, {event.year}. Bir kişiye birden fazla rol verebilirsin.</PageHeader>
      <section className="panel mb-10 max-w-xl" aria-labelledby="rol-ver">
        <h2 id="rol-ver" className="mb-4 text-xl font-semibold">Rol ver</h2>
        <ActionForm action={grantRoleAction}>
          <input type="hidden" name="eventId" value={eventId} />
          <Field label="E-posta" name="email" type="email" autoComplete="off" required hint="Kişinin etkin bir hesabı olmalı." />
          <SelectField label="Rol" name="role" options={grantable.map((role) => ({ value: role, label: ROLE_LABELS[role] }))} />
          <SubmitButton pendingText="Veriliyor…">Rolü ver</SubmitButton>
        </ActionForm>
      </section>
      {groups.length === 0 && <p className="panel">Bu etkinlikte henüz kimsenin rolü yok.</p>}
      {groups.map(({ role, people }) => (
        <section key={role} className="mb-8" aria-labelledby={`rol-${role}`}>
          <h2 id={`rol-${role}`} className="mb-2 text-xl font-semibold">{ROLE_LABELS[role]} ({people.length})</h2>
          <ul className="rows">
            {people.map((member) => (
              <li key={member.id} className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-semibold">{member.fullName}{member.status === "inactive" && " (pasif hesap)"}</p>
                  <p className="break-all text-muted">{member.email}</p>
                </div>
                {grantable.includes(role) && (
                  <ActionForm action={revokeRoleAction} className="flex flex-wrap items-center gap-2">
                    <input type="hidden" name="eventId" value={eventId} />
                    <input type="hidden" name="eventRoleId" value={member.id} />
                    <ConfirmButton question="Yetkisi hemen kalkacak. Emin misin?" label={`${member.fullName}, ${ROLE_LABELS[role]} rolünü kaldır`}>Rolü kaldır</ConfirmButton>
                  </ActionForm>
                )}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>
  );
}
