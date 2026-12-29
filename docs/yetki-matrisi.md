# Yetki matrisi

Bu dosyayı `npm run docs` üretir; elle değiştirme.

Yetki iki yerde denetlenir: sayfa açılırken ve işi yapan modül fonksiyonunda. Yazılmamış yetki reddedilir. Sahiplik gerektiren durumlar (kendi takımı, kendi hakedişi, atandığı eğitim) ayrıca veritabanından doğrulanır. Rolü iptal edilen veya pasifleştirilen kişi bir sonraki isteğinde yetkisini kaybeder.

## Yetkiler

Kaynak: `src/modules/auth/authorization.ts`.

| Yetki | Kapsamı | Sistem yöneticisi | Organizatör | Eğitmen | Yardımcı eğitmen | Jüri | Katılımcı |
|---|---|:-:|:-:|:-:|:-:|:-:|:-:|
| `users.manage` | Hesap açma, pasifleştirme, bölüm listesi, denetim kaydı | ✓ |  |  |  |  |  |
| `events.viewAll` | Bütün etkinlikleri görme | ✓ |  |  |  |  |  |
| `event.view` | Etkinliğe girme | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `events.create` | Etkinlik açma | ✓ |  |  |  |  |  |
| `event.manage` | Ayarlar, tema, duyuru, belge, kaynak, bütçe, rapor | ✓ | ✓ |  |  |  |  |
| `applications.review` | Başvuru okuma, puanlama, seçim, davet | ✓ | ✓ |  |  |  |  |
| `event.team.view` | Ekip listesi | ✓ | ✓ |  |  |  |  |
| `event.participate` | Kendi yoklaması, girdisi, takımı ve oyunu |  |  |  |  |  | ✓ |
| `training.manage` | Eğitim ve oturum yönetimi, yoklama düzeltme | ✓ | ✓ |  |  |  |  |
| `training.teach` | Atandığı eğitimde materyal, yoklama, süre bildirme |  |  | ✓ | ✓ |  |  |
| `payroll.manage` | Tarife, süre onayı, ödeme | ✓ | ✓ |  |  |  |  |
| `competition.manage` | Takım, tema, süre, oyun yayını, jüri ve sonuç | ✓ | ✓ |  |  |  |  |
| `support.answer` | Destek isteklerini cevaplama | ✓ | ✓ | ✓ | ✓ |  |  |
| `jury.evaluate` | Oyun puanlama |  |  |  |  | ✓ |  |
| `event.role.manage` | Rol verme (organizatör yalnızca eğitmen, yardımcı eğitmen, jüri) | ✓ | ✓ |  |  |  |  |
| `session.revoke` | Oturum kapatma (yalnızca kendisininki) | kendi | kendi | kendi | kendi | kendi | kendi |

## Sayfalar ve dosya adresleri

Tarayıcı testi (`tests/e2e/quality.spec.ts`) her adresi yedi rolle ve girişsiz açar. Boş hücre 404 demektir: yetkisiz sayfa ile olmayan sayfa aynı görünür. Girişsiz ziyaretçi bu adreslerin hiçbirini açamaz, giriş sayfasına yönlendirilir. Dosya, belge ve takım satırlarında örnek bir kayıt denenir; sonuç o kaydın sahibine göre değişir.

