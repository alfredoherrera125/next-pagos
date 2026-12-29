import { cookies } from "next/headers";
import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { credentialsMatch, SESSION_COOKIE } from "../../auth";
export async function POST(request: Request) {
  const body = await request.json().catch(() => null) as { username?: string; password?: string } | null;
  if (!body || !credentialsMatch(body.username ?? "", body.password ?? "")) return NextResponse.json({ error: "Usuario o contraseña incorrectos. Verifica la configuración del servidor." }, { status: 401 });
  const store = await cookies();
  store.set(SESSION_COOKIE, createHash("sha256").update(process.env.SESSION_SECRET!).digest("hex"), { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "strict", path: "/", maxAge: 43200 });
  return NextResponse.json({ ok: true });
}

