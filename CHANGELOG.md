# Sürüm notları

## Yayın kurulumu, 2 Ocak 2027

- **Sunucu:** site, veritabanı ve arka plan süreci VPS'te Docker ile çalışır (`deploy/`). Uygulama ve oyunlar tek kapıda, iki ayrı alan adında durur. Alan adı ve HTTPS bekleniyor.
- **Yayınlama:** `npm run yayinla` son commit'i gönderir, yedek alır, migrasyonları uygular ve siteyi yeniler.
- **Gece yedeği:** veritabanı ve dosyalar her gece yedeklenir, 30 gün saklanır. Geri yükleme denendi.

## 1.2.0 (yayın adayı), 29 Aralık 2026

- **Yeni ana sayfa:** ekranında oynanabilen dövüş oyunu olan piksel atari makinesi, en yakın etkinliğin geri sayımı ve başvuru düğmesi, etkinlik kartları, başvurudan yayına süreç çizgisi, geçmiş yarışmanın oyunları.
- **Oyunda on karakter:** önce rol, sonra karakter seçilir; her karakterin hızı, gücü, canı, zıplaması ve bir ayrıcalığı farklıdır. İki rolde de aynı karakterler vardır.
- **Görünüm:** sitenin renkleri ve yazı tipi yenilendi; site koyu açılır, koyu ve açık görünüm üst çubuktaki düğmeyle değişir, animasyonlar durdurulabilir.
- **Arşiv:** etkinlikler raftaki kartuşlardır; seçilen kartuş konsola takılır ve etkinlik televizyonda açılır.
- **Başvuru:** arkada etkinliğin mevsimine göre ağaç ve düşen yapraklar (bahar jam için kiraz bahçesi), rol kartları ve form doldukça dolan oyuncu kartı. Karttaki karakter kaydedilmez.
- **Etkinlik sayfası:** mevsim sahnesinin önünde renkli kutular; geri sayım, süreleri gösteren takvim çubukları, ekip rozetleri. Bitmiş etkinliklerin sayfası da aynı düzende. Kapak, logo, arka plan ve bölüm ayarları geçerlidir.
- **Galeri:** fotoğraflar piksel şehrin üstünde, çekildikleri saatte durur; yana kaydıkça gün batar, gece olur, sabah gelir. Yakın saatlerdeki fotoğraflar deste olur, tıklanan büyür.
- **Çekim zamanı:** fotoğraf paylaşırken ne zaman çekildiği sorulur. Eski paylaşımlarda paylaşım zamanı geçer.
- **Koyu varsayılan:** rengi seçilmemiş etkinlikler de koyu açılır. Kayıtlı temalar değişmez.
- **Etkinlik sokağı:** girişten sonra etkinlik, başvurudan yayına yedi duraklı bir sokak olarak açılır. Tabelalar menüdür; bitenler, süren durak ve bekleyen işler üstünde yazar. Seçilen karakter durağa yürür, geriye giderken döner. Kurulum, kaynaklar, raporlar ve ekip her zaman üstte durur.
- **Panelde etkinlikler:** her etkinlik mevsiminin rengiyle bir satırdır; yedi ağaç yedi aşamayı gösterir, geçilenler renkli, sıradakiler gölgedir.
- **Bildirimler ve Belgelerim:** solda liste, sağda seçilenin büyüğü durur. Bildirim, etkinliğinin mevsim resmiyle açılır ve seçilince okunmuş olur; belgeler madalya, ödüller kupadır.
- **Profil:** on karakter sokakta yan yana durur, seçilen öne çıkar.
- **Giriş ekranı:** giriş, hesap açma ve şifre formları atari makinesinin ekranında durur, gönder düğmesi kumanda tablasındadır. Yazarken kol oynar, beklerken seçili karakter ekranda yürür, yanlış şifrede görüntü bozulur. Şifre "Göster" ile okunabilir.
- **Yönetim ekranları:** panel, tablolar, formlar, puanlama ve yoklama ana sayfanın görünümüne geçti; puan tek basışla seçilir.
- **Sertifika:** isim, etkinliğin vurgu renginin beyaz kâğıtta okunan koyuluğunda basılır. Daha önce verilmiş belgeler de yeniden indirilince böyle çıkar.
- **Düzeltmeler:** başvuru araması "Irmak" ve "Işık" gibi adları bulur, "isik" yazınca da bulur; taslak etkinlikte "Ön izle" bağlantısını yalnızca sayfayı açabilenler görür; arşivlenen etkinlik seçilmemiş renkleri de saklar.
- **Hız:** `npm run dev` açıldıktan sonra bütün sayfaları arka planda hazırlar; etkinlik sayfalarına ilk geçiş 1,4 saniyeden 0,2 saniyeye indi.
- **Örnek veri:** örnek etkinliklerin kapağı yok, yerinde mevsim çizimi görünür; bahar jam'in teması koyu lacivert, mor ve kiraz pembesi oldu. Galeride yarışmanın iki gününe yayılan örnek fotoğraflar var; arşivdeki kapak ana sayfadakiyle aynı.

Yükseltme: `npm install`, `npm run db:migrate`, örnek kapaklar, tema ve fotoğraflar için `npm run db:seed`.

## 1.1.0 (yayın adayı), 29 Aralık 2026

- **İki aşamalı giriş:** doğrulama uygulaması, kurtarma kodları, yönetici sıfırlaması, yönetici ve organizatörler için isteğe bağlı zorunluluk.
- **E-posta:** Gmail ile gönderim. Örnek adreslere ve gerçek gönderim açılmadan kuyruğa girenlere ileti çıkmaz. `npm run email:test`.
- **Hız:** siteyi derlenmiş açan `npm run hizli`; tıklamadan sonra ilerleme çubuğu; karşılaştırma sayfası yaklaşık iki kat hızlı.
- **Düzeltme:** form hata verdiğinde odak iletiyle aynı anda taşınır; hemen ardından yazılan değer kaybolmaz.
- **Tarayıcılar:** testler Edge, Chrome, Firefox ve WebKit'te çalışır. İndirilen dosyanın adı her tarayıcıda doğru gelir.

Yükseltme: `npm install`, `.env` dosyasına `TWO_FACTOR_KEY`, `npm run db:migrate`.

## 1.0.0 (yayın adayı), 28 Aralık 2026

İlk tam sürüm. İnternete açılmadı.

- **Kalite:** içerik güvenliği ilkesi, istek sınırı, antivirüs bağlantısı, kişisel veri saklama süresi, denetim kaydı ekranı, görünüm seçimi, role göre bekleyen işler, üç örnek etkinlik, yetki ve erişilebilirlik taraması, performans ölçümü, yedekleme.
- **Arşiv ve raporlar:** etkinlik arşivi, raporların CSV, Excel ve PDF çıktısı, etkinlik karşılaştırması.
- **Destek modülleri:** duyuru, medya duvarı, sertifika ve doğrulama, sponsor, bütçe, ekipman.
- **Yarışma:** yaratıcı girdiler, takım üretimi, tema ve süre, oyun teslimi, HTML5 oynatma, jüri, halk oyu, sonuçlar.
- **Eğitim kampı:** eğitim ve oturumlar, materyaller, QR ile yoklama, devam özeti, eğitmen hakedişi.
- **Başvuru ve kabul:** başvuru formu, e-posta doğrulama, bağımsız puanlama, seçim, yedek liste, davet.
- **Temel:** hesap, oturum, roller, etkinlik ayarları ve temaları.

### Yükseltme

`npm install`, `npm run db:migrate`. Uygulanmış migrasyon dosyaları değiştirilmez, her değişiklik yeni dosya olarak eklenir.
