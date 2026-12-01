import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createHash } from "crypto";
import { getDb } from "./db";
import { SESSION_COOKIE, verifySession, type Role, type Session } from "./session";

export async function getSession(): Promise<Session | null> {
  const store = await cookies();
  const s = await verifySession(store.get(SESSION_COOKIE)?.value);
  if (!s) return null;
  // Verifica que el usuario siga activo (por si lo desactivaron)
  const db = await getDb();
  const { rows } = await db.query<{ active: boolean; role: Role }>(
    "SELECT active, role FROM staff_users WHERE id = $1",
    [s.uid],
  );
  if (!rows[0]?.active) return null;
  return { ...s, role: rows[0].role };
}

/** Para páginas del panel: exige sesión y (opcional) un rol. */
export async function requireSession(role?: Role): Promise<Session> {
  const s = await getSession();
  if (!s) redirect("/panel/login");
  if (role && s.role !== role) redirect(s.role === "caja" ? "/panel/premios" : "/panel");
  return s;
}

export function hashIp(ip: string | null | undefined) {
  const salt = process.env.IP_SALT || "esfresh-ip-salt-dev";
  return createHash("sha256").update(`${salt}:${ip ?? "?"}`).digest("hex").slice(0, 32);
}

export function clientIp(headers: Headers) {
  return headers.get("x-forwarded-for")?.split(",")[0].trim() || headers.get("x-real-ip") || "local";
}
