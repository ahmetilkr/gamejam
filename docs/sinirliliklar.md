# Bilinen sınırlılıklar

| Konu | Durum | Etkisi veya çözümü |
|---|---|---|
| Yayın | Site VPS'te HTTPS ile açık, ama e-posta hesabı yazılmadığı için hesap açma ve şifre sıfırlama iletileri gitmiyor. Adres ücretsiz bir ad hizmetine (sslip.io) bağlı | E-posta hesabı sunucudaki `ayarlar/site.env` dosyasına yazılır; kendi alan adı alınırsa aynı dosyada değiştirilir |
| Yayındaki dosya taraması | Sunucuda antivirüs yok, `MALWARE_SCANNER=off` | Dosya türü ve yapısı yine denetlenir |
| Yedeklerin yeri | Gece yedekleri sitenin çalıştığı sunucuda durur | Sunucu kaybolursa yedek de kaybolur; ara sıra başka yere kopyalanmalı |
| E-posta | Gmail üzerinden gönderim açık; tek kişiye deneme iletisi ulaştı. Şifre sıfırlama gerçek e-postayla uçtan uca henüz denenmedi | Gmail günlük gönderimi sınırlar (yaklaşık 500 alıcı). Site yalnızca bu bilgisayarda çalıştığı için iletilerdeki bağlantılar başka cihazda açılmaz |
| OBS | Öğrenci bilgi sistemiyle bağlantı yok | Öğrenci durumunu organizatör transkripte bakarak onaylar |
| Zararlı dosya taraması | Dosya türü, yapısı ve PDF'teki etkin içerik her zaman denetlenir. Antivirüs yalnızca `MALWARE_SCANNER` ayarlıysa çalışır. Temiz dosya gerçek Defender ile, zararlı bulunan durum taklit programla sınandı | Oyun arşivinin içindeki programın güvenli olduğu garanti edilemez; indiren kişi kendi sorumluluğuyla açar |
| İstek sınırı | Bellekte ve süreç başına sayılır; IP bilgisi ters vekil sunucunun başlığından gelir | Birden çok kopya çalışırsa ortak sayaç gerekir. Giriş, şifre ve oy sınırları veritabanındadır, etkilenmez |
| İki aşamalı giriş | Doğrulama uygulamasıyla (TOTP); isteğe bağlı, yönetici ve organizatörlere zorunlu tutulabilir | Kodu sahte bir siteye yazan kişiyi korumaz; bunun için geçiş anahtarı (passkey) gerekir. `TWO_FACTOR_KEY` kaybolursa uygulama kodları çalışmaz, kurtarma kodları çalışır |
| Kişisel verinin silinmesi | Başvurudaki kişisel veriler süre dolunca kendiliğinden silinir. Tek kişinin isteğiyle silme ekranı yok; katılımcı hesabı ve eski yedekler bu temizliğe girmez | İstek gelirse elle işlem gerekir |
| HTML5 oyunlar | Tarayıcı deposuna yazamaz, ilerleme kaydedemez; çok iş parçacıklı Unity/Godot derlemeleri çalışmayabilir | Güvenlik yalıtımının bedeli. Oyunun indirilebilir sürümü de yüklenebilir |
| Dosya deposu | Yerel disk | Kod `FileStorage` arayüzünü kullanıyor; bulut deposu için yeni bir uygulama yazılmalı |
| Halk oyu | Kişi başına hesap sınırı var, ama birden çok e-postası olan biri birden çok hesap açabilir | Jüri puanını etkilemez, ayrı ödüldür |
| Canlı güncelleme | Bildirimler sayfa açılınca yenilenir, anlık gelmez | Tarayıcı bildirimi yok |
| Performans ölçümü | Aynı bilgisayarda, ağ gecikmesi olmadan yapıldı | Yayın ortamında yeniden ölçülmeli |
| Tarayıcılar | Otomatik testler Edge, Google Chrome, Firefox ve WebKit ile çalışıyor | Safari'nin motoruyla denendi, gerçek Safari'de denenmedi. Windows'taki WebKit yük altında ara sıra yanıt vermeyi bırakıyor (80 tekrarda 1); nedeni bulunamadı, bu motorda en çok iki test birlikte çalışır. Yerelde (HTTP) Safari ile giriş yapılamaz: güvenli çerezi yalnızca HTTPS'te kabul eder |
| Erişilebilirlik | Otomatik tarama ve klavye testi yapıldı; ekran okuyucuyla denenmedi | Otomatik tarama sorunların tamamını bulamaz |
