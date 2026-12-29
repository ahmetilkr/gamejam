import { z } from "zod";

export const emailField = z.string().trim().max(254, "E-posta çok uzun.").pipe(z.email("Geçerli bir e-posta yaz."));
export const fullNameField = z.string().trim().min(2, "En az 2 karakter yaz.").max(120, "En fazla 120 karakter yaz.");
/** Üst sınır, aşırı uzun metinle sunucunun yorulmasını önler. Asıl kural modules/auth/password içindedir. */
export const passwordField = z.string().min(1, "Şifre yaz.").max(1000, "Şifre çok uzun.");
export const idField = z.uuid("Geçersiz kayıt.");
/** Doğrulama uygulamasının kodu veya kurtarma kodu; biçimi `two-factor.ts` ayırır. */
export const codeField = z.string().trim().min(6, "Kodu yaz.").max(40, "Kod çok uzun.");
