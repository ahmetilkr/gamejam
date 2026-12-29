# Yedekleme ve geri yükleme

Yedek iki parçadır: veritabanı ve yüklenen dosyalar. İkisi birlikte alınır; biri olmadan diğeri eksik kalır.

**Yedek kişisel veri içerir.** `yedekler/` klasörü Git'e girmez. Yedeği şifreli bir diskte tut, kimseyle paylaşma. Şifreler (`.env`) yedeğe girmez, ayrıca saklanmalıdır.

## Yedek alma

```powershell
npm run backup
```

`yedekler/<tarih-saat>/` klasörü oluşur: `veritabani.dump`, `dosyalar/`, `bilgi.json`. Başka yere yazmak için `BACKUP_DIR` değişkenini kullan. PostgreSQL varsayılan yerde değilse `PG_BIN` değişkenine `bin` klasörünü yaz.

## Geri yükleme

```powershell
npm run restore -- yedekler/2026-12-28-18-09-36 gamejam_test ./storage-geri
```

Hedef veritabanındaki tablolar silinip yedektekiler yazılır; bu yüzden hedefin adı her seferinde açıkça yazılır. Dosya klasörü önceden varsa komut durur. Yükleme tek transaction'dır, yarıda kalırsa hedef eski halinde kalır.

Gerçek kayıpta: uygulamayı ve arka plan sürecini durdur, geri yükle, `STORAGE_DIR` değerini yeni klasöre çevir, süreçleri aç.

`.env` yedeğe girmez. `TWO_FACTOR_KEY` olmadan geri yüklenen veritabanında doğrulama uygulaması kodları çalışmaz; bu değeri yedekten ayrı, güvenli bir yerde sakla.

## Yapılan deneme

28 Aralık 2026'da geliştirme veritabanının yedeği alınıp test veritabanına geri yüklendi. 87 tablonun satır sayısı ve içerik özeti, 3 tetikleyici ve 27 dosya kaynakla karşılaştırıldı, fark çıkmadı.

## Yayındaki öneri

Günlük otomatik yedek, 30 gün saklama, en az bir kopyanın başka bir makinede tutulması ve ayda bir geri yükleme denemesi. Otomatik zamanlama henüz kurulmadı; yayın ortamı seçilince yapılacak. Saklama süresi dolup silinen kişisel veri eski yedeklerde kalır, bu yüzden yedekler de süresiz tutulmamalıdır.
