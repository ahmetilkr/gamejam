# Mimari

Uygulama tek depoda, modüllere ayrılmış bir monolittir. Üç süreç çalışır ve aynı veritabanını kullanır.

```mermaid
flowchart LR
    tarayici["Tarayıcı"]
    subgraph uygulama["Web uygulaması (Next.js, 3000)"]
        proxy["proxy.ts<br/>istek sınırı, CSP"]
        sayfa["Sayfalar ve bileşenler<br/>src/app, src/components"]
        islem["Sunucu işlemleri<br/>src/server/action.ts"]
        modul["İş kuralları<br/>src/modules"]
    end
    oyun["Oyun sunucusu (3001)<br/>ayrı köken"]
    calisan["Arka plan süreci<br/>scripts/worker.mts"]
    db[("PostgreSQL")]
    depo[("Dosya deposu<br/>public dışında")]
    posta["SMTP veya yerel klasör"]
    github["GitHub API<br/>isteğe bağlı"]

    tarayici --> proxy --> sayfa --> modul
    proxy --> islem --> modul
    tarayici -->|"sandbox iframe, imzalı adres"| oyun
    modul --> db
    modul --> depo
    oyun --> depo
    oyun --> db
    calisan -->|"kuyruk ve zamanlanmış işler"| db
    calisan --> posta
    calisan --> github
```

Yayında uygulama ve oyun sunucusu tek süreçte ve tek kapıda çalışır (`scripts/server.mts`); istek, alan adına göre ayrılır. Önünde HTTPS'i sağlayan nginx vardır. Ayrıntı: [kurulum.md](kurulum.md).

## Bir yazma isteğinin yolu

1. `src/proxy.ts` istek sınırını sayar ve içerik güvenliği başlığını ekler. Yetki burada denetlenmez.
2. `memberAction` isteğin aynı siteden geldiğini, oturumu ve alanları (zod) denetler.
3. Modül fonksiyonu yetkiyi denetler, transaction açar, gereken satırı kilitler, iş kuralını uygular, denetim kaydını yazar.
4. E-posta aynı transaction içinde kuyruğa yazılır. Gönderimi arka plan süreci yapar; e-posta sunucusu kapalıysa asıl işlem kaybolmaz.

## Katmanlar

| Katman | Yeri | Sorumluluğu |
|---|---|---|
| Arayüz | `src/app`, `src/components` | Görüntüler ve formu gönderir; iş kuralı ve SQL yazan işlem içermez |
| Sunucu girişi | `src/proxy.ts`, `src/server` | Çerez, oturum, kaynak denetimi, doğrulama, güvenli hata |
| İş kuralları | `src/modules/<modül>` | Yetki, kural, transaction, denetim kaydı. Next.js'e bağlı değildir, testler doğrudan çağırır |
| Veri | `src/db`, `drizzle` | Tablo tanımları, kısıtlar, migrasyonlar |

Hatalar tek yoldan geçer: beklenen hatalar `AppError` ile kullanıcıya açıklanır, beklenmeyenler genel bir iletiye çevrilir ve yalnızca sunucuya, gizli veri olmadan yazılır.

## Zamanlanmış işler

`jobs` tablosu davet süresi, hatırlatma, tema açıklama, sonuç duyurma gibi işleri tutar. Her işin benzersiz bir anahtarı vardır, iki kez eklenmez. Süreç durmuş olsa bile kritik zaman kuralları (başvuru sonu, teslim sonu, tema açıklanma anı) okuma ve yazma sırasında veritabanı saatiyle ayrıca denetlenir.

## Teknoloji gerekçeleri

| Seçim | Neden | Bedeli |
|---|---|---|
| Next.js 16, React 19, TypeScript | Arayüz ve sunucu tek projede, uçtan uca tip denetimi; ödev TypeScript istiyor | Çatıya bağımlılık; iş kuralları bu yüzden ayrı tutuldu |
| PostgreSQL 18 | Satır kilidi, kısmi benzersiz indeks, `CHECK` ve tetikleyici; eş zamanlılık kuralları veritabanında korunuyor | Yerelde kurulum gerekiyor |
| Drizzle ORM | Şema TypeScript'te, migrasyon okunabilir SQL; parametreli sorgu | Karmaşık raporlarda yine SQL bilgisi gerekiyor |
| Veritabanında oturum (JWT değil) | Çıkış, rol iptali ve pasifleştirme anında geçerli | Her istekte bir sorgu |
| Kendi kimlik doğrulaması, Argon2id | Ücretli servis yok; hesap ancak kabul edilince açılıyor | Güvenlik sorumluluğu bizde, bu yüzden ayrıntılı test edildi |
| Veritabanı tabanlı iş kuyruğu | Redis gibi ek servis yok; iş ile veri aynı transaction'da | Çok yüksek iş hacmine uygun değil |
| Tailwind CSS ve kendi bileşenleri | Etkinlik temaları CSS değişkenleriyle değişiyor | Hazır bileşen kütüphanesinin hızı yok |
| Ayrı oyun sunucusu | Yüklenen oyun kodu sitenin oturumuna ulaşamaz | İkinci bir adres gerekiyor |
| sharp, PDFKit, write-excel-file, yauzl | Görsel, PDF, Excel ve ZIP; hepsi açık kaynak ve sunucuda çalışıyor | Güncellemeleri izlenmeli |
| Vitest ve Playwright | Kurallar gerçek PostgreSQL'e, ekranlar gerçek tarayıcıya karşı sınanıyor | Test için ikinci veritabanı gerekiyor |

Alınan bütün kararların listesi `claude.md` dosyasındadır.
