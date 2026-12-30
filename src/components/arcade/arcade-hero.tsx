"use client";

import { useEffect, useEffectEvent, useRef, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import type { ColorSchemeChoice } from "@/lib/color-scheme";
import { useMotionPaused } from "@/lib/motion";
import { useColorScheme } from "@/lib/use-color-scheme";
import { ArcadeGame, PLAYER_NAMES, type Control, type Mode } from "./arcade-game";
import styles from "./arcade.module.css";
import { CABINET } from "./cabinet";
import { CharacterSelect } from "./character-select";
import type { CharacterId } from "./characters";
import type { PlayerIndex } from "./fight";

const TOUCH_MOVE = [{ control: "left", label: "Sola yürü", text: "←" }, { control: "right", label: "Sağa yürü", text: "→" }] as const;
const TOUCH_ATTACK = [{ control: "up", text: "Zıpla" }, { control: "special", text: "Özel" }, { control: "light", text: "Vuruş" }, { control: "heavy", text: "Güçlü" }] as const;
const KEY_HELP = [["← →", "Yürü, geri basınca korun"], ["↑", "Zıpla"], ["A", "Vuruş"], ["S", "Güçlü"], ["D", "Özel"]];

/** Oyun ekranı kaplarken sayfanın kalanı klavyeye ve ekran okuyucuya kapanır. Geri alan işlevi döndürür. */
function isolate(element: HTMLElement) {
  const hidden: HTMLElement[] = [];
  for (let node = element; node.parentElement && node !== document.body; node = node.parentElement) {
    for (const sibling of node.parentElement.children) if (sibling !== node && sibling instanceof HTMLElement && !sibling.inert) { sibling.inert = true; hidden.push(sibling); }
  }
  document.documentElement.style.overflow = "hidden";
  return () => { for (const sibling of hidden) sibling.inert = false; document.documentElement.style.overflow = ""; };
}

/** Solda sunucudan gelen başlık ve etkinlik bilgisi, sağda ekranında oyun olan atari makinesi. */
export function ArcadeHero({ children, colorScheme }: { children: ReactNode; colorScheme: ColorSchemeChoice }) {
  const [mode, setMode] = useState<Mode>("attract");
  const isPaused = useMotionPaused();
  const isDay = useColorScheme(colorScheme) !== "dark";
  const isExpanded = mode !== "attract";
  const game = useRef<ArcadeGame>(null);
  const restore = useRef<(() => void) | null>(null);
  const screen = useRef<HTMLDivElement>(null);
  const fight = useRef<HTMLCanvasElement>(null);
  const street = useRef<HTMLCanvasElement>(null);
  const cabinet = useRef<HTMLCanvasElement>(null);
  const hud = useRef<HTMLDivElement>(null);
  const announcement = useRef<HTMLDivElement>(null);
  const playButton = useRef<HTMLButtonElement>(null);

  const applySettings = useEffectEvent((current: ArcadeGame) => { current.setDay(isDay); current.setPaused(isPaused); });
  useEffect(() => {
    const current = new ArcadeGame({ fight: fight.current!, street: street.current!, cabinet: cabinet.current!, hud: hud.current!, announcement: announcement.current! });
    game.current = current;
    applySettings(current);
    // Görsel inemezse sayfa oyunsuz da çalışır.
    current.start().catch((error: unknown) => console.warn("Atari makinesi açılamadı", error));
    return () => { current.dispose(); restore.current?.(); };
  }, []);
  useEffect(() => { game.current?.setDay(isDay); }, [isDay]);
  useEffect(() => { game.current?.setPaused(isPaused); }, [isPaused]);

  /** Ekran, makinedeki yerinden büyür ve oraya geri küçülür. */
  function changeMode(next: Mode, player: PlayerIndex | null = null, character?: CharacterId) {
    const element = screen.current!;
    const from = element.getBoundingClientRect();
    const willExpand = next !== "attract";
    flushSync(() => setMode(next));
    if (willExpand && !restore.current) restore.current = isolate(element);
    if (!willExpand) { restore.current?.(); restore.current = null; }
    game.current?.setMode(next, player, character);
    if (willExpand !== isExpanded && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const to = element.getBoundingClientRect();
      element.animate([
        { transformOrigin: "0 0", transform: `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${from.width / to.width}, ${from.height / to.height})` },
        { transformOrigin: "0 0", transform: "none" },
      ], { duration: 380, easing: "cubic-bezier(.2,.8,.2,1)" });
    }
    // Seçim ekranı kendi odağını kurar.
    if (next === "play") element.focus();
    else if (next === "attract") playButton.current?.focus({ preventScroll: true });
  }
  const close = () => changeMode("attract");
  const hold = (control: Control) => ({
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); game.current?.press(control, true); },
    onPointerUp: () => game.current?.press(control, false),
    onPointerCancel: () => game.current?.press(control, false),
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
  });

  return (
    <section className={styles.hero}>
      <canvas ref={street} className={styles.street} aria-hidden />
      <div className={styles.layout}>
        <div className={styles.intro}>{children}</div>
        <div className={styles.cabinet}>
          <canvas ref={cabinet} width={CABINET.width} height={CABINET.height} aria-hidden />
          <div className={styles.sign} aria-hidden>Game Jam</div>
          <div ref={screen} className={styles.screen} data-mode={mode} tabIndex={-1} onKeyDown={(e) => { if (e.key === "Escape" && isExpanded) close(); }}
            {...(isExpanded && { role: "dialog", "aria-modal": true, "aria-label": "Dövüş oyunu" })}>
            <canvas ref={fight} width={200} height={138} role="img" aria-label="Dövüşen iki piksel karakter" />
            {!isExpanded && <button ref={playButton} type="button" className={`${styles.cta} ${styles.play}`} onClick={() => changeMode("choose")}>Oyna</button>}

            <div ref={hud} className={styles.hud} aria-hidden>
              {[0, 1].map((index) => (
                <div key={index} data-side={index} className={styles.side}>
                  <span data-portrait className={styles.portrait} />
                  <span className={styles.health}><i /></span>
                  <span className={styles.name}>{PLAYER_NAMES[index]}<u /><u /><span className={styles.energy}><i /></span></span>
                  <span data-combo={index} className={styles.combo} />
                </div>
              ))}
              <span data-seconds className={styles.seconds}>48</span>
            </div>
            <div ref={announcement} className={styles.announcement} role="status" />

            {mode === "choose" && <CharacterSelect onStart={(role, character) => changeMode("play", role, character)} onClose={close} />}
            {mode === "play" && (
              <>
                <div className={styles.help}>
                  {KEY_HELP.map(([key, text]) => <span key={key}><kbd>{key}</kbd>{text}</span>)}
                  <button type="button" onClick={close}>Oyundan çık (Esc)</button>
                </div>
                <div className={styles.pad}>
                  <div>
                    <button type="button" className={styles.exit} onClick={close}>Oyundan çık</button>
                    {TOUCH_MOVE.map(({ control, label, text }) => <button key={control} type="button" aria-label={label} className={styles.arrow} {...hold(control)}>{text}</button>)}
                  </div>
                  <div>{TOUCH_ATTACK.map(({ control, text }) => <button key={control} type="button" {...hold(control)}>{text}</button>)}</div>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
