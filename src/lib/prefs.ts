"use client";

/**
 * Parent choices, made once per device and kept in localStorage only.
 * Live (Gemini) mode is the default; the parent can switch to the free demo in Setup.
 */
import { EMPTY_CHILD, type Child } from "./child";
import { PREFERRED_HERO_ID, isHeroId, type HeroId } from "./heroes";
import type { IntroSeen } from "./intro";
/** "live": real hero videos follow the conversation state and voice; "classic": the earlier clip switching. */
export type AvatarMode = "live" | "classic";
export type Prefs = {
  consent: boolean;
  demo: boolean;
  camera: boolean;
  memory: boolean;
  avatar: AvatarMode;
  child: Child;
  /** The hero picked on /start. */
  hero: HeroId;
  /** Heroes whose first-call intro this device has played. */
  introSeen: IntroSeen;
};
const KEY = "cyh_prefs_v1";
export const DEFAULT_PREFS: Prefs = { consent: false, demo: false, camera: false, memory: false, avatar: "live", child: EMPTY_CHILD, hero: PREFERRED_HERO_ID, introSeen: {} };

export function loadPrefs(): Prefs {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return normalizePrefs(JSON.parse(raw));
  } catch {
    /* storage blocked or corrupt: start fresh */
  }
  return DEFAULT_PREFS;
}

/** Fills in defaults and drops values an older or edited copy may hold. */
export function normalizePrefs(raw: unknown): Prefs {
  const p = { ...DEFAULT_PREFS, ...(raw && typeof raw === "object" ? (raw as Partial<Prefs>) : {}) };
  if (!isHeroId(p.hero)) p.hero = PREFERRED_HERO_ID;
  const seen: IntroSeen = {};
  if (p.introSeen && typeof p.introSeen === "object") {
    for (const [k, v] of Object.entries(p.introSeen)) if (isHeroId(k) && v === true) seen[k] = true;
  }
  p.introSeen = seen;
  return p;
}

/** Reads, changes and saves in one step, so two screens never overwrite each other's fields. */
export function updatePrefs(patch: (p: Prefs) => Partial<Prefs>): Prefs {
  const cur = loadPrefs();
  const next = { ...cur, ...patch(cur) };
  savePrefs(next);
  return next;
}

export function savePrefs(p: Prefs) {
  try {
    localStorage.setItem(KEY, JSON.stringify(p));
  } catch {
    /* private mode: works for this visit only */
  }
}

export function clearPrefs() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}
