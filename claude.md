# Proje Rehberi: Hangi Dosya Ne İşe Yarıyor

Bu dosya projenin haritasıdır. Bir görev veya düzeltme için önce buraya bakılır, sonra doğrudan ilgili dosya açılır.

## Çalışma kuralları

1. Bütün projeyi tarama. Önce aşağıdaki tablolardan ilgili dosyayı bul, yalnızca onu ve bağlı olduğu dosyaları aç.
2. Yapılacak iş `agent.md` içindedir. Madde koduyla ara (örneğin `05.3`), dosyanın tamamını okuma.
3. Dosya eklendiğinde, silindiğinde, taşındığında veya görevi değiştiğinde bu haritayı aynı iş içinde güncelle.
4. Bir madde çalışır durumda ve denenmişse `agent.md`'de `[x]` yap.
5. Haritadaki bilgi gerçek dosyayla uyuşmuyorsa dosya doğrudur; haritayı düzelt.
6. Şifre, anahtar veya gerçek öğrenci verisi bu dosyaya da koda da yazılmaz.

## Şu anki durum

Bütün modüller (01–20) çalışıyor ve denendi; sürüm 1.2.0 yayın adayı. VPS'te Docker ile çalışıyor ve HTTPS ile herkese açık (`docs/kurulum.md`); orada e-posta hesabı henüz yazılmadı. GitHub deposu herkese açık; sunucu parolası ve canlı ayarlar yazılmaz. Yerelde e-posta Gmail ile gerçekten gidiyor (hesap `.env` içinde); dosyalar yerel diskte. Açık kalan maddeler `agent.md` içinde `[ ]` olarak durur. Eksikler: `docs/sinirliliklar.md`.

## Dosya haritası

