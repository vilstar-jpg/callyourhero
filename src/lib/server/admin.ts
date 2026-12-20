import "server-only";
import { cookies } from "next/headers";
import { safeEqual } from "@/lib/access/gate";

/** The owner's admin panel: a second code (ADMIN_ACCESS_CODE), on top of the family gate. */
export const ADMIN_COOKIE = "cyh_admin";
export const adminCode = () => (process.env.ADMIN_ACCESS_CODE || "").trim();
export const adminEnabled = () => adminCode().length > 0;

export async function adminToken(code: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`callyourhero:admin:v1:${code}`));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

export async function isAdmin(): Promise<boolean> {
  if (!adminEnabled()) return false;
  const v = (await cookies()).get(ADMIN_COOKIE)?.value ?? "";
  return safeEqual(v, await adminToken(adminCode()));
}
