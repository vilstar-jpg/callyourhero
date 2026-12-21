import { describe, expect, it } from "vitest";
import { availableHeroes, DEFAULT_HERO_ID, HERO_IDS, HEROES, introUrl, isHeroId, resolveHero } from "@/lib/heroes";
import { buildSystemInstruction } from "@/lib/prompt";
import { TEMPLATES } from "@/lib/templates";
import { NEUROSPIDER_PROFILE } from "@/lib/character/neurospider";
import { CLASSIC_PROFILE } from "@/lib/character/classic";

describe("hero registry", () => {
  it("has a complete, consistent entry for every id", () => {
    for (const id of HERO_IDS) {
      const h = HEROES[id];
      expect(h.id).toBe(id);
      expect(h.name.length).toBeGreaterThan(0);
    }
    expect(DEFAULT_HERO_ID).toBe("neurospider");
    expect(HEROES.neurospider.name).toBe("NEURO-SPIDER");
    expect(HEROES.classic.name).toBe("SpiderMan BG Version");
  });

  it("ships only public assets for NeuroSpider and nothing private in the repo for the family hero", () => {
    const ns = HEROES.neurospider;
    expect(ns.avatar).toBe("live");
    expect(ns.introVideo).toEqual({ source: "public", src: "/intro/intro-neurospider.mp4" });
    expect(ns.portrait.source).toBe("public");
    const classic = HEROES.classic;
    expect(classic.avatar).toBe("family-clips");
    expect(classic.introVideo).toEqual({ source: "family-clip", kind: "intro" });
    expect(classic.portrait.source).toBe("family-photo");
  });

  it("always offers both heroes, with or without family clips", () => {
    expect(availableHeroes(false).map((h) => h.id)).toEqual(["neurospider", "classic"]);
    expect(availableHeroes(true).map((h) => h.id)).toEqual(["neurospider", "classic"]);
  });

  it("resolves the saved choice and falls back to the default", () => {
    expect(resolveHero("classic", true).id).toBe("classic");
    expect(resolveHero("classic", false).id).toBe("classic");
    expect(resolveHero("spider-man", true).id).toBe("neurospider");
    expect(resolveHero(undefined, true).id).toBe("neurospider");
    expect(isHeroId("neurospider")).toBe(true);
    expect(isHeroId("__proto__")).toBe(false);
  });

  it("finds the intro: public path always, family clip only when uploaded", () => {
    expect(introUrl(HEROES.neurospider, {})).toBe("/intro/intro-neurospider.mp4");
    expect(introUrl(HEROES.classic, {})).toBeNull();
    expect(introUrl(HEROES.classic, { intro: "/api/clips/intro?v=1" })).toBe("/api/clips/intro?v=1");
  });

  it("gives each hero its own identity in the prompt, with the same safety rules", () => {
    const t = TEMPLATES[0];
    const ns = buildSystemInstruction(t, undefined, "neurospider");
    const classic = buildSystemInstruction(t, undefined, "classic");
    expect(buildSystemInstruction(t)).toBe(ns);
    expect(ns).toContain(NEUROSPIDER_PROFILE.displayName);
    expect(classic).toContain(CLASSIC_PROFILE.displayName);
    expect(classic).not.toContain(NEUROSPIDER_PROFILE.visualIdentity);
    expect(classic).toContain("116 111");
    expect(classic).toContain("ПАЗАЧ");
  });
});
