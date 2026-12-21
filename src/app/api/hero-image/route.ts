import { NextResponse, type NextRequest } from "next/server";
import { MAX_PORTRAIT_BYTES, readPortrait, removePortrait, savePortrait } from "@/lib/server/portrait";

export const dynamic = "force-dynamic";

const PRIVATE = { "Cache-Control": "private, max-age=3600", "X-Content-Type-Options": "nosniff" };

/** The parent's hero portrait. The family gate in the proxy protects every method. */
export async function GET() {
  let p;
  try {
    p = await readPortrait();
  } catch {
    return new NextResponse(null, { status: 502 });
  }
  if (!p) return new NextResponse(null, { status: 404 });
  return new NextResponse(Buffer.from(p.data), {
    headers: { ...PRIVATE, "Content-Type": p.type, "Content-Length": String(p.data.byteLength), "X-Hero-Version": String(p.at) },
  });
}

/** Upload: raw JPEG body, already resized in the browser (which also strips EXIF/GPS). */
export async function PUT(req: NextRequest) {
  if ((req.headers.get("content-type") ?? "") !== "image/jpeg") return NextResponse.json({ error: "not-jpeg" }, { status: 415 });
  const data = new Uint8Array(await req.arrayBuffer());
  if (data.byteLength === 0) return NextResponse.json({ error: "empty" }, { status: 400 });
  if (data.byteLength > MAX_PORTRAIT_BYTES) return NextResponse.json({ error: "too-big" }, { status: 413 });
  // JPEG magic bytes, so only a real JPEG is ever served back as one.
  if (data[0] !== 0xff || data[1] !== 0xd8 || data[2] !== 0xff) return NextResponse.json({ error: "not-jpeg" }, { status: 415 });
  try {
    await savePortrait(data);
  } catch {
    return NextResponse.json({ error: "storage" }, { status: 502 });
  }
  return NextResponse.json({ ok: true });
}

export async function DELETE() {
  try {
    await removePortrait();
  } catch {
    return NextResponse.json({ error: "storage" }, { status: 502 });
  }
  return NextResponse.json({ ok: true });
}
