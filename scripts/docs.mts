import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { getTableConfig, PgTable } from "drizzle-orm/pg-core";
import * as schema from "../src/db/schema";

// Koddan okunan belge bölümlerini yeniden yazar: docs/er-diyagrami.md, docs/yetki-matrisi.md, docs/api.md, docs/performans-raporu.md.
const notice = "Bu dosyayı `npm run docs` üretir; elle değiştirme.";
const read = (file: string) => readFileSync(file, "utf8").replaceAll("\r\n", "\n");

// 1. ER diyagramı: her şema dosyası ayrı çizilir, 87 tablo tek çizimde okunmaz.
const TITLES: Record<string, string> = {
  accounts: "Hesap ve yetki", events: "Etkinlik ve ayarlar", applications: "Başvuru, seçim ve kabul", trainings: "Eğitim ve hakediş", attendance: "Yoklama", teams: "Yaratıcı girdi ve takım", jam: "Game Jam ve oyun",
  jury: "Jüri, sonuç ve oylama", communication: "Duyuru, bildirim, e-posta ve işler", media: "Medya", certificates: "Belgeler", resources: "Sponsor, bütçe, kaynak ve arşiv", files: "Dosyalar", audit: "Denetim kaydı",
};
const tables = (Object.values(schema) as unknown[]).filter((x): x is PgTable => x instanceof PgTable).map((t) => getTableConfig(t));
const fileOf = (name: string) => Object.keys(TITLES).find((f) => read(`src/db/schema/${f}.ts`).includes(`pgTable("${name}"`))!;
const simpleType = (type: string) => type.replace(/\(.*\)/, "").replace(/ with time zone/, "tz").replaceAll(" ", "_");
const er = Object.entries(TITLES).flatMap(([file, title]) => {
  const own = tables.filter((t) => fileOf(t.name) === file).sort((a, b) => a.name.localeCompare(b.name));
  const relations = own.flatMap((t) => t.foreignKeys.map((fk) => {
    const { columns, foreignTable } = fk.reference();
    // Birleşik anahtarda event_id ikinci sütundur; ilişkiyi ilk sütun anlatır.
    const column = columns[0];
    const isUnique = column.isUnique || column.primary || t.primaryKeys.some((p) => p.columns.length === 1 && p.columns[0].name === column.name);
    return `    ${getTableConfig(foreignTable).name} ${column.notNull ? "||" : "|o"}--${isUnique ? "o|" : "o{"} ${t.name} : "${column.name}"`;
  }));
  const boxes = own.map((t) => [`    ${t.name} {`, ...t.columns.map((c) => {
    const isForeign = t.foreignKeys.some((fk) => fk.reference().columns.some((x) => x.name === c.name));
    const key = [c.primary && "PK", isForeign && "FK", c.isUnique && "UK"].filter(Boolean).join(", ");
    return `        ${simpleType(c.getSQLType())} ${c.name}${key ? ` ${key}` : ""}`;
  }), "    }"].join("\n"));
  return [`## ${title}`, "", `Kaynak: \`src/db/schema/${file}.ts\`, ${own.length} tablo.`, "", "```mermaid", "erDiagram", ...new Set(relations), ...boxes, "```", ""];
});
writeFileSync("docs/er-diyagrami.md", ["# ER diyagramı", "", notice, "", `${tables.length} tablo, modüllere ayrılmış çizimler halinde. Ana ilişkilerin tek sayfalık özeti ve kararlar [veri modeli](veri-modeli.md) belgesindedir. Çizgide kutusu görünmeyen tablo başka bölümdedir.`, "", ...er].join("\n"));

