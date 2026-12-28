import type { earnings } from "@/db/schema";
import { AppError } from "@/lib/errors";

type Terms = Pick<typeof earnings.$inferSelect, "unit" | "unitRate" | "approvedMinutes">;

/**
 * Varsayım (d): ücretin nasıl hesaplandığına karar veren tek yer.
 * Kayan nokta hatası olmasın diye kuruş üzerinden tam sayıyla hesaplanır, yarım kuruş yukarı yuvarlanır.
 */
export function calculateEarningAmount({ unit, unitRate, approvedMinutes }: Terms): string {
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(unitRate);
  if (!match || !Number.isInteger(approvedMinutes) || approvedMinutes < 0) {
    throw new AppError("INVALID_INPUT", "Ücret veya dakika geçersiz.");
  }
  const rateInCents = BigInt(match[1] + (match[2] ?? "").padEnd(2, "0"));
  const minutes = BigInt(approvedMinutes);
  let cents: bigint;
  switch (unit) {
    case "hour":
      cents = (rateInCents * minutes + BigInt(30)) / BigInt(60);
      break;
    case "session":
      cents = approvedMinutes > 0 ? rateInCents : BigInt(0);
      break;
  }
  const digits = cents.toString().padStart(3, "0");
  return `${digits.slice(0, -2)}.${digits.slice(-2)}`;
}
