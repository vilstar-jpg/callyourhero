"use client";

import { useEffect, useRef } from "react";
import { CLIP_KINDS, ONE_SHOT, type ClipKind } from "@/lib/hero-clips";
import styles from "./Call.module.css";

type Props = {
  urls: Partial<Record<ClipKind, string>>;
  active: ClipKind;
  poster?: string;
  onOneShotEnd: () => void;
};

/** One <video> per available clip; the active one fades in over the others. */
export default function HeroStage({ urls, active, poster, onOneShotEnd }: Props) {
  const refs = useRef<Partial<Record<ClipKind, HTMLVideoElement | null>>>({});

  useEffect(() => {
    for (const kind of CLIP_KINDS) {
      const v = refs.current[kind];
      if (!v) continue;
      if (kind === active) {
        if (ONE_SHOT.includes(kind)) v.currentTime = 0;
        void v.play().catch(() => {});
      } else {
        setTimeout(() => {
          if (refs.current[kind] && active !== kind) refs.current[kind]!.pause();
        }, 450);
      }
    }
  }, [active]);

  return (
    <div className={styles.clipStack} role="img" aria-label="NEURO-SPIDER">
      {CLIP_KINDS.map((kind) =>
        urls[kind] ? (
          <video
            key={kind}
            ref={(el) => {
              refs.current[kind] = el;
            }}
            src={urls[kind]}
            poster={poster}
            className={`${styles.clip} ${kind === active ? styles.clipOn : ""}`}
            loop={!ONE_SHOT.includes(kind)}
            muted
            playsInline
            preload="auto"
            autoPlay={kind === active}
            onEnded={kind === active && ONE_SHOT.includes(kind) ? onOneShotEnd : undefined}
          />
        ) : null,
      )}
    </div>
  );
}
