import { NextResponse, type NextRequest } from "next/server";
import { isKind, MAX_UPLOAD_BYTES, readClip, removeClip, saveClip } from "@/lib/server/clips";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ kind: string }> };
const PRIVATE = { "Cache-Control": "private, max-age=3600", "Accept-Ranges": "bytes", "X-Content-Type-Options": "nosniff" };

/** Streams one clip with HTTP Range support (iOS Safari will not play video without it). */
export async function GET(req: NextRequest, ctx: Ctx) {
  const { kind } = await ctx.params;
  if (!isKind(kind)) return new NextResponse(null, { status: 404 });
  const clip = await readClip(kind);
  if (!clip) return new NextResponse(null, { status: 404 });
  const size = clip.data.byteLength;
  const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get("range") ?? "");
  if (m && (m[1] || m[2])) {
    let start = m[1] ? Number(m[1]) : size - Number(m[2]);
    let end = m[1] && m[2] ? Number(m[2]) : size - 1;
    start = Math.max(0, start);
    end = Math.min(size - 1, end);
    if (start > end || start >= size) {
      return new NextResponse(null, { status: 416, headers: { "Content-Range": `bytes */${size}` } });
    }
    return new NextResponse(Buffer.from(clip.data.subarray(start, end + 1)), {
      status: 206,
      headers: { ...PRIVATE, "Content-Type": clip.type, "Content-Range": `bytes ${start}-${end}/${size}`, "Content-Length": String(end - start + 1) },
    });
  }
  return new NextResponse(Buffer.from(clip.data), {
    headers: { ...PRIVATE, "Content-Type": clip.type, "Content-Length": String(size) },
  });
}

/** Upload (raw body, mp4, up to ~4.4 MB). The family gate in the proxy protects this. */
export async function PUT(req: NextRequest, ctx: Ctx) {
  const { kind } = await ctx.params;
  if (!isKind(kind)) return NextResponse.json({ error: "unknown-kind" }, { status: 404 });
  const type = req.headers.get("content-type") ?? "";
  if (!type.startsWith("video/")) return NextResponse.json({ error: "not-video" }, { status: 415 });
  const data = new Uint8Array(await req.arrayBuffer());
  if (data.byteLength === 0) return NextResponse.json({ error: "empty" }, { status: 400 });
  if (data.byteLength > MAX_UPLOAD_BYTES) return NextResponse.json({ error: "too-big" }, { status: 413 });
  try {
    await saveClip(kind, data);
  } catch {
    return NextResponse.json({ error: "storage" }, { status: 502 });
  }
  return NextResponse.json({ ok: true });
}

export async function DELETE(_req: NextRequest, ctx: Ctx) {
  const { kind } = await ctx.params;
  if (!isKind(kind)) return NextResponse.json({ error: "unknown-kind" }, { status: 404 });
  try {
    await removeClip(kind);
  } catch {
    return NextResponse.json({ error: "storage" }, { status: 502 });
  }
  return NextResponse.json({ ok: true });
}
