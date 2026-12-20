import { NextResponse } from "next/server";
import { adminEnabled, isAdmin } from "@/lib/server/admin";
import { listCalls } from "@/lib/server/calllog";
import { listClips } from "@/lib/server/clips";
import { env } from "@/lib/server/env";

export const dynamic = "force-dynamic";

export async function GET() {
  if (!adminEnabled()) return NextResponse.json({ error: "disabled" }, { status: 503 });
  if (!(await isAdmin())) return NextResponse.json({ error: "login" }, { status: 401 });
  const [calls, clips] = await Promise.all([listCalls(), listClips().catch(() => ({}))]);
  const rate = Number(process.env.LIVE_COST_PER_MIN_EUR || "");
  return NextResponse.json(
    {
      calls,
      clips,
      limits: { callsPerDay: env.callsPerDay(), callsPerHour: env.callsPerHour(), maxCallMinutes: env.maxCallMinutes() },
      costPerMinEur: Number.isFinite(rate) && rate > 0 ? rate : null,
      gate: Boolean(process.env.SITE_ACCESS_CODE),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
