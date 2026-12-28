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

Next.js + TypeScript projesi kuruldu, 87 tablo `gamejam_dev` ve `gamejam_test` veritabanlarında oluşturuldu. Giriş, oturum, şifre sıfırlama, yetki katmanı, kullanıcı yönetimi ve etkinlik ekibi ekranları çalışıyor. E-postalar yalnızca kuyruğa yazılıyor, gönderim servisi seçilmedi (00.5). Diğer modüllerin ekranları yok.

## Dosya haritası

| Dosya | Ne işe yarıyor | Ne zaman açılır |
|---|---|---|
| `agent.md` | PDF'ten çıkarılmış, kodlu ve tikli yapılacaklar listesi; puan tablosu ve değerlendirme kuralları | Göreve başlarken, bitince tik atarken |
| `claude.md` | Bu harita ve çalışma kuralları | Her işin başında |
| `docs/veri-modeli.md` | Tablolar, ilişkiler (ER diyagramı), kısıtlar, kritik senaryoların veritabanı çözümü, onaylanan kararlar | Tablo, migrasyon veya sorgu işlerinde |
| `.env` | Yerel bağlantı bilgileri ve şifreler (`DATABASE_URL`, `TEST_DATABASE_URL`, `POSTGRES_ADMIN_PASSWORD`); repoya girmez, içeriği hiçbir yere kopyalanmaz | Bağlantı sorunu olursa |
| `.env.example` | `.env` için gerçek değer içermeyen şablon | Yeni bir ayar değişkeni eklenince |
| `.gitignore` | Git'e girmeyecek dosyalar (`.env`, `.env.*`, `node_modules`, derleme çıktıları) | Yeni bir gizli veya üretilen dosya türü çıkınca |
| `src/app/(hesap)/` | Giriş, şifremi unuttum, şifre belirle sayfaları ve işlemleri | Giriş ekranı işlerinde |
| `src/app/(uygulama)/` | Giriş isteyen sayfalar (panel, profil, kullanıcılar, ekip) ve `actions.ts` işlemleri | Ekran işlerinde |
| `src/app/gelistirme/e-postalar/` | Kuyruktaki e-postaları gösterir; yalnızca `npm run dev` altında açılır | Yerelde bağlantı görmek için |
| `src/app/globals.css`, `src/components/` | Renkler, ortak form alanı, düğme, onay ve sayfa başlığı | Görünüm ve ortak bileşen işlerinde |
| `src/server/request.ts` | Çerez, oturumdaki kişi, sayfa yetkisi, IP ve CSRF denetimi | Yeni sayfa yazarken |
| `src/server/action.ts` | Bütün yazma işlemlerinin geçtiği yer: `memberAction`, `publicAction` | Yeni işlem yazarken |
| `src/modules/auth/authorization.ts` | Yetki kuralları; yazılmayan yetki reddedilir | Yeni yetki gerekince |
| `scripts/seed.mts` | Demo etkinlik ve hesaplar (yalnızca yerel `_dev`) | Örnek veri işlerinde |
| `src/modules/<modül>/` | İş mantığı; arayüzden ve tablolardan ayrı | İş kuralı işlerinde |
| `src/db/schema/` | Tablo tanımları, modül başına bir dosya; `_shared.ts` ortak sütunlar, `index.ts` hepsini toplar | Tablo veya kısıt değişince |
| `src/db/client.ts` | Veritabanı bağlantısı (`getDb`) ve transaction tipi | Sorgu yazarken |
| `src/env.ts`, `src/instrumentation.ts` | Ortam değişkeni doğrulaması; sunucu açılırken çalışır | Yeni bir ayar değişkeni eklenince |
| `src/lib/` | İş kuralı hataları, form şemaları, etiketler, güvenli hata kaydı | Ortak yardımcı gerekince |
| `drizzle/` | Üretilen SQL migrasyonları; uygulanmış dosya değiştirilmez, yenisi eklenir | Migrasyon işlerinde |
| `drizzle.config.ts`, `scripts/migrate.mts` | Migrasyon üretme ayarı ve uygulama betiği | Migrasyon akışı değişince |
| `tests/e2e/`, `playwright.config.ts` | Tarayıcı testleri; `support.ts` giriş yardımcıları | Ekran akışı test edilirken |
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
| Etkinlik ve görsel tema | 02 | `src/modules/events/` (`management`, `configuration`, `theme-options`, `public-page`, `event-guard`), `src/app/(uygulama)/etkinlikler/[eventId]/`, `src/app/etkinlik/[slug]/`; test `tests/db/event-management.test.ts`, `tests/e2e/event-setup.spec.ts` |
| Başvuru formu ve doğrulama | 03 | `src/modules/applications/` (`submission`, `form-fields`, `departments`, `application-period`), `src/app/etkinlik/[slug]/basvur/`, `src/app/basvurum/`; test `tests/db/applications.test.ts`, `tests/e2e/application-flow.spec.ts` |
| Aday değerlendirme ve seçim | 04 | `src/modules/applications/` (`criteria`, `evaluation`, `github`), `src/modules/admissions/selection.ts`; ekranlar `etkinlikler/[eventId]/basvurular`, `kabul` |
| Kabul ve katılım onayı | 05 | `src/modules/admissions/` (`invitations`, `seats`), `src/app/(uygulama)/panel/invitation-list.tsx`; test `tests/db/admissions.test.ts` |
| Eğitim kampı | 06 | `src/modules/trainings/` (`program` eğitim ve oturum, `content` materyal/soru/değerlendirme, `training-access` yetki); ekranlar `program`, `egitimler`; test `tests/db/trainings.test.ts`, `tests/e2e/camp.spec.ts` |
| Eğitmen ücretleri ve hakediş | 07 | `src/modules/payroll/` (`payroll` tarife, onay, ödeme, düzeltme; `earning-amount` tutar hesabı); ekran `hakedis`; test `tests/db/payroll.test.ts` |
| Yoklama ve devam | 08 | `src/modules/attendance/attendance.ts`; ekranlar `oturumlar/[sessionId]`, `devam`, `src/app/(uygulama)/yoklama/`; test `tests/db/attendance.test.ts` |
| Yaratıcı girdiler | 09 | - |
| Takım oluşturma | 10 | - |
| Game Jam süreci | 11 | - |
| Oyun teslim ve yayınlama | 12 | - |
| Jüri değerlendirmesi | 13 | `src/modules/voting/voter-identity.ts` (yalnızca oy veren kimliği) |
| Duyuru, bildirim ve e-posta | 14 | `src/modules/email/` (`templates` metinler, `outbox` kuyruk, `delivery` gönderim ve yeniden deneme, `sender` klasör veya SMTP), `src/modules/jobs/`, `src/modules/notifications/notify.ts` uygulama içi bildirim, `src/app/(uygulama)/bildirimler/`, `scripts/worker.mts` |
| Medya ve sosyal paylaşım | 15 | - |
| Sertifika ve belgeler | 16 | - |
| Sponsor, kaynak ve bütçe | 17 | - |
| Etkinlik arşivi | 18 | - |
| Yönetim paneli ve raporlar | 19 | - |
| Yapılandırma ayarları | 20 | `src/modules/events/configuration.ts`, etkinlik menüsündeki Ayarlar, Tarihler, Tema sayfaları |
| Mimari, hata yönetimi, arka plan işleri | 21 | `src/env.ts`, `src/instrumentation.ts`, `src/lib/errors.ts` |
| Veritabanı şeması, migrasyon, örnek veri | 21 | `docs/veri-modeli.md`, `src/db/`, `drizzle/`, `tests/db/` |
| Kimlik doğrulama ve yetkilendirme | 22 | `src/modules/auth/`, `src/server/`, `src/app/(hesap)/`; testler `tests/db/authentication.test.ts`, `tests/db/authorization.test.ts`, `tests/db/last-admin.test.ts` |
| Web/API güvenliği ve denetim kayıtları | 23 | `src/server/action.ts`, `src/server/request.ts`, `src/modules/audit/audit-log.ts`, `next.config.ts` (başlıklar) |
| Dosya yükleme ve kişisel veri | 24 | `src/modules/files/` (`policies` izinler, `inspect` içerik denetimi, `archive` ZIP denetimi, `uploads` yükleme ve bağlama, `access` okuma yetkisi, `storage` depo arayüzü), `src/app/api/dosyalar/` |
| Ortak arayüz bileşenleri ve tema | 25 | `src/components/`, `src/app/globals.css` |
| Testler | 25, 26 | `tests/`, `vitest.config.mts` |
| Belgeler ve canlıya alma | 27 | - |

