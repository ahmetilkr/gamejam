import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ApplicationFields } from "@/components/application-fields";
import { EventTheme } from "@/components/event-theme";
import { ActionForm, SubmitButton } from "@/components/form";
import { PublicHeader } from "@/components/public-header";
import { getDb } from "@/db/client";
import { formatDateTime } from "@/lib/labels";
import { listFaculties } from "@/modules/applications/departments";
import { listFormFields } from "@/modules/applications/form-fields";
import { isPhaseOpen } from "@/modules/events/public-page";
import { submitApplicationAction } from "../../../basvurum/actions";
import { loadPage } from "../load-page";

export const metadata: Metadata = { title: "Başvuru" };

export default async function ApplyPage({ params }: PageProps<"/etkinlik/[slug]/basvur">) {
  const page = await loadPage((await params).slug);
  if (!page) notFound();
  const { event, phases, theme } = page;
  const phase = phases.find((p) => p.type === "application");
  const now = new Date();
  const isOpen = event.status === "published" && isPhaseOpen(phases, "application", now);
  const [faculties, fields] = isOpen ? await Promise.all([listFaculties(getDb()), listFormFields(getDb(), event.id, { onlyVisible: true })]) : [[], []];
  return (
    <EventTheme theme={theme}>
      <PublicHeader />
      <main className="mx-auto max-w-2xl px-5 py-10">
        <p><Link href={`/etkinlik/${event.slug}`} className="link">{event.name}</Link></p>
        <h1 className="mb-3 text-4xl font-bold tracking-tight">Başvuru</h1>
        {isOpen && phase ? <>
          <p className="mb-8">Son başvuru: {formatDateTime(phase.endsAt)}. Bu tarihe kadar başvurunu güncelleyebilirsin.</p>
          <ActionForm action={submitApplicationAction} className="grid gap-10">
            <input type="hidden" name="eventId" value={event.id} />
            <ApplicationFields eventId={event.id} faculties={faculties} fields={fields} />
            <SubmitButton pendingText="Gönderiliyor…">Başvuruyu gönder</SubmitButton>
          </ActionForm>
        </> : (
          <p className="panel">{phase && phase.startsAt > now && event.status === "published" ? `Başvurular ${formatDateTime(phase.startsAt)} tarihinde açılacak.` : "Başvurular şu an kapalı."}</p>
        )}
      </main>
    </EventTheme>
  );
}