// 2. Yetki matrisi: tarayıcı testinin denetlediği dosyadan okunur.
const ROLES = { yonetici: "Sistem yöneticisi", organizator: "Organizatör", egitmen: "Eğitmen", "yardimci-egitmen": "Yardımcı eğitmen", juri: "Jüri", katilimci: "Katılımcı", "rolu-olmayan": "Rolü olmayan hesap" };
const matrix = JSON.parse(read("tests/e2e/access-matrix.json")) as Record<string, string[]>;
const rules = [...read("src/modules/auth/authorization.ts").matchAll(/^ {2}"([\w.]+)": \(actor[^)]*\) => ([^]*?),\n(?= {2}"|\};)/gm)];
const RULE_ROLES: [string, RegExp][] = [["Sistem yöneticisi", /isSystemAdmin/], ["Organizatör", /"organizer"/], ["Eğitmen", /"instructor"/], ["Yardımcı eğitmen", /"assistant_instructor"/], ["Jüri", /"jury"/], ["Katılımcı", /"participant"/]];
const MEANINGS: Record<string, string> = {
  "users.manage": "Hesap açma, pasifleştirme, bölüm listesi, denetim kaydı", "events.viewAll": "Bütün etkinlikleri görme", "event.view": "Etkinliğe girme", "events.create": "Etkinlik açma", "event.manage": "Ayarlar, tema, duyuru, belge, kaynak, bütçe, rapor",
  "applications.review": "Başvuru okuma, puanlama, seçim, davet", "event.team.view": "Ekip listesi", "event.participate": "Kendi yoklaması, girdisi, takımı ve oyunu", "training.manage": "Eğitim ve oturum yönetimi, yoklama düzeltme", "training.teach": "Atandığı eğitimde materyal, yoklama, süre bildirme",
  "payroll.manage": "Tarife, süre onayı, ödeme", "competition.manage": "Takım, tema, süre, oyun yayını, jüri ve sonuç", "support.answer": "Destek isteklerini cevaplama", "jury.evaluate": "Oyun puanlama", "event.role.manage": "Rol verme (organizatör yalnızca eğitmen, yardımcı eğitmen, jüri)", "session.revoke": "Oturum kapatma (yalnızca kendisininki)",
};
writeFileSync("docs/yetki-matrisi.md", [
  "# Yetki matrisi", "", notice, "",
  "Yetki iki yerde denetlenir: sayfa açılırken ve işi yapan modül fonksiyonunda. Yazılmamış yetki reddedilir. Sahiplik gerektiren durumlar (kendi takımı, kendi hakedişi, atandığı eğitim) ayrıca veritabanından doğrulanır. Rolü iptal edilen veya pasifleştirilen kişi bir sonraki isteğinde yetkisini kaybeder.", "",
  "## Yetkiler", "", "Kaynak: `src/modules/auth/authorization.ts`.", "", `| Yetki | Kapsamı | ${RULE_ROLES.map(([r]) => r).join(" | ")} |`, `|---|---|${RULE_ROLES.map(() => ":-:|").join("")}`,
  ...rules.map(([, name, body]) => `| \`${name}\` | ${MEANINGS[name] ?? ""} | ${name === "session.revoke" ? RULE_ROLES.map(() => "kendi").join(" | ") : RULE_ROLES.map(([, test]) => (test.test(body) || (name === "event.view" && /hasRole\(actor, eventId\)/.test(body)) ? "✓" : "")).join(" | ")} |`), "",
  "## Sayfalar ve dosya adresleri", "", "Tarayıcı testi (`tests/e2e/quality.spec.ts`) her adresi yedi rolle ve girişsiz açar. Boş hücre 404 demektir: yetkisiz sayfa ile olmayan sayfa aynı görünür. Girişsiz ziyaretçi bu adreslerin hiçbirini açamaz, giriş sayfasına yönlendirilir. Dosya, belge ve takım satırlarında örnek bir kayıt denenir; sonuç o kaydın sahibine göre değişir.", "",
  `| Adres | ${Object.values(ROLES).join(" | ")} |`, `|---|${Object.keys(ROLES).map(() => ":-:|").join("")}`,
  ...Object.entries(matrix).map(([path, roles]) => `| \`${path}\` | ${Object.keys(ROLES).map((r) => (roles.includes(r) ? "✓" : "")).join(" | ")} |`), "",
].join("\n"));

// 3. API: HTTP adresleri elle açıklanır, sunucu işlemleri koddan listelenir.
const actionFiles = readdirSync("src/app", { recursive: true, encoding: "utf8" }).map((f) => `src/app/${f.replaceAll("\\", "/")}`).filter((f) => f.endsWith("actions.ts")).sort();
const actions = actionFiles.map((file) => ({ file, list: [...read(file).matchAll(/export (?:const (\w+) = (member|public)Action|async function (\w+))/g)].map((m) => ({ name: m[1] ?? m[3], isPublic: m[2] === "public" })) }));
const HTTP: [string, string, string, string][] = [
  ["POST", "/api/dosyalar?amac=&etkinlik=&ad=", "Dosya yükler; gövde ham dosyadır. `201 { token, name, sizeBytes }`", "Amaca göre rol; transkript girişsiz, yalnızca başvuru süresinde"],
  ["GET", "/api/dosyalar/{id}?g=320|640|1280", "Dosyayı veya küçültülmüş görseli verir; video için `Range` destekler", "Dosyanın bağlı olduğu kayda göre"],
  ["GET", "/api/belgeler/{id}", "Belgenin PDF'i", "Belge sahibi veya organizatör"],
  ["GET", "/etkinlik/{slug}/takvim.ics", "Etkinlik takvimi", "Yayındaki etkinlik için herkes"],
  ["GET", "/etkinlikler/{id}/basvurular/disa-aktar", "Başvurular, CSV", "Organizatör"], ["GET", "/etkinlikler/{id}/devam/disa-aktar", "Devam özeti, CSV", "Organizatör"],
  ["GET", "/etkinlikler/{id}/hakedis/disa-aktar", "Hakediş, CSV", "Organizatör; eğitmen yalnızca kendisininki"], ["GET", "/etkinlikler/{id}/butce/disa-aktar", "Maliyet raporu, CSV", "Organizatör"],
  ["GET", "/etkinlikler/{id}/raporlar/disa-aktar?tur=csv|xlsx|pdf&rapor=", "Yönetim raporları", "Organizatör"], ["GET", "/karsilastirma/disa-aktar?tur=csv|xlsx|pdf", "Etkinlik karşılaştırması", "Organizatör; yalnızca yönettiği etkinlikler"],
  ["GET", "/etkinlikler/{id}/sertifikalar/onizleme?tur=", "Örnek belge, PDF", "Organizatör"], ["GET", "http://127.0.0.1:3001/{dosya}/{süre.imza}/{yol}", "HTML5 oyun dosyası (ayrı sunucu)", "6 saat geçerli imzalı adres"],
];
writeFileSync("docs/api.md", [
  "# API belgesi", "", notice, "",
  "Uygulamanın dışarıya açık, sürümlü bir REST API'si yoktur; tek istemcisi kendi arayüzüdür. İki tür uç vardır: dosya veren HTTP adresleri ve Next.js sunucu işlemleri (Server Action). İkisinde de kimlik, tarayıcıdaki `__Host-session` çereziyle belirlenir (yerel geliştirmede `session`).", "",
  "## HTTP adresleri", "", "| Yöntem | Adres | Ne yapar | Kim |", "|---|---|---|---|", ...HTTP.map((r) => `| ${r[0]} | \`${r[1].replaceAll("|", "\\|")}\` | ${r[2].replaceAll("|", "\\|")} | ${r[3]} |`), "",
  "| Yanıt | Anlamı |", "|---|---|", "| 400 | Eksik veya geçersiz alan |", "| 403 | Yükleme yetkisi yok |", "| 404 | Kayıt yok veya görme yetkisi yok; ikisi ayırt edilmez |", "| 413 | Boyut veya depolama sınırı aşıldı |", "| 422 | Dosya içeriği reddedildi |", "| 429 | İstek sınırı aşıldı; `Retry-After` başlığı saniye verir |", "| 500 | Beklenmeyen hata; ayrıntı yalnızca sunucu kaydında |", "",
  "## Sunucu işlemleri", "", "Hepsi aynı kaynaktan gelen `POST` isteğidir ve `src/server/action.ts` içinden geçer: kaynak denetimi, oturum, zod ile alan doğrulama, modülde yetki, güvenli hata iletisi. Sonuç `{ status, message, fieldErrors, values }` biçimindedir; şifre ve belirteç alanları geri dönmez.", "",
  ...actions.flatMap(({ file, list }) => [`### \`${file.replace("src/app/", "")}\``, "", ...list.map((a) => `- \`${a.name}\`${a.isPublic ? " (giriş gerekmez)" : ""}`), ""]),
].join("\n"));

// 4. Performans: `npm run measure` çıktısından.
const performance = JSON.parse(read("docs/raporlar/performans.json")) as { tarih: string; esZamanliIstemci: number; sonuclar: ({ sayfa: string } & Record<"tekP50" | "tekP95" | "yukP50" | "yukP95" | "istekSaniye" | "kb", number>)[] };
writeFileSync("docs/performans-raporu.md", [
  "# Performans raporu", "", `${notice} Ölçüm \`npm run measure\` ile yapılır.`, "",
  `Ölçüm zamanı: ${new Date(performance.tarih).toLocaleString("tr-TR", { timeZone: "Europe/Istanbul" })}. Üretim derlemesi, test veritabanı, aynı bilgisayardaki istemci. Ağ gecikmesi yoktur; gerçek sunucuda süreler farklı çıkar.`, "",
  `"Tek" sütunları art arda 20 istek, "yük" sütunları ${performance.esZamanliIstemci} istemcinin 2,5 saniye boyunca aralıksız isteğidir. p95, isteklerin %95'inin altında kaldığı süredir.`, "",
  "| Sayfa | Tek p50 (ms) | Tek p95 (ms) | Yük p50 (ms) | Yük p95 (ms) | İstek/sn | Boyut (KB) |", "|---|--:|--:|--:|--:|--:|--:|",
  ...performance.sonuclar.map((r) => `| ${r.sayfa} | ${r.tekP50} | ${r.tekP95} | ${r.yukP50} | ${r.yukP95} | ${r.istekSaniye} | ${r.kb} |`), "",
  "## Alınan önlemler", "",
  "- Başvuru, kullanıcı, medya ve denetim listeleri sunucuda sayfalanır, süzülür ve sıralanır.", "- Yabancı anahtarlar ve sık süzülen sütunlar indekslidir; Türkçe arama `tr-x-icu` harf sırasıyla veritabanında yapılır.", "- Görseller WebP'ye çevrilir, üç genişlikte üretilip saklanır, ekrana yaklaşınca yüklenir. Herkese açık dosyalar tarayıcıda bir yıl önbellekte kalır.",
  "- HTML5 oyun ancak \"Tarayıcıda oyna\" düğmesine basılınca yüklenir. Her sayfa yalnızca kendi betiğini indirir.", "- Oturum ve kişi bilgisi aynı istekte bir kez okunur; istekler arasında saklanmaz, çünkü yetki iptali hemen etkili olmalıdır.", "",
  "## Bilinen yavaş noktalar", "", "- 3000 başvurulu liste ve raporlar, 20 kişi aynı anda sürekli yenilerse saniyenin altında ama belirgin yavaşlar. Bu sayfaları yalnızca organizatörler açtığı için ek önbellek konmadı.", "- İçerik güvenliği ilkesinin istek başına değeri yüzünden sayfalar önceden üretilip saklanamaz; her istek sunucuda çizilir.", "",
].join("\n"));
console.log(`Belgeler yazıldı: ${tables.length} tablo, ${rules.length} yetki, ${Object.keys(matrix).length} adres, ${actions.flatMap((a) => a.list).length} işlem.`);