## Komutlar

| İş | Komut |
|---|---|
| Paketleri kur | `npm install` |
| Geliştirme sunucusu ve arka plan süreci (http://localhost:3000) | `npm run dev` |
| Yalnızca arka plan süreci (e-posta kuyruğu, zamanlanmış işler) | `npm run worker` |
| Tip kontrolü | `npm run typecheck` |
| Lint | `npm run lint` |
| Testler (`gamejam_test` verisini siler, migrasyonları uygular) | `npm test` |
| Tarayıcı testleri (derler, 3100 portunda test veritabanıyla çalışır, kurulu Edge'i kullanır) | `npm run test:e2e` |
| Üretim derlemesi ve çalıştırma | `npm run build`, sonra `npm start` |
| Şema değişince migrasyon üret | `npm run db:generate -- --name=<ad>` |
| Migrasyonları `gamejam_dev`'e uygula | `npm run db:migrate` |
| Demo hesapları kur veya sıfırla (şifre `.env` içindeki `DEMO_PASSWORD`) | `npm run db:seed` |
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
| Yayınlama sonraya bırakıldı, önce yerelde çalışılacak | ahmet'in kararı |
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
| Tarayıcı testinde kurulu Edge | Ayrı tarayıcı indirmeye gerek yok |
| Aday hesap açmadan başvurur, e-postasındaki gizli bağlantıyla takip eder | Hesap yalnızca kabul edilene açılır (05.1) |
| Doğrulanmamış başvuru, aynı numarayla gelen yenisine yerini bırakır | Başkasının numarasını yazan kişi gerçek öğrenciyi engelleyemez |
| Sonuçlar "Sonuçları duyur" düğmesine kadar adaya görünmez | Liste istenildiği kadar düzeltilebilir |
| Organizatör diğerlerinin puanını kendi puanını verince görür | Bağımsız değerlendirme (04.5) |
| Boşalan yere yedek listeden sıradaki aday kendiliğinden çağrılır | 05.7 |
| E-posta SMTP ayarı yoksa `storage/giden-e-postalar` klasörüne yazılır | Yerelde dışarı e-posta gitmez; servis seçilince yalnızca `.env` değişir |
| GitHub bilgisi yalnızca organizatör isteyince alınır | Adayın kullanıcı adı gereksiz yere dışarı gönderilmez |
| Devam oranında yalnızca yoklaması alınmış ve bitmiş oturum sayılır; mazeretli oturum paydadan düşer | Yoklama alınmayan ders kimseyi cezalandırmaz |
| Organizatör kendi süresini ve hakedişini onaylayamaz | Kendine ödeme çıkaramasın; sistem yöneticisi hariç |
| Hakediş onaydaki tarifeyi kopyalar, düzeltme ayrı satır olur | 07.12, 07.13 |
| Yoklama QR kodu 90 saniye geçerli, ekranda kendiliğinden yenilenir | Fotoğrafı başkasına gönderilse de işe yaramaz; süre ayarlardan değişir |
| Aynı saatte aynı yere veya aynı eğitmene ikinci oturum verilmez | Program çakışmasın |
| Next.js `cacheComponents` kapalı | Açıkken yetkisiz sayfalar 404 yerine 200 dönüyor |
