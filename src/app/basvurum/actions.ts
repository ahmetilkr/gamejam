"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { z } from "zod";
import { getDb } from "@/db/client";
import { getEnv } from "@/env";
import { AppError } from "@/lib/errors";
import { emailField, fullNameField, idField } from "@/lib/form-schemas";
import { logUnexpectedError } from "@/lib/log-error";
import { openApplicationLink, registerLinkRequest, sendApplicationLink, submitApplication, updateApplication, withdrawApplication } from "@/modules/applications/submission";
import { publicAction } from "@/server/action";
import { APPLICATION_COOKIE, readApplicationToken } from "@/server/application-access";
import { getClientInfo } from "@/server/request";

const details = {
  fullName: fullNameField,
  phone: z.string().trim().regex(/^\+?[\d\s()-]{10,20}$/, "Telefonu 05xx xxx xx xx biçiminde yaz."),
  departmentId: z.uuid("Listeden bölüm seç."), gradeYear: z.coerce.number("Sınıfını seç.").int().min(0).max(6),
  gpa: z.string().trim().regex(/^([0-3]([.,]\d{1,2})?|4([.,]0{1,2})?)$/, "0 ile 4 arasında bir sayı yaz. Örnek: 2,85").transform((v) => v.replace(",", ".")),
  category: z.enum(["programmer", "designer"], "Kategori seç."),
};
const pickDetails = <T extends z.output<z.ZodObject<typeof details>>>({ fullName, phone, departmentId, gradeYear, gpa, category }: T) => ({ fullName, phone, departmentId, gradeYear, gpa, category });

export const submitApplicationAction = publicAction(
  z.looseObject({
    eventId: idField, ...details, email: emailField, studentNo: z.string().trim().regex(/^[0-9A-Za-z-]{5,20}$/, "Öğrenci numaranı yaz."),
    transcriptToken: z.string().min(1, "Transkriptini yükle.").max(100), privacy: z.literal("on", "Devam etmek için aydınlatma metnini onayla."),
  }),
  async (input) => {
    await submitApplication(getDb(), {
      eventId: input.eventId, email: input.email, studentNo: input.studentNo, transcriptToken: input.transcriptToken, details: pickDetails(input), answers: input,
    }, await getClientInfo(), getEnv().APP_URL);
    redirect("/basvurum?durum=gonderildi");
  },
);

export const openLinkAction = publicAction(z.object({ token: z.string().min(1).max(200) }), async ({ token }) => {
  await openApplicationLink(getDb(), token);
  (await cookies()).set(APPLICATION_COOKIE, token, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 2 * 3600 });
  redirect("/basvurum");
});

export const requestLinkAction = publicAction(z.object({ eventId: idField, email: emailField }), async (input) => {
  await registerLinkRequest(getDb(), input.email, (await getClientInfo()).ip);
  // Yanıt gittikten sonra çalışır; başvurunun varlığı yanıt süresinden anlaşılmaz.
  after(() => sendApplicationLink(getDb(), input, getEnv().APP_URL).catch((error) => logUnexpectedError("application link", error)));
  return "Bu e-postayla başvuru varsa bağlantısı gönderildi. Gelen kutunu kontrol et.";
});

const requireToken = async () => {
  const token = await readApplicationToken();
  if (!token) throw new AppError("INVALID_TOKEN", "Oturum süresi doldu. E-postandaki bağlantıyı yeniden aç.");
  return token;
};

export const updateApplicationAction = publicAction(z.looseObject({ ...details, transcriptToken: z.string().max(100).optional() }), async (input) => {
  await updateApplication(getDb(), await requireToken(), { transcriptToken: input.transcriptToken || undefined, details: pickDetails(input), answers: input });
  revalidatePath("/basvurum");
  return "Başvurun güncellendi.";
});

export const withdrawApplicationAction = publicAction(z.object({}), async () => {
  await withdrawApplication(getDb(), await requireToken());
  revalidatePath("/basvurum");
  return "Başvurun geri çekildi.";
});

export const closeApplicationAction = publicAction(z.object({}), async () => {
  (await cookies()).delete(APPLICATION_COOKIE);
  redirect("/basvurum");
});