| Dosya | Ne işe yarıyor | Ne zaman açılır |
|---|---|---|
| `agent.md` | PDF'ten çıkarılmış, kodlu ve tikli yapılacaklar listesi; puan tablosu ve değerlendirme kuralları | Göreve başlarken, bitince tik atarken |
| `claude.md` | Bu harita ve çalışma kuralları | Her işin başında |
| `docs/veri-modeli.md` | Tablolar, ilişkiler (ER diyagramı), kısıtlar, kritik senaryoların veritabanı çözümü, onaylanan kararlar | Tablo, migrasyon veya sorgu işlerinde |
| `README.md`, `CHANGELOG.md` | Projenin tanıtımı ve sürüm notları | Yeni sürüm veya komut değişince |
| `docs/kurulum.md`, `mimari.md`, `guvenlik.md`, `yedekleme.md`, `sinirliliklar.md` | Elle yazılan belgeler | Konusu değişince |
| `docs/er-diyagrami.md`, `yetki-matrisi.md`, `api.md`, `performans-raporu.md` | `npm run docs` ile koddan üretilir (`scripts/docs.mts`) | Tablo, yetki veya işlem değişince komutu çalıştır |
| `docs/test-raporu.md` | `npm run test:report` üretir (`scripts/test-report.mts`) | Aşama sonunda |
| `docs/savunma-notlari.md` | Savunmada sorulacaklar ve canlı değişiklik provası (S.1–S.4) | Savunmaya hazırlanırken |
| `.env` | Yerel bağlantı bilgileri ve şifreler (`DATABASE_URL`, `TEST_DATABASE_URL`, `POSTGRES_ADMIN_PASSWORD`); repoya girmez, içeriği hiçbir yere kopyalanmaz | Bağlantı sorunu olursa |
| `.env.example` | `.env` için gerçek değer içermeyen şablon | Yeni bir ayar değişkeni eklenince |
| `.gitignore` | Git'e girmeyecek dosyalar (`.env`, `.env.*`, `node_modules`, derleme çıktıları) | Yeni bir gizli veya üretilen dosya türü çıkınca |
| `src/app/(hesap)/`, `src/components/login/` | Giriş, doğrulama kodu, hesap aç, şifremi unuttum, şifre belirle sayfaları ve işlemleri; hepsi atari makinesinin ekranında açılır. `login-cabinet` yerleşim ve olaylar, `login-scene` çizim, tabela ve gövde `arcade/cabinet` ile ortak. Test `tests/e2e/login.spec.ts` | Giriş ekranı işlerinde |
| `src/app/(uygulama)/` | Giriş isteyen sayfalar (panel, profil, kullanıcılar, ekip) ve `actions.ts` işlemleri | Ekran işlerinde |
| `src/app/gelistirme/e-postalar/` | Kuyruktaki e-postaları gösterir; yalnızca `npm run dev` altında açılır | Yerelde bağlantı görmek için |
| `src/app/globals.css`, `src/components/` | Renkler, ortak form alanı, düğme, onay ve sayfa başlığı | Görünüm ve ortak bileşen işlerinde |
| `src/app/page.tsx`, `src/components/home/` | Ana sayfa: etkinlik kartları, mevsim çizimi, süreç çizgisi, görünüm ve durdur düğmeleri; verisi `src/modules/events/home-page.ts` | Ana sayfa işlerinde |
| `src/components/arcade/` | Atari makinesi ve oyunu: `characters` on karakterin özellikleri, `fight` kurallar, `fight-view` dövüşçü çizimi, `street` arka plan, `cabinet` makine, `arcade-game` saat ve klavye, `arcade-hero` ve `character-select` React bileşenleri; testler `tests/unit/arcade-fight.test.ts`, `tests/e2e/home.spec.ts` | Ana sayfadaki oyun değişince |
| `src/components/event-home/` | Etkinliğin genel sayfası ile arşiv sayfasının renkli kutuları; satırları `tile-spans.ts` doldurur, renkler temadan ve mevsimden gelir | Etkinlik sayfası işlerinde |
| `src/components/street/`, `src/app/(uygulama)/uygulama.module.css` | Giriş yapılan ekranlar: `street-map` duraklar ve yürüyen karakter, `stop-panel` seçili durağın sayfaları, `street-greeting` panelin üstü, `event-list` paneldeki ağaçlı etkinlik listesi, `inbox` bildirimler, `certificate-shelf` belgeler (ikisinin düzeni `menu.module.css`, mevsim renkleri ve sahnesi `seasons.module.css`), `walker-row` profilde karakter seçimi, `walker*` karakter seçimi (çerezde durur); durak hesabı `src/modules/events/street.ts`, verisi `etkinlikler/[eventId]/event-street.ts`; ortak tablo, form ve düğme görünümü `uygulama.module.css`, puan düğmeleri `score-field`. Testler `tests/unit/street.test.ts`, `tests/e2e/street.spec.ts`, `tests/e2e/own-pages.spec.ts` | Panel, etkinlik menüsü veya yönetim ekranlarının görünümü değişince |
| `src/components/archive/`, `application/`, `gallery/` | Arşivdeki kartuş rafı ve televizyon; başvurudaki mevsim bahçesi, rol alanı, karakter seçimi ve oyuncu kartı (karakter formla gönderilmez); galerideki zaman çizgisi (yerleşim `src/modules/media/timeline.ts`, test `tests/unit/timeline.test.ts`) | Bu üç ekran değişince |
| `docs/gorsel-kaynaklari.md` | Hazır çizimlerin ve yazı tiplerinin kaynağı ve lisansı | Yeni görsel eklenince |
| `src/lib/motion.ts`, `use-color-scheme.ts` | "Durdur" seçimi ve açık/koyu görünüm (seçim yapılmamışsa koyu) | Yeni animasyon yazarken |
| `src/server/request.ts` | Çerez, oturumdaki kişi, sayfa yetkisi, IP ve CSRF denetimi | Yeni sayfa yazarken |
| `src/server/action.ts` | Bütün yazma işlemlerinin geçtiği yer: `memberAction`, `publicAction` | Yeni işlem yazarken |
| `src/modules/auth/authorization.ts` | Yetki kuralları; yazılmayan yetki reddedilir | Yeni yetki gerekince |
| `src/proxy.ts`, `src/server/content-security-policy.ts`, `request-limit.ts` | İçerik güvenliği başlığı ve dakikalık istek sınırı | Yeni dış kaynak veya sınır gerekince |
| `scripts/backup.mts`, `restore.mts`, `pg-tools.mts` | Yedek alma ve geri yükleme | Yedekleme işlerinde |
| `deploy/` | Yayındaki kurulum: `Dockerfile`, `compose.yaml` (veritabanı, site, arka plan süreci), `guncelle.sh` derleme ve yenileme, `ayar-uret.sh` gizli ayarlar, `eposta-ayarla.sh` Gmail hesabı, `yedek.sh` ve `yedek-zamanla.sh` gece yedeği, `nginx.conf.example` yöneticiye örnek | Yayın işlerinde |
| `scripts/server.mts`, `src/server/host-routing.ts` | Yayındaki sunucu: uygulama ve oyunlar tek kapıda, alan adına göre ayrılır. Test `tests/unit/host-routing.test.ts` | Yayın sunucusu değişince |
| `scripts/deploy.mts` | Commit edilmiş kodu sunucuya gönderip siteyi yeniler (`npm run yayinla`) | Yayınlama değişince |
| `scripts/dev.mts`, `warm-routes.mts` | `npm run dev` ve `npm run hizli`; `warm-routes` geliştirmede sayfaları açılıştan sonra arka planda hazırlar. Test `tests/unit/warm-routes.test.ts` | Açılış veya geliştirme hızı değişince |
| `scripts/measure.mts` | Performans ölçümü (test veritabanı) | Yavaşlık şüphesinde |
| `scripts/seed.mts`, `demo-accounts.mts` (hesaplar ve şifre satırları), `demo-events.mts`, `demo-media.mts` | Demo hesaplar ve üç örnek etkinlik (yalnızca yerel `_dev`) | Örnek veri işlerinde |
| `src/modules/<modül>/` | İş mantığı; arayüzden ve tablolardan ayrı | İş kuralı işlerinde |
| `src/db/schema/` | Tablo tanımları, modül başına bir dosya; `_shared.ts` ortak sütunlar, `index.ts` hepsini toplar | Tablo veya kısıt değişince |
| `src/db/client.ts` | Veritabanı bağlantısı (`getDb`) ve transaction tipi | Sorgu yazarken |
| `src/env.ts`, `src/instrumentation.ts` | Ortam değişkeni doğrulaması; sunucu açılırken çalışır | Yeni bir ayar değişkeni eklenince |
| `src/lib/name-search.ts` | Kullanıcı ve başvuru listelerinde Türkçe harf duyarsız arama | Kişi adıyla arama yazarken |
| `src/lib/` | İş kuralı hataları, form şemaları, etiketler, güvenli hata kaydı | Ortak yardımcı gerekince |
| `drizzle/` | Üretilen SQL migrasyonları; uygulanmış dosya değiştirilmez, yenisi eklenir | Migrasyon işlerinde |
| `drizzle.config.ts`, `scripts/migrate.mts` | Migrasyon üretme ayarı ve uygulama betiği | Migrasyon akışı değişince |
| `tests/e2e/`, `playwright.config.ts` | Tarayıcı testleri; `support.ts` giriş yardımcıları, `servers.mts` HTTP ve HTTPS test sunucuları, `ports.ts` kapılar | Ekran akışı test edilirken |
| `src/server/event-page.ts` | Etkinlik sayfalarının ortak yetki girişi | Etkinliğe yeni sayfa eklenince (menü: `event-navigation.ts`) |
| `tests/unit/`, `tests/db/` | Kural testleri ve gerçek veritabanı testleri; `tests/setup/` hazırlık ve sentetik veri | Test yazarken |
| `package.json`, `tsconfig.json`, `eslint.config.mjs`, `next.config.ts`, `vitest.config.mts` | Paketler ve araç ayarları | Paket veya araç ayarı değişince |
| `AGENTS.md` | Next.js'in kendi ürettiği not: kod yazmadan önce `node_modules/next/dist/docs/` okunur (`agent.md` ile karıştırma) | Next.js kodu yazarken |

