"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Short video clips of the hero, picked by a parent. They are stored in this
 * browser's IndexedDB only: never uploaded, never sent to Gemini, never in the repo.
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
export const ONE_SHOT: ClipKind[] = ["wave", "celebrate"];
export const MAX_CLIP_BYTES = 30 * 1024 * 1024;

const DB = "cyh_hero_clips_v1";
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

const HINTS: Record<ClipKind, RegExp> = {
  idle: /idle|wait|stand|чака/i,
  talk: /talk|speak|говор/i,
  wave: /wave|hello|greet|мах/i,
  jump: /jump|alert|скач/i,
  think: /think|мисл/i,
  celebrate: /celebr|cheer|win|празн/i,
};

/** Puts each file in a slot: by a word in its name, else the next free slot in order. */
export function assignClips(files: File[]): { kind: ClipKind; file: File }[] {
  const out: { kind: ClipKind; file: File }[] = [];
  const used = new Set<ClipKind>();
  const rest: File[] = [];
  for (const file of files) {
    const hit = CLIP_KINDS.find((k) => !used.has(k) && HINTS[k].test(file.name));
    if (hit) {
      used.add(hit);
      out.push({ kind: hit, file });
    } else rest.push(file);
  }
  for (const file of rest) {
    const free = CLIP_KINDS.find((k) => !used.has(k));
    if (!free) break;
    used.add(free);
    out.push({ kind: free, file });
  }
  return out;
}

export function useHeroClips() {
  const [urls, setUrls] = useState<Partial<Record<ClipKind, string>>>({});
  const made = useRef<string[]>([]);

  const load = useCallback(async () => {
    try {
      const next: Partial<Record<ClipKind, string>> = {};
      for (const kind of CLIP_KINDS) {
        const blob = await run<Blob | undefined>("readonly", (s) => s.get(kind));
        if (blob) {
          const u = URL.createObjectURL(blob);
          made.current.push(u);
          next[kind] = u;
        }
      }
      setUrls(next);
    } catch {
      /* storage blocked: the still picture is used */
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read once from device storage after mount
    void load();
    const created = made.current;
    return () => created.forEach((u) => URL.revokeObjectURL(u));
  }, [load]);

  const choose = useCallback(
    async (kind: ClipKind, file: File) => {
      if (!file.type.startsWith("video/")) throw new Error("not-video");
      if (file.size > MAX_CLIP_BYTES) throw new Error("too-big");
      await run("readwrite", (s) => s.put(file, kind));
      await load();
    },
    [load],
  );

  const reset = useCallback(async () => {
    try {
      await run("readwrite", (s) => s.clear());
    } catch {
      /* ignore */
    }
    setUrls({});
  }, []);

  return { urls, hasAny: Boolean(urls.idle || urls.talk), choose, reset };
}
