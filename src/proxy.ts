import { NextResponse, type NextRequest } from "next/server";
import { ACCESS_COOKIE, gateEnabled, hasAccess } from "@/lib/access/gate";

const OPEN_PATHS = [
  "/unlock", "/api/unlock", "/go", "/manifest.webmanifest", "/icon.png", "/apple-icon.png",
  // public sales site
  "/welcome", "/privacy", "/terms", "/imprint", "/api/checkout", "/checkout/success", "/checkout/cancel",
];

export async function proxy(req: NextRequest) {
  if (!gateEnabled()) return NextResponse.next();
  const { pathname } = req.nextUrl;
  if (OPEN_PATHS.includes(pathname)) return NextResponse.next();
  if (await hasAccess(req.cookies.get(ACCESS_COOKIE)?.value)) return NextResponse.next();

  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "Нужен е код за достъп." }, { status: 401 });
  }
  const url = req.nextUrl.clone();
  // Visitors without the family code land on the public sales page; the code form is one click away.
  url.pathname = pathname === "/" ? "/welcome" : "/unlock";
  url.search = "";
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
