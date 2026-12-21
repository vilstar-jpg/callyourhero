"use client";

import { useEffect, useRef, useState } from "react";
import type { IntroEnd } from "@/lib/intro";
import styles from "./Call.module.css";

type Props = {
  src: string;
  heroName: string;
  /** Called once: the video ended, was skipped, or could not be loaded. */
  onDone: (end: IntroEnd) => void;
};

/**
 * Full-screen intro before the first call with a hero. It starts with sound
 * (the tap on „Обади се“ allows that); if the browser still blocks it, it
 * plays muted with a button to turn the sound on. A missing file hands over
 * to the call at once.
 */
export default function IntroPlayer({ src, heroName, onDone }: Props) {
  const ref = useRef<HTMLVideoElement>(null);
  const done = useRef(false);
  const [muted, setMuted] = useState(false);
  const finish = (end: IntroEnd) => {
    if (done.current) return;
    done.current = true;
    ref.current?.pause();
    onDone(end);
  };
  const finishRef = useRef(finish);
  useEffect(() => {
    finishRef.current = finish;
  });

  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    v.muted = false;
    v.play().catch((err: unknown) => {
      if (done.current) return;
      // Autoplay with sound refused: play muted and offer the sound on a tap.
      if (err instanceof DOMException && err.name === "NotAllowedError") {
        v.muted = true;
        setMuted(true);
        v.play().catch(() => finishRef.current("missing"));
      }
    });
  }, [src]);

  const unmute = () => {
    const v = ref.current;
    if (!v) return;
    v.muted = false;
    setMuted(false);
    void v.play().catch(() => {});
  };

  return (
    <main className={styles.intro} aria-label={`Интро: ${heroName}`}>
      <video
        ref={ref}
        src={src}
        className={styles.introVideo}
        playsInline
        preload="auto"
        onEnded={() => finish("ended")}
        onError={() => finish("missing")}
      />
      <div className={styles.introBar}>
        {muted && (
          <button type="button" className={styles.introBtn} onClick={unmute}>
            <span aria-hidden>🔊 </span>Пусни звука
          </button>
        )}
        <button type="button" className={`${styles.introBtn} ${styles.introSkip}`} onClick={() => finish("skipped")}>
          Пропусни
        </button>
      </div>
    </main>
  );
}
