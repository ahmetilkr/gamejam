import { createHash, randomUUID } from "node:crypto";
import { createWriteStream } from "node:fs";
import { open, readFile, rm } from "node:fs/promises";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { and, eq, gt, isNotNull, isNull, lt, sql, sum } from "drizzle-orm";
import sharp from "sharp";
import type { Database, Transaction } from "@/db/client";
import { files } from "@/db/schema";
import { AppError } from "@/lib/errors";
import type { Actor } from "../auth/authorization";
import { createSecretToken, hashSecretToken } from "../auth/secret-token";
import { assertPassiveArchive, inspectArchive } from "./archive";
import { assertPassivePdf, detectKind, IMAGE_KINDS, safeDisplayName } from "./inspect";
import { IMAGE_WIDTHS, variantKey } from "./image-variants";
import { CLAIM_HOURS, EVENT_STORAGE_LIMIT, FILE_POLICIES, MAX_UNCLAIMED_FILES, type FilePurpose } from "./policies";
import type { MalwareScanner } from "./scanner";
import type { FileStorage } from "./storage";

type Upload = { purpose: FilePurpose; eventId: string; name: string; body: AsyncIterable<Uint8Array> };

/** Görsel yeniden kodlanır: boyut küçülür, konum gibi EXIF bilgileri ve görsele eklenmiş yabancı veri atılır. */
export async function normalizeImage(input: Buffer) {
  try {
    return await sharp(input, { limitInputPixels: 40_000_000, failOn: "error" }).rotate()
      .resize({ width: 2000, height: 2000, fit: "inside", withoutEnlargement: true }).webp({ quality: 82 }).toBuffer();
  } catch {
    throw new AppError("FILE_REJECTED", "Görsel açılamadı. Dosya bozuk veya çok büyük.");
  }
}

/**
 * Dosyayı akış halinde geçici yere yazar, denetler ve kalıcı yere taşır. Dönen belirteç, dosyayı bir kayda
 * bağlamak için gerekir; dosya kimliği tek başına yetmez, böylece başkasının dosyası kayda eklenemez.
 */
export async function receiveUpload(db: Database, storage: FileStorage, actor: Actor | null, upload: Upload, scan: MalwareScanner = async () => {}) {
  const policy = FILE_POLICIES[upload.purpose];
  if (!policy?.canUpload(actor, upload.eventId)) throw new AppError("FORBIDDEN", "Bu dosyayı yükleme yetkin yok.");
  await policy.assertOpen?.(db, upload.eventId);
  await assertStorageAvailable(db, upload.eventId, actor);

  const key = randomUUID();
  const temporary = await storage.temporaryPath(key);
  let permanentKey: string | undefined;
  try {
    const hash = createHash("sha256");
    let size = 0;
    const meter = new Transform({
      transform(chunk: Buffer, _encoding, done) {
        size += chunk.length;
        if (size > policy.maxBytes) {
          done(new AppError("FILE_REJECTED", `Dosya en fazla ${policy.maxBytes / 1024 / 1024} MB olabilir.`));
          return;
        }
        hash.update(chunk);
        done(null, chunk);
      },
    });
    await pipeline(Readable.from(upload.body), meter, createWriteStream(temporary, { flags: "wx" }));
    if (size === 0) throw new AppError("FILE_REJECTED", "Dosya boş.");

    const name = safeDisplayName(upload.name);
    const { kind, mime } = detectKind(name, await readHead(temporary), policy.kinds);
    if (kind === "pdf") assertPassivePdf(await readFile(temporary));
    if (kind === "zip" || kind === "office") await (policy.allowsPrograms ? inspectArchive(temporary) : assertPassiveArchive(temporary));
    await scan(temporary);

    const storageKey = `${upload.purpose}/${key.slice(0, 2)}/${key}`;
    let stored = { sizeBytes: size, sha256: hash.digest("hex"), mimeType: mime };
    if (IMAGE_KINDS.includes(kind)) {
      const image = await normalizeImage(await readFile(temporary));
      stored = { sizeBytes: image.length, sha256: createHash("sha256").update(image).digest("hex"), mimeType: "image/webp" };
      await storage.putBuffer(storageKey, image);
    } else {
      await storage.putFile(storageKey, temporary);
    }
    permanentKey = storageKey;

    const token = createSecretToken();
    const [file] = await db.insert(files).values({
      ...stored, storageKey, originalName: name, purpose: upload.purpose, eventId: upload.eventId,
      uploadedBy: actor?.userId, visibility: policy.visibility, scanStatus: "clean",
      claimHash: hashSecretToken(token), claimExpiresAt: sql`now() + make_interval(hours => ${CLAIM_HOURS})`,
    }).returning({ id: files.id });
    return { token, fileId: file.id, name, sizeBytes: stored.sizeBytes };
  } catch (error) {
    if (permanentKey) await storage.remove(permanentKey);
    throw error;
  } finally {
    await rm(temporary, { force: true });
  }
}

