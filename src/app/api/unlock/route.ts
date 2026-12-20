import { NextResponse } from "next/server";
import { ACCESS_COOKIE, accessCode, accessToken, gateEnabled, safeEqual } from "@/lib/access/gate";
import { allow, clientIp } from "@/lib/server/rate-limit";

export async function POST(req: Request) {
  if (!gateEnabled()) return NextResponse.json({ ok: true });
  if (!allow(`unlock:${clientIp(req)}`, 10, 15 * 60 * 1000)) {
    return NextResponse.json({ error: "Твърде много опити. Опитай след 15 минути." }, { status: 429 });
  }
  const body = (await req.json().catch(() => null)) as { code?: unknown } | null;
  const code = typeof body?.code === "string" ? body.code.trim() : "";
  const expected = await accessToken(accessCode());
  if (!code || !safeEqual(await accessToken(code), expected)) {
    return NextResponse.json({ error: "Грешен код." }, { status: 401 });
  }
  const res = NextResponse.json({ ok: true });
  res.cookies.set(ACCESS_COOKIE, expected, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
  return res;
}
