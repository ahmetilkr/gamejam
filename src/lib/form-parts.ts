import { z } from "zod";
import { parseIstanbul } from "./istanbul-time";

export const requiredText = (min: number, max: number) => z.string().trim().min(min, min > 1 ? `En az ${min} karakter yaz.` : "Bu alan zorunlu.").max(max, `En fazla ${max} karakter yaz.`);
export const optionalText = (max: number) => z.string().trim().max(max, `En fazla ${max} karakter yaz.`).transform((v) => v || null);
export const dateTimeField = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, "Tarih ve saat seç.").transform(parseIstanbul);
export const dateField = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Tarih seç.").transform(parseIstanbul);
export const optionalUrl = z.literal("").transform(() => null).or(z.url({ protocol: /^https?$/, error: "https:// ile başlayan bir adres yaz." }).max(500));
export const wholeNumber = (min: number, max: number) => z.coerce.number("Sayı yaz.").int("Tam sayı yaz.").min(min, `En az ${min} olmalı.`).max(max, `En fazla ${max} olabilir.`);
/** "1.250,50" değil "1250,50"; kuruş iki haneye kadar. */
export const moneyField = z.string().trim().regex(/^\d{1,9}([.,]\d{1,2})?$/, "Tutarı 1250,50 biçiminde yaz.").transform((v) => v.replace(",", "."));
export const optionalId = z.literal("").transform(() => null).or(z.uuid("Geçersiz kayıt."));
