import type { NotificationContent } from "@/db/schema";

/** Bildirimin etkinliği: önce bağlantısından, yoksa metinde geçen en uzun etkinlik adından bulunur. */
export function eventOfNotification<T extends { id: string; name: string }>({ title, body, href }: NotificationContent, events: T[]): T | undefined {
  return events.find((e) => href?.startsWith(`/etkinlikler/${e.id}`))
    ?? events.filter((e) => `${title}\n${body}`.includes(e.name)).toSorted((a, b) => b.name.length - a.name.length)[0];
}
