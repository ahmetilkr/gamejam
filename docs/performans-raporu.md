# Performans raporu

Bu dosyayı `npm run docs` üretir; elle değiştirme. Ölçüm `npm run measure` ile yapılır.

Ölçüm zamanı: 28.12.2026 21:08:50. Üretim derlemesi, test veritabanı, aynı bilgisayardaki istemci. Ağ gecikmesi yoktur; gerçek sunucuda süreler farklı çıkar.

"Tek" sütunları art arda 20 istek, "yük" sütunları 20 istemcinin 2,5 saniye boyunca aralıksız isteğidir. p95, isteklerin %95'inin altında kaldığı süredir.

| Sayfa | Tek p50 (ms) | Tek p95 (ms) | Yük p50 (ms) | Yük p95 (ms) | İstek/sn | Boyut (KB) |
|---|--:|--:|--:|--:|--:|--:|
| Ana sayfa | 5 | 7 | 59 | 73 | 331 | 17 |
| Etkinlik sayfası | 8 | 10 | 104 | 120 | 192 | 24 |
| Başvuru formu | 8 | 10 | 106 | 123 | 187 | 29 |
| Arşiv | 6 | 8 | 65 | 77 | 304 | 14 |
| Arşivlenen etkinlik | 11 | 15 | 140 | 164 | 144 | 43 |
| Oyun sayfası | 9 | 23 | 87 | 102 | 227 | 14 |
| Küçültülmüş görsel | 4 | 6 | 38 | 44 | 527 | 3 |
| Başvuru listesi (3000 kayıt) | 35 | 152 | 734 | 933 | 26 | 64 |
| Başvuru listesi, Türkçe arama | 14 | 45 | 133 | 158 | 150 | 64 |
| Devam özeti (6000 yoklama) | 21 | 26 | 309 | 398 | 63 | 288 |
| Raporlar (3000 başvuru) | 37 | 106 | 769 | 892 | 25 | 100 |
| Kullanıcı listesi | 7 | 10 | 112 | 136 | 177 | 58 |

## Alınan önlemler

- Başvuru, kullanıcı, medya ve denetim listeleri sunucuda sayfalanır, süzülür ve sıralanır.
- Yabancı anahtarlar ve sık süzülen sütunlar indekslidir; Türkçe arama `tr-x-icu` harf sırasıyla veritabanında yapılır.
- Görseller WebP'ye çevrilir, üç genişlikte üretilip saklanır, ekrana yaklaşınca yüklenir. Herkese açık dosyalar tarayıcıda bir yıl önbellekte kalır.
- HTML5 oyun ancak "Tarayıcıda oyna" düğmesine basılınca yüklenir. Her sayfa yalnızca kendi betiğini indirir.
- Oturum ve kişi bilgisi aynı istekte bir kez okunur; istekler arasında saklanmaz, çünkü yetki iptali hemen etkili olmalıdır.

## Bilinen yavaş noktalar

- 3000 başvurulu liste ve raporlar, 20 kişi aynı anda sürekli yenilerse saniyenin altında ama belirgin yavaşlar. Bu sayfaları yalnızca organizatörler açtığı için ek önbellek konmadı.
- İçerik güvenliği ilkesinin istek başına değeri yüzünden sayfalar önceden üretilip saklanamaz; her istek sunucuda çizilir.
