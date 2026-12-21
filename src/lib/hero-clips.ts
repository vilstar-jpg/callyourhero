"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Short video clips of the hero, picked once by a parent. They go to a private
 * server store (behind the family gate) or, if too big, stay in this browser's
 * IndexedDB. Never sent to Gemini, never in the repo.
 * "idle" loops while the hero listens, "talk" loops while the hero speaks.
 */
export const CLIP_KINDS = ["idle", "talk", "wave", "jump", "think", "celebrate"] as const;
export type ClipKind = (typeof CLIP_KINDS)[number];
export const CLIP_LABELS: Record<ClipKind, string> = {
  idle: "чака",
  talk: "говори",
  wave: "маха за поздрав",
  jump: "скача (тревога)",
  think: "мисли",
  celebrate: "празнува",
};
/** Played once, then the hero goes back to idle/talk. The others loop. */
export const ONE_SHOT: readonly string[] = ["wave", "celebrate", "scene-wave", "scene-celebrate", "scene-goodbye"];
/** Full-scene clips (hero + city in one video). When present they replace the hero and city layers. */
export const SCENE_KINDS = ["scene-idle", "scene-talk", "scene-wave", "scene-think", "scene-celebrate", "scene-alert", "scene-goodbye"] as const;
export type SceneKind = (typeof SCENE_KINDS)[number];
export const SCENE_LABELS: Record<SceneKind, string> = {
  "scene-idle": "чака",
  "scene-talk": "говори",
  "scene-wave": "поздрав",
  "scene-think": "мисли",
  "scene-celebrate": "празнува",
  "scene-alert": "тревога",
  "scene-goodbye": "сбогуване",
};
/** City background videos, one per scenario (private storage, like the hero clips). */
export const BG_KINDS = ["bg-city-rooftops", "bg-city-neon-night", "bg-city-bridge-builders"] as const;
export const BG_LABELS: Record<(typeof BG_KINDS)[number], string> = {
  "bg-city-rooftops": "покриви (залез)",
  "bg-city-neon-night": "неонова нощ",
  "bg-city-bridge-builders": "мост",
};
/** The family hero's first-call intro, played full-screen once (private storage, like the clips). */
export const INTRO_KINDS = ["intro"] as const;
export const INTRO_LABELS: Record<(typeof INTRO_KINDS)[number], string> = { intro: "интро преди първото обаждане" };
/** NeuroSpider's own first-call intro and the clip shown while it talks (private storage). */
export const NEURO_KINDS = ["intro-neurospider", "live-neurospider"] as const;
export const NEURO_LABELS: Record<(typeof NEURO_KINDS)[number], string> = {
  "intro-neurospider": "интро",
  "live-neurospider": "по време на разговора",
};
/** The NeuroSpider slot a file belongs to by its name, or null when it is not NeuroSpider's. */
export function neuroKind(fileName: string): (typeof NEURO_KINDS)[number] | null {
  if (!/neuro.?spider|невро.?спайдър/i.test(fileName)) return null;
  if (/intro|интро/i.test(fileName)) return "intro-neurospider";
  return /live|разговор/i.test(fileName) ? "live-neurospider" : null;
}
export const ALL_KINDS = [...CLIP_KINDS, ...SCENE_KINDS, ...BG_KINDS, ...INTRO_KINDS, ...NEURO_KINDS] as const;
export type AnyKind = (typeof ALL_KINDS)[number];
export const MAX_CLIP_BYTES = 30 * 1024 * 1024;

const DB = "cyh_hero_clips_v2";
const STORE = "clips";

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, mode);
    const req = fn(tx.objectStore(STORE));
    tx.oncomplete = () => {
      db.close();
      resolve(req.result);
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error);
    };
  });
}

