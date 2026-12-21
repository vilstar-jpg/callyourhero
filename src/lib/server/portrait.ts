import { del, get, put } from "@vercel/blob";

/**
 * The hero's portrait, chosen once by the parent at /setup. Like the clips it lives only in the
 * private Blob store (never in the repo, never public) and is served through the family gate.
 * Without a Blob token (local development) an in-memory value stands in.
 */
export const MAX_PORTRAIT_BYTES = 1_500_000;
const PATH = "hero/neurospider-v2/portrait.jpg";

const blobOn = () => Boolean(process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID);
type Portrait = { data: Uint8Array; type: string; at: number };
const g = globalThis as unknown as { __cyhPortrait?: Portrait | null };

export async function readPortrait(): Promise<Portrait | null> {
  if (!blobOn()) return g.__cyhPortrait ?? null;
  const r = await get(PATH, { access: "private" });
  if (!r || r.statusCode !== 200) return null;
  const data = new Uint8Array(await new Response(r.stream).arrayBuffer());
  return { data, type: "image/jpeg", at: new Date(r.blob.uploadedAt).getTime() };
}

export async function savePortrait(data: Uint8Array): Promise<void> {
  if (!blobOn()) {
    g.__cyhPortrait = { data, type: "image/jpeg", at: Date.now() };
    return;
  }
  await put(PATH, Buffer.from(data), { access: "private", addRandomSuffix: false, allowOverwrite: true, contentType: "image/jpeg" });
}

export async function removePortrait(): Promise<void> {
  if (!blobOn()) {
    g.__cyhPortrait = null;
    return;
  }
  await del(PATH);
}
