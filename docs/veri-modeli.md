# Veri Modeli

Durum: **uygulandı** (87 tablo). Şema `src/db/schema/`, SQL migrasyonları `drizzle/` içindedir. Bu belgeyle şema uyuşmazsa şema doğrudur. Uygularken eklenenler 6. bölümdedir.
Veritabanı: **PostgreSQL 18** (yerelde, normal Windows kurulumu). Parantez içindeki sayılar `agent.md` bölümleridir.

## 1. Temel kararlar

1. **Her şey etkinliğe bağlı.** Neredeyse her tabloda `event_id` vardır veya bir üst tablodan gelir. Yeni etkinlik eskisinin satırlarına dokunmaz (02, 18).
2. **Rol kullanıcıda değil, etkinlikte durur.** `event_roles` sayesinde aynı kişi bir etkinlikte katılımcı, diğerinde eğitmen olabilir. Yalnızca sistem yöneticiliği `users` üzerindedir. Ziyaretçi, giriş yapmamış kişidir (01).
3. **Başvuru hesap gerektirmez.** PDF'e göre hesap kabul edilince otomatik açılır. Başvuru sahibi, e-postasına gelen süreli bağlantıyla başvurusunu günceller ve sonucunu görür (03, 05).
4. **Mükerrer kayıt veritabanında engellenir.** Yalnızca koda güvenilmez, benzersizlik kısıtı konur (21.14).
5. **Para ve puan geçmişi kopyalanarak saklanır.** Onay anındaki ücret `earnings` içine yazılır; tarife sonradan değişse de eski hakediş değişmez (07.12).
6. **Ayarlar tablodadır.** Kontenjan, devam eşiği, kriter ve ağırlıklar kodda sabit değildir (20).
7. **Silmek yerine durum değiştirilir.** Takımdan ayrılma, belge iptali ve rol kaldırma tarih alanıyla tutulur. Kişisel verinin silinmesi ayrı bir işlemdir (24.13).

Ortak kurallar: birincil anahtar `id` (uuid), zamanlar `timestamptz`, para `numeric(12,2)`, her tabloda `created_at`.

## 2. Ana ilişkiler

```mermaid
erDiagram
    users ||--o{ event_roles : "rol alir"
    events ||--o{ event_roles : "rol tanimlar"
    events ||--|| event_themes : "gorsel tema"
    events ||--o{ event_quotas : "kontenjan"
    events ||--o{ applications : "basvuru"
    applications ||--o{ application_reviews : "bagimsiz puan"
    applications ||--o{ invitations : "davet"
    applications |o--o| participants : "katilimci olur"
    users ||--o{ participants : "hesap"
    events ||--o{ trainings : "egitim"
    trainings ||--o{ training_sessions : "oturum"
    training_sessions ||--o{ attendance_records : "yoklama"
    participants ||--o{ attendance_records : "devam"
    training_sessions ||--o{ work_logs : "calisma suresi"
    work_logs ||--o| earnings : "hakedis"
    participants ||--o{ creative_inputs : "yaratici girdi"
    events ||--o{ teams : "takim"
    teams ||--o{ team_members : "uyelik"
    participants ||--o{ team_members : "uye"
    teams ||--o| games : "oyun"
    games ||--o{ game_versions : "surum"
    games ||--o{ jury_evaluations : "juri"
    games ||--o{ public_votes : "halk oyu"
    events ||--o{ certificates : "belge"
```

## 3. Tablolar

`*` zorunlu benzersizliği (UNIQUE), `→` yabancı anahtarı gösterir.

### Hesap ve yetki (01, 22)

| Tablo | Önemli alanlar | Kısıt |
|---|---|---|
| `users` | email, password_hash, full_name, phone, avatar, status (aktif/pasif), is_system_admin, must_change_password | * küçük harfli email |
| `event_roles` | →users, →events, role (organizatör, eğitmen, yardımcı eğitmen, jüri, katılımcı), revoked_at | * kullanıcı + etkinlik + rol |
| `sessions` | →users, token_hash, expires_at, son kullanım, revoked_at, ip, cihaz bilgisi | * token_hash; 12 saat toplam, 60 dakika boşta kalma sınırı kodda |
| `one_time_tokens` | →users veya →applications, amaç (aktivasyon, sıfırlama, başvuru erişimi, e-posta doğrulama, kod bekleyen giriş), token_hash, expires_at, used_at | * token_hash; iki sahipten tam biri dolu |
| `login_attempts` | tür (giriş, sıfırlama isteği, şifre değiştirme, doğrulama kodu ve diğerleri), email, ip, başarılı mı, zaman | hız sınırı için indeks |

