import { del, get, list, put } from "@vercel/blob";

/**
 * Optional video clips for the character. Production clips live only in a
 * private Vercel Blob store; local development can use an in-memory map.
 * No third-party or unverified video assets are bundled in the public repo.
 */
export const HERO_KINDS = ["idle", "talk", "wave", "jump", "think", "celebrate"] as const;
export const SCENE_KINDS = ["scene-idle", "scene-talk", "scene-wave", "scene-think", "scene-celebrate", "scene-alert", "scene-goodbye"] as const;
export const BG_KINDS = ["bg-city-rooftops", "bg-city-neon-night", "bg-city-bridge-builders"] as const;
/** The family hero's first-call intro. */
export const INTRO_KINDS = ["intro"] as const;
/** NeuroSpider's own first-call intro and the clip shown while it talks. */
export const NEURO_KINDS = ["intro-neurospider", "live-neurospider"] as const;
export const KINDS = [...HERO_KINDS, ...SCENE_KINDS, ...BG_KINDS, ...INTRO_KINDS, ...NEURO_KINDS] as const;
export type Kind = (typeof KINDS)[number];
export const isKind = (v: string): v is Kind => (KINDS as readonly string[]).includes(v);

/** Vercel Functions accept request bodies up to 4.5 MB. */
export const MAX_UPLOAD_BYTES = 4_400_000;

const blobOn = () => Boolean(process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID);
const CLIP_NAMESPACE = "clips/neurospider-v2/";
const path = (k: Kind) => `${CLIP_NAMESPACE}${k}.mp4`;

type Mem = Map<Kind, { data: Uint8Array; type: string; at: number }>;
const g = globalThis as unknown as { __cyhClips?: Mem };
const mem = (): Mem => (g.__cyhClips ??= new Map());

/** Which clips exist in private server storage, with a version for cache busting. */
export async function listClips(): Promise<Partial<Record<Kind, number>>> {
  const out: Partial<Record<Kind, number>> = {};
  if (!blobOn()) {
    for (const [k, v] of mem()) out[k] = v.at;
    return out;
  }
  const res = await list({ prefix: CLIP_NAMESPACE });
  for (const b of res.blobs) {
    const k = b.pathname.replace(CLIP_NAMESPACE, "").replace(/\.mp4$/, "");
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
  if (r && r.statusCode === 200) {
    return { data: new Uint8Array(await new Response(r.stream).arrayBuffer()), type: "video/mp4" };
  }
  return null;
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
