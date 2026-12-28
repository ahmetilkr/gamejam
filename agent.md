# Yapılacaklar Listesi: Oyun Geliştirme Kampı ve Game Jam Yönetim Platformu

Balıkesir Üniversitesi, Bilgisayar Mühendisliği, İleri İnternet Programlama dönem projesi.
Kaynak: `Game_Jam_Donem_Projesi.pdf` (7 sayfa). Bölüm numaraları (01–27) PDF ile aynıdır.

**Amaç:** BAÜN'de düzenlenen kamp ve Game Jam etkinliklerinin başvurudan arşive kadar bütün süreçlerini yönetmek. Sistem sonraki yıllarda da kullanılabilecek modüler ve yapılandırılabilir bir web uygulaması olmalıdır.

## Bu dosya nasıl kullanılır

- `[ ]` yapılmadı, `[x]` bitti. Her maddenin bir kodu var; "05.3'ü yap" demek yeterli.
- Bir maddeye başlamadan önce ilgili dosyalar `claude.md` içinden bulunur, bütün proje taranmaz.
- Madde ancak gerçekten çalışıyorsa, sunucu tarafı yetkisi varsa ve denenmişse işaretlenir. PDF'e göre yalnızca arayüzü olan veya sahte çalışan özellik tamamlanmış sayılmaz.
- Madde bitince aynı anda iki şey yapılır: burada tik atılır, eklenen veya değişen dosyalar `claude.md`'ye yazılır.
- *(öneri)* yazan yerler PDF'te yoktur, işi kolaylaştırmak için eklenmiştir.

## İçindekiler

| Kısım | Bölümler |
|---|---|
| Başlangıç | Netleşecek konular, önerilen yapım sırası |
| A: Fonksiyonel | 01–20 |
| B–C: Teknik ve güvenlik | 21–24 |
| D–F: Kalite, test, teslim | 25–27 |
| G–H: Değerlendirme | Puan tablosu, genel kurallar, savunma hazırlığı |

---

## Netleşecek konular

PDF bunları belirtmiyor; öğretim elemanına sorulmalı veya birlikte karar verilmeli.

- [x] 00.1 Teslim tarihi (ahmet biliyor, sorun değil)
- [x] 00.2 Bireysel mi, takım mı olduğu (PDF "bireysel savunma" diyor, takım büyüklüğü yazmıyor) (ahmet biliyor, sorun değil)
- [x] 00.3 Teslimin nereye yapılacağı (ahmet biliyor, sorun değil)
- [x] 00.4 Teknoloji seçimi: PDF'te TypeScript ve ilişkisel veritabanı var; çatı, veritabanı ürünü ve barındırma serbest (Next.js + PostgreSQL + Drizzle; barındırma sonraya bırakıldı)
- [ ] 00.5 E-posta gönderim servisi ve dosya depolama servisi

## Önerilen yapım sırası (öneri)

PDF bir sıra vermiyor. Modüllerin birbirine bağımlılığına göre:

