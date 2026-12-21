import type { HeroId } from "./heroes";

/** Which heroes' intros this device has already played. Kept in prefs (localStorage). */
export type IntroSeen = Partial<Record<HeroId, boolean>>;

/** Plays the intro only before the first call with this hero, and only if there is a video. */
export function shouldPlayIntro(seen: IntroSeen | undefined, hero: HeroId, url: string | null): boolean {
  return Boolean(url) && !seen?.[hero];
}

/** Marks the intro as seen once it played to the end or was skipped. */
export function markIntroSeen(seen: IntroSeen | undefined, hero: HeroId): IntroSeen {
  return { ...seen, [hero]: true };
}

/** „Пусни интрото отново“: the next call with this hero starts with the intro again. */
export function resetIntro(seen: IntroSeen | undefined, hero: HeroId): IntroSeen {
  const next = { ...seen };
  delete next[hero];
  return next;
}

/**
 * How an intro ended. A missing or broken file does not count as seen, so it
 * plays once the file is delivered; a skip or the end of the video does.
 */
export type IntroEnd = "ended" | "skipped" | "missing";
export const introCountsAsSeen = (end: IntroEnd) => end !== "missing";
