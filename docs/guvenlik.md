# Güvenlik raporu

Son gözden geçirme: 28 Aralık 2026, yerel ortam. 2 Ocak 2027'de site yayına açıldı; HTTPS, HTTP'den yönlendirme, güvenlik başlıkları ve gizli dosyaların kapalı olduğu dışarıdan denetlendi. Sunucunun kendisi bu raporun dışındadır. Dışarıdan bir sızma testi yapılmadı.

## Korunan veriler

Şifre özetleri ve oturumlar; öğrenci numarası, iletişim bilgisi, not ortalaması ve transkript; eğitmen ücretleri; açıklanmamış yarışma teması ve jüri puanları; yüklenen dosyalar.

## Tehdit analizi

STRIDE başlıklarına göre. "Kalan risk" sütunu bilerek kabul edilen kısmı gösterir.

| Tehdit | Önlem | Sınandığı yer | Kalan risk |
|---|---|---|---|
| **Kimliğe bürünme:** şifre deneme, çalınan oturum | Argon2id, en az 15 karakter, e-posta ve IP başına deneme sınırı, hesabın varlığını belli etmeyen iletiler, `HttpOnly` ve `__Host-` çerez, 60 dakika boşta ve 12 saat toplam süre, bütün oturumları kapatma, isteğe bağlı iki aşamalı giriş | `authentication.test.ts`, `two-factor.test.ts` | İki aşamalı giriş varsayılan olarak zorunlu değil |
| **Kimliğe bürünme:** başkasının öğrenci numarasıyla başvuru | Üniversite e-postası doğrulanır, doğrulanmamış başvuru yerini bırakır, öğrenci durumunu organizatör onaylar | `applications.test.ts` | Organizatörün dikkatine bağlı |
| **Değiştirme:** SQL enjeksiyonu | Bütün sorgular parametreli (Drizzle), `sql.raw` kullanılmaz | `privacy.test.ts` | |
| **Değiştirme:** sayfaya betik sokma (XSS) | React metni kaçışlar, HTML basan kod yok; CSP istek başına rastgele değer ister, satır içi olay betiği çalışmaz | `quality.spec.ts` | Tema için `style` özniteliği açık |
| **Değiştirme:** başka siteden istek (CSRF) | `Origin` denetimi, `SameSite=Lax`, durum değiştiren `GET` yok, `frame-ancestors 'none'` | `quality.spec.ts`, `security.test.ts` | |
| **Değiştirme:** eş zamanlı isteklerle kota, oy veya teslim kuralını aşma | Satır kilidi, benzersizlik ve `CHECK` kısıtları | `quota.test.ts`, `concurrency.test.ts`, `jury.test.ts` | |
| **İnkâr:** "bunu ben yapmadım" | Kritik işlemler aynı transaction'da denetim kaydına yazılır; kayıt tetikleyiciyle değiştirilemez ve silinemez | `integrity.test.ts` | Veritabanı yöneticisi tetikleyiciyi kaldırabilir |
| **Bilgi sızması:** başkasının kaydını açma (IDOR) | Yetki her modül fonksiyonunda; yetkisiz kayıt da olmayan kayıt da 404 | 7 rol, bütün adresler (`quality.spec.ts`), `authorization.test.ts` | |
| **Bilgi sızması:** tema, puan veya sonucun erken görülmesi | Tema ayrı tabloda, veritabanı saatiyle açılır; jüri yalnızca kendi puanını görür | `games.test.ts`, `jury.test.ts` | |
| **Bilgi sızması:** hata iletisi ve günlük | Kullanıcıya genel ileti; günlüğe hata türü ve kodu yazılır, sorgu değerleri yazılmaz | `security.test.ts` | |
| **Hizmet engelleme:** büyük dosya, ZIP bombası, istek seli | Dosya, etkinlik ve kişi başına sınır; arşiv açılmadan boyut ve oran denetimi; dakikalık istek sınırı | `trainings.test.ts`, `quality.spec.ts` | Dağıtık saldırıya karşı barındırma koruması gerekir |
| **Yetki yükseltme:** organizatörün kendine rol vermesi | Organizatör yalnızca eğitmen, yardımcı ve jüri rolü verir; kendi süresini ve hakedişini onaylayamaz; son yönetici kaldırılamaz | `authorization.test.ts`, `payroll.test.ts`, `last-admin.test.ts` | |
| **Yetki yükseltme:** yüklenen oyunun siteyi ele geçirmesi | Ayrı köken, `allow-same-origin` olmayan sandbox, imzalı ve 6 saatlik adres; sunucuda hiçbir yüklenen dosya çalıştırılmaz | `jam.spec.ts`, `games.test.ts` | İndirilen programı kullanıcı kendi bilgisayarında çalıştırır |

## İki aşamalı giriş

