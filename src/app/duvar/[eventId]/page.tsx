import type { Metadata } from "next";
import { getDb } from "@/db/client";
import { can } from "@/modules/auth/authorization";
import { getEventTheme } from "@/modules/events/public-page";
import { listPosts } from "@/modules/media/media";
import { EventTheme } from "@/components/event-theme";
import { requireEventActor } from "@/server/event-page";
import { Wall } from "./wall";

export const metadata: Metadata = { title: "Paylaşım duvarı" };

/** Salondaki büyük ekran. Yalnızca onaylı paylaşımlar; ekrandaki "yalnızca organizatörler" paylaşımları gösterilmez. */
export default async function WallPage({ params }: PageProps<"/duvar/[eventId]">) {
  const { actor, eventId } = await requireEventActor(params, (a, id) => can(a, "event.view", { eventId: id }));
  const [{ posts }, theme] = await Promise.all([listPosts(getDb(), actor, { eventId, page: 1, perPage: 30, forWall: true }), getEventTheme(getDb(), eventId)]);
  return (
    <EventTheme theme={theme}>
      <main className="grid h-dvh grid-rows-[1fr_auto] gap-6 overflow-hidden p-8">
        <h1 className="sr-only">Paylaşım duvarı</h1>
        <Wall posts={posts.map((p) => ({ id: p.id, caption: p.caption, author: p.author, items: p.items }))} />
      </main>
    </EventTheme>
  );
}