const HINTS: Record<string, RegExp> = {
  rooftops: /roof|sunset|покрив|залез/i,
  "neon-night": /neon|night|нощ|неон/i,
  "bridge-builders": /bridge|мост/i,
  alert: /alert|тревог/i,
  goodbye: /goodbye|bye|сбогу/i,
  idle: /idle|wait|stand|чака/i,
  talk: /talk|speak|говор/i,
  wave: /wave|hello|greet|мах/i,
  jump: /jump|alert|скач|тревог/i,
  think: /think|мисл/i,
  celebrate: /celebr|cheer|win|празн/i,
};

/** Puts each file in a slot: by a word in its name, else the next free slot in order. */
export function assignClips<K extends AnyKind = ClipKind>(files: File[], kinds: readonly K[] = CLIP_KINDS as unknown as readonly K[]): { kind: K; file: File }[] {
  const out: { kind: K; file: File }[] = [];
  const used = new Set<K>();
  const rest: File[] = [];
  for (const file of files) {
    const hit = kinds.find((k) => !used.has(k) && HINTS[k.replace(/^(scene-|bg-city-)/, "")]?.test(file.name));
    if (hit) {
      used.add(hit);
      out.push({ kind: hit, file });
    } else rest.push(file);
  }
  for (const file of rest) {
    const free = kinds.find((k) => !used.has(k));
    if (!free) break;
    used.add(free);
    out.push({ kind: free, file });
  }
  return out;
}

/** Largest clip the server accepts (Vercel request bodies stop at 4.5 MB). */
export const MAX_SERVER_BYTES = 4_400_000;

export function useHeroClips() {
  const [urls, setUrls] = useState<Partial<Record<AnyKind, string>>>({});
  const [ready, setReady] = useState(false);
  const made = useRef<string[]>([]);

  const load = useCallback(async () => {
    const next: Partial<Record<AnyKind, string>> = {};
    try {
      // Server clips first: private storage, the same on every device that holds the family link.
      const res = await fetch("/api/clips", { cache: "no-store" });
      if (res.ok) {
        const { clips } = (await res.json()) as { clips: Partial<Record<AnyKind, number>> };
        for (const kind of ALL_KINDS) if (clips[kind]) next[kind] = `/api/clips/${kind}?v=${clips[kind]}`;
      }
    } catch {
      /* offline: fall through to this device's own clips */
    }
    try {
      for (const kind of ALL_KINDS) {
        if (next[kind]) continue;
        const blob = await run<Blob | undefined>("readonly", (s) => s.get(kind));
        if (blob) {
          const u = URL.createObjectURL(blob);
          made.current.push(u);
          next[kind] = u;
        }
      }
    } catch {
      /* device storage blocked */
    }
    setUrls(next);
    setReady(true);
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read once from server and device storage after mount
    void load();
    const created = made.current;
    return () => created.forEach((u) => URL.revokeObjectURL(u));
  }, [load]);

  /** Uploads to the private server store; a clip too big for that stays on this device only. */
  const choose = useCallback(
    async (kind: AnyKind, file: File): Promise<"server" | "device"> => {
      if (!file.type.startsWith("video/")) throw new Error("not-video");
      let where: "server" | "device" = "device";
      if (file.size <= MAX_SERVER_BYTES) {
        const res = await fetch(`/api/clips/${kind}`, { method: "PUT", headers: { "Content-Type": file.type }, body: file });
        if (res.ok) where = "server";
      }
      if (where === "device") {
        if (file.size > MAX_CLIP_BYTES) throw new Error("too-big");
        await run("readwrite", (s) => s.put(file, kind));
      }
      await load();
      return where;
    },
    [load],
  );

  const reset = useCallback(async () => {
    await Promise.all(ALL_KINDS.map((k) => fetch(`/api/clips/${k}`, { method: "DELETE" }).catch(() => null)));
    try {
      await run("readwrite", (s) => s.clear());
    } catch {
      /* ignore */
    }
    await load();
  }, [load]);

  return { urls, ready, hasAny: Boolean(urls.idle || urls.talk),
    hasScene: Boolean(urls["scene-idle"] || urls["scene-talk"]), choose, reset };
}