RFC 6238 ve OWASP Multifactor Authentication sayfasına göre yazıldı (`src/modules/auth/two-factor.ts`, `totp.ts`).

- Şifre doğru olunca oturum açılmaz; 5 dakika geçerli, yalnızca kod sayfasında işe yarayan ayrı bir belirteç verilir.
- Kod 6 hane ve 30 saniyedir, bir önceki ve sonraki adım da kabul edilir. Kullanılan kod, aynı anda iki istekle gelse de ikinci kez geçmez.
- Bir hesapta 15 dakikada en çok 5 yanlış kod denenir. Sınıra takılınca hesap sahibine e-posta gider, çünkü şifresi başkasında olabilir.
- Anahtar AES-256-GCM ile şifrelidir. Şifreleme anahtarı `.env` içindedir, veritabanında ve yedeğinde bulunmaz.
- 10 kurtarma kodu bir kez gösterilir, veritabanında Argon2id özeti durur, her biri bir kez geçer.
- Açma şifre, kapatma ve kod yenileme hem şifre hem kod ister. Her değişiklik bildirim, e-posta ve denetim kaydı üretir.
- Şifre sıfırlama iki aşamalı girişi kapatmaz.
- Telefonunu ve kodlarını kaybeden kişi için sistem yöneticisi gerekçe yazarak sıfırlar; kişinin oturumları kapanır.

## Kişisel veri

- Aydınlatma metni başvuruda onaylanır, onay zamanı saklanır.
- Arşivlenen etkinliğin başvurularındaki ad, iletişim, ortalama, transkript ve metinler ayarlanan süre (varsayılan 24 ay) dolunca silinir. Öğrenci numarası, bölüm, sınıf ve sonuç kalır; önceki yılın başvurusu böyle tanınır.
- Güvenlik kayıtları 30 gün, gönderilmiş e-postaların alıcısı ve metni 180 gün saklanır.
- Medyada varsayılan görünürlük etkinlik üyeleridir. Ziyaretçi, paylaşanı, yorumları ve etiketleri görmez.
- Testlerde ve örnek veride yalnızca uydurma kişiler ve `example.test` adresleri vardır.

## Yüklenen dosyalara ne yapılıyor

1. Amaca göre izinli tür ve boyut; uzantı ile içeriğin imzası birlikte uymalı.
2. Görsel yeniden kodlanır, konum gibi gizli veriler atılır.
3. Betik, program başlatma veya gömülü dosya içeren PDF ile şifreli PDF reddedilir.
4. ZIP'te yol kaçışı, sembolik bağlantı, şifreli dosya ve aşırı sıkıştırma reddedilir. Oyun dışındaki arşivlerde program dosyası da reddedilir.
5. `MALWARE_SCANNER` ayarlıysa dosya antivirüse taratılır. Tarayıcı çalışmazsa dosya kabul edilmez. Bu bilgisayarda Windows Defender bağlıdır.
6. Dosya rastgele adla, `public` dışında durur ve yetki denetleyen adresten, betik çalıştıramayacak başlıklarla verilir.

Antivirüsün zararlı dosyayı yakaladığı durum taklit bir programla sınandı; gerçek zararlı örnek kullanılmadı.

## Bağımlılıklar ve gizli bilgiler

- `npm audit --omit=dev`: 0 açık. Geliştirme araçlarında, `drizzle-kit` paketinin kullandığı eski `esbuild` yüzünden 4 orta düzey uyarı var; bu araç yayına gitmez ve ağ sunucusu olarak çalıştırılmaz.
- Güncelleme süresi: kritik ve yüksek açık 7 gün, orta 30 gün, diğerleri bir sonraki sürüm.
- `.env` hiç commit edilmedi. `.env` içindeki şifre ve anahtarların Git geçmişinin tamamında bulunmadığı karşılaştırılarak doğrulandı.

## OWASP ASVS 5.0, 1. düzey

Standardın 1. düzeydeki 70 maddesi okunup kodla karşılaştırıldı. Bu bir öz değerlendirmedir.

