"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { z } from "zod";
import { getDb } from "@/db/client";
import { getEnv } from "@/env";
import { requiredText } from "@/lib/form-parts";
import { codeField, emailField, passwordField } from "@/lib/form-schemas";
import { logUnexpectedError } from "@/lib/log-error";
import { registerResetRequest, sendPasswordReset, setPasswordWithLink } from "@/modules/auth/account-links";
import { completeLogin, logIn, type LoginResult } from "@/modules/auth/login";
import { endSession } from "@/modules/auth/sessions";
import { registerSignUp, signUp } from "@/modules/users/registration";
import { publicAction } from "@/server/action";
import { clearSessionCookie, getClientInfo, readChallengeToken, readSessionToken, setChallengeCookie, setSessionCookie } from "@/server/request";

/** Tarayıcıdaki eski oturum ancak yeni giriş tamamlanınca kapanır. */
async function enter({ token, mustChangePassword }: Extract<LoginResult, { step: "done" }>) {
  const previous = await readSessionToken();
  if (previous) await endSession(getDb(), previous);
  await setSessionCookie(token);
  revalidatePath("/", "layout");
  redirect(mustChangePassword ? "/sifre-degistir" : "/panel");
}

export const loginAction = publicAction(
  z.object({ email: emailField, password: passwordField }),
  async (input) => {
    const result = await logIn(getDb(), input, await getClientInfo());
    if (result.step === "done") return enter(result);
    await setChallengeCookie(result.challenge);
    redirect("/giris/kod");
  },
);

export const verifyCodeAction = publicAction(z.object({ code: codeField }), async ({ code }) => {
  const challenge = await readChallengeToken();
  if (!challenge) redirect("/giris?durum=sure-doldu");
  const result = await completeLogin(getDb(), { challenge, code }, await getClientInfo(), getEnv().TWO_FACTOR_KEY);
  await setChallengeCookie(null);
  await enter(result);
});

export const logoutAction = publicAction(z.object({}), async () => {
  const token = await readSessionToken();
  if (token) await endSession(getDb(), token);
  await clearSessionCookie();
  revalidatePath("/", "layout");
  redirect("/giris");
});

export const forgotPasswordAction = publicAction(z.object({ email: emailField }), async ({ email }) => {
  await registerResetRequest(getDb(), email, (await getClientInfo()).ip);
  // Yanıt gittikten sonra çalışır; hesabın varlığı yanıt süresinden anlaşılmaz.
  after(() => sendPasswordReset(getDb(), email, getEnv().APP_URL)
    .catch((error) => logUnexpectedError("password reset", error)));
  return "Bu e-postayla etkin bir hesap varsa şifre bağlantısı gönderildi. Gelen kutunu kontrol et.";
});

export const setPasswordAction = publicAction(
  z.object({ token: z.string().min(1).max(200), password: passwordField, passwordRepeat: z.string() })
    .refine((v) => v.password === v.passwordRepeat, { path: ["passwordRepeat"], message: "Şifreler aynı değil." }),
  async ({ token, password }) => {
    await setPasswordWithLink(getDb(), { token, password });
    await clearSessionCookie();
    revalidatePath("/", "layout");
    redirect("/giris?durum=sifre-belirlendi");
  },
);

export const signUpAction = publicAction(
  z.object({ fullName: requiredText(3, 100), email: emailField, notice: z.literal("on", "Devam etmek için onayla.") }),
  async ({ fullName, email }) => {
    await registerSignUp(getDb(), email, (await getClientInfo()).ip);
    after(() => signUp(getDb(), { fullName, email }, getEnv().APP_URL).catch((error) => logUnexpectedError("sign up", error)));
    return "Bağlantıyı e-postana gönderdik. Gelen kutunu kontrol et. Zaten hesabın varsa giriş yapabilirsin.";
  },
);
