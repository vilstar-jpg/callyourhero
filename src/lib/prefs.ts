"use client";

/**
 * Parent choices, made once per device and kept in localStorage only.
 * Demo mode is the default until the parent switches to live (Gemini) mode.
 */
import { EMPTY_CHILD, type Child } from "./child";
/** "live": real hero videos follow the conversation state and voice; "classic": the earlier clip switching. */
export type AvatarMode = "live" | "classic";
export type Prefs = { consent: boolean; demo: boolean; camera: boolean; memory: boolean; avatar: AvatarMode; child: Child };
const KEY = "cyh_prefs_v1";
export const DEFAULT_PREFS: Prefs = { consent: false, demo: true, camera: false, memory: false, avatar: "live", child: EMPTY_CHILD };

export function loadPrefs(): Prefs {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...DEFAULT_PREFS, ...(JSON.parse(raw) as Partial<Prefs>) };
  } catch {
    /* storage blocked or corrupt: start fresh */
  }
  return DEFAULT_PREFS;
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
