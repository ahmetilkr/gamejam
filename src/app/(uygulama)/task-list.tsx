import Link from "next/link";
import type { PanelTask } from "@/modules/events/panel";

/** İlk iş en önde durur; birden çok etkinlik varsa işin altında adı yazar. */
export function TaskList({ tasks, eventNames }: { tasks: PanelTask[]; eventNames?: Map<string, string> }) {
  return (
    <ul className="rows">
      {tasks.map((t, i) => (
        <li key={t.href + t.text} className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 flex-[1_1_16rem]"><p className="text-lg font-semibold">{t.text}</p>{eventNames && <p className="text-muted">{eventNames.get(t.eventId)}</p>}</div>
          <Link href={t.href} prefetch={false} className={`button ${i === 0 ? "button-primary" : "button-quiet"} max-sm:w-full`} aria-label={`${t.action}: ${t.text}`}>{t.action}</Link>
        </li>
      ))}
    </ul>
  );
}
