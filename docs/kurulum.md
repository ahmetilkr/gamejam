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

Site bir VPS'te, root yetkisi olmadan, kullanıcının kendi (rootless) Docker'ında çalışır. Dosyalar `deploy/` klasöründedir.

| Parça | Görevi |
|---|---|
| `db` | PostgreSQL 18. Yalnızca iç ağda; dışarıya kapısı yok. Uygulama rolü `gamejam_app` süper kullanıcı değildir |
| `site` | `scripts/server.mts`: uygulama ve HTML5 oyunlar tek kapıda (`127.0.0.1:18082`), alan adına göre ayrılır |
| `calisan` | `scripts/worker.mts`: e-posta kuyruğu ve zamanlanmış işler |
| `kurulum` | Yalnızca elle çağrılır: migrasyon ve örnek veri |

Sunucudaki düzen: `~/projects/gamejam/kod` (gönderilen kod, her yayında yenilenir), `ayarlar` (gizli ayarlar, yalnızca sunucuda üretilir), `yedekler`. Yüklenen dosyalar ve veritabanı Docker birimlerinde durur, yayınlama onlara dokunmaz.

### Yeni sürümü gönder

Değişiklikleri commit et, sonra:

```powershell
npm run yayinla -- kullanıcı@sunucu
```

Kod sunucuya gider, derlenir, yedek alınır, migrasyonlar uygulanır ve site yenilenir. Yalnızca Git'teki dosyalar gider. Giriş için `~/.ssh/gamejam_vps` anahtarı kullanılır.

### İlk kurulumda bir kez (sunucuda)

```bash
cd ~/projects/gamejam/kod/deploy
docker --context rootless compose run --rm kurulum node --import tsx scripts/seed.mts --canli   # demo hesaplar ve üç örnek etkinlik
./yedek-zamanla.sh                                                                              # gece yedeği
```

Demo hesapların şifreleri yereldekilerden farklıdır ve sunucuda `ayarlar/demo.env` içindedir.

### Alan adı ve HTTPS

İki ad gerekir: `ALANADI` ve `oyun.ALANADI`. İkisi de sunucuya yönlendirilir; yönetici `deploy/nginx.conf.example` ayarını ekleyip sertifika alır. Sonra `ayarlar/site.env` içinde `APP_URL=https://ALANADI` ve `GAMES_URL=https://oyun.ALANADI` yazılır ve `deploy` klasöründe `docker --context rootless compose up -d` çalıştırılır.

Alan adı gelene kadar site yalnızca SSH tüneliyle açılır; adres http://localhost:18082 olur:

```powershell
ssh -i "$env:USERPROFILE\.ssh\gamejam_vps" -N -L 18082:127.0.0.1:18082 kullanıcı@sunucu
```

E-posta için Gmail adresi ve uygulama şifresi `ayarlar/site.env` içindeki `SMTP_USER` ve `SMTP_PASSWORD` satırlarına yazılır; bunu `deploy/eposta-ayarla.sh` sorarak yapar. Boşken iletiler gitmez, dosya deposuna yazılır. Bu dosyayı sunucunun root yetkilisi okuyabilir.
