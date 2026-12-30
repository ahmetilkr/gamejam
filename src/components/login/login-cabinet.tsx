"use client";

import { useEffect, useEffectEvent, useRef, type ReactNode } from "react";
import type { ColorSchemeChoice } from "@/lib/color-scheme";
import { useMotionPaused } from "@/lib/motion";
import { useColorScheme } from "@/lib/use-color-scheme";
import type { CharacterId } from "../arcade/characters";
import { LoginScene } from "./login-scene";
import styles from "./login.module.css";

/** Giriş, kayıt ve şifre ekranları: form atari makinesinin ekranında, gönder düğmesi kumanda tablasında durur. */
export function LoginCabinet({ children, colorScheme, walker }: { children: ReactNode; colorScheme: ColorSchemeChoice; walker: CharacterId }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const screen = useRef<HTMLDivElement>(null);
  const scene = useRef<LoginScene>(null);
  const isPaused = useMotionPaused();
  const isDay = useColorScheme(colorScheme) === "light";

  const applySettings = useEffectEvent((current: LoginScene) => current.set({ isDay, isPaused, walker }));
  useEffect(() => {
    const element = screen.current!;
    const current = new LoginScene(canvas.current!, element);
    scene.current = current;
    applySettings(current);
    // Görsel inemezse form yine çalışır.
    current.start().catch((error: unknown) => console.warn("Giriş ekranının çizimi açılamadı", error));

    const isPending = () => element.querySelector('[type="submit"][aria-disabled="true"]') !== null;
    let wasPending = false;
    /** Gönderilirken ekran kararır; yanlış bilgide görüntü bozulur. */
    const observer = new MutationObserver((changes) => {
      const pending = isPending();
      const hasNewAlert = changes.some((change) => [...change.addedNodes].some((node) => node instanceof Element && node.matches('[role="alert"]')));
      if (!pending && (hasNewAlert || (wasPending && element.querySelector('[role="alert"]')))) current.fail();
      if (pending !== wasPending) { wasPending = pending; element.toggleAttribute("data-pending", pending); current.setPending(pending); }
    });
    observer.observe(element, { subtree: true, childList: true, attributeFilter: ["aria-disabled"] });
    return () => { observer.disconnect(); current.dispose(); };
  }, []);
  useEffect(() => { scene.current?.set({ isDay, isPaused, walker }); }, [isDay, isPaused, walker]);

  return (
    <main className={styles.room}>
      <canvas ref={canvas} className={styles.scene} aria-hidden />
      <div className={styles.cabinet}>
        <div className={styles.sign} aria-hidden>Game Jam</div>
        <div ref={screen} className={styles.screen} onInput={() => scene.current?.press()}>{children}</div>
      </div>
    </main>
  );
}

/** Kumanda tablasının altındaki levha; sayfanın öteki yolu burada yazar. */
export const CabinetPlate = ({ children }: { children: ReactNode }) => <p className={styles.plate}><span>{children}</span></p>;
