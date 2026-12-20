import { NextResponse } from "next/server";
import { isCallId, logEnd } from "@/lib/server/calllog";

/** The browser reports how a call ended (duration and reason only). */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (!isCallId(id)) return NextResponse.json({ error: "bad-id" }, { status: 400 });
  const b = (await req.json().catch(() => null)) as { durationSec?: unknown; reason?: unknown } | null;
  const d = Number(b?.durationSec);
  if (!Number.isFinite(d)) return NextResponse.json({ error: "bad-body" }, { status: 400 });
  await logEnd(id, d, typeof b?.reason === "string" ? b.reason.replace(/[^a-z-]/gi, "") : "unknown");
  return NextResponse.json({ ok: true });
}
