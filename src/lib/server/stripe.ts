import { findPlan } from "@/lib/plans";

/** Only Stripe TEST keys are accepted. A live key is ignored on purpose until the owner opts in. */
export function stripeTestKey(): string | null {
  const k = (process.env.STRIPE_SECRET_KEY ?? "").trim();
  return k.startsWith("sk_test_") ? k : null;
}

export function checkoutBody(planId: string, origin: string): URLSearchParams | null {
  const plan = findPlan(planId);
  if (!plan) return null;
  const b = new URLSearchParams();
  b.set("mode", "payment");
  b.set("locale", "bg");
  b.set("success_url", `${origin}/checkout/success`);
  b.set("cancel_url", `${origin}/checkout/cancel`);
  b.set("line_items[0][quantity]", "1");
  b.set("line_items[0][price_data][currency]", "eur");
  b.set("line_items[0][price_data][unit_amount]", String(plan.priceCents));
  b.set("line_items[0][price_data][product_data][name]", `CallYourHero · ${plan.name}`);
  b.set("metadata[plan]", plan.id);
  return b;
}
