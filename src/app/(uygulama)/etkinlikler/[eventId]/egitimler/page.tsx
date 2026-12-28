import type { Metadata } from "next";
import Link from "next/link";
import { getDb } from "@/db/client";
import { can } from "@/modules/auth/authorization";
import { listTrainings } from "@/modules/trainings/program";
import { requireEventActor } from "@/server/event-page";

export const metadata: Metadata = { title: "Eğitimler" };

export default async function TrainingsPage({ params }: PageProps<"/etkinlikler/[eventId]/egitimler">) {
  const { actor, eventId } = await requireEventActor(params, (a, id) => can(a, "event.view", { eventId: id }));
  const list = await listTrainings(getDb(), actor, eventId);
  return (
    <>
      {can(actor, "training.manage", { eventId }) && <Link href={`/etkinlikler/${eventId}/egitimler/yeni`} className="button button-primary mb-6 inline-flex">Eğitim ekle</Link>}
      {list.length === 0 ? <p className="panel">Henüz eğitim yok.</p> : (
        <ul className="rows">
          {list.map((t) => (
            <li key={t.id}>
              <Link href={`/etkinlikler/${eventId}/egitimler/${t.id}`} className="link text-lg font-semibold">{t.title}</Link>
              <p className="text-muted">{t.sessionCount} oturum, {t.materialCount} materyal{t.staff.length > 0 && `. ${t.staff.join(", ")}`}</p>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
