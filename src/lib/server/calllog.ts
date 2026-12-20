import "server-only";
import { get, list, put } from "@vercel/blob";

/**
 * Call metadata for the owner's admin panel. Only facts about the call: when, how long,
 * demo or live, which scene, how it ended. Never audio, never a transcript, no child details.
 */
export type CallRecord = {
  id: string;
  startedAt: string;
  mode: "demo" | "live";
  templateId: string;
  templateName: string;
  maxMinutes: number;
  durationSec: number | null;
  endReason: string | null;
};

const blobOn = () => Boolean(process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID);
const g = globalThis as unknown as { __cyhCalls?: Map<string, CallRecord> };
const mem = () => (g.__cyhCalls ??= new Map());
const path = (id: string) => `calls/${id}.json`;
const ID = /^[0-9a-f-]{36}$/;
export const isCallId = (v: string) => ID.test(v);

async function save(rec: CallRecord) {
  if (!blobOn()) {
    mem().set(rec.id, rec);
    return;
  }
  await put(path(rec.id), JSON.stringify(rec), {
    access: "private",
    addRandomSuffix: false,
    allowOverwrite: true,
    contentType: "application/json",
  });
}

async function read(id: string): Promise<CallRecord | null> {
  if (!blobOn()) return mem().get(id) ?? null;
  const r = await get(path(id), { access: "private", useCache: false });
  if (!r || r.statusCode !== 200) return null;
  return JSON.parse(await new Response(r.stream).text()) as CallRecord;
}

export async function logStart(rec: Omit<CallRecord, "startedAt" | "durationSec" | "endReason">) {
  try {
    await save({ ...rec, startedAt: new Date().toISOString(), durationSec: null, endReason: null });
  } catch (e) {
    console.error("[calllog] start failed", e);
  }
}

export async function logEnd(id: string, durationSec: number, endReason: string) {
  try {
    const rec = await read(id);
    if (!rec || rec.durationSec !== null) return; // unknown call, or already closed
    const max = rec.maxMinutes * 60 + 180;
    await save({ ...rec, durationSec: Math.max(0, Math.min(Math.round(durationSec), max)), endReason: endReason.slice(0, 24) });
  } catch (e) {
    console.error("[calllog] end failed", e);
  }
}

/** Newest first, at most `limit`. */
export async function listCalls(limit = 200): Promise<CallRecord[]> {
  if (!blobOn()) return [...mem().values()].sort((a, b) => b.startedAt.localeCompare(a.startedAt)).slice(0, limit);
  const res = await list({ prefix: "calls/", limit: 1000 });
  const newest = res.blobs.sort((a, b) => +new Date(b.uploadedAt) - +new Date(a.uploadedAt)).slice(0, limit);
  const out = await Promise.all(
    newest.map(async (b) => {
      try {
        const r = await get(b.pathname, { access: "private", useCache: false });
        if (!r || r.statusCode !== 200) return null;
        return JSON.parse(await new Response(r.stream).text()) as CallRecord;
      } catch {
        return null;
      }
    }),
  );
  return out.filter((x): x is CallRecord => x !== null).sort((a, b) => b.startedAt.localeCompare(a.startedAt));
}
