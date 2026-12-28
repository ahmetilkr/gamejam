import { can, type Actor } from "@/modules/auth/authorization";

/** Etkinlik menüsü. Yalnızca görünürlüğü belirler; her sayfa yetkisini ayrıca denetler. */
export function eventNavigation(actor: Actor, eventId: string) {
  const manages = can(actor, "event.manage", { eventId });
  const items: [segment: string, label: string, visible: boolean][] = [
    ["genel", "Genel", manages],
    ["takvim", "Tarihler", manages],
    ["ayarlar", "Ayarlar", manages],
    ["tema", "Tema", manages],
    ["sss", "Sorular", manages],
    ["basvuru-formu", "Başvuru formu", manages],
    ["basvurular", "Başvurular", can(actor, "applications.review", { eventId })],
    ["kabul", "Kabul", can(actor, "applications.review", { eventId })],
    ["program", "Program", can(actor, "event.view", { eventId })],
    ["egitimler", "Eğitimler", can(actor, "event.view", { eventId })],
    ["devam", "Devam", can(actor, "training.manage", { eventId }) || can(actor, "event.participate", { eventId })],
    ["hakedis", "Hakediş", can(actor, "payroll.manage", { eventId }) || can(actor, "training.teach", { eventId })],
    ["e-postalar", "E-postalar", manages],
    ["ekip", "Ekip", can(actor, "event.team.view", { eventId })],
  ];
  return items.filter(([, , visible]) => visible).map(([segment, label]) => ({ href: `/etkinlikler/${eventId}/${segment}`, label }));
}
