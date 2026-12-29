# Kurulum ve yayına alma

## Yerel kurulum (Windows)

1. Node.js 22 ve PostgreSQL 18 kur.
2. PostgreSQL'de uygulama rolünü ve iki veritabanını oluştur. Rol süper kullanıcı olmamalıdır. `psql` içinde, `postgres` kullanıcısıyla:

   ```sql
   CREATE ROLE gamejam_app LOGIN PASSWORD 'buraya-guclu-bir-sifre';
   CREATE DATABASE gamejam_dev OWNER gamejam_app;
   CREATE DATABASE gamejam_test OWNER gamejam_app;
   ```

3. `npm install`
4. `.env.example` dosyasını `.env` adıyla kopyala ve doldur. `GAMES_SECRET` için rastgele değer:

   ```powershell
   node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
   ```

5. `npm run db:migrate`, sonra isteğe bağlı `npm run db:seed -- --sifre-uret` (demo şifrelerini `.env` dosyasına ekler) ve `npm run db:seed`.
6. `npm run dev` ve http://localhost:3000.

Yerelde e-posta dışarı gönderilmez. İletiler `storage/giden-e-postalar` klasörüne yazılır ve http://localhost:3000/gelistirme/e-postalar sayfasında görünür.

## Ortam değişkenleri

Değerler sunucu açılırken `src/env.ts` içinde doğrulanır; eksik veya hatalıysa sunucu açılmaz ve yalnızca değişkenin adını yazar.

| Değişken | Zorunlu | Anlamı |
|---|---|---|
| `DATABASE_URL` | Evet | Uygulamanın veritabanı |
| `APP_URL` | Evet | E-postalardaki bağlantıların kökü. `https` ise HSTS başlığı da gönderilir |
| `GAMES_SECRET` | Evet | Oyun adreslerinin imza anahtarı, en az 32 karakter |
| `GAMES_URL` | Hayır | Oyun sunucusunun adresi. Uygulamadan farklı bir köken olmalıdır |
| `STORAGE_DIR` | Hayır | Yüklenen dosyaların klasörü, varsayılan `./storage` |
| `SMTP_USER`, `SMTP_PASSWORD` | Hayır | Gönderen e-posta hesabı ve uygulama şifresi. İkisi boşken e-posta klasöre yazılır |
| `SMTP_HOST`, `SMTP_PORT` | Hayır | Varsayılan `smtp.gmail.com` ve `465` |
| `EMAIL_FROM` | Hayır | Görünen gönderen; yazılmazsa `Game Jam Yönetim` ve hesabın adresi |
| `TWO_FACTOR_KEY` | Evet | İki aşamalı giriş anahtarlarını şifreler; 32 rastgele bayt, base64url |
| `GITHUB_API_URL`, `GITHUB_TOKEN` | Hayır | `off` yazılırsa GitHub'a hiç istek gitmez |
| `MALWARE_SCANNER` | Hayır | `defender`, `clamav` veya `off` (varsayılan) |
| `READS_PER_MINUTE` | Hayır | Bir IP'nin dakikadaki okuma sınırı |
| `TEST_DATABASE_URL`, `DEMO_PASSWORD_*`, `POSTGRES_ADMIN_PASSWORD` | Yalnızca geliştirme | Test veritabanı, demo hesap başına bir şifre, yönetim şifresi. Yayındaki sunucuya konmaz |

## Yayına alma

**Henüz yapılmadı.** Aşağıdaki adımlar bir sunucuda denenmedi; uygulamanın gerektirdiği parçaları anlatır.

Gerekenler: sürekli çalışan bir Node.js sunucusu, PostgreSQL, kalıcı disk, iki ayrı alan adı (uygulama ve oyunlar) ve HTTPS veren bir ters vekil sunucu. Uygulama arka plan süreci ve kalıcı disk istediği için yalnızca istek anında çalışan (serverless) barındırma bu haliyle uygun değildir.

1. Üretim veritabanını ve rolünü oluştur. Demo verisi kurma; `db:seed` zaten `_dev` dışında çalışmaz.
2. Ortam değişkenlerini sunucunun gizli ayarlarına yaz. `GAMES_SECRET` ve veritabanı şifresi yereldekinden farklı olmalı.
3. `npm ci`, `npm run build`.
4. Yedek al, sonra `npm run db:migrate` ile migrasyonları uygula. Komut, `.env` içindeki `DATABASE_URL` hangi veritabanını gösteriyorsa ona yazar; çalıştırmadan önce adını denetle.
5. Üç süreci ayrı ayrı ve yeniden başlayacak biçimde çalıştır: `npm start`, `npm run worker`, `npm run games`.
6. Ters vekil sunucuda HTTPS'i aç, HTTP'yi HTTPS'e yönlendir, `X-Forwarded-For` başlığını kendin yaz. İstek sınırı bu başlığın son değerine güvenir.
7. `.git`, `.env`, `storage` ve `yedekler` klasörlerinin dışarıdan açılmadığını denetle.
8. Günlük yedek kur ve geri yüklemeyi dene: [yedekleme.md](yedekleme.md).
