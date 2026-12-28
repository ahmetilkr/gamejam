import "server-only";
import { cookies } from "next/headers";

/** Hesabı olmayan başvuru sahibinin kısa süreli erişimi; değeri e-postadaki gizli bağlantının belirtecidir. */
export const APPLICATION_COOKIE = process.env.NODE_ENV === "production" ? "__Host-application" : "application";
export const readApplicationToken = async () => (await cookies()).get(APPLICATION_COOKIE)?.value;
