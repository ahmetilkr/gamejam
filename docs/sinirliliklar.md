# Bilinen sınırlılıklar

| Konu | Durum | Etkisi veya çözümü |
|---|---|---|
| Yayın | Uygulama internette değil; HTTPS ve üretim veritabanı yok | Barındırma seçilince [kurulum](kurulum.md) adımları denenmeli |
| E-posta | Gönderim servisi seçilmedi; iletiler klasöre yazılıyor. SMTP kodu gerçek bir servisle denenmedi | `SMTP_URL` ve `EMAIL_FROM` yazılınca açılır |
| OBS | Öğrenci bilgi sistemiyle bağlantı yok | Öğrenci durumunu organizatör transkripte bakarak onaylar |
| Zararlı dosya taraması | Dosya türü, yapısı ve PDF'teki etkin içerik her zaman denetlenir. Antivirüs yalnızca `MALWARE_SCANNER` ayarlıysa çalışır. Temiz dosya gerçek Defender ile, zararlı bulunan durum taklit programla sınandı | Oyun arşivinin içindeki programın güvenli olduğu garanti edilemez; indiren kişi kendi sorumluluğuyla açar |
| İstek sınırı | Bellekte ve süreç başına sayılır; IP bilgisi ters vekil sunucunun başlığından gelir | Birden çok kopya çalışırsa ortak sayaç gerekir. Giriş, şifre ve oy sınırları veritabanındadır, etkilenmez |
| İki aşamalı giriş | Yok | Organizatör ve yönetici hesapları için ileride eklenebilir |
| Kişisel verinin silinmesi | Başvurudaki kişisel veriler süre dolunca kendiliğinden silinir. Tek kişinin isteğiyle silme ekranı yok; katılımcı hesabı ve eski yedekler bu temizliğe girmez | İstek gelirse elle işlem gerekir |
| HTML5 oyunlar | Tarayıcı deposuna yazamaz, ilerleme kaydedemez; çok iş parçacıklı Unity/Godot derlemeleri çalışmayabilir | Güvenlik yalıtımının bedeli. Oyunun indirilebilir sürümü de yüklenebilir |
| Dosya deposu | Yerel disk | Kod `FileStorage` arayüzünü kullanıyor; bulut deposu için yeni bir uygulama yazılmalı |
| Halk oyu | Kişi başına hesap sınırı var, ama birden çok e-postası olan biri birden çok hesap açabilir | Jüri puanını etkilemez, ayrı ödüldür |
| Canlı güncelleme | Bildirimler sayfa açılınca yenilenir, anlık gelmez | Tarayıcı bildirimi yok |
| Performans ölçümü | Aynı bilgisayarda, ağ gecikmesi olmadan yapıldı | Yayın ortamında yeniden ölçülmeli |
| Tarayıcılar | Otomatik testler yalnızca Edge (Chromium) ile çalışıyor | Safari ve Firefox elle denenmedi |
| Erişilebilirlik | Otomatik tarama ve klavye testi yapıldı; ekran okuyucuyla denenmedi | Otomatik tarama sorunların tamamını bulamaz |