### Etkinlik ve ayarlar (02, 20)

| Tablo | Önemli alanlar | Kısıt |
|---|---|---|
| `events` | ad, slug, yıl, açıklama, konum, iletişim, kurallar, status (taslak/yayın/arşiv), görünürlük, kopyalandığı etkinlik | * slug; aynı yılda birden çok etkinlik serbest |
| `event_phases` | →events, tür (başvuru/eğitim/yarışma/sonuç), başlangıç, bitiş | * etkinlik + tür; bitiş > başlangıç |
| `event_settings` | →events, devam eşiği, geç kalmanın devam yüzdesi, takım sayısı, takımdaki programcı/tasarımcı sayısı, sınıf ve önceki ret öncelik puanları, onay süresi, eşitlik kuralı, sonuç açıklama zamanı; 5. bölümdeki varsayımların ayarları (`quota_held_on`, `student_verification`, `student_email_domains`, `public_vote_requires_login`) | etkinlik başına bir satır |
| `event_quotas` | →events, kategori, kapasite, dolu | * etkinlik + kategori; 0 ≤ dolu ≤ kapasite |
| `event_themes` | →events, logo, kapak, arka plan, renkler, yazı tipi, ana sayfa düzeni | etkinlik başına bir satır |
| `event_faqs` | →events, soru, cevap, sıra | |

### Başvuru ve seçim (03, 04, 05)

| Tablo | Önemli alanlar | Kısıt |
|---|---|---|
| `faculties`, `departments` | ad; bölüm →faculties | * fakülte + bölüm adı |
| `form_fields` | →events, anahtar, etiket, tür, zorunlu mu, görünür mü, sıra, seçenekler | * etkinlik + anahtar |
| `applications` | →events, ad-soyad, öğrenci no, telefon, e-posta, →departments, sınıf, ortalama, kategori, transkript →files, GitHub, portfolyo, deneyim, araçlar, motivasyon, e-posta doğrulama zamanı, öğrenci durumunu doğrulayan ve zamanı, status | * etkinlik + öğrenci no; * etkinlik + e-posta |
| `application_answers` | →applications, →form_fields, değer | * başvuru + alan |
| `github_snapshots` | →applications, veri, alınma zamanı, durum | GitHub kesilirse son kopya kullanılır |
| `selection_criteria` | →events, ad, en az, en çok, ağırlık | ağırlık > 0; toplamın 100 olması kayıtta denetlenir |
| `application_reviews` | →applications, puanlayan →users, özel not | * başvuru + puanlayan |
| `application_scores` | →application_reviews, →selection_criteria, puan | * değerlendirme + kriter |
| `selection_decisions` | →applications, karar (asil/yedek/ret), sıra, manuel mi, gerekçe, karar veren, geçersiz kalma zamanı | manuel ise gerekçe zorunlu; eski kararlar durur; başvuru başına tek geçerli karar |
| `invitations` | →applications, status, yer tutuyor mu, son tarih, cevap zamanı | başvuru başına tek açık davet; kapanan davet yer tutamaz |
| `participants` | →events, →users, →applications, kategori, status, ayrılma zamanı | * etkinlik + kullanıcı; * başvuru |

Önceki yıllarda reddedilenler, `applications` içinde aynı öğrenci numarasının eski ret kayıtlarından bulunur.

### Eğitim, ücret ve yoklama (06, 07, 08)

