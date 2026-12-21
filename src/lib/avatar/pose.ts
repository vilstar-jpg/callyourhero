/**
 * Per-frame look of the realistic hero: which real video plays and how the
 * light, framing and brightness follow the conversation. Pure, so it is tested.
 */
import type { AvatarState } from "./state";
import { levelToOpen } from "./signal";

export type Mood = "calm" | "warm" | "alert" | "tense";

/** A clip name as stored in the private clip store (hero clips and scene-* clips). */
export type ClipName = string;

export type ClipInput = {
  state: AvatarState;
  mood: Mood;
  /** A one-off gesture (wave, celebrate) that plays once. */
  oneShot: string | null;
  /** A scene signal just fired (short alert reaction). */
  alert: boolean;
  /** Full-scene clips (hero already inside the city) instead of hero clips. */
  scene: boolean;
  has: (clip: ClipName) => boolean;
};

const SCENE_FALLBACK: Record<string, ClipName[]> = {
  "scene-celebrate": ["scene-wave", "scene-talk"],
  "scene-goodbye": ["scene-wave", "scene-celebrate"],
  "scene-alert": ["scene-think", "scene-talk"],
  "scene-think": ["scene-idle"],
  "scene-wave": ["scene-talk"],
};

/** Picks the real video that matches the moment, falling back to the closest clip that exists. */
export function pickClip({ state, mood, oneShot, alert, scene, has }: ClipInput): ClipName | null {
  const talking = state === "SPEAKING";
  // An interruption or a reconnect cuts any gesture: the hero is listening.
  const gesture = state === "INTERRUPTED" || state === "RECONNECTING" ? null : oneShot;
  const base: ClipName =
    gesture ??
    (talking
      ? "talk"
      : state === "THINKING"
        ? "think"
        : alert || mood === "alert"
          ? "jump"
          : mood === "tense"
            ? "think"
            : "idle");

  let order: ClipName[];
  if (scene) {
    const wanted = `scene-${base === "jump" ? "alert" : base}`;
    order = [wanted, ...(SCENE_FALLBACK[wanted] ?? []), talking ? "scene-talk" : "scene-idle", "scene-idle", "scene-talk"];
  } else {
    order = [base, talking ? "talk" : "idle", "idle", "talk"];
  }
  return order.find(has) ?? null;
}

export type FrameInput = {
  state: AvatarState;
  /** Milliseconds since the call started (drives breathing). */
  t: number;
  /** Smoothed loudness of the hero's real voice, 0..1. */
  voice: number;
  /** Smoothed loudness of the child's microphone, 0..1. */
  mic: number;
};

export type Pose = {
  /** 0..1 strength of the visor/aura light. */
  glow: number;
  /** Multiplier for video brightness. */
  brightness: number;
  /** Framing scale (breathing, leaning in to listen). */
  scale: number;
  /** 0..1 listening ring driven by the child's voice. */
  listen: number;
  /** Crossfades should be near-instant (barge-in). */
  fast: boolean;
  /** Text shown over the hero, if any. */
  label: string | null;
};

const TAU = Math.PI * 2;

export function framePose({ state, t, voice, mic }: FrameInput): Pose {
  const breath = Math.sin((TAU * t) / 4200); // slow, ~14 breaths a minute
  const base: Pose = { glow: 0.12, brightness: 1, scale: 1 + 0.008 * breath, listen: 0, fast: false, label: null };
  switch (state) {
    case "SPEAKING": {
      const open = levelToOpen(voice);
      return { ...base, glow: 0.15 + 0.85 * open, brightness: 1 + 0.1 * open, scale: base.scale + 0.006 * open };
    }
    case "LISTENING": {
      const m = levelToOpen(mic);
      return { ...base, listen: m, scale: base.scale + 0.02 * m, glow: 0.12 + 0.1 * m };
    }
    case "THINKING":
      return { ...base, glow: 0.22 + 0.12 * Math.sin((TAU * t) / 1400), brightness: 0.96 };
    case "INTERRUPTED":
      return { ...base, glow: 0, fast: true, scale: 1 };
    case "RECONNECTING":
      return { ...base, glow: 0.1, brightness: 0.6, scale: 1, label: "Свързвам отново…" };
    default:
      return base;
  }
}
