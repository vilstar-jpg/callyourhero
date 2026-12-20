import { NextResponse, type NextRequest } from "next/server";
import { checkoutBody, stripeTestKey } from "@/lib/server/stripe";
import { allow, clientIp } from "@/lib/server/rate-limit";

export async function POST(req: NextRequest) {
  if (!allow(`checkout:${clientIp(req)}`, 10, 15 * 60 * 1000)) {
    return NextResponse.json({ error: "Твърде много опити. Опитай по-късно." }, { status: 429 });
  }
  const key = stripeTestKey();
  if (!key) {
    return NextResponse.json({ error: "Плащането още не е включено (тестов режим не е настроен)." }, { status: 503 });
  }
  const { plan } = (await req.json().catch(() => ({}))) as { plan?: string };
  const body = checkoutBody(String(plan ?? ""), req.nextUrl.origin);
  if (!body) return NextResponse.json({ error: "Непознат пакет." }, { status: 400 });

  const res = await fetch("https://api.stripe.com/v1/checkout/sessions", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/x-www-form-urlencoded" },
    body,
  }).catch(() => null);
  const data = (await res?.json().catch(() => null)) as { url?: string } | null;
  if (!res?.ok || !data?.url) {
    return NextResponse.json({ error: "Плащането не успя да започне. Опитай пак." }, { status: 502 });
  }
  return NextResponse.json({ url: data.url });
}
