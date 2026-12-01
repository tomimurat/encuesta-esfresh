import { SignJWT, jwtVerify } from "jose";

// Archivo sin dependencias de Node: lo usa también el middleware (edge).

export type Role = "admin" | "caja";
export interface Session {
  uid: number;
  username: string;
  name: string;
  role: Role;
}

export const SESSION_COOKIE = "esf_session";
const MAX_AGE = 60 * 60 * 12; // 12 h

function secret() {
  const s = process.env.SESSION_SECRET;
  if (!s) {
    if (process.env.VERCEL) throw new Error("Falta SESSION_SECRET en las variables de entorno.");
    return new TextEncoder().encode("dev-secret-solo-para-desarrollo-local-0123456789");
  }
  return new TextEncoder().encode(s);
}

export async function signSession(s: Session) {
  return new SignJWT({ ...s })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${MAX_AGE}s`)
    .sign(secret());
}

export async function verifySession(token: string | undefined): Promise<Session | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret());
    if (payload.role !== "admin" && payload.role !== "caja") return null;
    return {
      uid: Number(payload.uid),
      username: String(payload.username),
      name: String(payload.name),
      role: payload.role,
    };
  } catch {
    return null;
  }
}

export const SESSION_MAX_AGE = MAX_AGE;
