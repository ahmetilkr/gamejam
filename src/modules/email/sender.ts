import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import nodemailer from "nodemailer";
import type { Env } from "@/env";

export type OutgoingEmail = { id: string; recipient: string; subject: string; body: string };
/** E-postayı gerçekten ileten taraf. Servis değişince yalnızca bu arayüzün yeni bir uygulaması yazılır. */
export interface EmailSender {
  send(email: OutgoingEmail): Promise<void>;
}

/** Yerel geliştirme: ileti dışarı çıkmaz, `.eml` dosyası olarak klasöre yazılır. */
export function createFolderSender(folder: string): EmailSender {
  return {
    async send({ id, recipient, subject, body }) {
      await mkdir(folder, { recursive: true });
      await writeFile(path.join(folder, `${id}.eml`), `To: ${recipient}\nSubject: ${subject}\nContent-Type: text/plain; charset=utf-8\n\n${body}\n`);
    },
  };
}

export function createSmtpSender(url: string, from: string): EmailSender {
  const transport = nodemailer.createTransport(url, { from });
  return {
    // Message-ID kayıt kimliğinden üretilir: aynı ileti iki kez gönderilse de alıcı tarafında eşleşir.
    async send({ id, recipient, subject, body }) {
      await transport.sendMail({ to: recipient, subject, text: body, messageId: `<${id}@gamejam>` });
    },
  };
}

export function createEmailSender(env: Pick<Env, "SMTP_URL" | "EMAIL_FROM" | "STORAGE_DIR">): EmailSender {
  if (env.SMTP_URL && env.EMAIL_FROM) return createSmtpSender(env.SMTP_URL, env.EMAIL_FROM);
  return createFolderSender(path.resolve(env.STORAGE_DIR, "giden-e-postalar"));
}
