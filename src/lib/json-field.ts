import { z } from "zod";

/** RowsEditor'ün gizli alanda gönderdiği JSON listesini doğrular. */
export const jsonRows = <T extends z.ZodType>(row: T, max = 50) =>
  z.string().max(100_000).transform((value, ctx) => {
    try { return JSON.parse(value) as unknown; } catch { ctx.addIssue({ code: "custom", message: "Liste okunamadı. Sayfayı yenile." }); return z.NEVER; }
  }).pipe(z.array(row).max(max, `En fazla ${max} satır olabilir.`));
