import { NextResponse } from "next/server";
import { ADMIN_COOKIE, adminCode, adminEnabled, adminToken } from "@/lib/server/admin";
import { safeEqual } from "@/lib/access/gate";
import { allow, clientIp } from "@/lib/server/rate-limit";

export async function POST(req: Request) {
  if (!adminEnabled()) return NextResponse.json({ error: "disabled" }, { status: 503 });
  if (!allow(`admin-login:${clientIp(req)}`, 8, 15 * 60 * 1000)) {
    return NextResponse.json({ error: "Твърде много опити." }, { status: 429 });
  }
  const body = (await req.json().catch(() => null)) as { code?: unknown } | null;
  const code = typeof body?.code === "string" ? body.code.trim() : "";
  if (!safeEqual(await adminToken(code), await adminToken(adminCode()))) {
    return NextResponse.json({ error: "Грешен код." }, { status: 401 });
  }
  const res = NextResponse.json({ ok: true });
  res.cookies.set(ADMIN_COOKIE, await adminToken(adminCode()), {
    httpOnly: true, secure: true, sameSite: "strict", path: "/", maxAge: 60 * 60 * 24 * 30,
  });
  return res;
}
