import { can, type Actor } from "@/modules/auth/authorization";

export type NavigationItem = { href: string; label: string; group: string };

/** Etkinlik menüsü. Grup, sokaktaki durağın adıdır (`STOPS`); kalanlar her zaman açık bölümlerdir. Yalnızca görünürlüğü belirler; her sayfa yetkisini ayrıca denetler. */
export function eventNavigation(actor: Actor, eventId: string): NavigationItem[] {
  const scope = { eventId };
  const manages = can(actor, "event.manage", scope);
  const competes = can(actor, "competition.manage", scope);
  const participates = can(actor, "event.participate", scope);
  const views = can(actor, "event.view", scope);
  const reviews = can(actor, "applications.review", scope);
  const items: [group: string, segment: string, label: string, visible: boolean][] = [
    ["Başvuru", "basvurular", "Başvurular", reviews],
    ["Başvuru", "basvuru-formu", "Başvuru formu", manages],
    ["Kabul", "kabul", "Kabul", reviews],
    ["Kamp", "program", "Program", views],
    ["Kamp", "egitimler", "Eğitimler", views],
    ["Kamp", "devam", "Devam", can(actor, "training.manage", scope) || participates],
    ["Kamp", "hakedis", "Hakediş", can(actor, "payroll.manage", scope) || can(actor, "training.teach", scope)],
    ["Takımlar", "takimlar", "Takımlar", views],
    ["Takımlar", "girdiler", "Yaratıcı girdiler", competes || participates],
    ["Game Jam", "yarisma", "Game Jam", views],
    ["Game Jam", "destek", "Destek", can(actor, "support.answer", scope)],
    ["Jüri", "degerlendirme", "Değerlendirmem", can(actor, "jury.evaluate", scope)],
    ["Jüri", "juri", "Jüri ve sonuçlar", competes],
    ["Yayın", "medya", "Medya", views],
    ["Yayın", "duyurular", "Duyurular", views],
    ["Yayın", "sertifikalar", "Sertifikalar", manages],
    ["Kurulum", "genel", "Genel", manages],
    ["Kurulum", "takvim", "Tarihler", manages],
    ["Kurulum", "ayarlar", "Ayarlar", manages],
    ["Kurulum", "tema", "Tema", manages],
    ["Kurulum", "sss", "Sorular", manages],
    ["Kaynaklar", "sponsorlar", "Sponsorlar", manages],
    ["Kaynaklar", "butce", "Bütçe", manages],
    ["Kaynaklar", "envanter", "Ekipman ve alan", manages],
    ["Kaynaklar", "gorevler", "Görevler", manages],
    ["Kaynaklar", "e-postalar", "E-postalar", manages],
    ["Raporlar", "raporlar", "Raporlar", manages],
    ["Ekip", "ekip", "Ekip", can(actor, "event.team.view", scope)],
  ];
  return items.filter(([, , , visible]) => visible).map(([group, segment, label]) => ({ group, label, href: `/etkinlikler/${eventId}/${segment}` }));
}