Ödev metninin aslı olan `Game_Jam_Donem_Projesi.pdf` bu klasörde değil, Claude projesinin dosyalarındadır. Maddeler `agent.md`'de olduğu için yalnızca şüphe olursa açılır.

## Modül haritası

Bir modül yazıldıkça "Dosyalar" sütunu gerçek yollarla doldurulur. `-` henüz dosya olmadığını gösterir.

| Modül | agent.md bölümü | Dosyalar |
|---|---|---|
| Kullanıcı ve yetki yönetimi | 01 | `src/modules/users/`, `src/modules/events/team-roles.ts`, `src/app/(uygulama)/` |
| Etkinlik ve görsel tema | 02 | `src/modules/events/` (`panel` role göre bekleyen işler, `management`, `configuration`, `theme-options`, `public-page`, `event-guard`), `src/app/(uygulama)/etkinlikler/[eventId]/`, `src/app/etkinlik/[slug]/`; test `tests/db/event-management.test.ts`, `tests/e2e/event-setup.spec.ts` |
| Başvuru formu ve doğrulama | 03 | `src/modules/applications/` (`submission`, `form-fields`, `departments`, `application-period`), `src/app/etkinlik/[slug]/basvur/`, `src/app/basvurum/`; test `tests/db/applications.test.ts`, `tests/e2e/application-flow.spec.ts` |
| Aday değerlendirme ve seçim | 04 | `src/modules/applications/` (`criteria`, `evaluation`, `github`), `src/modules/admissions/selection.ts`; ekranlar `etkinlikler/[eventId]/basvurular`, `kabul` |
| Kabul ve katılım onayı | 05 | `src/modules/admissions/` (`invitations`, `seats`), `src/app/(uygulama)/panel/invitation-list.tsx`; test `tests/db/admissions.test.ts` |
| Eğitim kampı | 06 | `src/modules/trainings/` (`program` eğitim ve oturum, `content` materyal/soru/değerlendirme, `training-access` yetki); ekranlar `program`, `egitimler`; test `tests/db/trainings.test.ts`, `tests/e2e/camp.spec.ts` |
| Eğitmen ücretleri ve hakediş | 07 | `src/modules/payroll/` (`payroll` tarife, onay, ödeme, düzeltme; `earning-amount` tutar hesabı); ekran `hakedis`; test `tests/db/payroll.test.ts` |
| Yoklama ve devam | 08 | `src/modules/attendance/attendance.ts`; ekranlar `oturumlar/[sessionId]`, `devam`, `src/app/(uygulama)/yoklama/`; test `tests/db/attendance.test.ts` |
| Yaratıcı girdiler | 09 | `src/modules/teams/creative-inputs.ts`; ekran `girdiler`; test `tests/db/teams.test.ts` |
| Takım oluşturma | 10 | `src/modules/teams/` (`generator` saf üretim algoritması, `generation` ön izleme/uygulama/taşıma, `workspace` çalışma alanı, `team-access` üyelik), `src/modules/participants/withdraw.ts` ayrılma; ekran `takimlar`; test `tests/unit/teams.test.ts`, `tests/db/teams.test.ts` |
| Game Jam süreci | 11 | `src/modules/jam/` (`jam` tema/uzatma/izleme, `deadline` teslim zamanı, `support` destek); ekranlar `yarisma`, `destek`; test `tests/db/games.test.ts` |
| Oyun teslim ve yayınlama | 12 | `src/modules/games/` (`games` teslim ve yayın, `html5` imzalı adres ve arşivden okuma, `game-server` ayrı kökendeki sunucu), `scripts/games-server.mts`; ekranlar `takimlar/[teamId]/oyun`, `src/app/oyun/`, `src/app/etkinlik/[slug]/oyunlar`; test `tests/e2e/jam.spec.ts` |
| Jüri değerlendirmesi | 13 | `src/modules/jury/` (`jury-criteria`, `evaluations`, `results`), `src/modules/voting/`, `src/modules/users/registration.ts` izleyici hesabı; ekranlar `juri`, `degerlendirme`, `src/app/etkinlik/[slug]/sonuclar`, `src/app/(hesap)/kayit`; test `tests/db/jury.test.ts`, `tests/unit/ranking.test.ts` |
| Duyuru, bildirim ve e-posta | 14 | `src/modules/announcements/`, ekran `duyurular`; `src/modules/email/` (`templates` metinler, `outbox` kuyruk, `delivery` gönderim ve yeniden deneme, `sender` klasör veya SMTP ve örnek adres koruması, `delivery-mode` gerçek gönderimin açıldığı an), `scripts/email-test.mts`, `src/modules/jobs/`, `src/modules/notifications/notify.ts` uygulama içi bildirim, `src/app/(uygulama)/bildirimler/`, `scripts/worker.mts` |
| Medya ve sosyal paylaşım | 15 | `src/modules/media/media.ts` (görünürlük kuralı `visibleTo` içinde tek yerde), `src/components/media-card.tsx`; ekranlar `medya`, `medya/denetim`, `src/app/duvar`, `src/app/galeri`, `src/app/etkinlik/[slug]/medya`; test `tests/db/announcements-media.test.ts` |
| Sertifika ve belgeler | 16 | `src/modules/certificates/` (`certificates` koşul, düzenleme, iptal, doğrulama; `certificate-pdf` çizim), `src/lib/pdf.ts`; ekranlar `sertifikalar`, `src/app/(uygulama)/belgelerim`, `src/app/belge`; test `tests/db/certificates.test.ts`, `tests/unit/certificate-color.test.ts` |
| Sponsor, kaynak ve bütçe | 17 | `src/modules/resources/` (`sponsors`, `budget` maliyet raporu ve ikram, `inventory` ekipman, alan, ayırma, organizatör görevleri); ekranlar `sponsorlar`, `butce`, `envanter`, `gorevler`; test `tests/db/resources.test.ts`, `tests/e2e/resources.spec.ts` |
| Etkinlik arşivi | 18 | `src/modules/archive/archive.ts` (arşivlenirken özet ve tema kaydı, arama); ekranlar `src/app/arsiv`, `src/app/etkinlik/[slug]/archive-page.tsx`; test `tests/db/archive-reports.test.ts`, `tests/e2e/archive-reports.spec.ts` |
| Yönetim paneli ve raporlar | 19 | `src/modules/reports/` (`reports` sorgular ve karşılaştırma, `export` CSV/Excel/PDF, `format` hücre yazımı), `src/components/report-table.tsx` çubuklu tablo, `src/server/report-response.ts`; ekranlar `raporlar`, `src/app/(uygulama)/karsilastirma` |
| Yapılandırma ayarları | 20 | `src/modules/events/configuration.ts`, etkinlik menüsündeki Ayarlar, Tarihler, Tema sayfaları |
| Mimari, hata yönetimi, arka plan işleri | 21 | `src/env.ts`, `src/instrumentation.ts`, `src/lib/errors.ts` |
| Veritabanı şeması, migrasyon, örnek veri | 21 | `docs/veri-modeli.md`, `src/db/`, `drizzle/`, `tests/db/` |
| Kimlik doğrulama ve yetkilendirme | 22 | `src/modules/auth/`, `src/server/`, `src/app/(hesap)/`; iki aşamalı giriş `two-factor.ts`, `totp.ts`, ekranlar `giris/kod`, `profil/iki-asamali`, `yonetim/guvenlik`; testler `tests/db/authentication.test.ts`, `two-factor.test.ts`, `tests/db/authorization.test.ts`, `tests/db/last-admin.test.ts` |
| Web/API güvenliği ve denetim kayıtları | 23 | `src/server/action.ts`, `src/server/request.ts`, `src/proxy.ts`, `src/modules/audit/` (`audit-log` yazma, `list` ekran `/yonetim/denetim`), `next.config.ts` (başlıklar); test `tests/unit/security.test.ts` |
| Dosya yükleme ve kişisel veri | 24 | `src/modules/files/` (`policies` izinler, `inspect` içerik denetimi, `archive` ZIP denetimi, `uploads` yükleme ve bağlama, `access` okuma yetkisi, `storage` depo arayüzü, `scanner` antivirüs), `src/modules/privacy/retention.ts` saklama süresi, `src/app/api/dosyalar/`; test `tests/db/privacy.test.ts` |
| Ortak arayüz bileşenleri ve tema | 25 | `src/components/`, `src/app/globals.css` |
| Testler | 25, 26 | `tests/`, `vitest.config.mts`; `tests/e2e/quality.spec.ts` yetki, erişilebilirlik ve mobil taraması, `access-matrix.json` beklenen yetkiler |
| Belgeler ve canlıya alma | 27 | `README.md`, `docs/` |

