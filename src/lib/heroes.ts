/**
 * The heroes a child can call. Plain data plus pure helpers, so the server
 * (session prompt), the client (picker, call) and the tests share one list.
 *
 * "neurospider" is the original, project-authored character: a public portrait,
 * plus an intro and a call clip that live only in the private clip store. "classic" is the family's own hero: its portrait, clips
 * and intro live in the private clip store behind the family gate and are
 * never bundled in this public repository.
 */
export const HERO_IDS = ["neurospider", "classic"] as const;
export type HeroId = (typeof HERO_IDS)[number];
export const DEFAULT_HERO_ID: HeroId = "neurospider";

/** "live": LiveAvatar with the hero's public assets. "family-clips": the family's private clips and photo. */
export type AvatarKind = "live" | "family-clips";

/** Where a hero's picture or intro comes from. */
export type MediaSource =
  /** A file in /public, served at this path. It may be missing until delivered. */
  | { source: "public"; src: string }
  /** A clip of this kind in the private clip store (/api/clips/<kind>). */
  | { source: "family-clip"; kind: "intro" | "intro-neurospider" }
  /** The parent's own hero photo (private store, see hero-image.ts). */
  | { source: "family-photo" };

export type Hero = {
  id: HeroId;
  /** Shown on the card, in the call header and in the memory transcript. */
  name: string;
  portrait: MediaSource;
  introVideo: MediaSource;
  avatar: AvatarKind;
  /** Private full-scene clip shown during the call, if this hero has its own. */
  callClip?: "live-neurospider";
  /** Offered only when the family has uploaded hero clips or scenes. */
  needsFamilyClips: boolean;
};

export const HEROES: Record<HeroId, Hero> = {
  neurospider: {
    id: "neurospider",
    name: "NEURO-SPIDER",
    portrait: { source: "public", src: "/avatars/neurospider/neurospider.svg" },
    // Uploaded once at /setup, never committed; the call works without them.
    introVideo: { source: "family-clip", kind: "intro-neurospider" },
    avatar: "live",
    callClip: "live-neurospider",
    needsFamilyClips: false,
  },
  classic: {
    id: "classic",
    name: "SpiderMan BG Version",
    portrait: { source: "family-photo" },
    introVideo: { source: "family-clip", kind: "intro" },
    avatar: "family-clips",
    // Always offered: uses the family clips and photo when uploaded, the default portrait until then.
    needsFamilyClips: false,
  },
};

export const isHeroId = (v: unknown): v is HeroId => typeof v === "string" && (HERO_IDS as readonly string[]).includes(v);

/** Heroes the picker shows. Both are always offered; needsFamilyClips can hide a future hero. */
export function availableHeroes(hasFamilyClips: boolean): Hero[] {
  return HERO_IDS.map((id) => HEROES[id]).filter((h) => !h.needsFamilyClips || hasFamilyClips);
}

/** The hero a call really uses: the saved choice if it is still offered, else the default. */
export function resolveHero(id: unknown, hasFamilyClips: boolean): Hero {
  const hero = isHeroId(id) ? HEROES[id] : HEROES[DEFAULT_HERO_ID];
  return availableHeroes(hasFamilyClips).includes(hero) ? hero : HEROES[DEFAULT_HERO_ID];
}

/**
 * The videos a hero may show in the call. The family hero uses the family's
 * clips; a hero with its own call clip shows it as a full scene.
 */
export function heroClips(hero: Hero, clips: Partial<Record<string, string>>): Partial<Record<string, string>> {
  if (hero.avatar === "family-clips") return clips;
  const own = hero.callClip && clips[hero.callClip];
  return own ? { "scene-idle": own } : {};
}

/**
 * The intro URL to play, or null when there is none. A public file is always
 * tried (the player falls back to the call if it is missing); a family clip
 * only when it is in the store.
 */
export function introUrl(hero: Hero, familyClips: Partial<Record<string, string>>): string | null {
  const v = hero.introVideo;
  if (v.source === "public") return v.src;
  if (v.source === "family-clip") return familyClips[v.kind] ?? null;
  return null;
}
