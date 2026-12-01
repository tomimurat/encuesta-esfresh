import { NextResponse } from "next/server";
import { headers } from "next/headers";
import bcrypt from "bcryptjs";
import { getDb } from "@/lib/db";
import { clientIp, hashIp } from "@/lib/auth";
import { SESSION_COOKIE, SESSION_MAX_AGE, signSession, type Role } from "@/lib/session";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const username = String(body.username ?? "").trim().toLowerCase();
  const password = String(body.password ?? "");
  if (!username || !password) return NextResponse.json({ error: "Completá usuario y contraseña." }, { status: 400 });

  const db = await getDb();
  const ip = hashIp(clientIp(await headers()));
  const attempts = await db.query<{ n: string }>(
    "SELECT count(*)::text AS n FROM login_attempts WHERE ip_hash = $1 AND created_at > now() - interval '15 minutes'",
    [ip],
  );
  if (Number(attempts.rows[0].n) >= 8) {
    return NextResponse.json({ error: "Demasiados intentos fallidos. Esperá 15 minutos." }, { status: 429 });
  }

  const { rows } = await db.query<{ id: number; username: string; name: string; password_hash: string; role: Role; active: boolean }>(
    "SELECT id, username, name, password_hash, role, active FROM staff_users WHERE username = $1",
    [username],
  );
  const u = rows[0];
  const valid = !!u && u.active && (await bcrypt.compare(password, u.password_hash));
  if (!valid) {
    await db.query("INSERT INTO login_attempts (ip_hash) VALUES ($1)", [ip]);
    return NextResponse.json({ error: "Usuario o contraseña incorrectos." }, { status: 401 });
  }

  const token = await signSession({ uid: u.id, username: u.username, name: u.name, role: u.role });
  const res = NextResponse.json({ redirectTo: u.role === "caja" ? "/panel/premios" : "/panel" });
  res.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: SESSION_MAX_AGE,
    path: "/",
  });
  return res;
}
