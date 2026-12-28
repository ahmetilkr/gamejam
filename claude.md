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

Next.js + TypeScript projesi kuruldu, 87 tablo `gamejam_dev` ve `gamejam_test` veritabanlarında oluşturuldu. Ekran ve modül henüz yok; yalnızca sade bir ana sayfa, kontenjan kilidi ve dört varsayımın kuralları yazıldı.

## Dosya haritası

| Dosya | Ne işe yarıyor | Ne zaman açılır |
|---|---|---|
| `agent.md` | PDF'ten çıkarılmış, kodlu ve tikli yapılacaklar listesi; puan tablosu ve değerlendirme kuralları | Göreve başlarken, bitince tik atarken |
| `claude.md` | Bu harita ve çalışma kuralları | Her işin başında |
| `docs/veri-modeli.md` | Tablolar, ilişkiler (ER diyagramı), kısıtlar kritik senaryoların veritabanı çözümü, varsayımlar | Tablo, migrasyon veya sorgu işlerinde |
| `.env` | Yerel bağlantı bilgileri ve şifreler (`DATABASE_URL`, `TEST_DATABASE_URL`, `POSTGRES_ADMIN_PASSWORD`); repoya girmez, içeriği hiçbir yere kopyalanmaz | Bağlantı sorunu olursa |
| `.env.example` | `.env` için gerçek değer içermeyen şablon | Yeni bir ayar değişkeni eklenince |
| `.gitignore` | Git'e girmeyecek dosyalar (`.env`, `.env.*`, `node_modules`, derleme çıktıları) | Yeni bir gizli veya üretilen dosya türü çıkınca |
| `src/app/` | Arayüz: sayfalar, genel düzen, stil | Ekran işlerinde |
| `src/modules/<modül>/` | İş mantığı; arayüzden ve tablolardan ayrı | İş kuralı işlerinde |
| `src/db/schema/` | Tablo tanımları, modül başına bir dosya; `_shared.ts` ortak sütunlar, `index.ts` hepsini toplar | Tablo veya kısıt değişince |
| `src/db/client.ts` | Veritabanı bağlantısı (`getDb`) ve transaction tipi | Sorgu yazarken |
| `src/env.ts`, `src/instrumentation.ts` | Ortam değişkeni doğrulaması; sunucu açılırken çalışır | Yeni bir ayar değişkeni eklenince |
| `src/lib/errors.ts` | İş kuralı hataları (`AppError`) | Yeni hata türü gerekince |
| `drizzle/` | Üretilen SQL migrasyonları; uygulanmış dosya değiştirilmez, yenisi eklenir | Migrasyon işlerinde |
| `drizzle.config.ts`, `scripts/migrate.mts` | Migrasyon üretme ayarı ve uygulama betiği | Migrasyon akışı değişince |
| `tests/unit/`, `tests/db/` | Kural testleri ve gerçek veritabanı testleri; `tests/setup/` hazırlık ve sentetik veri | Test yazarken |
| `package.json`, `tsconfig.json`, `eslint.config.mjs`, `next.config.ts`, `vitest.config.mts` | Paketler ve araç ayarları | Paket veya araç ayarı değişince |
| `AGENTS.md` | Next.js'in kendi ürettiği not: kod yazmadan önce `node_modules/next/dist/docs/` okunur (`agent.md` ile karıştırma) | Next.js kodu yazarken |

Ödev metninin aslı olan `Game_Jam_Donem_Projesi.pdf` bu klasörde değil, Claude projesinin dosyalarındadır. Maddeler `agent.md`'de olduğu için yalnızca şüphe olursa açılır.

## Modül haritası

Bir modül yazıldıkça "Dosyalar" sütunu gerçek yollarla doldurulur. `-` henüz dosya olmadığını gösterir.

| Modül | agent.md bölümü | Dosyalar |
|---|---|---|
| Kullanıcı ve yetki yönetimi | 01 | - |
| Etkinlik ve görsel tema | 02 | - |
| Başvuru formu ve doğrulama | 03 | `src/modules/applications/student-verification.ts` (yalnızca öğrenci durumu kuralı) |
| Aday değerlendirme ve seçim | 04 | - |
| Kabul ve katılım onayı | 05 | `src/modules/admissions/seats.ts` (yalnızca kontenjan) |
| Eğitim kampı | 06 | - |
| Eğitmen ücretleri ve hakediş | 07 | `src/modules/payroll/earning-amount.ts` (yalnızca tutar hesabı) |
| Yoklama ve devam | 08 | - |
| Yaratıcı girdiler | 09 | - |
| Takım oluşturma | 10 | - |
| Game Jam süreci | 11 | - |
| Oyun teslim ve yayınlama | 12 | - |
| Jüri değerlendirmesi | 13 | `src/modules/voting/voter-identity.ts` (yalnızca oy veren kimliği) |
| Duyuru, bildirim ve e-posta | 14 | - |
| Medya ve sosyal paylaşım | 15 | - |
| Sertifika ve belgeler | 16 | - |
| Sponsor, kaynak ve bütçe | 17 | - |
| Etkinlik arşivi | 18 | - |
| Yönetim paneli ve raporlar | 19 | - |
| Yapılandırma ayarları | 20 | - |
| Mimari, hata yönetimi, arka plan işleri | 21 | `src/env.ts`, `src/instrumentation.ts`, `src/lib/errors.ts` |
| Veritabanı şeması, migrasyon, örnek veri | 21 | `docs/veri-modeli.md`, `src/db/`, `drizzle/`, `tests/db/` |
| Kimlik doğrulama ve yetkilendirme | 22 | - |
| Web/API güvenliği ve denetim kayıtları | 23 | - |
| Dosya yükleme ve kişisel veri | 24 | - |
| Ortak arayüz bileşenleri ve tema | 25 | `src/app/layout.tsx`, `src/app/globals.css` (yalnızca iskelet) |
| Testler | 25, 26 | `tests/`, `vitest.config.mts` |
| Belgeler ve canlıya alma | 27 | - |

## Komutlar

| İş | Komut |
|---|---|
| Paketleri kur | `npm install` |
| Geliştirme sunucusu (http://localhost:3000) | `npm run dev` |
| Tip kontrolü | `npm run typecheck` |
| Lint | `npm run lint` |
| Testler (`gamejam_test` verisini siler, migrasyonları uygular) | `npm test` |
| Üretim derlemesi ve çalıştırma | `npm run build`, sonra `npm start` |
| Şema değişince migrasyon üret | `npm run db:generate -- --name=<ad>` |
| Migrasyonları `gamejam_dev`'e uygula | `npm run db:migrate` |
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
| Geçici varsayımlar: halk oyu giriş ister, kontenjan davette dolar, öğrenci durumunu organizatör onaylar, ücret saatlik | Her biri ayar veya tek dosyada; yerleri `docs/veri-modeli.md` 5. bölümde |
