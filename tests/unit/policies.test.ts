import { describe, expect, it } from "vitest";
import { parseEnv } from "@/env";
import { takesSeatAt } from "@/modules/admissions/seats";
import { isStudentVerified } from "@/modules/applications/student-verification";
import { calculateEarningAmount } from "@/modules/payroll/earning-amount";
import { resolveVoterIdentity } from "@/modules/voting/voter-identity";
import { assertTestDatabaseName } from "../setup/test-database";

describe("ortam değişkenleri", () => {
  it("geçersiz değeri adıyla bildirir, içeriğini yazmaz", () => {
    const run = () => parseEnv({ DATABASE_URL: "mysql://u:cok-gizli@localhost/x", APP_URL: "http://localhost:3000" });
    expect(run).toThrow(/DATABASE_URL/);
    expect(run).not.toThrow(/cok-gizli/);
  });
  it("eksik değerde durur", () => expect(() => parseEnv({})).toThrow(/DATABASE_URL/));
});

it("testler _test ile bitmeyen veritabanında durur", () => {
  expect(() => assertTestDatabaseName("gamejam_dev")).toThrow();
  expect(() => assertTestDatabaseName("gamejam_test")).not.toThrow();
});

it("kontenjanın dolduğu an ayardan gelir", () => {
  expect(takesSeatAt("invitation", { quotaHeldOn: "invitation" })).toBe(true);
  expect(takesSeatAt("invitation", { quotaHeldOn: "acceptance" })).toBe(false);
});

it("girişsiz oy yalnızca ayar izin verirse kabul edilir", () => {
  expect(() => resolveVoterIdentity({ anonymousId: "a" }, { publicVoteRequiresLogin: true })).toThrow(/giriş/);
  expect(resolveVoterIdentity({ anonymousId: "a" }, { publicVoteRequiresLogin: false }).voterUserId).toBeNull();
});

it("öğrenci durumu ayardaki yönteme göre doğrulanır", () => {
  const applicant = { email: "a@Uni.example.test", emailVerifiedAt: new Date(), studentVerifiedAt: null };
  expect(isStudentVerified(applicant, { studentVerification: "organizer", studentEmailDomains: [] })).toBe(false);
  const byEmail = { studentVerification: "university_email", studentEmailDomains: ["uni.example.test"] } as const;
  expect(isStudentVerified(applicant, { ...byEmail, studentEmailDomains: ["uni.example.test"] })).toBe(true);
  expect(isStudentVerified({ ...applicant, email: "a@sahteuni.example.test" }, { ...byEmail, studentEmailDomains: ["uni.example.test"] })).toBe(false);
});

describe("hakediş tutarı", () => {
  it.each([
    ["hour", "300.00", 90, "450.00"],
    ["hour", "100.00", 50, "83.33"],
    ["hour", "0.10", 3, "0.01"],
    ["hour", "250.50", 0, "0.00"],
    ["session", "500", 45, "500.00"],
    ["session", "500.00", 0, "0.00"],
  ] as const)("%s, %s, %d dk = %s", (unit, unitRate, approvedMinutes, expected) => {
    expect(calculateEarningAmount({ unit, unitRate, approvedMinutes })).toBe(expected);
  });
});
