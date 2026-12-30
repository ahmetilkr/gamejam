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
const day = new Intl.DateTimeFormat("tr-TR", { dateStyle: "full", timeZone: "Europe/Istanbul" });
export const formatDay = (date: Date) => day.format(date);
const time = new Intl.DateTimeFormat("tr-TR", { timeStyle: "short", timeZone: "Europe/Istanbul" });
export const formatTime = (date: Date) => time.format(date);
const stopTime = new Intl.DateTimeFormat("tr-TR", { weekday: "long", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Istanbul" });
/** "Cumartesi 04.00" */
export function formatStopTime(date: Date | number) {
  const part = (type: string) => stopTime.formatToParts(date).find((p) => p.type === type)?.value;
  return `${part("weekday")} ${part("hour")}.${part("minute")}`;
}
const dayMonth = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "long", timeZone: "Europe/Istanbul" });
export const formatDayMonth = (date: Date | number) => dayMonth.format(date);
/** "12-14 Şubat" veya "30 Ocak - 2 Şubat". */
export function formatDayRange(start: Date, end: Date) {
  const [from, to] = [formatDayMonth(start), formatDayMonth(end)];
  const [day, month] = from.split(" ");
  if (from === to) return to;
  return to.endsWith(` ${month}`) ? `${day}-${to}` : `${from} - ${to}`;
}
const lira = new Intl.NumberFormat("tr-TR", { style: "currency", currency: "TRY" });
export const formatMoney = (amount: number | string) => lira.format(Number(amount));
export const formatMinutes = (minutes: number) => [Math.floor(minutes / 60) && `${Math.floor(minutes / 60)} sa`, minutes % 60 && `${minutes % 60} dk`].filter(Boolean).join(" ") || "0 dk";

export const ATTENDANCE_LABELS = { present: "Geldi", late: "Geç geldi", excused: "Mazeretli", absent: "Gelmedi" } as const;
export const EARNING_STATUS_LABELS = { pending: "Ödeme bekliyor", approved: "Onaylandı", paid: "Ödendi" } as const;
export const MATERIAL_TYPE_LABELS = { note: "Not", presentation: "Sunum", document: "Belge", source_code: "Kaynak kodu", video: "Video", link: "Bağlantı", other: "Diğer" } as const;
export const PAY_UNIT_LABELS = { hour: "saat", session: "oturum" } as const;
const dateOnly = new Intl.DateTimeFormat("tr-TR", { dateStyle: "medium", timeZone: "Europe/Istanbul" });
export const formatDate = (date: Date) => dateOnly.format(date);
export const formatBytes = (bytes: number) => (bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toLocaleString("tr-TR", { maximumFractionDigits: 1 })} MB`);

export const INPUT_KIND_LABELS = { concept: "Kavram", color: "Renk", sentence: "Kısa cümle" } as const;
export const TASK_STATUS_LABELS = { todo: "Yapılacak", in_progress: "Yapılıyor", done: "Bitti" } as const;
export const SUPPORT_STATUS_LABELS = { open: "Bekliyor", in_progress: "İlgileniliyor", resolved: "Çözüldü" } as const;
export const GAME_STATUS_LABELS = { draft: "Taslak", submitted: "Teslim edildi", published: "Yayında", unpublished: "Yayından kaldırıldı" } as const;
export const TEAM_CHANGE_LABELS = { added: "eklendi", removed: "çıkarıldı", transferred: "başka takıma geçti", left: "etkinlikten ayrıldı" } as const;
export const TIE_BREAKER_LABELS = { criterion: "Ağırlığı en yüksek kriterin puanı", public_votes: "Halk oyu", shared: "Sıra paylaşılır" } as const;
export const formatScore = (value: number | string) => Number(value).toLocaleString("tr-TR", { maximumFractionDigits: 2 });

export const MEDIA_VISIBILITY_LABELS = { event_members: "Yalnızca etkinliktekiler", public: "Herkese açık", private: "Yalnızca organizatörler ve ben" } as const;
export const MEDIA_STATUS_LABELS = { pending: "Onay bekliyor", approved: "Yayında", rejected: "Kaldırıldı" } as const;
export const SUPPORT_KIND_LABELS = { cash: "Nakdi", in_kind: "Ayni" } as const;
export const DIRECTION_LABELS = { income: "Gelir", expense: "Gider" } as const;
export const MEAL_LABELS = { breakfast: "Kahvaltı", lunch: "Öğle yemeği", dinner: "Akşam yemeği", snack: "Ara ikram" } as const;
export const toOptions = (labels: Record<string, string>) => Object.entries(labels).map(([value, label]) => ({ value, label }));
