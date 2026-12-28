import Link from "next/link";
import { connection } from "next/server";
import { PublicHeader } from "@/components/public-header";
import { StoredImage } from "@/components/stored-image";
import { getDb } from "@/db/client";
import { listPublicEvents } from "@/modules/events/public-page";

export default async function HomePage() {
  await connection();
  const events = await listPublicEvents(getDb());
  return (
    <>
      <PublicHeader />
      <main className="mx-auto w-full max-w-5xl flex-1 px-5 py-14">
        <h1 className="mb-4 max-w-3xl text-5xl font-bold tracking-tight text-balance">Fikrini oyuna çevir</h1>
        <p className="mb-12 max-w-prose text-lg">Eğitim kampına katıl, takımını bul, game jam sonunda oyununu yayınla.</p>
        <h2 className="mb-4 text-2xl font-bold">Etkinlikler</h2>
        {events.length === 0 ? <p className="panel">Şu an yayında etkinlik yok.</p> : (
          <ul className="grid gap-6 sm:grid-cols-2">
            {events.map((event) => (
              <li key={event.id} className="panel relative overflow-hidden" style={{ borderTop: `6px solid ${event.accent?.accent ?? "var(--accent)"}` }}>
                {event.coverFileId && <StoredImage fileId={event.coverFileId} alt="" sizes="(min-width: 640px) 50vw, 100vw" className="mb-4 h-40 w-full rounded object-cover" />}
                <h3 className="text-xl font-bold"><Link href={`/etkinlik/${event.slug}`} className="after:absolute after:inset-0 hover:underline">{event.name}</Link></h3>
                <p className="text-muted">{[event.year, event.location].filter(Boolean).join(", ")}</p>
              </li>
            ))}
          </ul>
        )}
      </main>
    </>
  );
}
