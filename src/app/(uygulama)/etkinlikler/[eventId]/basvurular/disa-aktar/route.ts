import { getDb } from "@/db/client";
import { csvResponse, toCsv } from "@/lib/csv";
import { AppError } from "@/lib/errors";
import { APPLICATION_STATUS_LABELS, CATEGORY_LABELS, formatDateTime } from "@/lib/labels";
import { exportApplications } from "@/modules/applications/evaluation";
import { getActor } from "@/server/request";
import { readApplicationFilter } from "../application-filter";

export async function GET(request: Request, { params }: RouteContext<"/etkinlikler/[eventId]/basvurular/disa-aktar">) {
  const { filter } = readApplicationFilter(Object.fromEntries(new URL(request.url).searchParams));
  const actor = await getActor();
  if (!actor) return new Response("Bulunamadı", { status: 404 });
  try {
    const rows = await exportApplications(getDb(), actor, (await params).eventId, filter);
    return csvResponse("basvurular", toCsv(
      ["Ad soyad", "Öğrenci no", "E-posta", "Bölüm", "Sınıf", "Ortalama", "Kategori", "Durum", "Değerlendirme", "Toplam puan", "Önceki ret", "Başvuru tarihi"],
      rows.map((r) => [r.fullName, r.studentNo, r.email, r.department, r.gradeYear, r.gpa?.replace(".", ","), CATEGORY_LABELS[r.category], APPLICATION_STATUS_LABELS[r.status],
        r.reviewCount, r.totalScore?.replace(".", ","), r.previouslyRejected ? "Evet" : "Hayır", formatDateTime(r.createdAt)]),
    ));
  } catch (error) {
    if (error instanceof AppError) return new Response("Bulunamadı", { status: 404 });
    throw error;
  }
}
