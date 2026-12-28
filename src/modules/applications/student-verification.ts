import type { applications, eventSettings } from "@/db/schema";

type Policy = Pick<typeof eventSettings.$inferSelect, "studentVerification" | "studentEmailDomains">;
type Applicant = Pick<typeof applications.$inferSelect, "email" | "emailVerifiedAt" | "studentVerifiedAt">;

/** Varsayım (c): öğrenci durumunun neyle kanıtlandığına karar veren tek yer. */
export function isStudentVerified(applicant: Applicant, policy: Policy): boolean {
  if (policy.studentVerification === "organizer") return applicant.studentVerifiedAt !== null;
  const domain = applicant.email.slice(applicant.email.lastIndexOf("@") + 1).toLowerCase();
  return applicant.emailVerifiedAt !== null
    && policy.studentEmailDomains.some((allowed) => allowed.toLowerCase() === domain);
}