| Maddeler | Durum | Açıklama |
|---|---|---|
| V1.2.1–1.2.5, V1.3.2 kodlama ve enjeksiyon | Karşılanıyor | React kaçışı, parametreli sorgu, `eval` yok, antivirüs kabuk kullanmadan çağrılır, bağlantılarda yalnızca `http(s)` |
| V1.3.1, V1.5.1 HTML editörü, XML | Uygulanmaz | İkisi de yok |
| V2.1.1, V2.2.1, V2.2.2, V2.3.1 doğrulama ve iş akışı | Karşılanıyor | Sunucuda zod şemaları, adım sırası modüllerde |
| V3.2.1, V3.2.2, V3.3.1 içerik ve çerez | Karşılanıyor | `nosniff`, dosyada `sandbox`, `__Host-` öneki |
| V3.4.1 HSTS | Yayında tamamlanır | `APP_URL` https olunca 1 yıllık başlık gönderilir |
| V3.4.2, V3.5.1–3.5.3 kökenler | Karşılanıyor | CORS izni verilmez, `Origin` denetlenir |
| V4.1.1 içerik türü | Karşılanıyor | |
| V4.4.1 WebSocket | Uygulanmaz | Kullanılmıyor |
| V5.2.1, V5.2.2, V5.3.1, V5.3.2 dosyalar | Karşılanıyor | Yukarıdaki bölüm |
| V6.1.1, V6.2.1–6.2.3, V6.2.5–6.2.8, V6.3.1, V6.4.1, V6.4.2 şifre | Karşılanıyor | Sınırlar `src/modules/auth/config.ts` içinde |
| V6.2.4 yaygın şifre listesi | Kısmen | 15 karakter sınırı listedekilerin çoğunu eler, bilinen parçalar ve tekrarlar reddedilir; 3000 şifrelik liste kullanılmıyor |
| V6.3.2 varsayılan hesap | Karşılanıyor | Demo hesapları yalnızca yerel `_dev` veritabanında kurulabilir |
| V7.2.1–7.2.4, V7.4.1, V7.4.2 oturum | Karşılanıyor | Girişte eski oturum kapanır, pasifleştirme bütün oturumları kapatır |
| V8.1.1, V8.2.1, V8.2.2, V8.3.1 yetki | Karşılanıyor | [Yetki matrisi](yetki-matrisi.md) |
| V9.1.1–9.1.3, V9.2.1 imzalı belirteç | Karşılanıyor | Yalnızca oyun adresi: sabit HMAC-SHA256, süreli |
| V10.4.1–10.4.5 OAuth sunucusu | Uygulanmaz | Yok |
| V11.3.1, V11.3.2, V11.4.1 kriptografi | Karşılanıyor | Şifreleme yapılmıyor; özetlerde SHA-256 ve Argon2id |
| V12.1.1, V12.2.1, V12.2.2 TLS | Yayında tamamlanır | |
| V13.4.1 `.git` klasörü | Yayında tamamlanır | Yayın adımlarına yazıldı |
| V14.2.1 adreste gizli veri | Kısmen | E-postadaki tek kullanımlık bağlantılar belirteci adreste taşır; süreli, tek kullanımlık ve `Referrer-Policy` dışarı sızmayı önler |
| V14.3.1 çıkışta istemci verisi | Kısmen | Sayfalar `no-store`; `Clear-Site-Data` gönderilmiyor |
| V15.1.1, V15.2.1 bağımlılıklar | Karşılanıyor | Süreler yukarıda |
| V15.3.1 gereksiz alan döndürmeme | Karşılanıyor | Sayfalar yalnızca çizilen alanları tarayıcıya gönderir; dışa açık API yok |

## OWASP Cheat Sheet Series

Serinin dizininden bu projeyle ilgili sayfalar seçildi. Next.js Security ve File Upload baştan sona, Forgot Password, CSRF Prevention, HTTP Headers, Session Management, Authorization ve Multifactor Authentication sayfalarının öneri bölümleri kodla karşılaştırıldı. Şifre saklama önerisi (Argon2id, 19 MiB, 2 tur) kullanıldı. Kalan sayfaların çoğu burada olmayan teknolojileri anlatıyor ve incelenmedi.

| Öneri | Projede |
|---|---|
| Yetkiyi yalnızca proxy'ye bırakma | Proxy yetki denetlemez; sayfa ve modül denetler |
| Sunucu işlemini herkese açık uç say | Hepsi `memberAction` veya `publicAction` içinden geçer; test, bunu atlayan yeni işlemi yakalar |
| Yeni giriş noktası sınıflandırılmadan eklenirse test kalsın | Yetki taraması adresleri dosya yapısından okur, matriste olmayan adres testi düşürür |
| Kişiye özel yanıtı ortak önbelleğe koyma | Sayfalar `private, no-store` |
| Yüklemede uzantı, imza, boyut, yeniden adlandırma, yetki, ayrı depo | Var |
| Oturum numarası en az 64 bit rastgele, özeti saklanır, `__Host-` çerez | 256 bit; veritabanında yalnızca SHA-256 özeti |
| CSRF için `Sec-Fetch-Site`, yoksa `Origin`; ikisi de yoksa reddet | Aynen uygulanır |
| Şifre sıfırlamada aynı yanıt, tek kullanımlık süreli belirteç, sabit adres, bilgi e-postası, kendiliğinden giriş yok | Var; adres `APP_URL` ayarından üretilir |
| Varsayılan olarak reddet, her istekte denetle | Var |
| PDF'i yeniden oluşturma (CDR) | Yok; etkin içerik taşıyan PDF reddedilir ve dosya indirme olarak verilir |
