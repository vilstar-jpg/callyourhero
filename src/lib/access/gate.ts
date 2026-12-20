/**
 * Optional family access gate. When SITE_ACCESS_CODE is set, every page and
 * API needs a cookie proving the visitor typed the code; when it is unset the
 * site stays open. Web Crypto only, so it runs in the proxy and route handlers.
 */
export const ACCESS_COOKIE = "cyh_access";

export function accessCode(): string {
  return (process.env.SITE_ACCESS_CODE || "").trim();
}

export function gateEnabled(): boolean {
  return accessCode().length > 0;
}

/** Cookie value: SHA-256 of a fixed label plus the code, hex. Never the code itself. */
export async function accessToken(code: string): Promise<string> {
  const data = new TextEncoder().encode(`callyourhero:v1:${code}`);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

export function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function hasAccess(cookieValue: string | undefined): Promise<boolean> {
  if (!gateEnabled()) return true;
  if (!cookieValue) return false;
  return safeEqual(cookieValue, await accessToken(accessCode()));
}
