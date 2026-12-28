import { AppError } from "@/lib/errors";

/** İçeriğin ilk baytlarından tanınan türler. İstemcinin bildirdiği tür kullanılmaz. */
const SIGNATURES = {
  pdf: { mime: "application/pdf", extensions: ["pdf"], test: (b: Buffer) => b.subarray(0, 5).toString("latin1") === "%PDF-" },
  png: { mime: "image/png", extensions: ["png"], test: (b: Buffer) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
  jpeg: { mime: "image/jpeg", extensions: ["jpg", "jpeg"], test: (b: Buffer) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  webp: { mime: "image/webp", extensions: ["webp"], test: (b: Buffer) => b.subarray(0, 4).toString("latin1") === "RIFF" && b.subarray(8, 12).toString("latin1") === "WEBP" },
  mp4: { mime: "video/mp4", extensions: ["mp4", "m4v"], test: (b: Buffer) => b.subarray(4, 8).toString("latin1") === "ftyp" },
  webm: { mime: "video/webm", extensions: ["webm"], test: (b: Buffer) => b.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3])) },
  office: {
    mime: "application/vnd.openxmlformats-officedocument", extensions: ["pptx", "docx", "xlsx"],
    test: (b: Buffer) => b.subarray(0, 4).equals(Buffer.from([0x50, 0x4b, 0x03, 0x04])),
  },
  zip: { mime: "application/zip", extensions: ["zip"], test: (b: Buffer) => b.subarray(0, 4).equals(Buffer.from([0x50, 0x4b, 0x03, 0x04])) },
  text: {
    mime: "text/plain", extensions: ["txt", "md"],
    test: (b: Buffer) => !b.includes(0) && !b.toString("utf8").slice(0, -4).includes("\ufffd"),
  },
} as const;
export type FileKind = keyof typeof SIGNATURES;
export const IMAGE_KINDS: readonly FileKind[] = ["png", "jpeg", "webp"];
export const extensionsOf = (kinds: readonly FileKind[]) => kinds.flatMap((kind) => SIGNATURES[kind].extensions.map((e) => `.${e}`));

/** Uzantı ile içerik birlikte uymalıdır; "odev.pdf" adlı bir program reddedilir. */
export function detectKind(name: string, head: Buffer, allowed: readonly FileKind[]): { kind: FileKind; mime: string } {
  const extension = name.slice(name.lastIndexOf(".") + 1).toLowerCase();
  const kind = allowed.find((k) => (SIGNATURES[k].extensions as readonly string[]).includes(extension));
  if (!kind) throw new AppError("FILE_REJECTED", `Bu dosya türü kabul edilmiyor. İzin verilenler: ${extensionsOf(allowed).join(", ")}`);
  if (!SIGNATURES[kind].test(head)) throw new AppError("FILE_REJECTED", "Dosyanın içeriği uzantısıyla uyuşmuyor.");
  return { kind, mime: SIGNATURES[kind].mime };
}

/** PDF adlarında `#4A` gibi kaçışlar kullanılabildiği için önce çözülür. */
const ACTIVE_PDF = /\/(JavaScript|JS|Launch|EmbeddedFile|RichMedia|XFA|OpenAction\s*<<[^>]*\/(?:JS|URI))\b/;

/**
 * Betik çalıştıran, program başlatan veya içine dosya gömülü PDF'leri reddeder. Şifreli PDF incelenemediği için
 * kabul edilmez. Sıkıştırılmış nesnelerin içi okunmaz; bu bir antivirüs taraması değildir.
 */
export function assertPassivePdf(content: Buffer) {
  const text = content.toString("latin1").replace(/#([0-9a-fA-F]{2})/g, (_, hex) => String.fromCharCode(Number.parseInt(hex, 16)));
  if (!text.slice(-2048).includes("%%EOF")) throw new AppError("FILE_REJECTED", "PDF bozuk veya eksik.");
  if (/\/Encrypt\b/.test(text)) throw new AppError("FILE_REJECTED", "Şifreli PDF kabul edilmiyor.");
  if (ACTIVE_PDF.test(text)) throw new AppError("FILE_REJECTED", "PDF betik veya gömülü dosya içeriyor, kabul edilmiyor.");
}

/** Görünen ad: yol, denetim karakteri ve yön değiştiren karakter içermez. Diskte bu ad kullanılmaz. */
export function safeDisplayName(name: string) {
  const base = name.split(/[\\/]/).at(-1) ?? "";
  const cleaned = base.replace(/[\u0000-\u001f\u007f\u200e\u200f\u202a-\u202e\u2066-\u2069<>:"|?*]/g, "").replace(/^\.+/, "").trim();
  return cleaned.slice(-120) || "dosya";
}
