import { NextResponse, type NextRequest } from "next/server";
import { ACCESS_COOKIE, gateEnabled, hasAccess } from "@/lib/access/gate";

const OPEN_PATHS = [
  "/unlock", "/api/unlock", "/go", "/manifest.webmanifest", "/icon.png", "/apple-icon.png",
  "/privacy",
];

/** Family media and admin data. Never served by a hosted deployment that has no access code. */
const PRIVATE_API = ["/api/clips", "/api/hero-image", "/api/admin", "/api/calls"];

export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (!gateEnabled()) {
    // Fail closed on Vercel: preview deployments get the Blob token but not SITE_ACCESS_CODE,
    // and their URLs are posted on the public repo, so without a code they must not reach private data.
    if (process.env.VERCEL && PRIVATE_API.some((p) => pathname === p || pathname.startsWith(`${p}/`))) {
      return NextResponse.json({ error: "Липсва код за достъп на тази среда." }, { status: 403 });
    }
    return NextResponse.next();
  }
  if (OPEN_PATHS.includes(pathname)) return NextResponse.next();
  if (await hasAccess(req.cookies.get(ACCESS_COOKIE)?.value)) return NextResponse.next();

  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "Нужен е код за достъп." }, { status: 401 });
  }
  const url = req.nextUrl.clone();
  url.pathname = "/unlock";
  url.search = "";
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
