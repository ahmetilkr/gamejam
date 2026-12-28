import type { events } from "@/db/schema";
import type { EventRole } from "@/modules/auth/authorization";

export const ROLE_LABELS: Record<EventRole, string> = {
  organizer: "Organizatör",
  instructor: "Eğitmen",
  assistant_instructor: "Yardımcı eğitmen",
  jury: "Jüri",
  participant: "Katılımcı",
};
export const EVENT_STATUS_LABELS: Record<(typeof events.$inferSelect)["status"], string> = {
  draft: "Taslak", published: "Yayında", archived: "Arşiv",
};
const dateTime = new Intl.DateTimeFormat("tr-TR", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Istanbul" });
export const formatDateTime = (date: Date) => dateTime.format(date);
