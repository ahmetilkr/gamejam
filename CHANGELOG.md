# Sürüm notları

## 1.1.0 (yayın adayı), 29 Aralık 2026

- **İki aşamalı giriş:** doğrulama uygulaması, kurtarma kodları, yönetici sıfırlaması, yönetici ve organizatörler için isteğe bağlı zorunluluk.
- **E-posta:** Gmail ile gönderim. Örnek adreslere ve gerçek gönderim açılmadan kuyruğa girenlere ileti çıkmaz. `npm run email:test`.
- **Hız:** siteyi derlenmiş açan `npm run hizli`; tıklamadan sonra ilerleme çubuğu; karşılaştırma sayfası yaklaşık iki kat hızlı.
- **Düzeltme:** form hata verdiğinde odak iletiyle aynı anda taşınır; hemen ardından yazılan değer kaybolmaz.
- **Tarayıcılar:** testler Edge, Chrome, Firefox ve WebKit'te çalışır. İndirilen dosyanın adı her tarayıcıda doğru gelir.

Yükseltme: `npm install`, `.env` dosyasına `TWO_FACTOR_KEY`, `npm run db:migrate`.

## 1.0.0 (yayın adayı), 28 Aralık 2026

İlk tam sürüm. İnternete açılmadı.

- **Kalite:** içerik güvenliği ilkesi, istek sınırı, antivirüs bağlantısı, kişisel veri saklama süresi, denetim kaydı ekranı, görünüm seçimi, role göre bekleyen işler, üç örnek etkinlik, yetki ve erişilebilirlik taraması, performans ölçümü, yedekleme.
- **Arşiv ve raporlar:** etkinlik arşivi, raporların CSV, Excel ve PDF çıktısı, etkinlik karşılaştırması.
- **Destek modülleri:** duyuru, medya duvarı, sertifika ve doğrulama, sponsor, bütçe, ekipman.
- **Yarışma:** yaratıcı girdiler, takım üretimi, tema ve süre, oyun teslimi, HTML5 oynatma, jüri, halk oyu, sonuçlar.
- **Eğitim kampı:** eğitim ve oturumlar, materyaller, QR ile yoklama, devam özeti, eğitmen hakedişi.
- **Başvuru ve kabul:** başvuru formu, e-posta doğrulama, bağımsız puanlama, seçim, yedek liste, davet.
- **Temel:** hesap, oturum, roller, etkinlik ayarları ve temaları.

### Yükseltme

`npm install`, `npm run db:migrate`. Uygulanmış migrasyon dosyaları değiştirilmez, her değişiklik yeni dosya olarak eklenir.
