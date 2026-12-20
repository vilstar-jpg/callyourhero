import { del, get, list, put } from "@vercel/blob";

/**
 * Private storage for the hero's video clips. In production they live in a
 * private Vercel Blob store (never in the repo, never public). Without a Blob
 * token (local development) a small in-memory map stands in.
 */
export const HERO_KINDS = ["idle", "talk", "wave", "jump", "think", "celebrate"] as const;
/** Full-scene clips: the hero already inside the city, one video per moment. */
export const SCENE_KINDS = ["scene-idle", "scene-talk", "scene-wave", "scene-think", "scene-celebrate", "scene-alert", "scene-goodbye"] as const;
/** City background videos, one per scenario template. */
export const BG_KINDS = ["bg-city-rooftops", "bg-city-neon-night", "bg-city-bridge-builders"] as const;
export const KINDS = [...HERO_KINDS, ...SCENE_KINDS, ...BG_KINDS] as const;
export type Kind = (typeof KINDS)[number];
export const isKind = (v: string): v is Kind => (KINDS as readonly string[]).includes(v);

/** Vercel Functions accept request bodies up to 4.5 MB. */
export const MAX_UPLOAD_BYTES = 4_400_000;

const blobOn = () => Boolean(process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID);
const path = (k: Kind) => `clips/${k}.mp4`;

type Mem = Map<Kind, { data: Uint8Array; type: string; at: number }>;
const g = globalThis as unknown as { __cyhClips?: Mem };
const mem = (): Mem => (g.__cyhClips ??= new Map());

/** Which clips exist, with a version number that changes when one is replaced. */
export async function listClips(): Promise<Partial<Record<Kind, number>>> {
  const out: Partial<Record<Kind, number>> = {};
  if (!blobOn()) {
    for (const [k, v] of mem()) out[k] = v.at;
    return out;
  }
  const res = await list({ prefix: "clips/" });
  for (const b of res.blobs) {
    const k = b.pathname.replace(/^clips\//, "").replace(/\.mp4$/, "");
    if (isKind(k)) out[k] = new Date(b.uploadedAt).getTime();
  }
  return out;
}

export async function readClip(k: Kind): Promise<{ data: Uint8Array; type: string } | null> {
  if (!blobOn()) {
    const v = mem().get(k);
    return v ? { data: v.data, type: v.type } : null;
  }
  const r = await get(path(k), { access: "private" });
  if (!r || r.statusCode !== 200) return null;
  return { data: new Uint8Array(await new Response(r.stream).arrayBuffer()), type: "video/mp4" };
}

export async function saveClip(k: Kind, data: Uint8Array): Promise<void> {
  if (!blobOn()) {
    mem().set(k, { data, type: "video/mp4", at: Date.now() });
    return;
  }
  await put(path(k), Buffer.from(data), {
    access: "private",
    addRandomSuffix: false,
    allowOverwrite: true,
    contentType: "video/mp4",
  });
}

export async function removeClip(k: Kind): Promise<void> {
  if (!blobOn()) {
    mem().delete(k);
    return;
  }
  await del(path(k));
}
