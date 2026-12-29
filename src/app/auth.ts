import { createHash, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";

export const SESSION_COOKIE = "pagos_admin";
export function hasAdminCredentials() {
  return Boolean(process.env.ADMIN_USER && process.env.ADMIN_PASSWORD && process.env.SESSION_SECRET);
}
export function credentialsMatch(username: string, password: string) {
  const expectedUser = process.env.ADMIN_USER ?? "";
  const expectedPassword = process.env.ADMIN_PASSWORD ?? "";
  const equal = (left: string, right: string) => {
    const a = createHash("sha256").update(left).digest();
    const b = createHash("sha256").update(right).digest();
    return timingSafeEqual(a, b);
  };
  return hasAdminCredentials() && equal(username, expectedUser) && equal(password, expectedPassword);
}
export async function isAdmin() {
  if (!hasAdminCredentials()) return false;
  const store = await cookies();
  const secret = process.env.SESSION_SECRET!;
  const expected = createHash("sha256").update(secret).digest("hex");
  const actual = store.get(SESSION_COOKIE)?.value ?? "";
  return actual.length === expected.length && timingSafeEqual(Buffer.from(actual), Buffer.from(expected));
}
export function unauthorized() {
  return NextResponse.json({ error: "No autorizado" }, { status: 401 });
}
