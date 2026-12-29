import { randomUUID } from "node:crypto";
import { z } from "zod";
import { parseEnv } from "../src/env";
import { createEmailSender, isReservedAddress, isSmtpEnabled } from "../src/modules/email/sender";

// Yazılan tek adrese tek bir deneme iletisi gönderir: npm run email:test -- adres. Kuyruğa ve veritabanına dokunmaz.
const env = parseEnv(process.env);
const [recipient, ...rest] = process.argv.slice(2);
function stop(message: string): never {
  console.error(message);
  process.exit(1);
}
if (rest.length || !z.email().safeParse(recipient).success) stop("Tek bir e-posta adresi yaz: npm run email:test -- adres");
if (!isSmtpEnabled(env)) stop(".env içindeki SMTP_USER ve SMTP_PASSWORD satırları boş. Önce onları doldur.");
if (isReservedAddress(recipient)) stop("Bu bir örnek adres, gerçek ileti gönderilmez. Kendi adresini yaz.");

try {
  await createEmailSender(env, new Date(0)).send({
    id: randomUUID(), recipient, createdAt: new Date(), subject: "Game Jam deneme iletisi",
    body: "Bu ileti, e-posta ayarının çalıştığını gösterir. Bir şey yapman gerekmez.",
  });
  console.log("Gönderildi. Gelen kutunu, yoksa spam klasörünü kontrol et.");
} catch (error) {
  const { code, responseCode } = error as { code?: string; responseCode?: number };
  stop(code === "EAUTH"
    ? "Sunucu hesabı kabul etmedi. SMTP_USER adresini ve SMTP_PASSWORD değerini kontrol et. Gmail'de normal şifre değil, uygulama şifresi gerekir."
    : `Gönderilemedi: ${[code, responseCode].filter(Boolean).join(" ") || "bilinmeyen hata"}. İnternet bağlantını ve SMTP_HOST, SMTP_PORT değerlerini kontrol et.`);
}
