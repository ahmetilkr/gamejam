# Savunma notları

Sunumdan önce okunacak kısa özet. Her cevabın yanında gösterilecek dosya var.

## S.1 Mimari

**Bir cümlede:** Next.js ile yazılmış, modüllere ayrılmış tek bir uygulama; yanında e-posta ve zamanlanmış işler için bir arka plan süreci, oyunlar için ayrı bir sunucu çalışıyor, hepsi aynı PostgreSQL'i kullanıyor.

- **Neden mikro servis değil?** Tek kişilik proje. Modüller klasörle ayrıldı, transaction bölünmüyor.
- **Bir düğmeye basınca ne olur?** Form → `src/server/action.ts` (kaynak, oturum, doğrulama) → `src/modules/...` (yetki, transaction, kural, denetim kaydı) → sonuç iletisi. Örnek: `saveReviewAction`.
- **İş kuralı neden ekranda değil?** Aynı kural testten, arka plan sürecinden ve ekrandan çağrılıyor.
- **E-posta sunucusu çökerse?** Kabul kaydı ile e-posta satırı aynı transaction'da yazılır. Gönderim sonra denenir (`src/modules/email/delivery.ts`).
- **Arka plan süreci durursa süre kuralları bozulur mu?** Hayır, süreler okuma ve yazma anında veritabanı saatiyle denetleniyor (`src/modules/jam/deadline.ts`).
- **Yeni yıl için kod değişiyor mu?** Hayır. Kontenjan, kriter, ağırlık, devam eşiği, ücret, tarih ve tema yönetim panelinden değişiyor.

## S.2 Veri modeli

**Bir cümlede:** 87 tablo var, neredeyse hepsi bir etkinliğe bağlı; önemli kurallar kodun yanında veritabanı kısıtlarıyla da korunuyor.

- **Rol nerede?** `event_roles` içinde, etkinliğe bağlı. Aynı kişi bir yıl katılımcı, öbür yıl eğitmen olabilir.
- **Son kontenjana iki kişi aynı anda kabul edilirse?** `event_quotas` satırı kilitlenir, ikinci istek bekler ve dolu olduğunu görür. `dolu ≤ kapasite` kısıtı ikinci güvence (`src/modules/admissions/seats.ts`, `tests/db/quota.test.ts`).
- **Mükerrer başvuru, yoklama, oy?** Benzersizlik kısıtı.
- **Ücret tarifesi değişince eski ödeme değişir mi?** Hayır, `earnings` onay anındaki ücreti kopyalar. Düzeltme ayrı satırdır ve tetikleyici eski satırın değişmesini engeller.
- **Bir etkinliğin katılımcısı başka etkinliğin takımına yazılabilir mi?** Hayır, yabancı anahtar `(id, event_id)` çiftiyle kurulu.
- **Arşiv neden kopya tutuyor?** Tema veya ad sonradan değişse de geçmiş aynı kalsın diye (`event_archives`).
- **Migrasyon?** `drizzle/` içinde numaralı SQL dosyaları. Uygulanmış dosya değiştirilmez.

## S.3 Güvenlik

**Bir cümlede:** Yetki yazılmamışsa reddedilir, her istekte sunucuda yeniden denetlenir ve başkasının kaydı "bulunamadı" görünür.

- **Neden JWT değil?** Rol alınınca veya hesap kapanınca hemen etkili olsun diye oturum veritabanında (`src/modules/auth/sessions.ts`).
- **Adresteki kimliği değiştirirsem?** 404. Test 7 rolle 60 adresi deniyor (`tests/e2e/quality.spec.ts`).
- **XSS?** React metni kaçışlıyor, üstüne CSP var. Testte sayfaya betik yazılıyor ve çalışmıyor.
- **CSRF?** `Origin` denetimi ve `SameSite` çerez.
- **Yüklenen oyun siteyi ele geçirebilir mi?** Ayrı adreste, kısıtlı çerçevede açılıyor; oturum çerezini göremiyor (`src/modules/games/game-server.ts`).
- **Şifreler?** Argon2id özeti. Şifre e-postayla gönderilmez, süreli ve tek kullanımlık bağlantı gider.
- **İki aşamalı giriş nasıl çalışıyor?** Telefon ve sunucu aynı gizli anahtarı bilir, ikisi de saatten 30 saniyelik kod üretir. Şifre tek başına oturum açmaz. Kullanılan kod ikinci kez geçmez (`src/modules/auth/two-factor.ts`).
- **Eksik ne?** Dış sızma testi, yayın ortamının HTTPS ayarları. Tamamı `docs/sinirliliklar.md` içinde; sorulunca saklama.

## S.4 Canlı değişiklik provası

Bunları sunumdan önce kendin dene, sonra `git restore .` ile geri al.

1. **Başvuru alanı eklemek:** kod gerekmez, Başvuru formu sayfasından ekle.
2. **Yeni doğrulama kuralı:** `src/modules/applications/submission.ts` içine kural yaz, `tests/db/applications.test.ts` içine test ekle, `npx vitest run tests/db/applications.test.ts`.
3. **Yeni yetki:** `src/modules/auth/authorization.ts` içinde önce `Resources`, sonra `rules`; ikisinden biri eksikse tip denetimi hata verir.
4. **Yeni tablo sütunu:** `src/db/schema/` dosyasını değiştir, `npm run db:generate -- --name=deneme`, SQL'i oku, `npm run db:migrate`.
5. **Hata bulmak:** ekrandaki ileti metnini projede ara; iletiyi veren modül dosyası sorunun yeridir.

Dosyanın yerini bulmak için `claude.md` haritasını aç.

## Beş dakikalık gösteri sırası

1. Ana sayfa, Demo Bahar Jam, başvuru formu.
2. Organizatör girişi: panel, başvurular, puanlama, kabul.
3. Katılımcı girişi: takım, oyun teslimi.
4. Demo Güz Jam 2025: sonuçlar, tarayıcıda oyun, belge doğrulama.
5. Yönetici: raporlar, denetim kaydı.
