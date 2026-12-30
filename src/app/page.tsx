import { cookies } from "next/headers";
import Link from "next/link";
import arcade from "@/components/arcade/arcade.module.css";
import { ArcadeHero } from "@/components/arcade/arcade-hero";
import { ColorSchemePicker } from "@/components/color-scheme-picker";
import { Countdown } from "@/components/countdown";
import { EventCard, FeaturedEvent } from "@/components/home/event-card";
import styles from "@/components/home/home.module.css";
import { ProcessSteps } from "@/components/home/process-steps";
import { ViewControls } from "@/components/home/view-controls";
import { PublicHeader } from "@/components/public-header";
import { StoredImage } from "@/components/stored-image";
import { getDb } from "@/db/client";
import { COLOR_SCHEME_COOKIE, readColorScheme } from "@/lib/color-scheme";
import { formatDayRange, PHASE_LABELS } from "@/lib/labels";
import { getHomePage, type HomeEvent } from "@/modules/events/home-page";

function NextEvent({ event, now }: { event: HomeEvent; now: Date }) {
  const { milestone } = event;
  const countdownLabel = milestone && (event.isApplicationOpen && milestone.type === "application" ? "Başvurunun kapanmasına" : `${PHASE_LABELS[milestone.type]} ${milestone.kind === "ends" ? "bitimine" : "başlangıcına"} kalan`);
  return (
    <div className={styles.next}>
      <div className={styles.nextName}>
        <h2>{event.name}</h2>
        <p>{[event.jam && formatDayRange(event.jam.startsAt, event.jam.endsAt), event.location].filter(Boolean).join(", ")}</p>
      </div>
      <div className={styles.nextBody}>
        {milestone && countdownLabel && <Countdown target={milestone.at.toISOString()} serverNow={now.toISOString()} label={countdownLabel} />}
        {event.isApplicationOpen ? <Link href={`/etkinlik/${event.slug}/basvur`} className={arcade.cta}>Başvur</Link> : <Link href={`/etkinlik/${event.slug}`} className={arcade.cta}>Etkinliğe git</Link>}
      </div>
    </div>
  );
}

export default async function HomePage() {
  const now = new Date();
  const { featured, others, pastGames } = await getHomePage(getDb(), now);
  const colorScheme = readColorScheme((await cookies()).get(COLOR_SCHEME_COOKIE)?.value);
  return (
    <>
      <div className={styles.header}><PublicHeader><ViewControls current={colorScheme} /></PublicHeader></div>
      <main className="flex-1">
        <ArcadeHero colorScheme={colorScheme}>
          <h1 className={styles.title}>Fikrini oyuna çevir</h1>
          <p className={styles.lead}>Eğitim kampına katıl, takımını bul, game jam sonunda oyununu yayınla.</p>
          {featured && <NextEvent event={featured} now={now} />}
        </ArcadeHero>

        <section className={styles.section} aria-labelledby="etkinlikler">
          <div className={styles.wrap}>
            <div className={styles.head}><h2 id="etkinlikler">Etkinlikler</h2></div>
            {featured ? <FeaturedEvent event={featured} /> : <p className="panel">Şu an yayında etkinlik yok.</p>}
            {others.length > 0 && <ul className={styles.cards}>{others.map((event) => <EventCard key={event.id} event={event} />)}</ul>}
          </div>
        </section>

        <section className={`${styles.section} ${styles.tinted}`} aria-labelledby="surec">
          <div className={styles.wrap}>
            <div className={styles.head}>
              <h2 id="surec">Başvurudan oyuna</h2>
              {featured?.jam && <p>Tarihler {featured.name} takvimine göredir.</p>}
            </div>
            <ProcessSteps event={featured} />
          </div>
        </section>

        {pastGames && (
          <section className={`${styles.section} ${styles.night}`} aria-labelledby="oyunlar">
            <div className={styles.wrap}>
              <div className={styles.head}><h2 id="oyunlar">Geçen jam&apos;den çıkanlar</h2><p>{pastGames.event.name}</p></div>
              <ul className={styles.games}>
                {pastGames.games.map((game) => (
                  <li key={game.id}>
                    <Link href={`/oyun/${game.slug}`}>
                      {game.coverFileId ? <StoredImage fileId={game.coverFileId} alt="" sizes="(min-width: 600px) 33vw, 100vw" className={styles.gameCover} /> : <span aria-hidden className={styles.gameCover}>{game.name}</span>}
                      <h3>{game.name}</h3>
                      <p>{[game.team, game.genre].filter(Boolean).join(", ")}</p>
                    </Link>
                  </li>
                ))}
              </ul>
              <Link href={`/etkinlik/${pastGames.event.slug}/oyunlar`} className={styles.cardLink}>Bütün oyunlar</Link>
            </div>
          </section>
        )}
      </main>
      <footer className={`${styles.wrap} flex flex-wrap items-center justify-between gap-4 py-8`}>
        <p className="text-muted">Balıkesir Üniversitesi oyun kampı ve game jam. Piksel çizimler: Luis Zuno (ansimuz), CC0.</p>
        <ColorSchemePicker current={colorScheme} />
      </footer>
    </>
  );
}
