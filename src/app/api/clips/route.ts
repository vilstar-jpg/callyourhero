import { NextResponse } from "next/server";
import { listClips } from "@/lib/server/clips";

export const dynamic = "force-dynamic";

/** Which hero clips are stored on the server (behind the family gate). */
export async function GET() {
  try {
    return NextResponse.json({ clips: await listClips() }, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return NextResponse.json({ clips: {} });
  }
}
