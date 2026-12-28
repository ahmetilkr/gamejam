import { z } from "zod";
import { jsonRows } from "./json-field";

const number = z.coerce.number("Puan ve ağırlıkları sayı olarak yaz.").min(-1000).max(1000);
/** Seçim ve jüri kriterlerinin ortak satır biçimi. */
export const criteriaRows = jsonRows(z.object({
  id: z.uuid().nullable(), name: z.string().trim().min(2, "Her kritere ad yaz.").max(100), minScore: number, maxScore: number, weight: number,
}), 20);
