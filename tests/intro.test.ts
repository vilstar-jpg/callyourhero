import { describe, expect, it } from "vitest";
import { introCountsAsSeen, markIntroSeen, resetIntro, shouldPlayIntro } from "@/lib/intro";
import { DEFAULT_PREFS, normalizePrefs } from "@/lib/prefs";

describe("first-call intro", () => {
  const url = "/intro/intro-neurospider.mp4";

  it("plays only before the first call with a hero", () => {
    expect(shouldPlayIntro({}, "neurospider", url)).toBe(true);
    expect(shouldPlayIntro(undefined, "neurospider", url)).toBe(true);
    const seen = markIntroSeen({}, "neurospider");
    expect(shouldPlayIntro(seen, "neurospider", url)).toBe(false);
    // Seen per hero: the other hero still gets its intro.
    expect(shouldPlayIntro(seen, "classic", "/api/clips/intro")).toBe(true);
  });

  it("does not play without a video", () => {
    expect(shouldPlayIntro({}, "classic", null)).toBe(false);
  });

  it("„Пусни интрото отново“ clears only that hero", () => {
    const both = markIntroSeen(markIntroSeen({}, "neurospider"), "classic");
    const again = resetIntro(both, "neurospider");
    expect(shouldPlayIntro(again, "neurospider", url)).toBe(true);
    expect(again.classic).toBe(true);
    expect(both.neurospider).toBe(true); // inputs are not mutated
  });

  it("a missing file does not count as seen; skip and end do", () => {
    expect(introCountsAsSeen("missing")).toBe(false);
    expect(introCountsAsSeen("skipped")).toBe(true);
    expect(introCountsAsSeen("ended")).toBe(true);
  });
});

describe("prefs normalisation", () => {
  it("keeps old saved prefs working with the new fields", () => {
    const p = normalizePrefs({ consent: true, demo: false });
    expect(p.hero).toBe("neurospider");
    expect(p.introSeen).toEqual({});
    expect(p.consent).toBe(true);
  });

  it("drops unknown heroes and junk in introSeen", () => {
    const p = normalizePrefs({ hero: "batman", introSeen: { neurospider: true, classic: "yes", evil: true } });
    expect(p.hero).toBe(DEFAULT_PREFS.hero);
    expect(p.introSeen).toEqual({ neurospider: true });
    expect(normalizePrefs(null)).toEqual(DEFAULT_PREFS);
  });
});
