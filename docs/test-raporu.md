# Test raporu

Bu dosyayı `npm run test:report` üretir; elle değiştirme. Test verisinin tamamı sentetiktir.

Son çalıştırma: 30.12.2026 12:49:42, Node v22.15.0, win32

| Denetim | Komut | Sonuç | Süre |
|---|---|---|---|
| Birim ve veritabanı testleri | `npx vitest run` | Geçti | 27 sn |
| Tip denetimi | `npm run typecheck` | Geçti | 18 sn |
| Lint | `npm run lint` | Geçti | 39 sn |
| Bağımlılık güvenlik denetimi (yayına giden paketler) | `npm audit --omit=dev` | Geçti | 3 sn |
| Tarayıcı testleri (üretim derlemesiyle) | `npx playwright test --trace off` | Geçti | 626 sn |

Birim ve veritabanı testleri: 269/269. Tarayıcı testleri: 105/105.

| Tarayıcı | Geçen |
|---|---|
| Microsoft Edge | 26/26 |
| Google Chrome | 26/26 |
| Firefox | 26/26 |
| WebKit (Safari'nin motoru, HTTPS ile) | 26/26 |
| Microsoft Edge, zorunlu iki aşamalı giriş (diğerlerinden sonra) | 1/1 |

WebKit, Safari'nin motorudur. Testler Windows'taki WebKit ile çalışır; gerçek Safari'de deneme yapılmadı.

Parantez içindeki numaralar `agent.md` maddeleridir. Performans ölçümü ayrı dosyadadır: [performans raporu](performans-raporu.md).

## Birim ve veritabanı testleri

### tests/db/admissions.test.ts

| Test | Sonuç |
|---|---|
| seçim puan sırasıyla asil ve yedek listeyi kurar; gerekçeli elle karar korunur | Geçti |
| seçim duyuruda hesap açar, davet ve sonuç e-postalarını kuyruğa yazar; ikinci duyuruyu reddeder | Geçti |
| davet cevabı onayda katılımcı kaydı ve rol açılır; başkası cevaplayamaz, ikinci cevap reddedilir | Geçti |
| davet cevabı ret ve süre dolumu yeri sıradaki yedeğe geçirir; kontenjan hiç aşılmaz | Geçti |
| davet cevabı son yer için aynı anda verilen iki kabul kontenjanı aşmaz (26.02) | Geçti |
| e-posta kuyruğu gönderim hatasında kabul kaydı durur, ileti yeniden denenir ve tükenince elle gönderilir (26.04) | Geçti |
| e-posta kuyruğu aynı iletiyi iki çalışan birlikte göndermez | Geçti |
| e-posta kuyruğu şablon değişikliği yalnızca o etkinliği etkiler; bilinmeyen alan ve eksik bağlantı reddedilir | Geçti |
| iş kuyruğu aynı anahtarlı işi bir kez çalıştırır, hatalı işi sonra yeniden dener | Geçti |

### tests/db/announcements-media.test.ts

| Test | Sonuç |
|---|---|
| duyuru yalnızca seçilen role, zamanı gelince görünür ve bir kez bildirilir | Geçti |
| medya onay bekleyen paylaşımı yalnızca sahibi ve organizatör görür; onaylanınca görünürlüğüne göre açılır | Geçti |
| medya tarih süzgeci çekim zamanına bakar; eski kayıtta paylaşım zamanı geçer | Geçti |
| medya beğeni tekildir; yorum, bildirim ve etiket yalnızca etkinlik üyelerine açıktır | Geçti |
| medya silinen paylaşımın dosyası depodan kalkar; arşivlenen etkinliğe paylaşım yapılmaz | Geçti |

### tests/db/applications.test.ts

| Test | Sonuç |
|---|---|
| başvuru üniversite e-postası ister, bağlantı açılınca doğrular, mükerrer başvuruyu reddeder (26.01) | Geçti |
| başvuru aynı numarayla aynı anda gelen başvurulardan yalnızca biri kalır | Geçti |
| başvuru doğrulanmamış başvuru gerçek öğrenciyi engellemez; dosyası da silinir | Geçti |
| başvuru süre dışında başvuru, yükleme ve güncelleme kapalıdır | Geçti |
| başvuru güncellemede yeni transkript eskisini siler ve öğrencilik onayını sıfırlar; geri çekilebilir | Geçti |
| başvuru zorunlu, gizli ve özel alan ayarlarını uygular; zararlı bağlantıyı reddeder | Geçti |
| başvuru bağlantı isteme yanıtı başvurunun varlığını belli etmez | Geçti |
| transkript erişimi (26.06) yalnızca o etkinliğin organizatörü ve sahibi açar, açılış kaydedilir | Geçti |
| değerlendirme ağırlık toplamı 100 değilse kaydetmez; puan verilen kriterin aralığı değişmez | Geçti |
| değerlendirme değerlendirmeler bağımsızdır: puanını tamamlamayan başkasınınkini, kimse başkasının notunu göremez | Geçti |
| değerlendirme önceki yıl reddedileni tanır, ek puan ve sınıf önceliği verir (26.03) | Geçti |
| değerlendirme arama Türkçe harfleri büyük küçük ayırmadan bulur (04.1) | Geçti |
| GitHub (26.21) profil adresini ayıklar, bilgiyi kaydeder; servis kapalıyken değerlendirme sürer | Geçti |

### tests/db/archive-reports.test.ts

| Test | Sonuç |
|---|---|
| arşiv, etkinliğin o anki hâlini saklar; kişisel veri ve açıklanmamış bilgi içermez | Geçti |
| arşivde yıl süzgeci ve Türkçe arama çalışır; özel ve liste dışı etkinlik görünmez | Geçti |
| raporlar süzülür, toplamlar tutar ve yalnızca etkinliği yönetene açıktır | Geçti |

### tests/db/attendance.test.ts

| Test | Sonuç |
|---|---|
| geçerli QR yoklamayı alır, geç kalan geç yazılır, ikinci okutma reddedilir | Geçti |
| aynı kişi iki cihazdan aynı anda okutsa da tek kayıt oluşur | Geçti |
| süresi dolmuş, uydurma veya başka etkinliğin QR kodu reddedilir | Geçti |
| QR kodunu yalnızca eğitimin ekibi ve organizatör, oturum sırasında üretir | Geçti |
| kayıtlı yoklama gerekçesiz değişmez; değişiklik geçmişte kalır | Geçti |
| devam oranı ayardaki koşulla hesaplanır, koşulun altındaki uyarılır | Geçti |

### tests/db/authentication.test.ts

| Test | Sonuç |
|---|---|
| giriş doğru şifreyle oturum açar; ne şifre ne belirteç açık saklanır | Geçti |
| giriş yanlış şifre, olmayan, pasif ve etkinleştirilmemiş hesapta aynı hatayı verir | Geçti |
| hız sınırı (22.10) 5 hatadan sonra doğru şifreyi de farklı adresten bile reddeder | Geçti |
| hız sınırı (22.10) eş zamanlı denemeyle aşılamaz | Geçti |
| hız sınırı (22.10) olmayan hesapta da aynı biçimde işler | Geçti |
| hız sınırı (22.10) aynı adresten farklı hesaplara yapılan denemeleri sınırlar | Geçti |
| hız sınırı (22.10) süre geçince ve başarılı girişte sayaç sıfırlanır | Geçti |
| hız sınırı (22.10) sıfırlama isteklerini de sınırlar | Geçti |
| oturum (22.2, 22.3) süresi dolmuş oturumu kabul etmez | Geçti |
| oturum (22.2, 22.3) boşta kalmış oturumu kabul etmez | Geçti |
| oturum (22.2, 22.3) kullanıldıkça boşta kalma süresini yeniler | Geçti |
| oturum (22.2, 22.3) çıkış yalnızca o oturumu, toplu iptal diğerlerini kapatır | Geçti |
| oturum (22.2, 22.3) başkasının oturumunu iptal ettirmez (IDOR) | Geçti |
| tek kullanımlık bağlantı (22.5, 26.05) şifreyi değiştirir, oturumları kapatır ve ikinci kullanımda reddedilir | Geçti |
| tek kullanımlık bağlantı (22.5, 26.05) aynı anda iki kez kullanılırsa yalnızca biri başarılı olur | Geçti |
| tek kullanımlık bağlantı (22.5, 26.05) süresi dolunca, yenisi istenince veya hesap pasifleşince geçersizdir | Geçti |
| tek kullanımlık bağlantı (22.5, 26.05) zayıf şifre bağlantıyı harcamaz | Geçti |
| tek kullanımlık bağlantı (22.5, 26.05) olmayan ve pasif hesap için e-posta üretmez, hata da vermez | Geçti |
| şifre değiştirme bütün eski oturumları kapatır ve yeni oturum verir | Geçti |
| şifre değiştirme mevcut şifre yanlışsa veya yeni şifre aynıysa reddeder | Geçti |

### tests/db/authorization.test.ts

| Test | Sonuç |
|---|---|
| varsayılan ret oturumsuz kişiye, tanımsız yetkiye ve şifre değişimi bekleyene izin vermez | Geçti |
| etkinlik bazlı yetki (22.7, 26.07) organizatör yalnızca kendi etkinliğinin ekibini görür ve değiştirir | Geçti |
| etkinlik bazlı yetki (22.7, 26.07) organizatör kendi düzeyinde yetki dağıtamaz ve diğer organizatörü kaldıramaz | Geçti |
| etkinlik bazlı yetki (22.7, 26.07) instructor ekip kaydına erişemez | Geçti |
| etkinlik bazlı yetki (22.7, 26.07) assistant_instructor ekip kaydına erişemez | Geçti |
| etkinlik bazlı yetki (22.7, 26.07) jury ekip kaydına erişemez | Geçti |
| etkinlik bazlı yetki (22.7, 26.07) participant ekip kaydına erişemez | Geçti |
| etkinlik bazlı yetki (22.7, 26.07) yönetici birden çok organizatör atar, bir kişiye birden çok rol verir | Geçti |
| etkinlik bazlı yetki (22.7, 26.07) iptal edilen rol açık oturumda da hemen etkisizdir, yeniden verilebilir | Geçti |
| kullanıcı yönetimi yönetici olmayan hiçbir işlemi yapamaz | Geçti |
| kullanıcı yönetimi pasifleştirme açık oturumu keser, yeniden etkinleştirme onu geri açmaz | Geçti |
| kullanıcı yönetimi yeni hesap bağlantıyla etkinleşir; aynı e-posta ikinci kez açılamaz | Geçti |
| kullanıcı yönetimi arama Türkçe harfleri eşler, joker karakteri düz metin sayar ve sayfalar | Geçti |
| kullanıcı yönetimi profil işlemleri yalnızca oturumdaki kişiyi etkiler | Geçti |

### tests/db/certificates.test.ts

| Test | Sonuç |
|---|---|
| belgeler koşulu sağlayana bir kez düzenlenir; eğitmen ve yardımcısı ayrı belge alır | Geçti |
| belgeler devam koşulu eklenen katılım belgesi gelmeyene verilmez | Geçti |
| belgeler otomatik düzenleme etkinlik bitince çalışır, iptal edileni yeniden vermez | Geçti |
| belgeler 26.22 iptal edilen belge doğrulamada geçersiz görünür, indirilemez ve yenisi düzenlenebilir | Geçti |
| belgeler ödül belgesi sonuç açıklanınca takımın bütün üyelerine, jüri belgesi değerlendirme gönderene verilir | Geçti |
| belgeler PDF Türkçe harflerle üretilir; yönetim yalnızca etkinliği yönetene açıktır | Geçti |

### tests/db/concurrency.test.ts

| Test | Sonuç |
|---|---|
| aynı anda gelen 40 farklı başvurunun hepsi bir kez kaydedilir (25.21) | Geçti |
| takımın aynı anda gönderdiği 10 sürüm ayrı numara alır, tek sürüm kesinleşir (25.21) | Geçti |

### tests/db/demo-events.test.ts

| Test | Sonuç |
|---|---|
| üç örnek etkinlik kurulur, ikinci çalıştırma hiçbir şeyi çoğaltmaz | Geçti |

### tests/db/email-sending.test.ts

| Test | Sonuç |
|---|---|
| gerçek gönderim açılınca eski kuyruk ve örnek adresler klasörde kalır, yalnızca yeni gerçek adrese gider | Geçti |
| hesap yazılmamışsa veya açılış anı bilinmiyorsa hiçbir ileti dışarı çıkmaz | Geçti |
| testler .env dosyasındaki gerçek hesabı göremez | Geçti |
| açılış anı ilk SMTP'li başlatmada yazılır, sonrakilerde değişmez, klasöre dönünce silinir | Geçti |

### tests/db/event-management.test.ts

| Test | Sonuç |
|---|---|
| etkinlik yönetimi yalnızca sistem yöneticisi etkinlik ekler; organizatör yalnızca kendi etkinliğini değiştirir | Geçti |
| etkinlik yönetimi yayın için başvuru tarihi ister, ters tarihleri reddeder | Geçti |
| etkinlik yönetimi kopyalanan etkinliğin teması ve ayarları özgün etkinlikten bağımsızdır (26.20) | Geçti |
| etkinlik yönetimi dolu yerin altına inen kontenjanı ve okunmayan renkleri kaydetmez | Geçti |
| etkinlik yönetimi arşivlenen etkinlikte hiçbir ayar değişmez; arşivden yalnızca sistem yöneticisi çıkarır | Geçti |
| etkinlik yönetimi taslağı yalnızca yönetene, özel etkinliği yalnızca rolü olana gösterir; kişisel bilgi sızdırmaz | Geçti |
| dosya yükleme yetkisiz yüklemeyi, uzantısı değiştirilmiş dosyayı ve bozuk görseli reddeder, geçici dosya bırakmaz | Geçti |
| dosya yükleme belirteç yalnızca yükleyen kişi ve aynı etkinlik için bir kez geçerlidir | Geçti |
| dosya yükleme kaydedilmeyen dosyayı süresi dolunca siler, kuralı olmayan özel dosyayı kimseye açmaz | Geçti |

### tests/db/games.test.ts

| Test | Sonuç |
|---|---|
| yarışma teması zamanından önce organizatör dışında kimse okuyamaz, zamanı gelince kendiliğinden açılır | Geçti |
| teslim sürümler numaralanır, son sürüm kesinleşir, takım başka sürümü seçebilir | Geçti |
| teslim başlamadan ve süre bitince teslim ve değişiklik reddedilir; ek süre yalnızca o takıma açılır | Geçti |
| teslim teslim hatırlatması yalnızca oyun göndermeyen takıma bir kez gider | Geçti |
| teslim yayınlanmamış oyunu ziyaretçi ve başka takım göremez; yayından sonra herkes görür | Geçti |
| ekran görüntüsü ve logo yalnızca yetkilinin okuyabildiği dosyadır; silinen görsel erişilemez | Geçti |
| HTML5 oyun sunucusu oyun yalnızca imzalı adresten, izole başlıklarla sunulur | Geçti |
| HTML5 oyun sunucusu index.html olmayan arşiv tarayıcı oyunu sayılmaz | Geçti |
| destek talebini takım açar, eğitmen üstlenip cevaplar, başka takım göremez | Geçti |

### tests/db/integrity.test.ts

| Test | Sonuç |
|---|---|
| veri bütünlüğü başka etkinliğin katılımcısını takıma almaz | Geçti |
| veri bütünlüğü denetim kaydını değiştirtmez ve sildirmez | Geçti |
| veri bütünlüğü her yabancı anahtarın ilk sütununda indeks vardır | Geçti |

### tests/db/jury.test.ts

| Test | Sonuç |
|---|---|
| jüri ağırlıkları 100 etmeyen kriter kaydedilmez; puanlama başlayınca kriter silinmez | Geçti |
| jüri taslak değişir, gönderilen kilitlenir; kimse başkasının puanını göremez ve değiştiremez | Geçti |
| jüri teslim bitmeden puan verilmez; katılımcı jüri olsa da puan veremez | Geçti |
| jüri sonuç hesaplanır, planlanan zamana kadar gizli kalır, sonra kilitlenir | Geçti |
| halk oylaması aynı kişinin eş zamanlı oylarından yalnızca biri sayılır, toplam tutarlı kalır | Geçti |
| halk oylaması girişsiz, süresi dışında, kendi oyununa ve yayınlanmamış oyuna oy verilmez | Geçti |
| halk oylaması art arda oy denemesi sınırlanır | Geçti |
| izleyici kaydı bağlantı gönderir, var olan hesabı ele vermez | Geçti |

### tests/db/last-admin.test.ts

| Test | Sonuç |
|---|---|
| son etkin yönetici kendini pasifleştiremez | Geçti |
| iki yönetici birbirini aynı anda pasifleştirirse biri kalır | Geçti |

### tests/db/panel.test.ts

| Test | Sonuç |
|---|---|
| panel her role kendi bekleyen işini gösterir, başkasınınkini göstermez (25.3) | Geçti |

### tests/db/payroll.test.ts

| Test | Sonuç |
|---|---|
| onaylanan süre tarifeyle çarpılır; yeni tarife eski hakedişi değiştirmez | Geçti |
| durum sırayla ilerler, düzeltme gerekçesiyle ayrı kayıt olur ve silinemez | Geçti |
| eğitmen yalnızca kendi hakedişini görür, ücret işlemi yapamaz | Geçti |
| aynı süre iki kez eş zamanlı onaylanamaz; tarife yoksa ve organizatörün kendi süresiyse onay verilmez | Geçti |

### tests/db/privacy.test.ts

| Test | Sonuç |
|---|---|
| saklama süresi dolunca kişisel veri ve transkript silinir, numara ve sonuç kalır | Geçti |
| eski oturum kaydı silinir, süren oturum kalır | Geçti |
| aramaya yazılan SQL düz metin sayılır; denetim kaydını yalnızca sistem yöneticisi okur | Geçti |

### tests/db/quota.test.ts

| Test | Sonuç |
|---|---|
| son kontenjan (26.02) iki eş zamanlı işlemden yalnızca biri yeri alır | Geçti |
| son kontenjan (26.02) yoğun istekte kapasite aşılmaz | Geçti |
| son kontenjan (26.02) boşalan yer yeniden alınabilir | Geçti |
| son kontenjan (26.02) kod atlansa da veritabanı kapasite aşımını reddeder | Geçti |

### tests/db/resources.test.ts

| Test | Sonuç |
|---|---|
| en yüksek kullanım yalnızca çakışan süreleri toplar | Geçti |
| bütçe eğitmen ücretini, düzeltmeyi, sponsoru ve ikramı bir kez sayar; ayni desteği ayrı gösterir | Geçti |
| kaynaklar eş zamanlı ayırmalar envanteri aşamaz; çakışmayan saat serbesttir | Geçti |
| kaynaklar çalışma alanı kapasitesi kişi sayısına göre denetlenir; başka etkinliğin kaynağı kullanılamaz | Geçti |
| kaynaklar görev yalnızca organizatöre verilir ve bir kez bildirilir | Geçti |

### tests/db/teams.test.ts

| Test | Sonuç |
|---|---|
| yaratıcı girdiler girdiler son tarihe kadar düzenlenir; organizatör yalnızca eksik sayısını görür | Geçti |
| yaratıcı girdiler girdileri yalnızca aynı takımdakiler görür | Geçti |
| takım oluşturma ön izleme onaylanınca takım olur; yetersiz tasarımcıda hiçbir kayıt oluşmaz | Geçti |
| takım oluşturma ön izlemeden sonra katılımcı ayrılırsa eski sonuç uygulanamaz | Geçti |
| takım oluşturma elle taşıma gerekçesiyle geçmişe yazılır; başka etkinliğin takımına taşınamaz | Geçti |
| ayrılan üyenin takım ve etkinlik yetkileri hemen biter | Geçti |
| çalışma alanı yalnızca takıma ve eğitim ekibine açıktır; görev takım dışına verilmez | Geçti |

### tests/db/trainings.test.ts

| Test | Sonuç |
|---|---|
| program eğitime birden fazla eğitmen ve yardımcı atanır; rolü olmayan atanamaz | Geçti |
| program program değişikliği katılımcıya ve eğitmene bildirilir; hatırlatma bir kez gider | Geçti |
| program aynı yer veya aynı eğitmen aynı saatte iki oturuma verilmez | Geçti |
| materyal, soru ve değerlendirme materyali yalnızca eğitimin ekibi ekler, yalnızca etkinliktekiler açar | Geçti |
| materyal, soru ve değerlendirme klasör dışına çıkan yol içeren arşiv reddedilir | Geçti |
| materyal, soru ve değerlendirme program içeren arşiv reddedilir | Geçti |
| materyal, soru ve değerlendirme açılınca sınırı aşan dosya içeren arşiv reddedilir | Geçti |
| materyal, soru ve değerlendirme sembolik bağlantı içeren arşiv reddedilir | Geçti |
| materyal, soru ve değerlendirme bozuk arşiv içeren arşiv reddedilir | Geçti |
| materyal, soru ve değerlendirme temiz arşiv kabul edilir | Geçti |
| materyal, soru ve değerlendirme katılımcı sorar, ekip cevaplar; değerlendirme oturumdan sonra bir kez sayılır | Geçti |

### tests/db/two-factor.test.ts

| Test | Sonuç |
|---|---|
| kurulum şifre ister, ilk doğru kodla açılır, anahtar ve kodlar açık saklanmaz | Geçti |
| kurulum süresi geçen kurulum tamamlanamaz | Geçti |
| giriş doğru şifre oturum açmaz; ara belirteç oturum yerine geçmez, kodla tamamlanır | Geçti |
| giriş aynı kod ikinci kez, önceki kod da sonradan kabul edilmez | Geçti |
| giriş aynı kod veya kurtarma kodu eş zamanlı isteklerde yalnızca bir kez geçer | Geçti |
| giriş kurtarma kodu bir kez geçer, kullanımı haber verilir | Geçti |
| giriş kod denemesi hesaba göre sınırlıdır; yeni giriş başlatmak sınırı sıfırlamaz, sahibine haber gider | Geçti |
| giriş ara adımın süresi dolar; yeni giriş, pasif hesap ve şifre değişimi onu geçersiz kılar | Geçti |
| giriş şifre sıfırlama iki aşamalı girişi atlatmaz | Geçti |
| ayar değişikliği kapatma ve yenileme hem şifre hem kod ister | Geçti |
| ayar değişikliği yalnızca sistem yöneticisi sıfırlar; oturumlar kapanır, kayıt ve bildirim oluşur | Geçti |
| zorunluluk yalnızca açmamış yönetici ve organizatörü durdurur, varsayılan kapalıdır | Geçti |

### tests/db/uniqueness.test.ts

| Test | Sonuç |
|---|---|
| mükerrer başvuru (26.01) aynı etkinlikte aynı öğrenci numarasını reddeder | Geçti |
| mükerrer başvuru (26.01) aynı e-postayı harf büyüklüğü farklı olsa da reddeder | Geçti |
| mükerrer başvuru (26.01) aynı kişinin başka etkinliğe başvurmasına izin verir | Geçti |
| mükerrer yoklama (26.09) aynı oturumda ikinci kaydı, eş zamanlı gelse de reddeder | Geçti |
| halk oyu (26.24) etkinlikte ikinci oyu, başka oyuna verilse de reddeder | Geçti |
| halk oyu (26.24) girişsiz oylama açılırsa da aynı anahtarla ikinci oyu reddeder | Geçti |
| takım üyeliği ikinci aktif üyeliği reddeder, ayrıldıktan sonra kabul eder | Geçti |
| oyun sürümü oyun başına ikinci kesin sürümü reddeder, kesin olmayana izin verir | Geçti |

### tests/unit/arcade-fight.test.ts

| Test | Sonuç |
|---|---|
| ana sayfadaki dövüş oyunu bilgisayar iki dövüşçüyü de oynatır, maç biter ve yenisi başlar | Geçti |
| ana sayfadaki dövüş oyunu oyuncunun vuruşu yakındaki rakibin canını azaltır, uzaktakine değmez | Geçti |
| ana sayfadaki dövüş oyunu geri basan dövüşçü korunur ve az hasar alır | Geçti |
| ana sayfadaki dövüş oyunu raunt başlamadan vuruş yapılamaz; enerji yetmezse özel hareket güçlü vuruşa döner | Geçti |
| ana sayfadaki dövüş oyunu süre dolunca canı çok olan kazanır, eşitlikte kazanan olmaz | Geçti |
| ana sayfadaki dövüş oyunu on karakterin özellik toplamı eşittir; seçilen karakter seçilen rolde başlar, rakip başkası olur | Geçti |
| ana sayfadaki dövüş oyunu özellikler dövüşü değiştirir | Geçti |
| ana sayfadaki dövüş oyunu hiçbir karakter açık ara güçlü ya da zayıf değildir | Geçti |

### tests/unit/certificate-color.test.ts

| Test | Sonuç |
|---|---|
| belgedeki isim her vurgu renginde beyaz kâğıtta okunur | Geçti |
| zaten okunan renge dokunmaz | Geçti |

### tests/unit/demo-accounts.test.ts

| Test | Sonuç |
|---|---|
| demo hesap şifreleri her hesaba kurala uyan ayrı bir şifre üretir | Geçti |
| demo hesap şifreleri var olan satırları değiştirmez, yalnızca eksikleri ekler | Geçti |
| demo hesap şifreleri eksik satırı adıyla söyler | Geçti |
| demo hesap şifreleri aynı veya kısa şifreyi değerini göstermeden reddeder | Geçti |

### tests/unit/first-name.test.ts

| Test | Sonuç |
|---|---|
| selamlama yalnızca ilk adı kullanır, unvanı atlar | Geçti |

### tests/unit/home-page.test.ts

| Test | Sonuç |
|---|---|
| ana sayfa kartları mevsim önce etkinliğin adından, yoksa yarışmanın ayından bulunur | Geçti |
| ana sayfa kartları tarih aralığı aynı ayda kısalır, farklı ayda iki ay da yazılır | Geçti |
| ana sayfa kartları durum yazısı o anki aşamayı söyler | Geçti |

### tests/unit/notification-inbox.test.ts

| Test | Sonuç |
|---|---|
| bildirimin etkinliği önce bağlantıdan, yoksa metindeki en uzun addan bulunur | Geçti |

### tests/unit/password.test.ts

| Test | Sonuç |
|---|---|
| on dört harfli -> false | Geçti |
| mor kanepe yağmur -> true | Geçti |
| çok uzun ve boşluklu bir cümle -> true | Geçti |
| aaaaaaaaaaaaaaaaaaaa -> false | Geçti |
| password12345678 -> false | Geçti |
| ayse.deneme12345 -> false | Geçti |
| xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxabcdefghijabcdefghijabcdefghijabcdefghijabcdefghijabcdefghijabcdefghij -> false | Geçti |

### tests/unit/policies.test.ts

| Test | Sonuç |
|---|---|
| ortam değişkenleri geçersiz değeri adıyla bildirir, içeriğini yazmaz | Geçti |
| ortam değişkenleri eksik değerde durur | Geçti |
| testler _test ile bitmeyen veritabanında durur | Geçti |
| kontenjanın dolduğu an ayardan gelir | Geçti |
| girişsiz oy yalnızca ayar izin verirse kabul edilir | Geçti |
| öğrenci durumu ayardaki yönteme göre doğrulanır | Geçti |
| hakediş tutarı hour, 300.00, 90 dk = 450.00 | Geçti |
| hakediş tutarı hour, 100.00, 50 dk = 83.33 | Geçti |
| hakediş tutarı hour, 0.10, 3 dk = 0.01 | Geçti |
| hakediş tutarı hour, 250.50, 0 dk = 0.00 | Geçti |
| hakediş tutarı session, 500, 45 dk = 500.00 | Geçti |
| hakediş tutarı session, 500.00, 0 dk = 0.00 | Geçti |

### tests/unit/ranking.test.ts

| Test | Sonuç |
|---|---|
| nihai puan puanlar aralığa göre çevrilir, ağırlıkla toplanır, jürilerin ortalaması alınır | Geçti |
| nihai puan eşitlik ayardaki ölçütle bozulur, bozulamazsa sıra paylaşılır | Geçti |

### tests/unit/security.test.ts

| Test | Sonuç |
|---|---|
| erişim kapıları dışa açılan her sunucu işlemi ortak kapıdan geçer; girişsiz olanlar bilinen listedir | Geçti |
| erişim kapıları giriş isteyen klasördeki her sayfa yetkiyi kendisi denetler | Geçti |
| erişim kapıları ham HTML, ham SQL ve istemciye açılan ortam değişkeni kullanılmaz | Geçti |
| içerik ilkesi satır içi betiğe izin vermez, çerçeveyi oyun sunucusuyla sınırlar | Geçti |
| istek sınırı adres ve tür başına sayar, dakika dolunca sıfırlanır | Geçti |
| zararlı bulunan, taranamayan ve programı olmayan dosya reddedilir | Geçti |
| beklenmeyen hata kaydına sorgu değeri ve ileti yazılmaz (24.14) | Geçti |

### tests/unit/street.test.ts

| Test | Sonuç |
|---|---|
| etkinliğin sokağı durak, süren aşamayı; aradaki günlerde sıradaki işi gösterir | Geçti |
| etkinliğin sokağı eksik aşama atlanır; taslak başlamamış, arşiv bitmiş sayılır | Geçti |
| etkinliğin sokağı bütün karakterlerin yürüyüşü vardır; bozuk seçimde kişiye her zaman aynı karakter düşer | Geçti |

### tests/unit/teams.test.ts

| Test | Sonuç |
|---|---|
| takım üretimi 16 programcı ve 8 tasarımcı, 8 takıma 2+1 dağılır | Geçti |
| takım üretimi aynı tohum aynı, farklı tohum farklı sonuç verir | Geçti |
| takım üretimi üst sınıflar bir takımda toplanmaz | Geçti |
| takım üretimi tasarımcı veya programcı yetmezse takım üretilmez | Geçti |
| takım üretimi artan kişiler takım boylarını en çok bir kişi farklı yapar | Geçti |

### tests/unit/tile-spans.test.ts

| Test | Sonuç |
|---|---|
| etkinlik sayfasındaki kutular her satırı doldurur | Geçti |

### tests/unit/timeline.test.ts

| Test | Sonuç |
|---|---|
| galerinin zaman çizgisi fotoğrafları saat sırasına koyar, yakın olanları aynı destede toplar | Geçti |
| galerinin zaman çizgisi fotoğrafsız tam günleri çıkarır, günün saati aynı kalır | Geçti |
| galerinin zaman çizgisi çizgideki noktayı en yakın durağa göre zamana çevirir | Geçti |
| galerinin zaman çizgisi fotoğraf yoksa boş döner | Geçti |

### tests/unit/two-factor.test.ts

| Test | Sonuç |
|---|---|
| doğrulama kodu RFC 6238 örneğini tanır: 59 | Geçti |
| doğrulama kodu RFC 6238 örneğini tanır: 1111111109 | Geçti |
| doğrulama kodu RFC 6238 örneğini tanır: 1111111111 | Geçti |
| doğrulama kodu RFC 6238 örneğini tanır: 1234567890 | Geçti |
| doğrulama kodu RFC 6238 örneğini tanır: 2000000000 | Geçti |
| doğrulama kodu RFC 6238 örneğini tanır: 20000000000 | Geçti |
| doğrulama kodu yalnızca bir önceki ve bir sonraki adımı kabul eder | Geçti |
| doğrulama kodu uygulamaların okuduğu adresi üretir | Geçti |
| anahtar şifreleme geri açılır, her seferinde farklıdır ve anahtarı içermez | Geçti |
| anahtar şifreleme başka kullanıcıda, başka anahtarla veya değiştirilince açılmaz | Geçti |
| kurtarma kodu elle yazılabilir ve tekrar etmez | Geçti |
| e-posta sunucusu ayarı örnek adresi tanır: juri@example.test | Geçti |
| e-posta sunucusu ayarı örnek adresi tanır: a@alt.example.test | Geçti |
| e-posta sunucusu ayarı örnek adresi tanır: a@example.com | Geçti |
| e-posta sunucusu ayarı örnek adresi tanır: a@mail.example.org | Geçti |
| e-posta sunucusu ayarı örnek adresi tanır: a@x.invalid | Geçti |
| e-posta sunucusu ayarı örnek adresi tanır: a@localhost | Geçti |
| e-posta sunucusu ayarı örnek adresi tanır: A@EXAMPLE.TEST  | Geçti |
| e-posta sunucusu ayarı gerçek adresi engellemez: a@gmail.com | Geçti |
| e-posta sunucusu ayarı gerçek adresi engellemez: a@ogr.uni.edu.tr | Geçti |
| e-posta sunucusu ayarı gerçek adresi engellemez: a@example.com.tr | Geçti |
| e-posta sunucusu ayarı gerçek adresi engellemez: a@test.edu.tr | Geçti |
| e-posta sunucusu ayarı gerçek adresi engellemez: a@myexample.com | Geçti |
| e-posta sunucusu ayarı gerçek adresi engellemez: example.test@gmail.com | Geçti |
| e-posta sunucusu ayarı Gmail'e yalnızca şifreli bağlanır, boşluklu yapıştırılan uygulama şifresini düzeltir | Geçti |
| e-posta sunucusu ayarı iki satır boşken açılır, yalnızca biri doluysa açılmaz; iletide değer görünmez | Geçti |

### tests/unit/validation.test.ts

| Test | Sonuç |
|---|---|
| e-posta alanı geçerli değeri alır, geçersizi reddeder (25.28) | Geçti |
| ad alanı geçerli değeri alır, geçersizi reddeder (25.28) | Geçti |
| kimlik alanı geçerli değeri alır, geçersizi reddeder (25.28) | Geçti |
| isteğe bağlı kimlik alanı geçerli değeri alır, geçersizi reddeder (25.28) | Geçti |
| adres alanı geçerli değeri alır, geçersizi reddeder (25.28) | Geçti |
| tutar alanı geçerli değeri alır, geçersizi reddeder (25.28) | Geçti |
| tam sayı alanı geçerli değeri alır, geçersizi reddeder (25.28) | Geçti |
| gün alanı geçerli değeri alır, geçersizi reddeder (25.28) | Geçti |
| zaman alanı geçerli değeri alır, geçersizi reddeder (25.28) | Geçti |
| zorunlu metin alanı geçerli değeri alır, geçersizi reddeder (25.28) | Geçti |
| isteğe bağlı metin alanı geçerli değeri alır, geçersizi reddeder (25.28) | Geçti |
| satır listesi alanı geçerli değeri alır, geçersizi reddeder (25.28) | Geçti |
| tutar ve boş değer veritabanına yazılacak biçime çevrilir | Geçti |
| indirme adı her tarayıcıda okunur, başlığa satır veya tırnak sokulamaz | Geçti |

## Tarayıcı testleri

### tests/e2e/application-flow.spec.ts

| Test | Tarayıcı | Sonuç | Süre |
|---|---|---|---|
| aday telefondan başvurur, organizatör seçer, aday daveti kabul eder | edge | Geçti | 8.7 sn |
| aday telefondan başvurur, organizatör seçer, aday daveti kabul eder | chrome | Geçti | 4.6 sn |
| aday telefondan başvurur, organizatör seçer, aday daveti kabul eder | firefox | Geçti | 11.2 sn |
| aday telefondan başvurur, organizatör seçer, aday daveti kabul eder | webkit | Geçti | 19.3 sn |
| form alanı, kriter ve e-posta metni ekrandan değişir | edge | Geçti | 2.9 sn |
| form alanı, kriter ve e-posta metni ekrandan değişir | chrome | Geçti | 1.7 sn |
| form alanı, kriter ve e-posta metni ekrandan değişir | firefox | Geçti | 5.3 sn |
| form alanı, kriter ve e-posta metni ekrandan değişir | webkit | Geçti | 7.7 sn |

### tests/e2e/archive-reports.spec.ts

| Test | Tarayıcı | Sonuç | Süre |
|---|---|---|---|
| organizatör raporları indirir, etkinlik arşivlenir ve ziyaretçi arşivde bulur | edge | Geçti | 9.7 sn |
| organizatör raporları indirir, etkinlik arşivlenir ve ziyaretçi arşivde bulur | chrome | Geçti | 6.5 sn |
| organizatör raporları indirir, etkinlik arşivlenir ve ziyaretçi arşivde bulur | firefox | Geçti | 11.6 sn |
| organizatör raporları indirir, etkinlik arşivlenir ve ziyaretçi arşivde bulur | webkit | Geçti | 14.5 sn |

### tests/e2e/camp.spec.ts

| Test | Tarayıcı | Sonuç | Süre |
|---|---|---|---|
| eğitim planlanır, QR ile yoklama alınır, süre onaylanıp ödenir | edge | Geçti | 7.7 sn |
| eğitim planlanır, QR ile yoklama alınır, süre onaylanıp ödenir | chrome | Geçti | 7.9 sn |
| eğitim planlanır, QR ile yoklama alınır, süre onaylanıp ödenir | firefox | Geçti | 15.6 sn |
| eğitim planlanır, QR ile yoklama alınır, süre onaylanıp ödenir | webkit | Geçti | 20.8 sn |

### tests/e2e/event-setup.spec.ts

| Test | Tarayıcı | Sonuç | Süre |
|---|---|---|---|
| rolü olmayan kişi etkinlik yönetim adreslerinde 404 alır | edge | Geçti | 1.2 sn |
| rolü olmayan kişi etkinlik yönetim adreslerinde 404 alır | chrome | Geçti | 1.0 sn |
| rolü olmayan kişi etkinlik yönetim adreslerinde 404 alır | firefox | Geçti | 3.1 sn |
| rolü olmayan kişi etkinlik yönetim adreslerinde 404 alır | webkit | Geçti | 2.8 sn |
| yönetici etkinlik açar, temasını değiştirir, yayınlar ve herkes görür | edge | Geçti | 5.3 sn |
| yönetici etkinlik açar, temasını değiştirir, yayınlar ve herkes görür | chrome | Geçti | 3.7 sn |
| yönetici etkinlik açar, temasını değiştirir, yayınlar ve herkes görür | firefox | Geçti | 8.7 sn |
| yönetici etkinlik açar, temasını değiştirir, yayınlar ve herkes görür | webkit | Geçti | 15.5 sn |

### tests/e2e/home.spec.ts

| Test | Tarayıcı | Sonuç | Süre |
|---|---|---|---|
| atari makinesindeki oyun klavyeyle açılır, oynanır ve Esc ile kapanır | edge | Geçti | 4.1 sn |
| atari makinesindeki oyun klavyeyle açılır, oynanır ve Esc ile kapanır | chrome | Geçti | 3.5 sn |
| atari makinesindeki oyun klavyeyle açılır, oynanır ve Esc ile kapanır | firefox | Geçti | 6.6 sn |
| atari makinesindeki oyun klavyeyle açılır, oynanır ve Esc ile kapanır | webkit | Geçti | 10.0 sn |
| site koyu açılır, görünüm düğmesi seçimi saklar, durdur düğmesi ve hareketi azaltma ayarı çalışır | edge | Geçti | 1.5 sn |
| site koyu açılır, görünüm düğmesi seçimi saklar, durdur düğmesi ve hareketi azaltma ayarı çalışır | chrome | Geçti | 1.1 sn |
| site koyu açılır, görünüm düğmesi seçimi saklar, durdur düğmesi ve hareketi azaltma ayarı çalışır | firefox | Geçti | 3.7 sn |
| site koyu açılır, görünüm düğmesi seçimi saklar, durdur düğmesi ve hareketi azaltma ayarı çalışır | webkit | Geçti | 4.6 sn |
| telefonda dokunmatik düğmelerle oynanır, sayfa taşmaz | edge | Geçti | 2.0 sn |
| telefonda dokunmatik düğmelerle oynanır, sayfa taşmaz | chrome | Geçti | 1.8 sn |
| telefonda dokunmatik düğmelerle oynanır, sayfa taşmaz | firefox | Geçti | 4.0 sn |
| telefonda dokunmatik düğmelerle oynanır, sayfa taşmaz | webkit | Geçti | 3.3 sn |

### tests/e2e/jam.spec.ts

| Test | Tarayıcı | Sonuç | Süre |
|---|---|---|---|
| takım kurulur, HTML5 oyun teslim edilir, puanlanır, oylanır ve sonuç açıklanır | edge | Geçti | 10.7 sn |
| takım kurulur, HTML5 oyun teslim edilir, puanlanır, oylanır ve sonuç açıklanır | chrome | Geçti | 7.2 sn |
| takım kurulur, HTML5 oyun teslim edilir, puanlanır, oylanır ve sonuç açıklanır | firefox | Geçti | 21.0 sn |
| takım kurulur, HTML5 oyun teslim edilir, puanlanır, oylanır ve sonuç açıklanır | webkit | Geçti | 24.8 sn |

### tests/e2e/login.spec.ts

| Test | Tarayıcı | Sonuç | Süre |
|---|---|---|---|
| giriş formu atari makinesindedir: şifre gösterilir, yanlış şifre iletisi çıkar, doğru şifre panele götürür | edge | Geçti | 1.4 sn |
| giriş formu atari makinesindedir: şifre gösterilir, yanlış şifre iletisi çıkar, doğru şifre panele götürür | chrome | Geçti | 0.8 sn |
| giriş formu atari makinesindedir: şifre gösterilir, yanlış şifre iletisi çıkar, doğru şifre panele götürür | firefox | Geçti | 3.3 sn |
| giriş formu atari makinesindedir: şifre gösterilir, yanlış şifre iletisi çıkar, doğru şifre panele götürür | webkit | Geçti | 2.6 sn |
| hesap sayfaları telefonda ve açık görünümde taşmaz, erişilebilirdir | edge | Geçti | 6.3 sn |
| hesap sayfaları telefonda ve açık görünümde taşmaz, erişilebilirdir | chrome | Geçti | 4.2 sn |
| hesap sayfaları telefonda ve açık görünümde taşmaz, erişilebilirdir | firefox | Geçti | 11.5 sn |
| hesap sayfaları telefonda ve açık görünümde taşmaz, erişilebilirdir | webkit | Geçti | 10.5 sn |

### tests/e2e/own-pages.spec.ts

| Test | Tarayıcı | Sonuç | Süre |
|---|---|---|---|
| bildirim seçilince büyüğü açılır ve okunmuş olur; mevsim resmi kutusuna kırpılmadan oturur | edge | Geçti | 3.1 sn |
| bildirim seçilince büyüğü açılır ve okunmuş olur; mevsim resmi kutusuna kırpılmadan oturur | chrome | Geçti | 1.8 sn |
| bildirim seçilince büyüğü açılır ve okunmuş olur; mevsim resmi kutusuna kırpılmadan oturur | firefox | Geçti | 7.7 sn |
| bildirim seçilince büyüğü açılır ve okunmuş olur; mevsim resmi kutusuna kırpılmadan oturur | webkit | Geçti | 4.2 sn |
| profilde sokaktan seçilen karakter üst çubukta da değişir, yenilemede kalır ve telefonda görünür | edge | Geçti | 2.7 sn |
| profilde sokaktan seçilen karakter üst çubukta da değişir, yenilemede kalır ve telefonda görünür | chrome | Geçti | 1.7 sn |
| profilde sokaktan seçilen karakter üst çubukta da değişir, yenilemede kalır ve telefonda görünür | firefox | Geçti | 8.5 sn |
| profilde sokaktan seçilen karakter üst çubukta da değişir, yenilemede kalır ve telefonda görünür | webkit | Geçti | 2.9 sn |

### tests/e2e/quality.spec.ts

| Test | Tarayıcı | Sonuç | Süre |
|---|---|---|---|
| başka siteden gelen yazma isteği oturum açıkken bile reddedilir, dosya kaydedilmez | edge | Geçti | 0.7 sn |
| başka siteden gelen yazma isteği oturum açıkken bile reddedilir, dosya kaydedilmez | chrome | Geçti | 0.8 sn |
| başka siteden gelen yazma isteği oturum açıkken bile reddedilir, dosya kaydedilmez | firefox | Geçti | 3.5 sn |
| başka siteden gelen yazma isteği oturum açıkken bile reddedilir, dosya kaydedilmez | webkit | Geçti | 0.8 sn |
| başvuru yalnızca klavyeyle doldurulabilir, içeriğe geç bağlantısı ve görünüm seçimi çalışır | edge | Geçti | 1.1 sn |
| başvuru yalnızca klavyeyle doldurulabilir, içeriğe geç bağlantısı ve görünüm seçimi çalışır | chrome | Geçti | 0.9 sn |
| başvuru yalnızca klavyeyle doldurulabilir, içeriğe geç bağlantısı ve görünüm seçimi çalışır | firefox | Geçti | 20.0 sn |
| başvuru yalnızca klavyeyle doldurulabilir, içeriğe geç bağlantısı ve görünüm seçimi çalışır | webkit | Geçti | 1.2 sn |
| bütün sayfalar telefonda ve masaüstünde, açık ve koyu görünümde erişilebilirlik denetiminden geçer | edge | Geçti | 69.5 sn |
| bütün sayfalar telefonda ve masaüstünde, açık ve koyu görünümde erişilebilirlik denetiminden geçer | chrome | Geçti | 46.9 sn |
| bütün sayfalar telefonda ve masaüstünde, açık ve koyu görünümde erişilebilirlik denetiminden geçer | firefox | Geçti | 199.8 sn |
| bütün sayfalar telefonda ve masaüstünde, açık ve koyu görünümde erişilebilirlik denetiminden geçer | webkit | Geçti | 57.6 sn |
| her rol yalnızca yetki matrisindeki adresleri açar (22.9, 23.4) | edge | Geçti | 19.3 sn |
| her rol yalnızca yetki matrisindeki adresleri açar (22.9, 23.4) | chrome | Geçti | 8.7 sn |
| her rol yalnızca yetki matrisindeki adresleri açar (22.9, 23.4) | firefox | Geçti | 26.7 sn |
| her rol yalnızca yetki matrisindeki adresleri açar (22.9, 23.4) | webkit | Geçti | 11.2 sn |
| sayfa geç gelirse tıklamadan sonra ilerleme çubuğu görünür, sayfa gelince kalkar | edge | Geçti | 1.0 sn |
| sayfa geç gelirse tıklamadan sonra ilerleme çubuğu görünür, sayfa gelince kalkar | chrome | Geçti | 0.7 sn |
| sayfa geç gelirse tıklamadan sonra ilerleme çubuğu görünür, sayfa gelince kalkar | firefox | Geçti | 3.7 sn |
| sayfa geç gelirse tıklamadan sonra ilerleme çubuğu görünür, sayfa gelince kalkar | webkit | Geçti | 1.0 sn |
| sayfaya yazılan HTML metin olarak görünür, betik çalışmaz (23.2) | edge | Geçti | 1.0 sn |
| sayfaya yazılan HTML metin olarak görünür, betik çalışmaz (23.2) | chrome | Geçti | 0.8 sn |
| sayfaya yazılan HTML metin olarak görünür, betik çalışmaz (23.2) | firefox | Geçti | 5.8 sn |
| sayfaya yazılan HTML metin olarak görünür, betik çalışmaz (23.2) | webkit | Geçti | 0.9 sn |

### tests/e2e/resources.spec.ts

| Test | Tarayıcı | Sonuç | Süre |
|---|---|---|---|
| duyuru, medya, sertifika, sponsor, bütçe ve envanter birlikte çalışır | edge | Geçti | 18.0 sn |
| duyuru, medya, sertifika, sponsor, bütçe ve envanter birlikte çalışır | chrome | Geçti | 10.3 sn |
| duyuru, medya, sertifika, sponsor, bütçe ve envanter birlikte çalışır | firefox | Geçti | 36.0 sn |
| duyuru, medya, sertifika, sponsor, bütçe ve envanter birlikte çalışır | webkit | Geçti | 20.7 sn |

### tests/e2e/street.spec.ts

| Test | Tarayıcı | Sonuç | Süre |
|---|---|---|---|
| animasyon durdurulunca karakter yürümeden yerine geçer; seçilen karakter yenilemede kalır | edge | Geçti | 3.3 sn |
| animasyon durdurulunca karakter yürümeden yerine geçer; seçilen karakter yenilemede kalır | chrome | Geçti | 1.6 sn |
| animasyon durdurulunca karakter yürümeden yerine geçer; seçilen karakter yenilemede kalır | firefox | Geçti | 6.0 sn |
| animasyon durdurulunca karakter yürümeden yerine geçer; seçilen karakter yenilemede kalır | webkit | Geçti | 3.3 sn |
| sokakta karakter ileri düz yürür, geriye giderken döner, varınca yeniden öne bakar | edge | Geçti | 6.6 sn |
| sokakta karakter ileri düz yürür, geriye giderken döner, varınca yeniden öne bakar | chrome | Geçti | 5.5 sn |
| sokakta karakter ileri düz yürür, geriye giderken döner, varınca yeniden öne bakar | firefox | Geçti | 9.8 sn |
| sokakta karakter ileri düz yürür, geriye giderken döner, varınca yeniden öne bakar | webkit | Geçti | 7.7 sn |
| telefonda sokak kendi içinde kayar ve seçili durak görünür | edge | Geçti | 1.7 sn |
| telefonda sokak kendi içinde kayar ve seçili durak görünür | chrome | Geçti | 1.2 sn |
| telefonda sokak kendi içinde kayar ve seçili durak görünür | firefox | Geçti | 5.1 sn |
| telefonda sokak kendi içinde kayar ve seçili durak görünür | webkit | Geçti | 1.8 sn |

### tests/e2e/two-factor.spec.ts

| Test | Tarayıcı | Sonuç | Süre |
|---|---|---|---|
| iki aşamalı giriş açılır, girişte kod ister, kurtarma kodu bir kez geçer ve kapatılır | edge | Geçti | 18.6 sn |
| iki aşamalı giriş açılır, girişte kod ister, kurtarma kodu bir kez geçer ve kapatılır | chrome | Geçti | 8.3 sn |
| iki aşamalı giriş açılır, girişte kod ister, kurtarma kodu bir kez geçer ve kapatılır | firefox | Geçti | 30.3 sn |
| iki aşamalı giriş açılır, girişte kod ister, kurtarma kodu bir kez geçer ve kapatılır | webkit | Geçti | 11.9 sn |
| yönetici gerekçe yazarak sıfırlar; kişi yeniden yalnızca şifreyle girer | edge | Geçti | 9.6 sn |
| yönetici gerekçe yazarak sıfırlar; kişi yeniden yalnızca şifreyle girer | chrome | Geçti | 4.7 sn |
| yönetici gerekçe yazarak sıfırlar; kişi yeniden yalnızca şifreyle girer | firefox | Geçti | 17.4 sn |
| yönetici gerekçe yazarak sıfırlar; kişi yeniden yalnızca şifreyle girer | webkit | Geçti | 7.7 sn |

### tests/e2e/two-factor-policy.spec.ts

| Test | Tarayıcı | Sonuç | Süre |
|---|---|---|---|
| yönetici zorunlu yapınca organizatör kurulumu bitirmeden ilerleyemez | zorunluluk | Geçti | 3.1 sn |
