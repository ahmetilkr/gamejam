import type { applications, emailOutbox, eventPhases, events, invitations } from "@/db/schema";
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
export const PHASE_LABELS: Record<(typeof eventPhases.$inferSelect)["type"], string> = {
  application: "Başvuru", training: "Eğitim kampı", jam: "Game Jam", results: "Sonuçlar",
};
export const VISIBILITY_LABELS: Record<(typeof events.$inferSelect)["visibility"], string> = {
  public: "Herkese açık", unlisted: "Yalnızca bağlantıyı bilenler", private: "Yalnızca etkinlikte rolü olanlar",
};
export const CATEGORY_LABELS: Record<(typeof applications.$inferSelect)["category"], string> = { programmer: "Programcı", designer: "Tasarımcı" };
export const APPLICATION_STATUS_LABELS: Record<(typeof applications.$inferSelect)["status"], string> = {
  submitted: "Başvuruldu", under_review: "Değerlendiriliyor", selected: "Asil", waitlisted: "Yedek", rejected: "Seçilmedi", withdrawn: "Ayrıldı",
};
export const INVITATION_STATUS_LABELS: Record<(typeof invitations.$inferSelect)["status"], string> = {
  pending: "Cevap bekleniyor", accepted: "Onayladı", declined: "Reddetti", expired: "Süresi doldu", cancelled: "Geri çekildi",
};
export const EMAIL_STATUS_LABELS: Record<(typeof emailOutbox.$inferSelect)["status"], string> = {
  pending: "Sırada", sending: "Gönderiliyor", sent: "Gönderildi", failed: "Gönderilemedi",
};
export const gradeLabel = (grade: number) => (grade === 0 ? "Hazırlık" : `${grade}. sınıf`);
const dateTime = new Intl.DateTimeFormat("tr-TR", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Istanbul" });
export const formatDateTime = (date: Date) => dateTime.format(date);