| Adres | Sistem yöneticisi | Organizatör | Eğitmen | Yardımcı eğitmen | Jüri | Katılımcı | Rolü olmayan hesap |
|---|:-:|:-:|:-:|:-:|:-:|:-:|:-:|
| `/api/belgeler/[certificateId]` | ✓ | ✓ |  |  |  |  |  |
| `/api/dosyalar/[fileId]` | ✓ | ✓ | ✓ | ✓ |  | ✓ |  |
| `/belgelerim` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `/bildirimler` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `/etkinlikler/[eventId]` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| `/etkinlikler/[eventId]/ayarlar` | ✓ | ✓ |  |  |  |  |  |
| `/etkinlikler/[eventId]/basvuru-formu` | ✓ | ✓ |  |  |  |  |  |
| `/etkinlikler/[eventId]/basvurular` | ✓ | ✓ |  |  |  |  |  |
| `/etkinlikler/[eventId]/basvurular/[applicationId]` | ✓ | ✓ |  |  |  |  |  |
| `/etkinlikler/[eventId]/basvurular/disa-aktar` | ✓ | ✓ |  |  |  |  |  |
| `/etkinlikler/[eventId]/butce` | ✓ | ✓ |  |  |  |  |  |
| `/etkinlikler/[eventId]/butce/disa-aktar` | ✓ | ✓ |  |  |  |  |  |
| `/etkinlikler/[eventId]/degerlendirme` |  |  |  |  | ✓ |  |  |
| `/etkinlikler/[eventId]/degerlendirme/[gameId]` |  |  |  |  |  |  |  |
| `/etkinlikler/[eventId]/destek` | ✓ | ✓ | ✓ | ✓ |  |  |  |
| `/etkinlikler/[eventId]/devam` | ✓ | ✓ |  |  |  | ✓ |  |
| `/etkinlikler/[eventId]/devam/disa-aktar` | ✓ | ✓ |  |  |  |  |  |
| `/etkinlikler/[eventId]/duyurular` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| `/etkinlikler/[eventId]/e-postalar` | ✓ | ✓ |  |  |  |  |  |
| `/etkinlikler/[eventId]/egitimler` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| `/etkinlikler/[eventId]/egitimler/[trainingId]` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| `/etkinlikler/[eventId]/egitimler/yeni` | ✓ | ✓ |  |  |  |  |  |
| `/etkinlikler/[eventId]/ekip` | ✓ | ✓ |  |  |  |  |  |
| `/etkinlikler/[eventId]/envanter` | ✓ | ✓ |  |  |  |  |  |
| `/etkinlikler/[eventId]/genel` | ✓ | ✓ |  |  |  |  |  |
| `/etkinlikler/[eventId]/girdiler` | ✓ | ✓ |  |  |  | ✓ |  |
| `/etkinlikler/[eventId]/gorevler` | ✓ | ✓ |  |  |  |  |  |
| `/etkinlikler/[eventId]/hakedis` | ✓ | ✓ | ✓ | ✓ |  |  |  |
| `/etkinlikler/[eventId]/hakedis/disa-aktar` | ✓ | ✓ | ✓ | ✓ |  |  |  |
| `/etkinlikler/[eventId]/juri` | ✓ | ✓ |  |  |  |  |  |
| `/etkinlikler/[eventId]/kabul` | ✓ | ✓ |  |  |  |  |  |
| `/etkinlikler/[eventId]/medya` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| `/etkinlikler/[eventId]/medya/denetim` | ✓ | ✓ |  |  |  |  |  |
| `/etkinlikler/[eventId]/oturumlar/[sessionId]` | ✓ | ✓ | ✓ | ✓ |  |  |  |
| `/etkinlikler/[eventId]/oturumlar/[sessionId]/qr` | ✓ | ✓ | ✓ | ✓ |  |  |  |
| `/etkinlikler/[eventId]/program` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| `/etkinlikler/[eventId]/raporlar` | ✓ | ✓ |  |  |  |  |  |
| `/etkinlikler/[eventId]/raporlar/disa-aktar` | ✓ | ✓ |  |  |  |  |  |
| `/etkinlikler/[eventId]/sertifikalar` | ✓ | ✓ |  |  |  |  |  |
| `/etkinlikler/[eventId]/sertifikalar/onizleme` | ✓ | ✓ |  |  |  |  |  |
| `/etkinlikler/[eventId]/sponsorlar` | ✓ | ✓ |  |  |  |  |  |
| `/etkinlikler/[eventId]/sss` | ✓ | ✓ |  |  |  |  |  |
| `/etkinlikler/[eventId]/takimlar` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| `/etkinlikler/[eventId]/takimlar/[teamId]` | ✓ | ✓ | ✓ | ✓ |  | ✓ |  |
| `/etkinlikler/[eventId]/takimlar/[teamId]/oyun` | ✓ | ✓ | ✓ | ✓ |  | ✓ |  |
| `/etkinlikler/[eventId]/takvim` | ✓ | ✓ |  |  |  |  |  |
| `/etkinlikler/[eventId]/tema` | ✓ | ✓ |  |  |  |  |  |
| `/etkinlikler/[eventId]/yarisma` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |
| `/karsilastirma` | ✓ | ✓ |  |  |  |  |  |
| `/karsilastirma/disa-aktar` | ✓ | ✓ |  |  |  |  |  |
| `/panel` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `/profil` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `/profil/iki-asamali` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `/profil/oturumlar` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `/sifre-degistir` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `/yoklama/[token]` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `/yonetim/bolumler` | ✓ |  |  |  |  |  |  |
| `/yonetim/denetim` | ✓ |  |  |  |  |  |  |
| `/yonetim/e-postalar` | ✓ |  |  |  |  |  |  |
| `/yonetim/etkinlik-ekle` | ✓ |  |  |  |  |  |  |
| `/yonetim/guvenlik` | ✓ |  |  |  |  |  |  |
| `/yonetim/kullanicilar` | ✓ |  |  |  |  |  |  |
