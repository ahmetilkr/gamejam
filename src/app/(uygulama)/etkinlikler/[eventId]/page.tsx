import type { Metadata } from "next";
import Link from "next/link";
import { Countdown } from "@/components/countdown";
import { StopPanel } from "@/components/street/stop-panel";
import styles from "@/components/street/street.module.css";
import { formatDate, PHASE_LABELS } from "@/lib/labels";
import { can } from "@/modules/auth/authorization";
import { nextMilestone } from "@/modules/events/public-page";
import { requireEventActor } from "@/server/event-page";
import { TaskList } from "../../task-list";
import { loadStreet } from "./event-street";

export const metadata: Metadata = { title: "Etkinlik" };

/** Etkinliğin ana ekranı: sokakta seçili durak, bekleyen işler ve her zaman açık sayfalar. */
export default async function EventPage({ params }: PageProps<"/etkinlikler/[eventId]">) {
  const { actor, eventId } = await requireEventActor(params, (a, id) => can(a, "event.view", { eventId: id }));
  const { event, phases, tasks, now, stops, groups, base } = await loadStreet(actor, eventId);
  const milestone = event.status === "published" ? nextMilestone(phases, now) : null;
  const setup = groups.find((g) => g.pages.some((p) => p.href === `${base}/genel`));
  return (
    <div className={styles.home}>
      <StopPanel stops={stops}>
        {milestone && <Countdown target={milestone.at.toISOString()} serverNow={now.toISOString()} label={`${PHASE_LABELS[milestone.type]} ${milestone.kind === "ends" ? "bitimine" : "başlangıcına"} kalan`} />}
      </StopPanel>
      <section aria-labelledby="isler">
        <h2 id="isler">Bekleyen işlerin</h2>
        {tasks.length > 0 ? <TaskList tasks={tasks} />
          : event.status === "draft" && setup ? <p>Etkinlik henüz taslak, yalnızca yönetenler görüyor. Hazır olunca <Link href={`${base}/genel`} className="link">Genel sayfasından</Link> yayınla.</p>
            : <p>Şu an seni bekleyen bir iş yok.</p>}
      </section>
      {phases.length > 0 && (
        <section aria-labelledby="tarihler">
          <h2 id="tarihler">Tarihler</h2>
          <dl className={styles.dates}>{phases.map((p) => <div key={p.id} data-open={(p.startsAt <= now && now < p.endsAt) || undefined}><dt>{PHASE_LABELS[p.type]}</dt><dd>{formatDate(p.startsAt)} - {formatDate(p.endsAt)}</dd></div>)}</dl>
        </section>
      )}
      {groups.length > 0 && (
        <nav aria-labelledby="acik">
          <h2 id="acik">Her zaman açık</h2>
          <ul className={styles.open}>{groups.flatMap((g) => g.pages).map((p) => <li key={p.href}><Link href={p.href} prefetch={false} className="button button-quiet">{p.label}</Link></li>)}</ul>
        </nav>
      )}
    </div>
  );
}