async function readHead(path: string) {
  const handle = await open(path);
  try {
    const { buffer, bytesRead } = await handle.read(Buffer.alloc(4096), 0, 4096, 0);
    return buffer.subarray(0, bytesRead);
  } finally {
    await handle.close();
  }
}

async function assertStorageAvailable(db: Database, eventId: string, actor: Actor | null) {
  const [usage] = await db.select({ bytes: sum(files.sizeBytes) }).from(files).where(eq(files.eventId, eventId));
  if (Number(usage.bytes ?? 0) >= EVENT_STORAGE_LIMIT) throw new AppError("STORAGE_FULL", "Bu etkinliğin dosya alanı doldu.");
  if (actor) {
    const waiting = await db.$count(files, and(eq(files.uploadedBy, actor.userId), isNotNull(files.claimHash)));
    if (waiting >= MAX_UNCLAIMED_FILES) throw new AppError("STORAGE_FULL", "Kaydedilmemiş çok fazla dosyan var. Biraz sonra tekrar dene.");
  }
}

/** Yüklenen dosyayı bir kayda bağlar. Belirteç bir kez, aynı kişi ve aynı etkinlik için geçerlidir. */
export async function claimUpload(
  tx: Transaction, actor: Actor | null, input: { token: string; purpose: FilePurpose; eventId: string },
) {
  const [file] = await tx.update(files).set({ claimHash: null, claimExpiresAt: null }).where(and(
    eq(files.claimHash, hashSecretToken(input.token)), gt(files.claimExpiresAt, sql`now()`),
    eq(files.purpose, input.purpose), eq(files.eventId, input.eventId),
    actor ? eq(files.uploadedBy, actor.userId) : isNull(files.uploadedBy),
  )).returning();
  if (!file) throw new AppError("FILE_REJECTED", "Yüklenen dosyanın süresi doldu. Dosyayı yeniden seç.");
  return file;
}

/** Kaydı silinen dosyayı süresi dolmuş gibi işaretler; içeriğini çalışan süreç siler. */
export async function releaseFile(tx: Transaction, fileId: string) {
  await tx.update(files).set({ claimHash: hashSecretToken(createSecretToken()), claimExpiresAt: sql`now()` }).where(eq(files.id, fileId));
}

/** Kaydedilmeden bırakılan yüklemeleri siler; çalışan süreç düzenli çağırır. */
export async function removeExpiredUploads(db: Database, storage: FileStorage) {
  const expired = await db.delete(files).where(lt(files.claimExpiresAt, sql`now()`)).returning({ key: files.storageKey });
  // Görselin küçültülmüş kopyaları da silinir.
  await Promise.all(expired.flatMap(({ key }) => [key, ...IMAGE_WIDTHS.map((w) => variantKey(key, w))].map((k) => storage.remove(k))));
  return expired.length;
}
