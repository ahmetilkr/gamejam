import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { getDb } from "@/db/client";
import { getSessionAttendance } from "@/modules/attendance/attendance";
import { can } from "@/modules/auth/authorization";
import { orNotFound, requireEventActor } from "@/server/event-page";
import { QrScreen } from "./qr-screen";

export const metadata: Metadata = { title: "QR yoklama" };

export default async function QrPage({ params }: PageProps<"/etkinlikler/[eventId]/oturumlar/[sessionId]/qr">) {
  const { actor, eventId } = await requireEventActor(params, (a, id) => can(a, "event.view", { eventId: id }));
  const { sessionId } = await params;
  if (!z.uuid().safeParse(sessionId).success) notFound();
  const { training } = await orNotFound(getSessionAttendance(getDb(), actor, eventId, sessionId));
  return (
    <div>
      <p className="mb-3"><Link className="link" href={`/etkinlikler/${eventId}/oturumlar/${sessionId}`}>Yoklama listesi</Link></p>
      <h2 className="mb-4 text-2xl font-bold">{training.title}</h2>
      <QrScreen sessionId={sessionId} />
    </div>
  );
}
