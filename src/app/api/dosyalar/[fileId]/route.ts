import { Readable } from "node:stream";
import { z } from "zod";
import { getDb } from "@/db/client";
import { contentDisposition } from "@/lib/content-disposition";
import { findReadableFile } from "@/modules/files/access";
import { IMAGE_WIDTHS, readImageVariant } from "@/modules/files/image-variants";
import { getStorage } from "@/modules/files/storage";
import { getActor } from "@/server/request";

const notFound = () => Response.json({ message: "Dosya bulunamadı." }, { status: 404 });

/** Bütün dosyalar buradan okunur; yetki her istekte denetlenir. */
export async function GET(request: Request, { params }: RouteContext<"/api/dosyalar/[fileId]">) {
  const { fileId } = await params;
  if (!z.uuid().safeParse(fileId).success) return notFound();
  const file = await findReadableFile(getDb(), await getActor(), fileId);
  const storage = getStorage();
  // Kaydı olup depoda bulunmayan dosya bağlantıyı koparmadan "bulunamadı" yanıtı alır.
  if (!file || !(await storage.exists(file.storageKey))) return notFound();

  const isImage = file.mimeType.startsWith("image/");
  const isVideo = file.mimeType.startsWith("video/");
  const headers = new Headers({
    "Content-Type": file.mimeType,
    "X-Content-Type-Options": "nosniff",
    // Dosya doğrudan açılsa bile betik çalıştıramaz ve sitenin çerezlerine ulaşamaz.
    "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox",
    "Cache-Control": file.visibility === "public" ? "public, max-age=31536000, immutable" : "private, no-store",
    "Content-Disposition": contentDisposition(isImage || isVideo ? "inline" : "attachment", file.originalName),
    "Accept-Ranges": "bytes",
  });
  const width = IMAGE_WIDTHS.find((w) => String(w) === new URL(request.url).searchParams.get("g"));
  if (isImage && width) return new Response(new Uint8Array(await readImageVariant(storage, file, width)), { headers });

  // Video ileri sarma için parça isteği.
  const range = /^bytes=(\d+)-(\d*)$/.exec(request.headers.get("range") ?? "");
  if (range) {
    const start = Number(range[1]);
    const end = Math.min(range[2] ? Number(range[2]) : file.sizeBytes - 1, file.sizeBytes - 1);
    if (start > end) return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${file.sizeBytes}` } });
    headers.set("Content-Range", `bytes ${start}-${end}/${file.sizeBytes}`);
    headers.set("Content-Length", String(end - start + 1));
    return new Response(toWeb(storage.stream(file.storageKey, { start, end })), { status: 206, headers });
  }
  headers.set("Content-Length", String(file.sizeBytes));
  return new Response(toWeb(storage.stream(file.storageKey)), { headers });
}

const toWeb = (stream: NodeJS.ReadableStream) => Readable.toWeb(stream as Readable) as ReadableStream<Uint8Array>;
