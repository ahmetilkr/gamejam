"use client";

import { useEffect, useRef } from "react";
import { formatDayMonth, formatDayRange } from "@/lib/labels";
import type { HomeEvent } from "@/modules/events/home-page";
import styles from "./home.module.css";

/** Başvurudan yayına dört adım. Yandaki küçük ekranlar sitedeki sayfaların sade birer örneğidir. */
export function ProcessSteps({ event }: { event: HomeEvent | null }) {
  const list = useRef<HTMLOListElement>(null);
  /** Çizgi, sayfa kaydırıldıkça dolar. */
  useEffect(() => {
    const element = list.current!;
    const update = () => {
      const line = window.innerHeight * 0.62;
      const { top, height } = element.getBoundingClientRect();
      element.style.setProperty("--progress", String(Math.min(1, Math.max(0, (line - top) / height))));
      for (const item of element.children) {
        const box = item.getBoundingClientRect();
        item.toggleAttribute("data-reached", box.top + box.height / 2 < line);
      }
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => { window.removeEventListener("scroll", update); window.removeEventListener("resize", update); };
  }, []);

  const steps = [
    { title: "Başvur", date: event?.application && `${formatDayMonth(event.application.endsAt)} tarihine kadar`, text: "Programcı ya da tasarımcı olarak formu doldur. Başvurunun durumunu e-postana gelen bağlantıdan takip edersin.",
      preview: <><b>Başvuru formu</b><span className={styles.tabs}><span data-on>Programcı</span><span>Tasarımcı</span></span><span className={styles.row}><span><small>Bölüm</small>Bilgisayar Mühendisliği</span></span><span className={styles.row}>ozgecmis.pdf<em>Yüklendi</em></span></> },
    { title: "Kampta öğren", date: event?.training && formatDayRange(event.training.startsAt, event.training.endsAt), text: "Eğitimler sıfırdan başlar. Sunumlar, kaynak kodlar ve notlar sonra da elinin altında kalır, eğitmene soru sorabilirsin.",
      preview: <><b>Eğitim programı</b><span className={styles.row}><b>10.00</b>Oyun motoruna giriş</span><span className={styles.row} data-on><b>13.00</b>Karakter hareketi<em>Şimdi</em></span><span className={styles.row}><b>15.30</b>Piksel çizim ve animasyon</span></> },
    { title: "Oyunu geliştir", date: event?.jam && formatDayRange(event.jam.startsAt, event.jam.endsAt), text: "Takımın kurulur, tema herkese aynı anda açıklanır ve süre başlar. Takıldığında eğitmenlerden destek istersin.",
      preview: <><b>Takım: Üç Buçuk Piksel</b><span className={styles.team}><span>Programcı</span><span>Programcı</span><span data-designer>Tasarımcı</span></span><span className={styles.bar}><i /></span><span className={styles.row}>Kalan süre<em className={styles.clock}>31:12:04</em></span></> },
    { title: "Yayınla", date: undefined, text: "Oyunun kendi sayfasında tarayıcıdan oynanır. Jüri değerlendirir, izleyiciler oy verir, katılım belgen hazırlanır.",
      preview: <><b>Yankı Vadisi</b><span>Pembe Kask, platform</span><span className={styles.mockButton}>Tarayıcıda oyna</span><span className={styles.row}>Jüri değerlendirmesi<em>Tamamlandı</em></span></> },
  ];
  return (
    <ol ref={list} className={styles.steps}>
      {steps.map(({ title, date, text, preview }) => (
        <li key={title}>
          <div>
            {date && <p className={styles.date}>{date}</p>}
            <h3>{title}</h3>
            <p>{text}</p>
          </div>
          <div className={styles.preview} aria-hidden>{preview}</div>
        </li>
      ))}
    </ol>
  );
}
