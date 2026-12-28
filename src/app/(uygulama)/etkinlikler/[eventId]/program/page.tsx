import type { Metadata } from "next";
import Link from "next/link";
import { getDb } from "@/db/client";
import { istanbulDay, parseIstanbul } from "@/lib/istanbul-time";
import { formatDay, formatMinutes, formatTime } from "@/lib/labels";
import { readParams } from "@/lib/search-params";
import { can } from "@/modules/auth/authorization";
import { listSessions } from "@/modules/trainings/program";
import { requireEventActor } from "@/server/event-page";

export const metadata: Metadata = { title: "Program" };
const WEEKDAYS = ["Pzt", "Sal", "Çar", "Per", "Cum", "Cmt", "Paz"];
const shiftMonth = (month: string, by: number) => { const [y, m] = month.split("-").map(Number); return new Date(Date.UTC(y, m - 1 + by, 1)).toISOString().slice(0, 7); };

export default async function ProgramPage({ params, searchParams }: PageProps<"/etkinlikler/[eventId]/program">) {
  const { actor, eventId } = await requireEventActor(params, (a, id) => can(a, "event.view", { eventId: id }));
  const requested = readParams(await searchParams).text("ay") ?? "";
  const all = await listSessions(getDb(), actor, eventId);
  // Ay seçilmemişse sıradaki oturumun ayı açılır.
  const now = new Date();
  const next = all.find((s) => s.startsAt >= now) ?? all.at(-1);
  const month = /^20\d{2}-(0[1-9]|1[0-2])$/.test(requested) ? requested : istanbulDay(next?.startsAt ?? now).slice(0, 7);
  const sessions = all.filter((s) => istanbulDay(s.startsAt).startsWith(month));
  const first = new Date(`${month}-01T00:00:00Z`);
  const offset = (first.getUTCDay() + 6) % 7;
  const dayCount = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  const cells = Array.from({ length: Math.ceil((offset + dayCount) / 7) * 7 }, (_, i) => (i < offset || i >= offset + dayCount ? null : `${month}-${String(i - offset + 1).padStart(2, "0")}`));
  const title = new Intl.DateTimeFormat("tr-TR", { month: "long", year: "numeric", timeZone: "UTC" }).format(first);
  const path = `/etkinlikler/${eventId}/program`;
  const on = (day: string) => sessions.filter((s) => istanbulDay(s.startsAt) === day);
  const days = [...new Set(sessions.map((s) => istanbulDay(s.startsAt)))];
  return (
    <>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-2xl font-bold">{title}</h2>
        <nav aria-label="Ay" className="flex gap-2">
          <Link className="button button-quiet" href={`${path}?ay=${shiftMonth(month, -1)}`}>Önceki ay</Link>
          <Link className="button button-quiet" href={`${path}?ay=${shiftMonth(month, 1)}`}>Sonraki ay</Link>
        </nav>
      </div>
      <table className="mb-10 hidden w-full table-fixed border-collapse md:table">
        <caption className="sr-only">{title} eğitim takvimi</caption>
        <thead><tr>{WEEKDAYS.map((d) => <th key={d} scope="col" className="p-2 text-left text-sm text-muted">{d}</th>)}</tr></thead>
        <tbody>
          {Array.from({ length: cells.length / 7 }, (_, w) => (
            <tr key={w}>{cells.slice(w * 7, w * 7 + 7).map((day, i) => (
              <td key={i} className={`h-24 border border-rule p-2 align-top ${day ? "bg-surface" : ""}`}>
                {day && <span className={`text-sm ${day === istanbulDay(now) ? "font-bold text-accent" : "text-muted"}`}>{Number(day.slice(8))}{day === istanbulDay(now) && " bugün"}</span>}
                {day && on(day).map((s) => (
                  <Link key={s.id} href={`/etkinlikler/${eventId}/egitimler/${s.trainingId}`} className={`mt-1 block text-sm hover:underline ${s.cancelledAt ? "text-muted line-through" : "font-semibold text-accent"}`}>
                    {formatTime(s.startsAt)} {s.title}
                  </Link>
                ))}
              </td>
            ))}</tr>
          ))}
        </tbody>
      </table>
      {days.length === 0 && <p className="panel">Bu ay eğitim yok.</p>}
      <div className="grid gap-8">
        {days.map((day) => (
          <section key={day} aria-labelledby={`gun-${day}`}>
            <h3 id={`gun-${day}`} className="mb-1 text-lg font-semibold">{formatDay(parseIstanbul(day))}</h3>
            <ul className="rows">
              {on(day).map((s) => (
                <li key={s.id} className="grid gap-x-5 sm:grid-cols-[5rem_1fr]">
                  <span className="tabular-nums">{formatTime(s.startsAt)}</span>
                  <div>
                    <Link className="link font-semibold" href={`/etkinlikler/${eventId}/egitimler/${s.trainingId}`}>{s.title}</Link>
                    {s.cancelledAt && <strong className="text-danger"> iptal edildi</strong>}
                    <p className="text-muted">{[formatMinutes(s.plannedMinutes), s.location, s.staff.join(", ")].filter(Boolean).join(". ")}</p>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </>
  );
}
