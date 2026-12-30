# Performans raporu

Bu dosyayı `npm run docs` üretir; elle değiştirme. Ölçüm `npm run measure` ile yapılır.

Ölçüm zamanı: 30.12.2026 12:37:50. Üretim derlemesi, test veritabanı, aynı bilgisayardaki istemci. Ağ gecikmesi yoktur; gerçek sunucuda süreler farklı çıkar.

"Tek" sütunları art arda 20 istek, "yük" sütunları 20 istemcinin 2,5 saniye boyunca aralıksız isteğidir. p95, isteklerin %95'inin altında kaldığı süredir.

| Sayfa | Tek p50 (ms) | Tek p95 (ms) | Yük p50 (ms) | Yük p95 (ms) | İstek/sn | Boyut (KB) |
|---|--:|--:|--:|--:|--:|--:|
| Ana sayfa | 20 | 29 | 263 | 464 | 71 | 28 |
| Etkinlik sayfası | 19 | 30 | 308 | 395 | 65 | 24 |
| Başvuru formu | 20 | 28 | 299 | 393 | 66 | 29 |
| Arşiv | 15 | 22 | 205 | 279 | 93 | 13 |
| Arşivlenen etkinlik | 29 | 46 | 352 | 501 | 56 | 46 |
| Oyun sayfası | 15 | 59 | 228 | 316 | 84 | 14 |
| Küçültülmüş görsel | 11 | 30 | 114 | 167 | 172 | 3 |
| Başvuru listesi (3000 kayıt) | 46 | 140 | 453 | 622 | 40 | 68 |
| Başvuru listesi, Türkçe arama | 36 | 78 | 365 | 551 | 51 | 68 |
| Devam özeti (6000 yoklama) | 57 | 78 | 911 | 1028 | 23 | 291 |
| Raporlar (3000 başvuru) | 180 | 264 | 1394 | 1641 | 14 | 104 |
| Kullanıcı listesi | 24 | 30 | 397 | 520 | 52 | 71 |

## Alınan önlemler

- Başvuru, kullanıcı, medya ve denetim listeleri sunucuda sayfalanır, süzülür ve sıralanır.
- Yabancı anahtarlar ve sık süzülen sütunlar indekslidir; Türkçe arama `tr-x-icu` harf sırasıyla veritabanında yapılır.
- Görseller WebP'ye çevrilir, üç genişlikte üretilip saklanır, ekrana yaklaşınca yüklenir. Herkese açık dosyalar tarayıcıda bir yıl önbellekte kalır.
- HTML5 oyun ancak "Tarayıcıda oyna" düğmesine basılınca yüklenir. Her sayfa yalnızca kendi betiğini indirir.
- Oturum ve kişi bilgisi aynı istekte bir kez okunur; istekler arasında saklanmaz, çünkü yetki iptali hemen etkili olmalıdır.

## Bilinen yavaş noktalar

- 3000 başvurulu liste ve raporlar, 20 kişi aynı anda sürekli yenilerse saniyenin altında ama belirgin yavaşlar. Bu sayfaları yalnızca organizatörler açtığı için ek önbellek konmadı.
- İçerik güvenliği ilkesinin istek başına değeri yüzünden sayfalar önceden üretilip saklanamaz; her istek sunucuda çizilir.
