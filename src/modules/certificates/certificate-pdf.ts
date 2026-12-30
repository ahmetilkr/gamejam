import { eq } from "drizzle-orm";
import QRCode from "qrcode";
import sharp from "sharp";
import type { Database } from "@/db/client";
import { files, type certificates } from "@/db/schema";
import { parseIstanbul } from "@/lib/istanbul-time";
import { formatDate } from "@/lib/labels";
import { createPdf } from "@/lib/pdf";
import { readableOnPaper } from "../events/theme-options";
import type { FileStorage } from "../files/storage";

/** Belgeyi düzenlendiği andaki metinle çizer. QR kodu doğrulama sayfasını açar. */
export async function renderCertificate(db: Database, storage: FileStorage, certificate: Pick<typeof certificates.$inferSelect, "certificateNo" | "verificationCode" | "content">, appUrl: string) {
  const c = certificate.content;
  const verifyUrl = new URL(`/belge/${certificate.verificationCode}`, appUrl).toString();
  const qr = await QRCode.toBuffer(verifyUrl, { margin: 0, width: 400 });
  const [logo] = c.logoFileId ? await db.select().from(files).where(eq(files.id, c.logoFileId)) : [];
  // Logo sonradan silinmişse belge logosuz çizilir.
  const logoImage = logo && await storage.read(logo.storageKey).then((data) => sharp(data).resize({ width: 600, height: 300, fit: "inside" }).png().toBuffer()).catch(() => null);
  return createPdf({ title: `${c.title} ${certificate.certificateNo}`, landscape: true, margin: 0 }, (doc) => {
    const { width, height } = doc.page;
    const side = 90;
    const text = { width: width - side * 2, align: "center" } as const;
    doc.rect(0, 0, 14, height).fill(c.accent);
    doc.rect(width - 14, 0, 14, height).fill(c.accent);
    if (logoImage) doc.image(logoImage, width / 2 - 80, 44, { fit: [160, 64], align: "center", valign: "center" });
    doc.fillColor("#1a1a1a").font("serifBold").fontSize(34).text(c.title, side, 130, text);
    doc.font("regular").fontSize(13).fillColor("#444444").text("Sayın", side, 200, text);
    // Uzun ad tek satıra sığana kadar küçülür.
    let size = 30;
    doc.font("serifBold").fontSize(size);
    while (size > 12 && doc.widthOfString(c.fullName) > text.width) doc.fontSize(--size);
    doc.fillColor(readableOnPaper(c.accent)).text(c.fullName, side, 224, text);
    doc.font("regular").fontSize(14).fillColor("#1a1a1a").text(c.body, side + 40, 286, { ...text, width: text.width - 80, height: 90, ellipsis: true, lineGap: 5 });
    doc.font("bold").fontSize(12).text(c.signerName, side, height - 150, { width: 260 }).font("regular").fontSize(11).fillColor("#444444").text(c.signerTitle, { width: 260 });
    doc.fontSize(10).text(formatDate(parseIstanbul(c.issuedOn)), side, height - 90).text(`Belge no: ${certificate.certificateNo}`);
    doc.image(qr, width - side - 84, height - 150, { width: 84 });
    doc.fontSize(8).text("Doğrulamak için okut", width - side - 134, height - 58, { width: 184, align: "center", lineBreak: false });
  });
}
