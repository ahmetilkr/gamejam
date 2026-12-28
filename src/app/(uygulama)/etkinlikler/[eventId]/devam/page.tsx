import type { Metadata } from "next";
import { getDb } from "@/db/client";
import { ATTENDANCE_LABELS, formatDateTime } from "@/lib/labels";
import { getOwnAttendance, listAttendanceSummary } from "@/modules/attendance/attendance";
import { can } from "@/modules/auth/authorization";
import { requireEventActor } from "@/server/event-page";

export const metadata: Metadata = { title: "Devam" };
const percent = (rate: number | null) => (rate === null ? "-" : `%${rate.toLocaleString("tr-TR")}`);

export default async function AttendancePage({ params }: PageProps<"/etkinlikler/[eventId]/devam">) {
  const { actor, eventId } = await requireEventActor(params, (a, id) => can(a, "training.manage", { eventId: id }) || can(a, "event.participate", { eventId: id }));
  const own = await getOwnAttendance(getDb(), actor, eventId);
  const all = can(actor, "training.manage", { eventId }) ? await listAttendanceSummary(getDb(), actor, eventId) : null;
  const failing = all?.rows.filter((r) => !r.meetsRequirement) ?? [];
  return (
    <div className="grid gap-10">
      {own && (
        <section aria-labelledby="benim">
          <h2 id="benim" className="mb-3 text-2xl font-bold">Devam durumun</h2>
          <p className="text-lg"><strong className="text-3xl tabular-nums">{percent(own.summary.rate)}</strong> <span className={own.summary.meetsRequirement ? "" : "text-danger"}>{own.summary.rate === null ? "Yoklaması alınan oturum yok" : own.summary.meetsRequirement ? "koşulu karşılıyorsun" : "koşulun altındasın"}</span></p>
          <p className="mb-4 text-muted">Gereken en az %{own.threshold}. Mazeretli oturumlar hesaba katılmaz.</p>
          <ul className="rows max-w-2xl">
            {own.sessions.map((s) => <li key={s.id} className="flex flex-wrap justify-between gap-2"><span>{s.title}, {formatDateTime(s.startsAt)}</span><strong>{s.status ? ATTENDANCE_LABELS[s.status] : "Kayıt yok"}</strong></li>)}
          </ul>
        </section>
      )}
      {all && (
        <section aria-labelledby="herkes">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h2 id="herkes" className="text-2xl font-bold">Katılımcıların devamı</h2>
            {all.rows.length > 0 && <a className="button button-quiet" href={`/etkinlikler/${eventId}/devam/disa-aktar`} download>CSV indir</a>}
          </div>
          <p className="mb-4">{failing.length === 0 ? `Herkes %${all.threshold} koşulunu karşılıyor.` : `${failing.length} kişi %${all.threshold} koşulunun altında.`}</p>
          <div className="overflow-x-auto" tabIndex={0} role="region" aria-labelledby="herkes">
            <table className="w-full min-w-[40rem] border-collapse text-left">
              <thead><tr className="border-b border-line">{["Ad", "Oran", "Geldi", "Geç", "Mazeretli", "Gelmedi", "Koşul"].map((h) => <th key={h} scope="col" className="py-2 pr-4">{h}</th>)}</tr></thead>
              <tbody>
                {[...all.rows].sort((a, b) => (a.rate ?? 101) - (b.rate ?? 101)).map((r) => (
                  <tr key={r.participantId} className="border-b border-rule tabular-nums">
                    <th scope="row" className="py-2.5 pr-4 font-semibold">{r.fullName}</th><td className="pr-4">{percent(r.rate)}</td><td className="pr-4">{r.present}</td><td className="pr-4">{r.late}</td><td className="pr-4">{r.excused}</td><td className="pr-4">{r.absent}</td>
                    <td className={r.meetsRequirement ? "" : "font-semibold text-danger"}>{r.rate === null ? "-" : r.meetsRequirement ? "Tamam" : "Altında"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
