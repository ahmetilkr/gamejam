import path from "node:path";
import PDFDocument from "pdfkit";

// PDF'in kendi yazı tipleri ğ, ş, İ harflerini içermez; açık lisanslı DejaVu gömülür.
const font = (name: string) => path.join(/* turbopackIgnore: true */ process.cwd(), "node_modules/dejavu-fonts-ttf/ttf", `${name}.ttf`);
const FONTS = { regular: "DejaVuSans", bold: "DejaVuSans-Bold", serif: "DejaVuSerif", serifBold: "DejaVuSerif-Bold" };

export type Pdf = PDFKit.PDFDocument;
/** `draw` belgeyi çizer; sonuç bellekte döner. */
export async function createPdf(options: { title: string; landscape?: boolean; margin?: number }, draw: (doc: Pdf) => void | Promise<void>): Promise<Buffer> {
  const doc = new PDFDocument({ size: "A4", layout: options.landscape ? "landscape" : "portrait", margin: options.margin ?? 48, font: font(FONTS.regular), info: { Title: options.title }, lang: "tr", bufferPages: true });
  for (const [name, file] of Object.entries(FONTS)) doc.registerFont(name, font(file));
  const chunks: Buffer[] = [];
  const done = new Promise<Buffer>((resolve, reject) => { doc.on("data", (c: Buffer) => chunks.push(c)); doc.on("end", () => resolve(Buffer.concat(chunks))); doc.on("error", reject); });
  doc.font("regular");
  await draw(doc);
  doc.end();
  return done;
}
export const pdfResponse = (name: string, body: Buffer) => new Response(new Uint8Array(body), {
  headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${name}.pdf"`, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" },
});
