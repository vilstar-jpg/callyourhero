"use client";

import { useEffect, useRef } from "react";
import { CLIP_KINDS, SCENE_KINDS, type AnyKind } from "@/lib/hero-clips";
import type { AvatarState } from "@/lib/avatar/state";
import { smooth } from "@/lib/avatar/signal";
import { framePose, pickClip, type Mood } from "@/lib/avatar/pose";
import HeroStage from "./HeroStage";
import styles from "./LiveAvatar.module.css";

type Props = {
  /** The hero's name, for screen readers. */
  name?: string;
  /** Real hero videos from the private clip store. */
  urls: Partial<Record<AnyKind, string>>;
  /** Use full-scene clips (hero already in the city). */
  scene: boolean;
  /** The parent's hero photo; used when there are no videos. */
  photo?: string;
  state: AvatarState;
  mood: Mood;
  /** RGB triple for the light, e.g. "61,220,151". */
  glowColor: string;
  oneShot: string | null;
  alert: boolean;
  /** Raw loudness of the hero's real voice (0..1), read every frame. */
  voiceLevel: () => number;
  /** Raw loudness of the child's microphone (0..1), read every frame. */
  micLevel: () => number;
  onOneShotEnd: () => void;
};

/** Original NEURO-SPIDER portrait shipped with the app, the last fallback. */
const FALLBACK_PORTRAIT = "/avatars/neurospider/neurospider.svg";

/**
 * Realistic hero: the real recorded videos (or the photo) of NEURO-SPIDER,
 * switched by conversation state, with light and framing driven every frame
 * by the actual output audio. Not phoneme lip sync: Gemini Live gives no
 * phoneme timing, and NEURO-SPIDER has a visor, not a mouth.
 */
export default function LiveAvatar({ name = "NEURO-SPIDER", urls, scene, photo, state, mood, glowColor, oneShot, alert, voiceLevel, micLevel, onOneShotEnd }: Props) {
  const rootRef = useRef<HTMLDivElement>(null);
  const stateRef = useRef(state);
  const levels = useRef({ voiceLevel, micLevel });

  useEffect(() => {
    stateRef.current = state;
    levels.current = { voiceLevel, micLevel };
  });

  // One animation loop for the life of the component; it reads the latest state from refs.
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const start = last;
    let voice = 0;
    let mic = 0;
    const frame = (now: number) => {
      const dt = Math.min(100, now - last);
      last = now;
      const st = stateRef.current;
      // A barge-in drops the light at once instead of letting it fade out.
      if (st === "INTERRUPTED" || st === "RECONNECTING") voice = 0;
      else voice = smooth(voice, st === "SPEAKING" ? levels.current.voiceLevel() : 0, dt);
      mic = smooth(mic, st === "LISTENING" ? levels.current.micLevel() : 0, dt, 60, 220);
      const pose = framePose({ state: st, t: now - start, voice, mic });
      const el = rootRef.current;
      if (el) {
        el.style.setProperty("--glow", pose.glow.toFixed(3));
        el.style.setProperty("--bright", pose.brightness.toFixed(3));
        el.style.setProperty("--scale", pose.scale.toFixed(4));
        el.style.setProperty("--listen", pose.listen.toFixed(3));
        el.dataset.fast = pose.fast ? "1" : "0";
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, []);

  const clip = pickClip({ state, mood, oneShot, alert, scene, has: (k) => Boolean(urls[k as AnyKind]) }) as AnyKind | null;
  const label = framePose({ state, t: 0, voice: 0, mic: 0 }).label;

  return (
    <div
      ref={rootRef}
      className={`${styles.root} ${scene ? styles.full : ""}`}
      data-state={state}
      style={{ ["--rgb" as string]: glowColor }}
      role="img"
      aria-label={`${name}: ${STATE_LABEL[state]}`}
    >
      <div className={styles.frame}>
        {clip ? (
          <HeroStage
            urls={urls}
            kinds={scene ? SCENE_KINDS : CLIP_KINDS}
            full={scene}
            active={clip}
            poster={photo}
            name={name}
            onOneShotEnd={onOneShotEnd}
          />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={photo || FALLBACK_PORTRAIT} alt="" className={styles.photo} />
        )}
        <div className={styles.light} aria-hidden />
        <div className={styles.listen} aria-hidden />
      </div>
      {label && (
        <div className={styles.label} role="status">
          {label}
        </div>
      )}
    </div>
  );
}

const STATE_LABEL: Record<AvatarState, string> = {
  IDLE: "чака",
  LISTENING: "слуша",
  THINKING: "мисли",
  SPEAKING: "говори",
  INTERRUPTED: "спря да те чуе",
  RECONNECTING: "свързва се отново",
};