## Komutlar

| İş | Komut |
|---|---|
| Paketleri kur | `npm install` |
| Geliştirme sunucusu (http://localhost:3000), arka plan süreci ve oyun sunucusu (http://127.0.0.1:3001); "Sayfalar hazır" yazınca bütün sayfalar hızlı açılır | `npm run dev` |
| Siteyi hızlı modda aç: derler, sonra aynı üç süreci üretim ayarıyla başlatır (kod değişince yeniden başlatılır, `/gelistirme` sayfaları kapalıdır) | `npm run hizli` |
| Yazılan tek adrese deneme e-postası gönder | `npm run email:test -- adres` |
| Firefox ve WebKit'i proje içine indir | `npm run browsers` |
| Yalnızca HTML5 oyun sunucusu | `npm run games` |
| Yalnızca arka plan süreci (e-posta kuyruğu, zamanlanmış işler) | `npm run worker` |
| Tip kontrolü | `npm run typecheck` |
| Lint | `npm run lint` |
| Testler (`gamejam_test` verisini siler, migrasyonları uygular) | `npm test` |
| Tarayıcı testleri (derler, 3100–3110 kapılarında test veritabanıyla çalışır; kurulu Edge ve Chrome, proje içindeki Firefox ve WebKit. Önce `npm run browsers`; sunucu elle açıksa `E2E_REUSE=1` yeniden derlemez) | `npm run test:e2e` |
| Bütün denetimler ve test raporu | `npm run test:report` |
| Belgeleri koddan üret | `npm run docs` |
| Yetki matrisini yenile (değişiklik bilerek yapıldıysa) | `$env:UPDATE_MATRIX=1; npx playwright test tests/e2e/quality.spec.ts` |
| Performans ölç (test sunucusu 3100'de açıkken) | `npm run measure` |
| Yedek al | `npm run backup` |
| Yedeği geri yükle | `npm run restore -- <klasör> <veritabanı> <yeni dosya klasörü>` |
| Üretim derlemesi ve çalıştırma | `npm run build`, sonra `npm start` |
| Son commit'i sunucuya gönder ve siteyi yenile | `npm run yayinla -- kullanıcı@sunucu` |
| Şema değişince migrasyon üret | `npm run db:generate -- --name=<ad>` |
| Migrasyonları `gamejam_dev`'e uygula | `npm run db:migrate` |
| Demo hesapları kur veya sıfırla (her hesabın şifresi `.env` içinde kendi `DEMO_PASSWORD_…` satırında) | `npm run db:seed`; eksik satırları üret: `npm run db:seed -- --sifre-uret`; yalnızca şifreleri uygula: `npm run db:seed -- --yalnizca-sifreler` |
| Migrasyonları `gamejam_test`'e uygula | `npm run db:migrate:test` |

`drizzle-kit push` kullanılmaz; her değişiklik SQL dosyası olarak üretilip okunur.

### Veritabanı (PostgreSQL 18, PowerShell)

Sunucu `localhost:5432` üzerinde, yalnızca bu bilgisayardan erişilir. Uygulama rolü `gamejam_app` (superuser değil), veritabanları `gamejam_dev` ve `gamejam_test`. `psql` PATH'te olmadığı için tam yolla çağrılır; şifreyi sorar, değeri `.env` içindedir.

| İş | Komut |
|---|---|
| Geliştirme veritabanına bağlan | `& "C:\Program Files\PostgreSQL\18\bin\psql.exe" -h localhost -U gamejam_app -d gamejam_dev` |
| Test veritabanına bağlan | `& "C:\Program Files\PostgreSQL\18\bin\psql.exe" -h localhost -U gamejam_app -d gamejam_test` |
| Servisin durumuna bak | `Get-Service postgresql-x64-18` |
| Servisi başlat (yönetici PowerShell) | `Start-Service postgresql-x64-18` |
| Servisi yeniden başlat (yönetici PowerShell) | `Restart-Service postgresql-x64-18` |

Servis Windows açılınca kendiliğinden başlar.

## Alınan kararlar

| Karar | Gerekçe |
|---|---|
| Yayın ahmet'in VPS'inde, rootless Docker ile; veritabanı ve dosyalar da orada (2 Ocak 2027) | Sunucuda root yetkisi ve Node.js yok, Docker hazır |
| Yayında uygulama ve oyunlar tek kapıda, iki ayrı alan adında | Sunucuda tek kapı ayrıldı; oyun kodu yine ayrı kökende kalır |
| Yayındaki veritabanı boş kurulur, yerel veri taşınmaz; demo şifreleri sunucuda ayrıca üretilir | Yerelde gerçek bir başvuru var |
| Supabase kullanılmayacak | Ücretsiz planı sınırlı |
| Yerelde PostgreSQL 18, Windows'a normal kurulum | Satır kilidi ve kısıtlar eş zamanlılık testleri için gerekli; yayına aynen taşınır |
| Next.js 16 (App Router), TypeScript strict, Tailwind | Arayüz ve sunucu tek projede; PDF TypeScript istiyor |
| Drizzle ORM + drizzle-kit | Kısmi benzersiz indeks ve CHECK kısıtları şemada yazılabiliyor, migrasyon okunur SQL |
| Onaylandı (ahmet, 28 Aralık 2026): halk oyu giriş ister, kontenjan davette dolar, öğrenci durumunu organizatör onaylar, ücret saatlik | Her biri ayar veya tek dosyada; yerleri `docs/veri-modeli.md` 5. bölümde |
| Veritabanında tutulan oturum, imzalı belirteç (JWT) değil | Çıkış, rol iptali ve pasifleştirme hemen etkili olur |
| Argon2id; şifre en az 15 karakter, karakter türü zorunluluğu yok | OWASP önerisi |
| Hesap açılışı süreli etkinleştirme bağlantısıyla | Şifre e-postayla gönderilmez |
| Organizatör yalnızca eğitmen, yardımcı eğitmen ve jüri rolü verir | Kendi düzeyinde yetki dağıtamasın |
| Dosya önce yüklenir, dönen gizli belirteç formla gönderilip kayda bağlanır | Yükleme ilerlemesi görünür; başkasının dosyası kayda eklenemez; bağlanmayan dosya 2 saatte silinir |
| Yüklenen görsel WebP'ye yeniden kodlanır | Boyut küçülür, konum bilgisi ve gizlenmiş veri atılır |
| Tema renkleri kaydedilirken kontrast denetlenir | Okunmayan sayfa yayınlanamaz (metin 7, vurgu 4,5) |
| Arşivli etkinlik yalnızca sistem yöneticisi tarafından geri açılır | Geçmiş veriler korunur |
| Tarayıcı testinde kurulu Edge ve Chrome; Firefox ve WebKit `node_modules` içine iner | Bilgisayara kurulum yapılmaz |
| Tarayıcı testleri `.next-test` klasörüne derler (`NEXT_DIST_DIR`) | O sırada açık olan site bozulmaz |
| WebKit testleri HTTPS'li yerel vekil üzerinden çalışır | Safari'nin motoru güvenli çerezi HTTP'de kabul etmez; vekil yayındaki düzene de benzer |
| İki aşamalı giriş isteğe bağlı; yönetici ve organizatörlere zorunluluk ayarı kapalı gelir, açan yönetici önce kendisi açmış olmalı | Demo hesaplar çalışsın, yönetici kendini dışarıda bırakmasın |
| Şifre sıfırlama iki aşamalı girişi kapatmaz; kaybeden kişiyi sistem yöneticisi gerekçeyle sıfırlar | E-postası ele geçirilen hesap korunur |
| Test veritabanına bağlı süreç hiçbir zaman gerçek e-posta göndermez | Testler `.env` dosyasını okuyor; hesap orada yazılı |
| İndirme bağlantılarında `download` özniteliği yok | Yanıt zaten indirme başlığı taşır; oturum kapanmışsa giriş sayfası dosya diye inmez |
| Aday hesap açmadan başvurur, e-postasındaki gizli bağlantıyla takip eder | Hesap yalnızca kabul edilene açılır (05.1) |
| Doğrulanmamış başvuru, aynı numarayla gelen yenisine yerini bırakır | Başkasının numarasını yazan kişi gerçek öğrenciyi engelleyemez |
| Sonuçlar "Sonuçları duyur" düğmesine kadar adaya görünmez | Liste istenildiği kadar düzeltilebilir |
| Organizatör diğerlerinin puanını kendi puanını verince görür | Bağımsız değerlendirme (04.5) |
| Boşalan yere yedek listeden sıradaki aday kendiliğinden çağrılır | 05.7 |
| E-posta SMTP ayarı yoksa `storage/giden-e-postalar` klasörüne yazılır; `.env` içinde hesap varsa Gmail'den gider | Servis değişirse yalnızca `.env` değişir. Gerçek gönderim açılmadan kuyruğa giren ileti dışarı çıkmaz |
| GitHub bilgisi yalnızca organizatör isteyince alınır | Adayın kullanıcı adı gereksiz yere dışarı gönderilmez |
| Devam oranında yalnızca yoklaması alınmış ve bitmiş oturum sayılır; mazeretli oturum paydadan düşer | Yoklama alınmayan ders kimseyi cezalandırmaz |
| Organizatör kendi süresini ve hakedişini onaylayamaz | Kendine ödeme çıkaramasın; sistem yöneticisi hariç |
| Hakediş onaydaki tarifeyi kopyalar, düzeltme ayrı satır olur | 07.12, 07.13 |
| Yoklama QR kodu 90 saniye geçerli, ekranda kendiliğinden yenilenir | Fotoğrafı başkasına gönderilse de işe yaramaz; süre ayarlardan değişir |
| Aynı saatte aynı yere veya aynı eğitmene ikinci oturum verilmez | Program çakışmasın |
| HTML5 oyun ayrı sunucuda (127.0.0.1:3001), imzalı ve 6 saat geçerli adresten, `allow-same-origin` olmadan çalışır | Oyun kodu oturuma ve siteye erişemez. Bedeli: oyun `localStorage` kullanamaz, ilerleme kaydedemez |
| Oyun arşivi diske açılmaz, içinden okunur | Dosya yolu saldırısı ("zip slip") olmaz |
| Son gönderilen sürüm kendiliğinden jüri sürümü olur | Takım seçmeyi unutsa da teslimi geçerli kalır |
| Oyun, teslim süresi bitmeden yayınlanamaz | Diğer takımlar erken görmesin |
| Takım üretimi tohumlu rastgele; artan kişiler en küçük takımlara gider | Aynı tohum aynı sonucu verir, takım boyları en çok bir kişi farklı olur |
| Jüri yanlış gönderirse organizatör yalnızca yeniden açar, puanı değiştiremez | 13.8 |
| Oy değiştirilemez, kişi kendi takımına oy veremez; izleyici `/kayit` sayfasından hesap açar | 13.14 |
| Katılımcı paylaşımı onaydan sonra görünür; ziyaretçi paylaşanın adını, yorumları ve etiketli kişileri görmez | Ayarlardan onay kapatılabilir; kişisel veri açığa çıkmaz |
| Belgenin metni düzenlendiği an kopyalanır, PDF istek anında bu metinden çizilir | Ad veya şablon değişse de eski belge değişmez; dosya saklanmaz. İptal hemen geçerli olur, yerine yeni numarayla belge düzenlenir |
| Belge yazı tipi DejaVu, PDFKit ile gömülür | Türkçe harfler; açık lisans |
| Yayınlanan duyuru değiştirilemez, yalnızca silinir | Bildirimi ve e-postası gitmiş metin sonradan değişmesin |
| Eğitmen ücreti, nakdi sponsorluk ve ikram bütçeye kendi kayıtlarından gelir | Aynı tutar iki kez sayılmaz; ayni destek ayrı gösterilir |
| Kapasitesi yazılmamış çalışma alanı aynı saatte tek takıma verilir | Çakışma olmasın |
| Arama ve ad karşılaştırmasında `tr-x-icu` harf sırası | PostgreSQL'in varsayılanı I/ı harflerini eşleştirmiyor |
| Etkinlik arşivlenirken özet ve tema `event_archives` tablosuna kopyalanır; arşiv sayfası buradan çizilir | Sonraki değişiklikler geçmişi etkilemez (18.12). Yeniden arşivlenirse özet yenilenir |
| Arşivde ekip ve takım üyelerinin yalnızca adı görünür | Kimin yaptığı bilinsin; numara, iletişim, not ortalaması ve ücret hiç kopyalanmaz (18.13) |
| Rapor grafiği tablonun içinde tek renk çubuktur | Değer yazıyla da okunur; ek grafik paketi yok |
| Excel dosyası `write-excel-file` ile yazılır | Küçük paket, açık bir güvenlik kaydı yok |
| Her sayfa istek anında çizilir | İçerik güvenliği ilkesi her istekte yeni rastgele değer ister; görünüm seçimi de çerezden okunur |
| `loading.tsx` kullanılmaz; bağlantıya basılınca üstte ilerleme çubuğu (`navigation-progress.tsx`), sekmede küçük işaret görünür | `loading.tsx` yanıtı 200 ile başlatır, yetkisiz sayfa 404 dönemez |
| İstek sınırı IP başına dakikada 10.000 okuma, 600 yazma, 60 dışa aktarma | Yarışma salonunda 150 kişi aynı IP'yi paylaşabilir. Bellekte sayılır |
| Antivirüs isteğe bağlı; bu bilgisayarda Defender. Tarayıcı çalışmazsa dosya reddedilir | Taranmamış dosya temiz sayılmaz |
| Kişisel veri arşivden 24 ay sonra, güvenlik kaydı 30, e-posta metni 180 gün sonra silinir | Süre etkinlik ayarlarından değişir (24.13) |
| Klasik tema yazı tipi Fraunces yerine Literata | Fraunces dosyasında "ş" bozuk |
| Ana sayfadaki oyun hazır oyun motoru olmadan, tuvale çizilir | İndirilen kod küçük kalır; kurallar çizimden ayrı olduğu için test edilir |
| Kapağı olmayan etkinlikte mevsim çizimi görünür; mevsim addan, yoksa yarışmanın ayından bulunur | Kart boş kalmaz; düzenleyici kapak yükleyince o görünür |
| Next.js `cacheComponents` kapalı | Açıkken yetkisiz sayfalar 404 yerine 200 dönüyor |
