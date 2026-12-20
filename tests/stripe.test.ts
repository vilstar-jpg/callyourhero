import { afterEach, describe, expect, it } from "vitest";
import { checkoutBody, stripeTestKey } from "@/lib/server/stripe";

afterEach(() => {
  delete process.env.STRIPE_SECRET_KEY;
});

describe("stripe test-mode guard", () => {
  it("accepts only sk_test_ keys", () => {
    process.env.STRIPE_SECRET_KEY = "sk_live_abc";
    expect(stripeTestKey()).toBeNull();
    process.env.STRIPE_SECRET_KEY = "sk_test_abc";
    expect(stripeTestKey()).toBe("sk_test_abc");
  });
  it("builds a checkout body from a known plan only", () => {
    expect(checkoutBody("nope", "https://x.test")).toBeNull();
    const b = checkoutBody("family", "https://x.test")!;
    expect(b.get("line_items[0][price_data][unit_amount]")).toBe("1490");
    expect(b.get("success_url")).toBe("https://x.test/checkout/success");
  });
});
