import { NextResponse, type NextRequest } from "next/server";
import { ACCESS_COOKIE, accessCode, accessToken, gateEnabled, safeEqual } from "@/lib/access/gate";
import { allow, clientIp } from "@/lib/server/rate-limit";

/**
 * The family QR code points here: /go?t=<token>. The token is the same SHA-256 value the
 * unlock cookie holds (never the access code itself). A match sets the cookie and opens
 * the call screen, so nobody has to type the code. Anyone holding the QR has access.
 */
export async function GET(req: NextRequest) {
  const home = new URL("/", req.url);
  if (!gateEnabled()) return NextResponse.redirect(home);
  const t = req.nextUrl.searchParams.get("t") ?? "";
  if (!allow(`go:${clientIp(req)}`, 10, 15 * 60 * 1000) || !t || !safeEqual(t, await accessToken(accessCode()))) {
    return NextResponse.redirect(new URL("/unlock", req.url));
  }
  const res = NextResponse.redirect(home);
  res.cookies.set(ACCESS_COOKIE, t, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 90,
  });
  res.headers.set("Referrer-Policy", "no-referrer");
  return res;
}
