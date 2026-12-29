import { createDatabase } from "../src/db/client";
import { parseEnv } from "../src/env";
import { logUnexpectedError } from "../src/lib/log-error";
import { deliverNextEmail } from "../src/modules/email/delivery";
import { recordDeliveryMode } from "../src/modules/email/delivery-mode";
import { createEmailSender, isSmtpEnabled } from "../src/modules/email/sender";
import { createLocalStorage } from "../src/modules/files/storage";
import { removeExpiredUploads } from "../src/modules/files/uploads";
import { createJobHandlers } from "../src/modules/jobs/handlers";
import { runNextJob } from "../src/modules/jobs/queue";
import { removeExpiredPersonalData, removeOldSecurityRecords } from "../src/modules/privacy/retention";

// Arka plan süreci: e-posta kuyruğu ve zamanlanmış işler. Birden fazla kopyası aynı anda çalışabilir.
const env = parseEnv(process.env);
const { db, close } = createDatabase(env.DATABASE_URL);
const sender = createEmailSender(env, await recordDeliveryMode(db, isSmtpEnabled(env)));
const handlers = createJobHandlers(db, env);
const storage = createLocalStorage(env.STORAGE_DIR);

let isStopping = false;
for (const signal of ["SIGINT", "SIGTERM"] as const) process.on(signal, () => { isStopping = true; });

console.log(`[çalışan] başladı, e-postalar ${isSmtpEnabled(env) ? `gerçekten gönderiliyor (${env.SMTP_HOST})` : "klasöre yazılıyor"}`);
let nextCleanup = 0;
while (!isStopping) {
  try {
    while (!isStopping && (await deliverNextEmail(db, sender)));
    while (!isStopping && (await runNextJob(db, handlers)));
    if (Date.now() > nextCleanup) {
      await removeExpiredPersonalData(db);
      await removeOldSecurityRecords(db);
      await removeExpiredUploads(db, storage);
      nextCleanup = Date.now() + 10 * 60_000;
    }
  } catch (error) {
    logUnexpectedError("worker", error); // veritabanı kısa süre kapansa da süreç ayakta kalır
  }
  await new Promise((resolve) => setTimeout(resolve, 2000));
}
await close();
