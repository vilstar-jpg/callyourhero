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

/** Largest clip the server accepts (Vercel request bodies stop at 4.5 MB). */
export const MAX_SERVER_BYTES = 4_400_000;

export function useHeroClips() {
  const [urls, setUrls] = useState<Partial<Record<ClipKind, string>>>({});
  const [ready, setReady] = useState(false);
  const made = useRef<string[]>([]);

  const load = useCallback(async () => {
    const next: Partial<Record<ClipKind, string>> = {};
    try {
      // Server clips first: private storage, the same on every device that holds the family link.
      const res = await fetch("/api/clips", { cache: "no-store" });
      if (res.ok) {
        const { clips } = (await res.json()) as { clips: Partial<Record<ClipKind, number>> };
        for (const kind of CLIP_KINDS) if (clips[kind]) next[kind] = `/api/clips/${kind}?v=${clips[kind]}`;
      }
    } catch {
      /* offline: fall through to this device's own clips */
    }
    try {
      for (const kind of CLIP_KINDS) {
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
    async (kind: ClipKind, file: File): Promise<"server" | "device"> => {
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
    await Promise.all(CLIP_KINDS.map((k) => fetch(`/api/clips/${k}`, { method: "DELETE" }).catch(() => null)));
    try {
      await run("readwrite", (s) => s.clear());
    } catch {
      /* ignore */
    }
    await load();
  }, [load]);

  return { urls, ready, hasAny: Boolean(urls.idle || urls.talk), choose, reset };
}
