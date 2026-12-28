import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import nodemailer from "nodemailer";
import type { Env } from "@/env";

export type OutgoingEmail = { id: string; recipient: string; subject: string; body: string; createdAt: Date };
/** E-postayı gerçekten ileten taraf. Servis değişince yalnızca bu arayüzün yeni bir uygulaması yazılır. */
export interface EmailSender {
  send(email: OutgoingEmail): Promise<void>;
}

/** İleti dışarı çıkmaz, `.eml` dosyası olarak klasöre yazılır. */
export function createFolderSender(folder: string): EmailSender {
  return {
    async send({ id, recipient, subject, body }) {
      await mkdir(folder, { recursive: true });
      await writeFile(path.join(folder, `${id}.eml`), `To: ${recipient}\nSubject: ${subject}\nContent-Type: text/plain; charset=utf-8\n\n${body}\n`);
    },
  };
}

type SmtpEnv = Pick<Env, "SMTP_HOST" | "SMTP_PORT" | "SMTP_USER" | "SMTP_PASSWORD" | "EMAIL_FROM" | "DATABASE_URL">;
/** Test veritabanına bağlı hiçbir süreç gerçek ileti gönderemez; `.env` içinde hesap yazılı olsa bile. */
export const isSmtpEnabled = (env: SmtpEnv) => Boolean(env.SMTP_USER && env.SMTP_PASSWORD) && !new URL(env.DATABASE_URL).pathname.endsWith("_test");

/** Google uygulama şifresini "abcd efgh ijkl mnop" diye gösterir; boşluklar şifrenin parçası değildir. */
const cleanAppPassword = (password: string) => (/^[a-z]{4}(\s[a-z]{4}){3}$/i.test(password.trim()) ? password.replace(/\s/g, "") : password);

/**
 * 465'te bağlantı baştan şifrelidir, diğer kapılarda STARTTLS zorunludur; şifre açık gidemez. Sertifika denetimi
 * nodemailer'ın varsayılanıdır ve kapatılmaz. Yalnızca bu bilgisayardaki deneme sunucusunda şifreleme aranmaz.
 */
export function smtpOptions(env: SmtpEnv) {
  const isLocal = ["localhost", "127.0.0.1"].includes(env.SMTP_HOST);
  return {
    host: env.SMTP_HOST, port: env.SMTP_PORT, secure: env.SMTP_PORT === 465, requireTLS: env.SMTP_PORT !== 465 && !isLocal,
    auth: { user: env.SMTP_USER!, pass: cleanAppPassword(env.SMTP_PASSWORD!) },
    connectionTimeout: 15_000, greetingTimeout: 15_000, socketTimeout: 30_000,
  };
}
/** Gmail, gönderen adresi hesabın kendisi değilse değiştirir; bu yüzden varsayılan hesabın adresidir. */
const senderAddress = (env: SmtpEnv) => env.EMAIL_FROM ?? `Game Jam Yönetim <${env.SMTP_USER}>`;

export function createSmtpSender(server: string | ReturnType<typeof smtpOptions>, from: string): EmailSender {
  const transport = typeof server === "string" ? nodemailer.createTransport(server, { from }) : nodemailer.createTransport(server, { from });
  return {
    // Message-ID kayıt kimliğinden üretilir: aynı ileti iki kez gönderilse de alıcı tarafında eşleşir.
    async send({ id, recipient, subject, body }) {
      await transport.sendMail({ to: recipient, subject, text: body, messageId: `<${id}@gamejam>` });
    },
  };
}

/** RFC 2606 ve RFC 6761 ile ayrılmış, gerçekte var olmayan adresler: örnek ve test hesapları. */
export const isReservedAddress = (recipient: string) =>
  /@(?:[^@]+\.)?(?:test|example|invalid|localhost|example\.(?:com|net|org))\.?$/i.test(recipient.trim());

/**
 * SMTP hesabı yazılmamışsa her ileti klasöre düşer. Yazılmışsa iki tür ileti yine dışarı çıkmaz: örnek adreslere
 * yazılanlar ve gerçek gönderim açılmadan önce kuyruğa girenler. `realSince` bilinmiyorsa hiçbir ileti çıkmaz.
 */
export function createEmailSender(env: SmtpEnv & Pick<Env, "STORAGE_DIR">, realSince: Date | null): EmailSender {
  const folder = createFolderSender(path.resolve(env.STORAGE_DIR, "giden-e-postalar"));
  if (!isSmtpEnabled(env)) return folder;
  const smtp = createSmtpSender(smtpOptions(env), senderAddress(env));
  return {
    send: (email) => (realSince && email.createdAt >= realSince && !isReservedAddress(email.recipient) ? smtp : folder).send(email),
  };
}
