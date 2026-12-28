import { applicationStatus } from "@/db/schema";
import { readParams } from "@/lib/search-params";
import type { ApplicationFilter } from "@/modules/applications/evaluation";

/** Liste ve dışa aktarma aynı süzgeci kullanır. */
export function readApplicationFilter(raw: Record<string, string | string[] | undefined>) {
  const p = readParams(raw);
  const filter: ApplicationFilter = {
    search: p.text("ara"), status: p.oneOf("durum", applicationStatus.enumValues), category: p.oneOf("kategori", ["programmer", "designer"]),
    gradeYear: p.number("sinif"), verified: p.oneOf("onay", ["yes", "no"]), previouslyRejected: p.text("onceki") === "1",
    sort: p.oneOf("sira", ["score", "date", "gpa", "name"]) ?? "score", page: p.page(),
  };
  const query = Object.fromEntries(["ara", "durum", "kategori", "sinif", "onay", "onceki", "sira"].map((k) => [k, p.text(k) || undefined]));
  return { filter, query };
}
