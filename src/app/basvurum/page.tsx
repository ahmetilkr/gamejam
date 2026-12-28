import type { Metadata } from "next";
import Link from "next/link";
import { ApplicationFields } from "@/components/application-fields";
import { ActionForm, ConfirmButton, Field, SelectField, SubmitButton } from "@/components/form";
import { PageHeader } from "@/components/page-header";
import { getDb } from "@/db/client";
import { formatDateTime } from "@/lib/labels";
import { readParams } from "@/lib/search-params";
import { listFaculties } from "@/modules/applications/departments";
import { getOwnApplication, type OwnApplication } from "@/modules/applications/submission";
import { listPublicEvents } from "@/modules/events/public-page";
import { readApplicationToken } from "@/server/application-access";
import { closeApplicationAction, requestLinkAction, updateApplicationAction, withdrawApplicationAction } from "./actions";

export const metadata: Metadata = { title: "Başvurum", robots: { index: false } };

function resultText({ application, invitation, waitlistRank, isOpen, closesAt }: OwnApplication): [title: string, text: string] {
  switch (application.status) {
    case "selected":
      if (invitation?.status === "pending") return ["Kabul edildin", `Katılımını ${formatDateTime(invitation.expiresAt)} tarihine kadar panelinden onayla. Hesap bağlantın e-postanda.`];
      if (invitation?.status === "accepted") return ["Katılımın onaylandı", "Kamp bilgilerini panelinde bulabilirsin."];
      return ["Asil listedesin", "Davetin hazırlanıyor."];
    case "waitlisted": return ["Yedek listedesin", waitlistRank ? `Sıran: ${waitlistRank}. Yer açılırsa e-posta gelir.` : "Yer açılırsa e-posta gelir."];
    case "rejected": return ["Bu yıl yer ayıramadık", "Gelecek yıl yeniden başvurabilirsin."];
    case "withdrawn": return ["Başvurun geri çekildi", isOpen ? "Aşağıdaki formu kaydedersen başvurun yeniden açılır." : "Bu başvuru artık değerlendirilmiyor."];
    default: return ["Başvurun alındı", isOpen && closesAt ? `${formatDateTime(closesAt)} tarihine kadar güncelleyebilirsin.` : "Değerlendirme sürüyor. Sonuç açıklanınca e-posta gelir."];
  }
}

export default async function MyApplicationPage({ searchParams }: PageProps<"/basvurum">) {
  const params = readParams(await searchParams);
  if (params.text("durum") === "gonderildi") {
    return <PageHeader title="Bir adım kaldı">Üniversite e-postana gönderdiğimiz bağlantıyı aç. Başvurun, e-postanı doğrulayınca tamamlanır.</PageHeader>;
  }
  const token = await readApplicationToken();
  const own = token ? await getOwnApplication(getDb(), token) : null;
  if (!own) {
    const events = await listPublicEvents(getDb());
    return (
      <>
        <PageHeader title="Başvurumu takip et">E-postanı yaz, başvurunu açan bağlantıyı gönderelim.</PageHeader>
        <ActionForm action={requestLinkAction} keepMessage>
          <SelectField label="Etkinlik" name="eventId" required options={events.map((e) => ({ value: e.id, label: `${e.name} (${e.year})` }))} defaultValue={events.length === 1 ? events[0].id : ""} />
          <Field label="Üniversite e-postası" name="email" type="email" autoComplete="email" required />
          <SubmitButton pendingText="Gönderiliyor…">Bağlantı gönder</SubmitButton>
        </ActionForm>
      </>
    );
  }
  const [title, text] = resultText(own);
  const canEdit = own.isOpen && ["submitted", "under_review", "withdrawn"].includes(own.application.status);
  const faculties = canEdit ? await listFaculties(getDb()) : [];
  return (
    <>
      <p><Link href={`/etkinlik/${own.event.slug}`} className="link">{own.event.name}</Link></p>
      <PageHeader title={title}>{text}</PageHeader>
      <dl className="panel mb-8 grid gap-2">
        <div><dt className="inline font-medium">Ad: </dt><dd className="inline">{own.application.fullName}</dd></div>
        <div><dt className="inline font-medium">Öğrenci numarası: </dt><dd className="inline">{own.application.studentNo}</dd></div>
        <div><dt className="inline font-medium">Bölüm: </dt><dd className="inline">{own.facultyName}, {own.departmentName}</dd></div>
      </dl>
      {canEdit && (
        <ActionForm action={updateApplicationAction} className="grid gap-10">
          <ApplicationFields key={own.transcriptName} eventId={own.event.id} faculties={faculties} fields={own.fields} application={own.application as never} answers={own.answers} transcriptName={own.transcriptName} />
          <SubmitButton pendingText="Kaydediliyor…">Başvuruyu güncelle</SubmitButton>
        </ActionForm>
      )}
      <div className="mt-10 flex flex-wrap gap-3 border-t border-rule pt-6">
        {["submitted", "under_review", "waitlisted"].includes(own.application.status) && (
          <ActionForm action={withdrawApplicationAction} className="flex flex-wrap gap-2"><ConfirmButton question="Başvurun geri çekilsin mi?">Başvuruyu geri çek</ConfirmButton></ActionForm>
        )}
        <ActionForm action={closeApplicationAction} className="flex gap-2"><SubmitButton variant="quiet">Bu cihazda kapat</SubmitButton></ActionForm>
      </div>
    </>
  );
}
