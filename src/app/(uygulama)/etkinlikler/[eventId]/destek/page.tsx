import type { Metadata } from "next";
import { SupportThread } from "@/components/support-thread";
import { getDb } from "@/db/client";
import { can } from "@/modules/auth/authorization";
import { listSupportRequests } from "@/modules/jam/support";
import { requireEventActor } from "@/server/event-page";

export const metadata: Metadata = { title: "Destek" };

export default async function SupportPage({ params }: PageProps<"/etkinlikler/[eventId]/destek">) {
  const { actor, eventId } = await requireEventActor(params, (a, id) => can(a, "support.answer", { eventId: id }));
  const requests = await listSupportRequests(getDb(), actor, eventId);
  if (!requests.length) return <p className="panel">Takımlardan destek talebi yok.</p>;
  return <ul className="grid max-w-3xl gap-5">{requests.map((r) => <SupportThread key={r.id} request={r} showTeam canReply />)}</ul>;
}
