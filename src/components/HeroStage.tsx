"use client";

import { useEffect, useRef } from "react";
import { CLIP_KINDS, ONE_SHOT, type AnyKind } from "@/lib/hero-clips";
import styles from "./Call.module.css";

type Props = {
  urls: Partial<Record<AnyKind, string>>;
  active: AnyKind;
  /** Which clips to stack; defaults to the hero set. */
  kinds?: readonly AnyKind[];
  /** Full-scene mode: the video fills the whole stage instead of a card. */
  full?: boolean;
  poster?: string;
  /** The hero's name, for screen readers. */
  name?: string;
  onOneShotEnd: () => void;
};

/** One <video> per available clip; the active one fades in over the others. */
export default function HeroStage({ urls, active, kinds = CLIP_KINDS, full, poster, name = "NEURO-SPIDER", onOneShotEnd }: Props) {
  const refs = useRef<Partial<Record<AnyKind, HTMLVideoElement | null>>>({});

  useEffect(() => {
    for (const kind of kinds) {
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
  }, [active, kinds]);

  return (
    <div className={`${styles.clipStack} ${full ? styles.clipFull : ""}`} role="img" aria-label={name}>
      {kinds.map((kind) =>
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