| Tablo | Önemli alanlar | Kısıt |
|---|---|---|
| `trainings` | →events, başlık, açıklama | |
| `training_sessions` | →trainings, başlangıç, planlanan dakika, konum | dakika > 0 |
| `training_staff` | →trainings, →users, görev (eğitmen/yardımcı) | * eğitim + kişi |
| `training_materials` | →trainings, tür, başlık, →files veya bağlantı | |
| `training_questions`, `training_answers` | soru: →trainings, →participants; cevap: →training_questions, →users | |
| `training_feedback` | →trainings, →participants, puan, yorum | * eğitim + katılımcı |
| `pay_rates` | →events, →users, görev, →trainings (boşsa genel tarife), birim (saat/oturum), birim ücret, geçerlilik başlangıcı | ücret ≥ 0; * aynı kapsam + başlangıç |
| `work_logs` | →training_sessions, →users, planlanan ve gerçekleşen dakika, onaylayan, onay zamanı | * oturum + kişi |
| `earnings` | →work_logs, onaylı dakika, onay anındaki birim ve birim ücret, tutar, status (bekliyor/onaylandı/ödendi), ödeme tarihi, açıklama | * çalışma kaydı |
| `earning_adjustments` | →earnings, dakika farkı, tutar farkı, gerekçe, yapan | yalnızca eklenir, değiştirilmez |
| `attendance_qr_codes` | →training_sessions, token_hash, son geçerlilik | * token_hash |
| `attendance_records` | →training_sessions, →participants, durum (var/geç/mazeretli/mazeretsiz), yöntem | * oturum + katılımcı |
| `attendance_changes` | →attendance_records, eski ve yeni durum, gerekçe, yapan | yalnızca eklenir |

### Yaratıcı girdi ve takım (09, 10)

| Tablo | Önemli alanlar | Kısıt |
|---|---|---|
| `creative_input_types` | →events, tür (kavram/renk/cümle), adet, son tarih | * etkinlik + tür |
| `creative_inputs` | →participants, →creative_input_types, sıra, değer | * katılımcı + tür + sıra |
| `team_generations` | →events, kullanılan kurallar, rastgelelik tohumu, sonuç, status (ön izleme/uygulandı/iptal), oluşturan | etkinlikte tek uygulanmış sonuç |
| `teams` | →events, →team_generations, ad, slug, logo, profil | * etkinlik + ad |
| `team_members` | →teams, →participants, katılma, ayrılma | katılımcı başına tek aktif üyelik |
| `team_changes` | →teams, →participants, işlem, gerekçe, yapan | gerekçe zorunlu |

### Game Jam ve oyun (11, 12)

| Tablo | Önemli alanlar | Kısıt |
|---|---|---|
| `jam_topics` | →events, yarışma teması, açıklanma zamanı | etkinlik başına bir; erken sızmaması için `events` dışında |
| `deadline_extensions` | →events, →teams (boşsa herkes), yeni son tarih, gerekçe | |
| `team_tasks` | →teams, başlık, atanan, status | |
| `devlogs` | →teams, yazan, içerik | |
| `support_requests`, `support_messages` | →teams, konu, status, ilgilenen; mesajlar | |
| `games` | →teams, ad, slug, açıklama, tür, motor, teknolojiler, kapak, video, repo, oynanış, status, yayınlayan | * takım; * slug |
| `game_media`, `game_credits` | ekran görüntüleri; üye ve görevi | |
| `game_versions` | →games, sürüm no, →files veya bağlantı, teslim zamanı, HTML5 mi, kesin mi | * oyun + sürüm no; oyun başına tek kesin sürüm |

### Jüri ve sonuç (13)

| Tablo | Önemli alanlar | Kısıt |
|---|---|---|
| `jury_criteria` | →events, ad, en az, en çok, ağırlık | `selection_criteria` ile aynı kurallar |
| `jury_evaluations` | →games, jüri →users, status (taslak/onaylı), geri bildirim, onay zamanı | * oyun + jüri |
| `jury_scores` | →jury_evaluations, →jury_criteria, puan | * değerlendirme + kriter |
| `award_categories`, `awards` | ödül adı; →games, derece | * kategori + derece |
| `event_results` | →events, →games, nihai puan, sıra, hesaplanma zamanı | * etkinlik + oyun |
| `public_votes` | →events, →games, oy veren anahtarı, oy veren →users (girişsiz oyda boş) | * etkinlik + oy veren anahtarı; * etkinlik + kullanıcı |

