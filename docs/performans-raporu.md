# Performans raporu

Bu dosyayı `npm run docs` üretir; elle değiştirme. Ölçüm `npm run measure` ile yapılır.

Ölçüm zamanı: 29.12.2026 02:30:34. Üretim derlemesi, test veritabanı, aynı bilgisayardaki istemci. Ağ gecikmesi yoktur; gerçek sunucuda süreler farklı çıkar.

"Tek" sütunları art arda 20 istek, "yük" sütunları 20 istemcinin 2,5 saniye boyunca aralıksız isteğidir. p95, isteklerin %95'inin altında kaldığı süredir.

| Sayfa | Tek p50 (ms) | Tek p95 (ms) | Yük p50 (ms) | Yük p95 (ms) | İstek/sn | Boyut (KB) |
|---|--:|--:|--:|--:|--:|--:|
| Ana sayfa | 6 | 18 | 79 | 101 | 238 | 31 |
| Etkinlik sayfası | 8 | 12 | 102 | 119 | 194 | 24 |
| Başvuru formu | 9 | 15 | 104 | 124 | 191 | 28 |
| Arşiv | 4 | 6 | 63 | 79 | 311 | 15 |
| Arşivlenen etkinlik | 11 | 16 | 143 | 169 | 141 | 43 |
| Oyun sayfası | 6 | 18 | 87 | 102 | 228 | 14 |
| Küçültülmüş görsel | 4 | 5 | 39 | 48 | 508 | 3 |
| Başvuru listesi (3000 kayıt) | 34 | 39 | 664 | 819 | 30 | 65 |
| Başvuru listesi, Türkçe arama | 16 | 26 | 136 | 167 | 145 | 66 |
| Devam özeti (6000 yoklama) | 23 | 33 | 334 | 398 | 59 | 289 |
| Raporlar (3000 başvuru) | 61 | 267 | 1094 | 1160 | 18 | 101 |
| Kullanıcı listesi | 7 | 8 | 114 | 163 | 169 | 57 |

## Alınan önlemler

- Başvuru, kullanıcı, medya ve denetim listeleri sunucuda sayfalanır, süzülür ve sıralanır.
- Yabancı anahtarlar ve sık süzülen sütunlar indekslidir; Türkçe arama `tr-x-icu` harf sırasıyla veritabanında yapılır.
- Görseller WebP'ye çevrilir, üç genişlikte üretilip saklanır, ekrana yaklaşınca yüklenir. Herkese açık dosyalar tarayıcıda bir yıl önbellekte kalır.
- HTML5 oyun ancak "Tarayıcıda oyna" düğmesine basılınca yüklenir. Her sayfa yalnızca kendi betiğini indirir.
- Oturum ve kişi bilgisi aynı istekte bir kez okunur; istekler arasında saklanmaz, çünkü yetki iptali hemen etkili olmalıdır.

## Bilinen yavaş noktalar

- 3000 başvurulu liste ve raporlar, 20 kişi aynı anda sürekli yenilerse saniyenin altında ama belirgin yavaşlar. Bu sayfaları yalnızca organizatörler açtığı için ek önbellek konmadı.
- İçerik güvenliği ilkesinin istek başına değeri yüzünden sayfalar önceden üretilip saklanamaz; her istek sunucuda çizilir.
