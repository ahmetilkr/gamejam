# Proje Rehberi: Hangi Dosya Ne İşe Yarıyor

Bu dosya projenin haritasıdır. Bir görev veya düzeltme için önce buraya bakılır, sonra doğrudan ilgili dosya açılır.

## Çalışma kuralları

1. Bütün projeyi tarama. Önce aşağıdaki tablolardan ilgili dosyayı bul, yalnızca onu ve bağlı olduğu dosyaları aç.
2. Yapılacak iş `agent.md` içindedir. Madde koduyla ara (örneğin `05.3`), dosyanın tamamını okuma.
3. Dosya eklendiğinde, silindiğinde, taşındığında veya görevi değiştiğinde bu haritayı aynı iş içinde güncelle.
4. Bir madde çalışır durumda ve denenmişse `agent.md`'de `[x]` yap.
5. Haritadaki bilgi gerçek dosyayla uyuşmuyorsa dosya doğrudur; haritayı düzelt.
6. Şifre, anahtar veya gerçek öğrenci verisi bu dosyaya da koda da yazılmaz.

## Şu anki durum

Uygulama kodu henüz yok. Veri modeli taslak halinde, yerel PostgreSQL 18 kuruldu ve boş `gamejam_dev` ile `gamejam_test` veritabanları hazır (tablolar henüz yok), uygulama çatısı için varsayım Next.js + TypeScript (`agent.md` 00.4).

## Dosya haritası

| Dosya | Ne işe yarıyor | Ne zaman açılır |
|---|---|---|
| `agent.md` | PDF'ten çıkarılmış, kodlu ve tikli yapılacaklar listesi; puan tablosu ve değerlendirme kuralları | Göreve başlarken, bitince tik atarken |
| `claude.md` | Bu harita ve çalışma kuralları | Her işin başında |
| `docs/veri-modeli.md` | Tablolar, ilişkiler (ER diyagramı), kısıtlar ve kritik senaryoların veritabanı çözümü (taslak) | Tablo, migrasyon veya sorgu işlerinde |
| `.env` | Yerel bağlantı bilgileri ve şifreler (`DATABASE_URL`, `TEST_DATABASE_URL`, `POSTGRES_ADMIN_PASSWORD`); repoya girmez, içeriği hiçbir yere kopyalanmaz | Bağlantı sorunu olursa |
| `.env.example` | `.env` için gerçek değer içermeyen şablon | Yeni bir ayar değişkeni eklenince |
| `.gitignore` | Git'e girmeyecek dosyalar (`.env`, `.env.*`, `node_modules`) | Yeni bir gizli veya üretilen dosya türü çıkınca |

Ödev metninin aslı olan `Game_Jam_Donem_Projesi.pdf` bu klasörde değil, Claude projesinin dosyalarındadır. Maddeler `agent.md`'de olduğu için yalnızca şüphe olursa açılır.

## Modül haritası

Bir modül yazıldıkça "Dosyalar" sütunu gerçek yollarla doldurulur. `-` henüz dosya olmadığını gösterir.

| Modül | agent.md bölümü | Dosyalar |
|---|---|---|
| Kullanıcı ve yetki yönetimi | 01 | - |
| Etkinlik ve görsel tema | 02 | - |
| Başvuru formu ve doğrulama | 03 | - |
| Aday değerlendirme ve seçim | 04 | - |
| Kabul ve katılım onayı | 05 | - |
| Eğitim kampı | 06 | - |
| Eğitmen ücretleri ve hakediş | 07 | - |
| Yoklama ve devam | 08 | - |
| Yaratıcı girdiler | 09 | - |
| Takım oluşturma | 10 | - |
| Game Jam süreci | 11 | - |
| Oyun teslim ve yayınlama | 12 | - |
| Jüri değerlendirmesi | 13 | - |
| Duyuru, bildirim ve e-posta | 14 | - |
| Medya ve sosyal paylaşım | 15 | - |
| Sertifika ve belgeler | 16 | - |
| Sponsor, kaynak ve bütçe | 17 | - |
| Etkinlik arşivi | 18 | - |
| Yönetim paneli ve raporlar | 19 | - |
| Yapılandırma ayarları | 20 | - |
| Mimari, hata yönetimi, arka plan işleri | 21 | - |
| Veritabanı şeması, migrasyon, örnek veri | 21 | `docs/veri-modeli.md` (taslak) |
| Kimlik doğrulama ve yetkilendirme | 22 | - |
| Web/API güvenliği ve denetim kayıtları | 23 | - |
| Dosya yükleme ve kişisel veri | 24 | - |
| Ortak arayüz bileşenleri ve tema | 25 | - |
| Testler | 25, 26 | - |
| Belgeler ve canlıya alma | 27 | - |

## Komutlar

Uygulamanın kurulum, çalıştırma, test ve migrasyon komutları proje kurulunca buraya yazılacak.

### Veritabanı (PostgreSQL 18, PowerShell)

Sunucu `localhost:5432` üzerinde, yalnızca bu bilgisayardan erişilir. Uygulama rolü `gamejam_app` (superuser değil), veritabanları `gamejam_dev` ve `gamejam_test`. `psql` PATH'te olmadığı için tam yolla çağrılır; şifreyi sorar, değeri `.env` içindedir.

| İş | Komut |
|---|---|
| Geliştirme veritabanına bağlan | `& "C:\Program Files\PostgreSQL\18\bin\psql.exe" -h localhost -U gamejam_app -d gamejam_dev` |
| Test veritabanına bağlan | `& "C:\Program Files\PostgreSQL\18\bin\psql.exe" -h localhost -U gamejam_app -d gamejam_test` |
| Servisin durumuna bak | `Get-Service postgresql-x64-18` |
| Servisi başlat (yönetici PowerShell) | `Start-Service postgresql-x64-18` |
| Servisi yeniden başlat (yönetici PowerShell) | `Restart-Service postgresql-x64-18` |

Servis Windows açılınca kendiliğinden başlar.

## Alınan kararlar

| Karar | Gerekçe |
|---|---|
| Yayınlama sonraya bırakıldı, önce yerelde çalışılacak | ahmet'in kararı |
| Supabase kullanılmayacak | Ücretsiz planı sınırlı |
| Yerelde PostgreSQL 18, Windows'a normal kurulum | Satır kilidi ve kısıtlar eş zamanlılık testleri için gerekli; yayına aynen taşınır |