### İletişim, medya ve belge (14, 15, 16)

| Tablo | Önemli alanlar | Kısıt |
|---|---|---|
| `announcements`, `announcement_roles` | →events, başlık, içerik, yayın zamanı; hedef roller | * duyuru + rol |
| `notifications` | →users, tür, içerik, okunma zamanı | |
| `email_templates` | →events (boşsa genel), anahtar, konu, gövde | * etkinlik + anahtar |
| `email_outbox` | alıcı, konu, gövde, status, deneme sayısı, son hata, sonraki deneme, tekrar anahtarı | * tekrar anahtarı |
| `jobs` | tür, veri, çalışma zamanı, status, tekrar anahtarı | * tekrar anahtarı |
| `albums`, `media_posts`, `media_items` | →events, paylaşan, açıklama, görünürlük, moderasyon durumu; dosyalar ve çekim zamanları | |
| `media_likes`, `media_comments`, `media_tags`, `media_reports` | →media_posts ve →users; etikette kişi veya takım | * gönderi + beğenen |
| `certificate_templates` | →events, tür, tasarım, koşullar | * etkinlik + tür |
| `certificates` | →events, →users, tür, belge no, doğrulama kodu, PDF →files, iptal zamanı ve nedeni | * belge no; * doğrulama kodu |

### Sponsor, bütçe ve arşiv (17, 18)

| Tablo | Önemli alanlar | Kısıt |
|---|---|---|
| `sponsors`, `sponsor_supports` | →events, ad, logo, bağlantı, kategori; nakdi/ayni destek ve değeri | |
| `budget_categories`, `budget_entries` | →events; gelir/gider, planlanan ve gerçekleşen tutar, tarih | tutar ≥ 0 |
| `equipment`, `workspaces`, `allocations` | envanter; çalışma alanı; →teams tahsisi, başlangıç, bitiş | |
| `meal_plans` | →events, tarih, öğün, kişi sayısı, maliyet | |
| `organizer_tasks` | →events, başlık, atanan, son tarih, status | |
| `event_archives` | →events, yayımlanan özet, tema kopyası, arşivlenme zamanı | etkinlik başına bir; kişisel veri içermez |

Eğitmen maliyeti bütçeye ayrıca yazılmaz, `earnings` ve `earning_adjustments` toplamından okunur. Böylece iki yerde farklı rakam oluşmaz.

### Ortak (23, 24)

| Tablo | Önemli alanlar | Kısıt |
|---|---|---|
| `files` | depolama anahtarı, özgün ad, yükleyen, tür, boyut, özet (sha256), özel/genel, tarama durumu | * depolama anahtarı |
| `audit_logs` | yapan, →events, işlem, hedef tablo ve kayıt, değişiklik özeti, zaman | yalnızca eklenir; gizli veri yazılmaz |

## 4. Kritik senaryolar nasıl korunuyor

| Kabul testi | Veritabanındaki çözüm |
|---|---|
| 26.01 Mükerrer başvuru | `applications` benzersizlik kısıtı |
| 26.02 Son kontenjana iki eş zamanlı kabul | `event_quotas` satırı transaction içinde kilitlenir; `dolu ≤ kapasite` kısıtı ikinci güvencedir |
| 26.04 E-posta hatasında kabul korunur | Kabul ile `email_outbox` satırı aynı transaction'da yazılır, gönderim sonra yapılır |
| 26.05 Geçici bilgi yeniden kullanılamaz | `used_at` yalnızca boşken doldurulabilir |
| 26.09 Mükerrer yoklama | `attendance_records` benzersizlik kısıtı |
| 26.11 Tema erken okunamaz | `jam_topics` ayrı tablo; sunucu saatine göre okunur |
| 26.12 Ayrılan üyenin yetkisi | `team_members.ayrılma` ve `event_roles.revoked_at` birlikte güncellenir |
| 26.16 Onaylı hakediş korunur | Ücret `earnings` içine kopyalanır, fark `earning_adjustments`'a yazılır |
| 26.24 Eş zamanlı oylar | `public_votes` benzersizlik kısıtı |

