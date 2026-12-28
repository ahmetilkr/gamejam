import type { Metadata } from "next";
import Link from "next/link";
import { getDb } from "@/db/client";
import { formatDateTime } from "@/lib/labels";
import { can } from "@/modules/auth/authorization";
import { listOwnEvaluations } from "@/modules/jury/evaluations";
import { orNotFound, requireEventActor } from "@/server/event-page";

export const metadata: Metadata = { title: "Değerlendirmem" };

export default async function JuryGamesPage({ params }: PageProps<"/etkinlikler/[eventId]/degerlendirme">) {
  const { actor, eventId } = await requireEventActor(params, (a, id) => can(a, "jury.evaluate", { eventId: id }));
  const { games, dueAt } = await orNotFound(listOwnEvaluations(getDb(), actor, eventId));
  const done = games.filter((g) => g.evaluation?.status === "submitted").length;
  return (
    <>
      <p className="mb-6 text-muted">{games.length ? `${done} / ${games.length} oyun değerlendirildi.` : "Teslimi kapanan oyunlar burada görünecek."}{dueAt && ` Son gün ${formatDateTime(dueAt)}.`}</p>
      <ul className="rows max-w-3xl">
        {games.map((g) => (
          <li key={g.id} className="flex flex-wrap justify-between gap-3">
            <Link href={`/etkinlikler/${eventId}/degerlendirme/${g.id}`} className="link text-lg font-semibold">{g.name}</Link>
            <span className={g.evaluation?.status === "submitted" ? "text-muted" : "font-medium"}>{!g.evaluation ? "Değerlendirilmedi" : g.evaluation.status === "submitted" ? "Gönderildi" : "Taslak"}</span>
          </li>
        ))}
      </ul>
    </>
  );
}
