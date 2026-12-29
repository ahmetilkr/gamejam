# Oyun Geliştirme Kampı ve Game Jam Yönetim Platformu

Üniversitede düzenlenen oyun geliştirme kampını ve ardından gelen game jam'i baştan sona yöneten web uygulaması: başvuru, aday seçimi, eğitim ve yoklama, eğitmen hakedişi, takım kurma, oyun teslimi, jüri ve halk oyu, sertifika, medya duvarı, bütçe, rapor ve arşiv. Her yıl yeni bir etkinlik açılır; kendi teması, kuralları ve ekibi olur, eskilerin verisi değişmez.

## Hızlı başlangıç

Gerekenler: Node.js 22, PostgreSQL 18. Ayrıntılı kurulum: [docs/kurulum.md](docs/kurulum.md).

```powershell
npm install
Copy-Item .env.example .env   # içindeki değerleri doldur
npm run db:migrate
npm run db:seed -- --sifre-uret
npm run db:seed
npm run dev
```

Yalnızca gezmek için `npm run hizli` yaz: site önce derlenir (yarım dakika), sonra yayındaki gibi hızlı açılır. `npm run dev` kod yazarken kullanılır; her sayfayı ilk açılışta derlediği için yavaştır.

Uygulama http://localhost:3000 adresinde açılır. `npm run dev` arka plan sürecini ve HTML5 oyun sunucusunu da başlatır.

## Örnek veri

`npm run db:seed` üç etkinlik ve her rol için bir hesap kurar. Bütün kişiler uydurmadır. Her hesabın şifresi ayrıdır ve `.env` içinde kendi satırında durur.

| Hesap | Rolü | `.env` satırı |
|---|---|---|
| `yonetici@example.test` | Sistem yöneticisi | `DEMO_PASSWORD_YONETICI` |
| `organizator@example.test` | Organizatör | `DEMO_PASSWORD_ORGANIZATOR` |
| `organizator2@example.test` | İki etkinlikte organizatör | `DEMO_PASSWORD_ORGANIZATOR2` |
| `egitmen@example.test` | Eğitmen, ikinci etkinlikte jüri | `DEMO_PASSWORD_EGITMEN` |
| `yardimci@example.test` | Yardımcı eğitmen | `DEMO_PASSWORD_YARDIMCI` |
| `juri@example.test` | Jüri | `DEMO_PASSWORD_JURI` |
| `katilimci@example.test` | Katılımcı | `DEMO_PASSWORD_KATILIMCI` |
| `ilkgiris@example.test` | Katılımcı; ilk girişte şifresini değiştirmesi istenir | `DEMO_PASSWORD_ILKGIRIS` |

- `npm run db:seed -- --sifre-uret` eksik satırları üretip `.env` dosyasına ekler. İlk kurulumda `db:seed` komutundan önce çalıştırılır.
- `npm run db:seed -- --yalnizca-sifreler`, `.env` içindeki şifreleri değiştirdikten sonra hesaplara uygular; örnek verinin kalanına dokunmaz.

Listelerde görünen `demo-aday-…` kişilerinin şifresi yoktur, onlarla giriş yapılmaz.

| Etkinlik | Durumu |
|---|---|
| Demo Bahar Jam | Başvurular açık |
| Demo Kış Jam | Game jam sürüyor |
| Demo Güz Jam 2025 | Tamamlandı ve arşivlendi |

| Rol | Hesap |
|---|---|
| Sistem yöneticisi | `yonetici@example.test` |
| Organizatör | `organizator@example.test` |
| Eğitmen | `egitmen@example.test` |
| Yardımcı eğitmen | `yardimci@example.test` |
| Jüri | `juri@example.test` |
| Katılımcı | `katilimci@example.test` |

Komut yalnızca adı `_dev` ile biten yerel veritabanında çalışır ve yalnızca demo kayıtlarına dokunur.

## Denetimler

| İş | Komut |
|---|---|
| Birim ve veritabanı testleri | `npm test` |
| Tarayıcı testleri | `npm run test:e2e` |
| Bütün denetimler ve test raporu | `npm run test:report` |
| Performans ölçümü | `npm run measure` |
| Koddan üretilen belgeler | `npm run docs` |

Testler `gamejam_test` veritabanını siler; geliştirme veritabanına dokunmaz.

## Belgeler

| Belge | İçeriği |
|---|---|
| [Kurulum ve yayına alma](docs/kurulum.md) | Yerel kurulum, ortam değişkenleri, yayın adımları |
| [Mimari](docs/mimari.md) | Mimari diyagramı, katmanlar, teknoloji gerekçeleri |
| [Veri modeli](docs/veri-modeli.md) ve [ER diyagramı](docs/er-diyagrami.md) | Tablolar, ilişkiler, kısıtlar |
| [Yetki matrisi](docs/yetki-matrisi.md) | Hangi rol neyi yapar |
| [API](docs/api.md) | HTTP adresleri ve sunucu işlemleri |
| [Güvenlik raporu](docs/guvenlik.md) | Tehdit analizi, önlemler, OWASP ASVS incelemesi |
| [Test raporu](docs/test-raporu.md) ve [performans raporu](docs/performans-raporu.md) | Son çalıştırmanın sonuçları |
| [Yedekleme](docs/yedekleme.md) | Yedek alma ve geri yükleme |
| [Bilinen sınırlılıklar](docs/sinirliliklar.md) | Yapılmayanlar ve nedenleri |
| [Sürüm notları](CHANGELOG.md) | Ne zaman ne eklendi |