## 5. Kararlar ve değiştirilecekleri yer

Durum: **onaylandı** (ahmet, 28 Aralık 2026).

1. **Halk oylaması giriş ister** ve kişi başına etkinlikte tek oy vardır. Girişsiz oylama daha kolay katılım sağlar ama kötüye kullanımı engellemek zorlaşır.
2. **Kontenjan davet gönderilince dolar**, reddedilince veya süresi geçince boşalır ve yedek çağrılır.
3. **Öğrenci durumunu organizatör onaylar** (transkripte bakarak), üniversite e-postası ise bağlantıyla doğrulanır. OBS bağlantısı yoktur.
4. **Ücret saatliktir** ve onaylanan dakikaya göre hesaplanır.

| Karar | Ayar | Kuralın durduğu tek dosya |
|---|---|---|
| Halk oylaması | `event_settings.public_vote_requires_login` | `src/modules/voting/voter-identity.ts` |
| Kontenjan | `event_settings.quota_held_on` (davet/kabul) | `src/modules/admissions/seats.ts` |
| Öğrenci durumu | `event_settings.student_verification` (organizatör/üniversite e-postası) | `src/modules/applications/student-verification.ts` |
| Ücret | `pay_rates.unit` (saat/oturum) | `src/modules/payroll/earning-amount.ts` |

## 6. Uygularken eklenenler

1. **Etkinlikler arası karışma engellendi.** Yalnızca `id` ile bağlanınca bir etkinliğin katılımcısı başka etkinliğin takımına yazılabiliyordu. Takım üyeliği, yoklama, oturum, yaratıcı girdi, oyun, puan, ödül, oy, albüm ve tahsis tablolarına `event_id` konup yabancı anahtar (`id`, `event_id`) çifti üzerinden kuruldu. Destek mesajı, eğitim sorusu, görev gibi alt tablolarda bu denetim iş mantığında yapılır.
2. **Geçerli karar ve yer tutan davet** açık alanlarla tutulur (`superseded_at`, `holds_seat`). Kontenjan ayarı sonradan değişse de doğru yer boşaltılır.
3. **Geçmiş tabloları tetikleyiciyle korunur.** `earning_adjustments`, `attendance_changes` ve `audit_logs` satırları değiştirilemez, silinemez. Bu yüzden denetim kaydına kişisel veri yazılmamalıdır.
4. **Varsayılanı olmayan ayarlar:** devam eşiği, geç kalma yüzdesi ve davet cevap süresi. PDF değer vermediği için etkinlik açılırken girilir.
5. **Yabancı anahtarlarda otomatik silme yoktur.** Bağlı kaydı olan satır silinemez (temel karar 7).
6. **Ağırlık toplamının 100 olması** tek satırda denetlenemez; seçim ve jüri modülleri kayıt anında denetler.
7. **Sonraki migrasyonlar.** Tabloların bütün sütunları için [ER diyagramı](er-diyagrami.md) günceldir.

| Migrasyon | Ne ekledi |
|---|---|
| `0002` | Oturumda son kullanım zamanı, deneme türü |
| `0003` | Dosya yükleme amacı, belirteç ve bağlama |
| `0004` | Sonuçların duyurulma zamanı, aydınlatma onayı, e-posta kaydında etkinlik ve şablon |
| `0005` | Geç kalma ve QR süresi ayarları, oturum iptali, tekrar etmeyen bildirim |
| `0006`, `0007` | Jüri son tarihi, eşitlik kuralı, halk oyu aralığı, oyunun depo adresi; oy denemesi türü |
| `0008` | Belgede saklanan PDF dosyası kaldırıldı; medya onayı ve duyuru e-postası ayarları |
| `0009` | Belgenin metin kopyası ve konu anahtarı, destek modüllerinin kısıtları |
| `0010` | Kişisel verinin saklama süresi (`event_settings.personal_data_retention_months`) |
| `0011`, `0012` | İki aşamalı giriş (`two_factor_credentials`, `recovery_codes`), tek satırlık `system_settings`: zorunluluk ve gerçek e-postanın açıldığı an |