1. **Temel:** 00, 21, 22, 27'nin Git maddeleri, 23 ve 24'ün altyapısı
2. **Kullanıcı ve etkinlik:** 01, 02, 20
3. **Başvurudan kabule:** 03, 04, 05 (14'ün e-posta altyapısıyla birlikte)
4. **Kamp:** 06, 07, 08
5. **Yarışma:** 09, 10, 11, 12, 13
6. **Destek modülleri:** 14'ün kalanı, 15, 16, 17
7. **Arşiv ve raporlar:** 18, 19
8. **Kapanış:** 25, 26, 27, savunma hazırlığı

Güvenlik (22–24), test (25) ve yapılandırma (20) sona bırakılmaz; her modülle birlikte yapılır.

---

# A. Fonksiyonel gereksinimler

## 01 Kullanıcı ve yetki yönetimi

Roller:
- [x] 01.1 Sistem yöneticisi
- [x] 01.2 Organizatör
- [ ] 01.3 Eğitmen
- [ ] 01.4 Yardımcı eğitmen
- [ ] 01.5 Jüri
- [ ] 01.6 Katılımcı
- [ ] 01.7 Başvuru sahibi
- [ ] 01.8 Ziyaretçi

Yetki ve hesap:
- [x] 01.9 Aynı kişide birden fazla rol
- [x] 01.10 Etkinlik bazlı yetkiler
- [x] 01.11 Bir etkinliğe birden fazla organizatör atanması
- [x] 01.12 Profil düzenleme
- [x] 01.13 Hesap etkinleştirme ve pasifleştirme
- [x] 01.14 Şifre değiştirme
- [ ] 01.15 Şifre sıfırlama

## 02 Etkinlik ve görsel tema

Etkinlik:
- [x] 02.1 Etkinlik oluşturma
- [x] 02.2 Taslak, yayın ve arşiv durumları
- [x] 02.3 Aynı yılda birden fazla etkinlik
- [x] 02.4 Önceki etkinliğin ayarlarından kopyalama
- [x] 02.5 Ad, yıl ve açıklama yönetimi
- [x] 02.6 Konum ve iletişim bilgisi yönetimi
- [x] 02.7 Kuralların yönetimi
- [x] 02.8 Tarihlerin yönetimi
- [x] 02.9 Başvuru, eğitim, yarışma ve sonuç aşamaları
- [x] 02.10 Programcı ve tasarımcı kontenjanları
- [x] 02.11 Takvim ayarları
- [x] 02.12 Görünürlük ayarları

Etkinliğe özel tema:
- [x] 02.13 Logo
- [x] 02.14 Kapak görseli
- [x] 02.15 Arka plan
- [x] 02.16 Renkler
- [x] 02.17 Yazı tipi
- [x] 02.18 Ana sayfa düzeni

Etkinlik sayfası:
- [ ] 02.19 Sponsorlar bölümü
- [x] 02.20 Eğitmenler bölümü
- [x] 02.21 Organizatörler bölümü
- [x] 02.22 SSS bölümü
- [x] 02.23 Geri sayım
- [x] 02.24 Yayın ön izlemesi
- [x] 02.25 Geçmiş etkinliklerin temalarının korunması

## 03 Başvuru formu ve doğrulama

Zorunlu alanlar:
- [x] 03.1 Ad-soyad
- [x] 03.2 Öğrenci numarası
- [x] 03.3 Telefon
- [x] 03.4 E-posta
- [x] 03.5 Fakülte/yüksekokul
- [x] 03.6 Bölüm
- [x] 03.7 Sınıf
- [x] 03.8 Genel not ortalaması
- [x] 03.9 Kategori (programcı/tasarımcı)
- [x] 03.10 Transkript yükleme (en fazla 10 MB)

İsteğe bağlı alanlar:
- [x] 03.11 GitHub
- [x] 03.12 Portfolyo
- [x] 03.13 Önceki oyun geliştirme deneyimi
- [x] 03.14 Bilinen teknoloji ve araçlar
- [x] 03.15 Katılım motivasyonu

Kurallar ve süreç:
- [x] 03.16 Yalnızca BAÜN öğrencilerinin başvurabilmesi
- [x] 03.17 Üniversite e-postasının doğrulanması
- [x] 03.18 Öğrenci durumunun doğrulanması. **Dikkat:** OBS entegrasyonu varmış gibi varsayılmayacak
- [x] 03.19 Fakülte ve bölüm listeleri
- [x] 03.20 Dinamik alan ve zorunluluk ayarları
- [x] 03.21 Mükerrer başvurunun engellenmesi
- [x] 03.22 Başvuru süresi içinde güncelleme
- [x] 03.23 Başvuru sahibinin sonucunu takip edebilmesi
- [x] 03.24 Başvuru e-postası

## 04 Aday değerlendirme ve seçim

- [x] 04.1 Adayları filtreleme
- [x] 04.2 Transkript inceleme
- [x] 04.3 GitHub API ile değerlendirme
- [x] 04.4 Portfolyo değerlendirmesi
- [x] 04.5 Organizatörlerin birbirinden bağımsız puanları
- [x] 04.6 Organizatörlerin özel notları
- [x] 04.7 Dinamik kriterler ve ağırlıklar
- [x] 04.8 2. ve 3. sınıflara öncelik
- [x] 04.9 Önceki yıllarda reddedilenlerin tespiti
- [x] 04.10 Önceki yıllarda reddedilenlere öncelik
- [x] 04.11 Puan sıralaması
- [x] 04.12 Asil ve yedek listeler
- [x] 04.13 Gerekçeli manuel seçim
- [x] 04.14 Dışa aktarma

## 05 Kabul ve katılım onayı

- [x] 05.1 Kabul edilen öğrenciye otomatik hesap açılması
- [x] 05.2 Kabul e-postası
- [x] 05.3 İlk giriş yöntemi, ikisinden biri: tek kullanımlık geçici şifre (ilk girişte zorunlu değişiklik) **veya** süreli aktivasyon bağlantısı
- [x] 05.4 Öğrencinin katılımı onaylaması veya reddetmesi
- [x] 05.5 Onay son tarihi
- [x] 05.6 Süresi dolan davetlerin işlenmesi
- [x] 05.7 Boş kontenjan için yedek aday daveti
- [x] 05.8 E-posta gönderim durumunun takibi
- [x] 05.9 Başarısız gönderimlerin yeniden denenmesi

## 06 Eğitim kampı yönetimi

- [x] 06.1 Eğitim planlama: gün, saat, konum, başlık, açıklama, süre
- [x] 06.2 Bir eğitime birden fazla eğitmen atanması
- [x] 06.3 Bir eğitime birden fazla yardımcı eğitmen atanması
- [x] 06.4 Takvim görünümü
- [x] 06.5 Program değişikliklerinin bildirilmesi
- [x] 06.6 Eğitmenin materyal paylaşması: not, sunum, PDF, kaynak kodu, video, bağlantı
- [x] 06.7 Katılımcıların materyallere erişmesi
- [x] 06.8 Katılımcıların eğitim hakkında soru sorması
- [x] 06.9 Eğitmen cevapları
- [x] 06.10 Eğitim değerlendirmeleri

## 07 Eğitmen ve yardımcı eğitmen ücretleri

- [x] 07.1 Kişi bazlı farklı ücret tarifeleri
- [x] 07.2 Eğitim bazlı farklı ücret tarifeleri
- [x] 07.3 Eğitmen ve yardımcı eğitmen ücretlerinin bağımsız belirlenmesi
- [x] 07.4 Planlanan eğitim süresinin kaydı
- [x] 07.5 Gerçekleşen eğitim süresinin kaydı
- [x] 07.6 Organizatörün gerçekleşen süreyi onaylaması
- [x] 07.7 Ücretin onaylanan süre üzerinden otomatik hesaplanması
- [x] 07.8 Kişi bazında toplam eğitim süresi ve hakediş
- [x] 07.9 Etkinlik bazında toplam eğitim maliyeti
- [x] 07.10 Ödeme bekliyor, onaylandı ve ödendi durumları
- [x] 07.11 Ödeme tarihi ve açıklaması
- [x] 07.12 Tarife değişince önceki onaylı hakedişlerin korunması
- [x] 07.13 Düzeltme işlemlerinin kayıt altına alınması
- [x] 07.14 Eğitmenlerin yalnızca kendi hakedişlerini görmesi
- [x] 07.15 Organizatörlerin ödeme ve maliyet raporlarını dışa aktarması

## 08 Yoklama ve devam zorunluluğu

- [x] 08.1 Oturum bazlı manuel yoklama
- [x] 08.2 Oturum bazlı süreli QR kodlu yoklama
- [x] 08.3 Mükerrer kayıt engeli
- [x] 08.4 Geç katılım
- [x] 08.5 Mazeretli ve mazeretsiz devamsızlık
- [x] 08.6 Yapılandırılabilir devam koşulu
- [x] 08.7 Otomatik devam oranı
- [x] 08.8 Öğrencinin kendi devam durumunu görmesi
- [x] 08.9 Devamsızlık uyarıları
- [x] 08.10 Koşulu karşılamayanların tespiti
- [x] 08.11 Yoklama değişiklik geçmişi

## 09 Yaratıcı girdiler

- [x] 09.1 Katılımcıdan iki kavram alınması
- [x] 09.2 Katılımcıdan iki renk alınması (renk seçici ile)
- [x] 09.3 Katılımcıdan bir cümle alınması
- [x] 09.4 Girdi sayısı ve türlerinin yapılandırılabilmesi
- [x] 09.5 Son tarihe kadar düzenleme
- [x] 09.6 Eksik girdi takibi
- [x] 09.7 Takım oluşturulana kadar diğer katılımcılardan gizleme
- [x] 09.8 Takım oluştuktan sonra yalnızca ilgili takım içinde gösterme

## 10 Takım oluşturma

- [x] 10.1 Takım sayısının yapılandırılması
- [x] 10.2 Takım büyüklüğünün yapılandırılması
- [x] 10.3 Programcı/tasarımcı dağılımının yapılandırılması
- [x] 10.4 PDF'teki örneğin çalışması: 16 programcı + 8 tasarımcı, 8 takım, her takımda 2 programcı ve 1 tasarımcı
- [x] 10.5 Kurallara uygun, dengeli ve rastgele atama
- [x] 10.6 Sonuç ön izlemesi
- [x] 10.7 Yeniden oluşturma
- [x] 10.8 Gerekçeli manuel değişiklik
- [x] 10.9 Oluşturma geçmişi
- [x] 10.10 Katılımcı ayrıldığında takımın yeniden düzenlenebilmesi
- [x] 10.11 Takım adı ve logosu
- [x] 10.12 Takım profili ve üye listesi
- [x] 10.13 Takıma özel çalışma alanı

## 11 Game Jam süreci

- [x] 11.1 Yarışma temasının belirlenen tarihte otomatik açıklanması
- [x] 11.2 Açıklanmadan önce temaya yetkisiz erişimin engellenmesi
- [x] 11.3 Yarışma kuralları
- [x] 11.4 Geri sayım
- [x] 11.5 Süre uzatma
- [x] 11.6 Takım görevleri ve görev paylaşımı
- [x] 11.7 Devlog
- [x] 11.8 GitHub depo bağlantısı
- [x] 11.9 Eğitmen/yardımcı eğitmenden destek talebi oluşturma
- [x] 11.10 Destek taleplerinin takibi
- [x] 11.11 Organizatörün geliştirme durumlarını izlemesi
- [x] 11.12 Organizatörün teslim durumlarını izlemesi

## 12 Oyun teslim ve yayınlama

Oyun kaydı alanları:
- [x] 12.1 Ad, açıklama ve tür
- [x] 12.2 Motor ve teknolojiler
- [x] 12.3 Kapak ve ekran görüntüleri
- [x] 12.4 Tanıtım videosu
- [x] 12.5 Kaynak kodu/GitHub
- [x] 12.6 Oyun dosyası veya indirme bağlantısı
- [x] 12.7 Oynanış talimatları
- [x] 12.8 Üyeler ve görevleri

Teslim ve yayın:
- [x] 12.9 Sürümlü teslimler
- [x] 12.10 Teslim zamanı ve sürüm geçmişi
- [x] 12.11 Son tarih kontrolü
- [x] 12.12 Jüriye sunulacak sürümün kesinleştirilmesi
- [x] 12.13 Son tarih sonrası yetkisiz değişikliklerin engellenmesi
- [x] 12.14 Organizatör onayı ile yayınlama
- [x] 12.15 Kalıcı oyun sayfası
- [x] 12.16 Uygun HTML5 oyunlarının güvenli, izole ortamda tarayıcıdan oynanması

## 13 Jüri değerlendirmesi

- [x] 13.1 Etkinlik bazlı jüri atama
- [x] 13.2 Dinamik kriterler
- [x] 13.3 Puan aralıkları ve ağırlıklar
- [x] 13.4 Bağımsız değerlendirme
- [x] 13.5 Taslak değerlendirme
- [x] 13.6 Yazılı geri bildirim
- [x] 13.7 Eksik değerlendirme takibi
- [x] 13.8 Onaylanan değerlendirmelerin korunması
- [x] 13.9 Nihai puan hesaplama
- [x] 13.10 Eşitlik kuralları
- [x] 13.11 Çoklu ödül kategorileri
- [x] 13.12 Sonuçların planlanan zamanda açıklanması
- [x] 13.13 Halkın favorisi oylaması
- [x] 13.14 Mükerrer ve kötüye kullanım amaçlı oyların engellenmesi

## 14 Duyuru ve bildirim

- [ ] 14.1 Etkinlik bazlı duyurular
- [ ] 14.2 Rol bazlı duyurular
- [ ] 14.3 Planlanmış yayın
- [x] 14.4 Uygulama içi bildirimler
- [x] 14.5 E-posta bildirimleri
- [x] 14.6 Okunma durumu
- [x] 14.7 Yönetilebilir e-posta şablonları

Hatırlatmalar:
- [x] 14.8 Başvuru
- [x] 14.9 Kabul onayı
- [x] 14.10 Eğitim
- [x] 14.11 Oyun teslimi
- [x] 14.12 Jüri değerlendirmesi

## 15 Medya ve sosyal paylaşım

- [ ] 15.1 Katılımcı ve organizatörlerin fotoğraf/video paylaşması
- [ ] 15.2 Açıklama
- [ ] 15.3 Beğeni
- [ ] 15.4 Yorum
- [ ] 15.5 Kişi ve takım etiketleme
- [ ] 15.6 Uygunsuz içerik bildirimi
- [ ] 15.7 Moderasyon
- [ ] 15.8 Albümler
- [ ] 15.9 Etkinlik ve tarih filtreleri
- [ ] 15.10 Herkese açık veya etkinliğe özel görünürlük
- [ ] 15.11 Büyük ekran için canlı paylaşım duvarı
- [ ] 15.12 Görsel optimizasyonu

## 16 Sertifika ve belgeler

- [ ] 16.1 Katılımcı belgesi
- [ ] 16.2 Eğitmen belgesi
- [ ] 16.3 Yardımcı eğitmen belgesi
- [ ] 16.4 Jüri belgesi
- [ ] 16.5 Ödül belgesi
- [ ] 16.6 Etkinlik bazlı şablonlar
- [ ] 16.7 PDF üretimi
- [ ] 16.8 Devam/katılım koşullarına göre otomatik belge tanımlama
- [ ] 16.9 Benzersiz belge numarası veya QR ile doğrulama
- [ ] 16.10 Belge iptali
- [ ] 16.11 Geçmiş belgelerin görüntülenmesi

## 17 Sponsor, kaynak ve bütçe

- [ ] 17.1 Sponsor adı, logosu, bağlantısı ve kategorisi
- [ ] 17.2 Nakdi ve ayni destek kaydı
- [ ] 17.3 Etkinlik bütçesi
- [ ] 17.4 Gelir/gider ve harcama kategorileri
- [ ] 17.5 Eğitmen maliyetlerinin bütçeye yansıtılması
- [ ] 17.6 Bilgisayar/ekipman envanteri
- [ ] 17.7 Takım ve çalışma alanı tahsisi
- [ ] 17.8 Yemek/ikram planlaması
- [ ] 17.9 Organizatörler arasında görev dağılımı
- [ ] 17.10 Görev durumu
- [ ] 17.11 Etkinlik maliyet raporu

## 18 Etkinlik arşivi

- [ ] 18.1 Tamamlanan her etkinliğin kendi görsel temasını koruyan kalıcı sayfası
- [ ] 18.2 Açıklama ve tarihler
- [ ] 18.3 Katılımcı/takımlar
- [ ] 18.4 Organizatörler, eğitmen/yardımcılar ve jüri
- [ ] 18.5 Sponsorlar
- [ ] 18.6 Eğitim programı ve yarışma teması
- [ ] 18.7 Oyunlar
- [ ] 18.8 Kazananlar, ödüller ve sonuçlar
- [ ] 18.9 Fotoğraflar ve videolar
- [ ] 18.10 İstatistikler
- [ ] 18.11 Yıllara göre arama ve filtreleme
- [ ] 18.12 Yeni etkinliklerin geçmiş kayıtları değiştirmemesi
- [ ] 18.13 Gizli ve kişisel verilerin genel arşivde yayımlanmaması

## 19 Yönetim paneli ve istatistikler

Raporlar:
- [ ] 19.1 Başvuru
- [ ] 19.2 Kabul/ret
- [ ] 19.3 Fakülte/bölüm/sınıf
- [ ] 19.4 Programcı/tasarımcı
- [ ] 19.5 Tekrar başvuru
- [ ] 19.6 Devam
- [ ] 19.7 Eğitim saati
- [ ] 19.8 Eğitmen hakedişleri
- [ ] 19.9 Takım teslimleri
- [ ] 19.10 Jüri ilerlemesi
- [ ] 19.11 Sonuçlar
- [ ] 19.12 Bütçe
- [ ] 19.13 Yıllar arası karşılaştırmalar

Sunum ve çıktı:
- [ ] 19.14 Grafik, tablo ve filtreler
- [ ] 19.15 Excel/CSV çıktısı
- [ ] 19.16 Uygun raporlar için PDF çıktısı

## 20 Yapılandırma ilkesi

Aşağıdakiler kaynak kodunda sabitlenmeyecek, yönetim panelinden ayarlanabilecek:
- [x] 20.1 Kontenjanlar
- [x] 20.2 Öncelikler
- [x] 20.3 Başvuru alanları
- [x] 20.4 Takım kuralları
- [x] 20.5 Devam eşiği
- [x] 20.6 Yaratıcı girdi türleri
- [x] 20.7 Ücretler
- [x] 20.8 Jüri kriterleri
- [ ] 20.9 Sertifika koşulları
- [x] 20.10 Tarihler
- [x] 20.11 Görsel temalar

---

# B–C. Teknik ve güvenlik gereksinimleri

## 21 Yazılım mimarisi ve veritabanı

Mimari:
- [ ] 21.1 Modüler mimari
- [ ] 21.2 Arayüz, iş mantığı ve veri erişimi ayrımı
- [ ] 21.3 Tekrar kullanılabilir bileşenler
- [ ] 21.4 Tutarlı klasör ve API düzeni
- [x] 21.5 TypeScript ile tip güvenliği
- [ ] 21.6 Merkezi hata yönetimi
- [ ] 21.7 Geliştirme, test ve üretim ortamlarının ayrılması
- [x] 21.8 Uzun işlemlerin istekleri engellememesi
- [x] 21.9 Harici servis kesintilerinin yönetimi
- [ ] 21.10 Mimari seçimlerin gerekçelendirilmesi

Veritabanı:
- [x] 21.11 İlişkisel veritabanı ve normalizasyon
- [ ] 21.12 ER diyagramı
- [x] 21.13 Anahtarlar, indeksler ve bütünlük kısıtları
- [x] 21.14 Mükerrer kayıtların veritabanı seviyesinde engellenmesi
- [x] 21.15 Kritik işlemlerde transaction
- [x] 21.16 Kritik işlemlerde eş zamanlılık kontrolü
- [x] 21.17 Migrasyon
- [ ] 21.18 Örnek veri
- [ ] 21.19 Yedekleme ve geri yükleme
- [ ] 21.20 Geçmiş etkinliklerin veri bütünlüğü

## 22 Kimlik doğrulama ve yetkilendirme

- [x] 22.1 Güvenli kimlik doğrulama
- [x] 22.2 Oturum yönetimi
- [x] 22.3 Oturum iptali
- [x] 22.4 Güvenli parola özeti veya güvenilir kimlik servisi
- [x] 22.5 Süreli, tek kullanımlık sıfırlama/aktivasyon
- [x] 22.6 Rol bazlı sunucu tarafı yetkilendirme
- [x] 22.7 Etkinlik bazlı sunucu tarafı yetkilendirme
- [x] 22.8 Kaynak sahipliği bazlı sunucu tarafı yetkilendirme
- [ ] 22.9 Yetkisiz API erişimlerinin engellenmesi
- [x] 22.10 Başarısız girişlere hız sınırlaması

## 23 Web ve API güvenliği

- [ ] 23.1 SQL injection koruması
- [ ] 23.2 XSS koruması
- [x] 23.3 Uygun CSRF koruması
- [ ] 23.4 IDOR/BOLA koruması
- [ ] 23.5 İstemci tarafı veri doğrulaması
- [ ] 23.6 Sunucu tarafı veri doğrulaması
- [ ] 23.7 API hız sınırlaması
- [ ] 23.8 HTTPS
- [ ] 23.9 Güvenlik başlıkları
- [ ] 23.10 Gizli anahtarların istemciye veya GitHub'a aktarılmaması
- [ ] 23.11 Ortam değişkenleri
- [ ] 23.12 Bağımlılık kontrolleri
- [ ] 23.13 Güvenli hata mesajları
- [ ] 23.14 Kritik işlem denetim kayıtları

## 24 Dosya ve kişisel veri güvenliği

Dosyalar:
- [x] 24.1 İzinli dosya türü kontrolü
- [x] 24.2 Dosya içeriği kontrolü
- [x] 24.3 Dosya boyutu kontrolü
- [x] 24.4 Güvenli dosya adları
- [ ] 24.5 Zararlı dosya kontrolü
- [x] 24.6 Depolama kotaları
- [x] 24.7 Özel ve genel dosyaların ayrılması
- [x] 24.8 Transkript ve benzeri özel dosyalara yetki kontrollü erişim
- [ ] 24.9 Oyun dosyalarının ana sunucuda çalıştırılmaması
- [ ] 24.10 HTML5 oyunlarının oturum ve verilerden izolasyonu

Kişisel veri:
- [ ] 24.11 Öğrenci numarası, iletişim, transkript ve ücret verilerinin korunması
- [ ] 24.12 Medya görünürlük izinleri
- [ ] 24.13 Veri saklama ve silme politikaları
- [ ] 24.14 Loglarda gizli bilgi bulunmaması
- [ ] 24.15 Geliştirme ve testlerde gerçek öğrenci verisi yerine sentetik veri kullanılması

PDF'teki güvenlik referansları:
- [ ] 24.16 OWASP ASVS incelendi (asvs.owasp.org)
- [ ] 24.17 OWASP Cheat Sheet Series incelendi (cheatsheetseries.owasp.org)

---

# D–F. Kalite, test ve teslim

## 25 UI/UX, performans ve test

Arayüz:
- [ ] 25.1 Modern ve özgün tasarım
- [ ] 25.2 Mobil uyumlu tasarım
- [ ] 25.3 Rol bazlı paneller
- [ ] 25.4 Tutarlı bileşenler
- [ ] 25.5 Açık/koyu tema
- [ ] 25.6 Anlaşılır navigasyon
- [ ] 25.7 Form, hata, başarı, yükleniyor ve boş durumları
- [ ] 25.8 Kritik işlem onayları
- [ ] 25.9 Klavye ile kullanım
- [ ] 25.10 Yeterli kontrast
- [ ] 25.11 Erişilebilir formlar
- [x] 25.12 Mobil başvuru deneyimi
- [ ] 25.13 Mobil yoklama deneyimi

Performans:
- [ ] 25.14 Sayfalama
- [ ] 25.15 Sunucu tarafı filtre ve sıralama
- [ ] 25.16 Sorgu optimizasyonu
- [ ] 25.17 Önbellek
- [ ] 25.18 Görsel optimizasyonu
- [ ] 25.19 Dinamik yükleme
- [ ] 25.20 Yükleme ilerlemesi
- [ ] 25.21 Eş zamanlı başvuru/teslim testi
- [ ] 25.22 Ölçümlü performans testi

Testler:
- [ ] 25.23 Birim testleri
- [ ] 25.24 Entegrasyon testleri
- [ ] 25.25 Uçtan uca testler
- [ ] 25.26 Yetki testleri
- [ ] 25.27 İş kuralı testleri
- [ ] 25.28 Doğrulama testleri
- [ ] 25.29 Eş zamanlılık testleri
- [ ] 25.30 Dosya güvenliği testleri
- [ ] 25.31 Hata senaryosu testleri
- [ ] 25.32 Tekrarlanabilir test raporları

## 26 Kritik kabul testleri

PDF 24 testi beş grup halinde veriyor; tek tek numaralar, cümlelerin sırasına göre eşleştirildi.

01–04
- [x] 26.01 Mükerrer başvuru engellenir
- [x] 26.02 Son kontenjan için iki eş zamanlı kabul kotayı aşmaz
- [x] 26.03 Önceki ret tanınır
- [x] 26.04 E-posta hatasında kabul kaydı korunur ve tekrar gönderilir

05–09
- [x] 26.05 Geçici kimlik bilgisi yeniden kullanılamaz
- [x] 26.06 Başkasının transkriptine erişim engellenir
- [x] 26.07 Yetkisiz etkinliğe erişim engellenir
- [x] 26.08 Süresi dolmuş QR reddedilir
- [x] 26.09 Mükerrer yoklama reddedilir

10–13
- [x] 26.10 Yetersiz tasarımcıda tutarsız takım üretilmez
- [x] 26.11 Yarışma teması erken okunamaz
- [x] 26.12 Ayrılan üyenin yetkileri güncellenir
- [x] 26.13 Süre sonrası teslim engellenir

14–18
- [x] 26.14 Başka jürinin puanı değiştirilemez
- [x] 26.15 Hatalı ağırlıklar reddedilir
- [x] 26.16 Onaylı hakediş korunur
- [x] 26.17 Süre düzeltmesi denetlenir
- [x] 26.18 Başka kişinin ücreti okunamaz

19–24
- [x] 26.19 Zararlı/izinsiz dosya reddedilir
- [x] 26.20 Yeni görsel tema eskiyi etkilemez
- [x] 26.21 GitHub kesintisinde sistem çalışır
- [ ] 26.22 İptal belge geçersizdir
- [x] 26.23 HTML5 oyun izoledir
- [x] 26.24 Eş zamanlı oylar tutarlı kalır

## 27 Git, dokümantasyon ve canlıya alma

Git:
- [ ] 27.1 GitHub deposu
- [ ] 27.2 Anlamlı commit geçmişi
- [ ] 27.3 Branch/merge kullanımı
- [ ] 27.4 `.gitignore`
- [ ] 27.5 Sürüm notları
- [ ] 27.6 Depo içinde gizli bilgi bulunmaması

Belgeler:
- [ ] 27.7 README
- [ ] 27.8 Kurulum/deploy
- [ ] 27.9 Teknoloji gerekçeleri
- [ ] 27.10 Mimari diyagramı
- [ ] 27.11 ER diyagramı (21.12 ile aynı çıktı)
- [ ] 27.12 Yetki matrisi
- [ ] 27.13 API belgesi
- [ ] 27.14 Tehdit analizi
- [ ] 27.15 Test raporu
- [ ] 27.16 Yedekleme belgesi
- [ ] 27.17 Bilinen sınırlılıklar

Canlıya alma:
- [ ] 27.18 İnternetten HTTPS ile erişilebilen uygulama
- [ ] 27.19 Üretim veritabanı
- [ ] 27.20 Ortam ayarları
- [ ] 27.21 Demo rol hesapları
- [ ] 27.22 Örnek veri, migrasyon ve test kodları

En az üç örnek etkinlik:
- [ ] 27.23 Başvurusu açık etkinlik
- [ ] 27.24 Eğitim veya yarışma aşamasında etkinlik
- [ ] 27.25 Tamamlanmış ve arşivlenmiş etkinlik

Teslim paketi:
- [ ] 27.26 Canlı URL
- [ ] 27.27 GitHub URL
- [ ] 27.28 Teknik belgeler
- [ ] 27.29 Test raporu
- [ ] 27.30 Güvenlik raporu

---

# G–H. Değerlendirme

## Puan tablosu (100)

| Ölçüt | Alt ölçütler ve puanları | Puan |
|---|---|---|
| Fonksiyonel gereksinimler | Kullanıcı/etkinlik/tema (4); başvuru/seçim/kabul (5); eğitim/ücret (4); yoklama (3); yaratıcı girdi/takım (3); Game Jam/teslim (3); jüri (3); sosyal/arşiv/bildirim (3); sertifika/bütçe/sponsor/rapor (2) | 30 |
| Mimari ve veritabanı | Mimari (4); veri modeli (4); dinamik yapılandırma (3); kod kalitesi (2); veri bütünlüğü ve eş zamanlılık (2) | 15 |
| Sistem güvenliği | Kimlik/oturum (3); rol-kaynak-etkinlik yetkisi (5); web/API güvenliği (4); dosya güvenliği (3); kişisel/gizli veri (3); denetim ve tehdit analizi (2) | 20 |
| UI/UX | Modern ve özgün tasarım (3); kullanılabilirlik (3); mobil uyum/erişilebilirlik (2); tasarım bütünlüğü ve dinamik temalar (2) | 10 |
| Test ve performans | Birim/entegrasyon/E2E (3); istisnai senaryo ve iş kuralları (3); güvenlik testleri (2); performans/optimizasyon (2) | 10 |
| Git, dokümantasyon ve canlıya alma | Git geçmişi (1); dokümantasyon (2); canlı uygulama (2) | 5 |
| Bireysel savunma ve canlı kod değişikliği | Mimari açıklama (2); veri modeli açıklama (2); güvenlik açıklama (2); canlı düzeltme veya yeni gereksinim (4) | 10 |

## Genel değerlendirme kuralları

- Yapay zekâ kullanımı tamamen serbesttir; kullanılan araç veya model puanlama ölçütü değildir.
- Yalnızca arayüzü hazırlanmış, çalışmayan ya da sahte işlevle çalışıyormuş gibi gösterilen özellikler tamamlanmış sayılmaz. Gerçekçi sentetik demo verisi kullanılabilir.
- Güvenlik açığı bulunan modül çalışsa bile tam puan alamaz; işlev doğru, güvenli ve sürdürülebilir olmalıdır.
- Öğrenci bütün teknik kararlardan ve teslim ettiği koddan (iş kuralları, mimari, güvenlik ve çalışırlık dahil) sorumludur.
- Teslimde açıklama, canlı hata düzeltme ve önceden açıklanmamış gereksinim/test senaryoları istenebilir.

## Savunma hazırlığı

- [ ] S.1 Mimariyi açıklayabilmek
- [ ] S.2 Veri modelini açıklayabilmek
- [ ] S.3 Güvenliği açıklayabilmek
- [ ] S.4 Canlı düzeltme veya yeni gereksinim eklemeyi prova etmek
