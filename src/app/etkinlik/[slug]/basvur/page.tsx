import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import styles from "@/components/application/application.module.css";
import { CharacterPicker, PlayerCard } from "@/components/application/player-card";
import { SeasonGarden } from "@/components/application/season-garden";
import { ApplicationFields } from "@/components/application-fields";
import { EventTheme } from "@/components/event-theme";
import { ActionForm, SubmitButton } from "@/components/form";
import { MotionButton } from "@/components/home/view-controls";
import { PublicHeader } from "@/components/public-header";
import { getDb } from "@/db/client";
import { formatDateTime } from "@/lib/labels";
import { listFaculties } from "@/modules/applications/departments";
import { answerInputName, listFormFields } from "@/modules/applications/form-fields";
import { seasonOf } from "@/modules/events/home-page";
import { isPhaseOpen } from "@/modules/events/public-page";
import { DEFAULT_COLORS, readableOn } from "@/modules/events/theme-options";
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
  const deadline = isOpen && phase ? `Son başvuru: ${formatDateTime(phase.endsAt)}. Bu tarihe kadar başvurunu güncelleyebilirsin.` : null;
  const tools = fields.find((f) => f.key === "tools");
  const isDay = readableOn(theme?.colors.background ?? DEFAULT_COLORS.background) !== "#ffffff";
  const season = seasonOf(event.name, phases.find((p) => p.type === "jam")?.startsAt);
  const hasOwnBackground = Boolean(theme?.backgroundFileId);
  return (
    <EventTheme theme={theme}>
      <div className={styles.page} data-season={season} data-plain={hasOwnBackground || undefined}>
        <SeasonGarden season={season} isDay={isDay} hasOwnBackground={hasOwnBackground} />
        <PublicHeader><MotionButton /></PublicHeader>
        <main>
          <div className={styles.top}>
            <p><Link href={`/etkinlik/${event.slug}`}>{event.name}</Link></p>
            <h1>Başvuru</h1>
            {deadline && <p>{deadline}</p>}
          </div>
          {isOpen ? (
            <div className={styles.wrap}>
              <ActionForm action={submitApplicationAction} className={styles.form}>
                <PlayerCard toolsField={tools && answerInputName(tools)} />
                <div className={styles.main}>
                  <input type="hidden" name="eventId" value={event.id} />
                  <ApplicationFields eventId={event.id} faculties={faculties} fields={fields} characterPicker={<CharacterPicker />} />
                  <SubmitButton pendingText="Gönderiliyor…">Başvuruyu gönder</SubmitButton>
                </div>
              </ActionForm>
            </div>
          ) : (
            <div className={`${styles.wrap} ${styles.closed}`}>
              <p className="panel">{phase && phase.startsAt > now && event.status === "published" ? `Başvurular ${formatDateTime(phase.startsAt)} tarihinde açılacak.` : "Başvurular şu an kapalı."}</p>
            </div>
          )}
        </main>
      </div>
    </EventTheme>
  );
}
