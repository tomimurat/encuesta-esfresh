"use server";

import bcrypt from "bcryptjs";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getDb } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { SESSION_COOKIE } from "@/lib/session";
import { cleanText } from "@/lib/validation";
import { PRIZE_CLAIM_HOURS } from "@/lib/config";

export interface ActionState {
  error?: string;
  ok?: string;
}

// ---------- Sesión ----------

export async function logoutAction() {
  (await cookies()).delete(SESSION_COOKIE);
  redirect("/panel/login");
}

// ---------- Premios ----------

export async function deliverPrizeAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const s = await getSession();
  if (!s) return { error: "Tu sesión venció. Volvé a ingresar." };
  const id = Number(form.get("id"));
  const prize = cleanText(String(form.get("prize") ?? ""));
  if (!Number.isInteger(id) || id <= 0) return { error: "Premio inválido." };
  if (prize.length < 2) return { error: "Escribí qué premio se entregó." };
  if (prize.length > 120) return { error: "Máximo 120 caracteres." };

  const db = await getDb();
  const { rows } = await db.query<{ prize_code: string }>(
    `UPDATE surveys SET prize_status = 'entregado', prize_description = $2, prize_delivered_at = now(), prize_delivered_by = $3
     WHERE id = $1 AND is_winner AND prize_status = 'pendiente'
       AND (prize_expires_at IS NULL OR prize_expires_at > now())
     RETURNING prize_code`,
    [id, prize, s.name],
  );
  if (!rows.length) {
    const cur = await db.query<{ prize_status: string | null; expired: boolean }>(
      "SELECT prize_status, (prize_expires_at IS NOT NULL AND prize_expires_at <= now()) AS expired FROM surveys WHERE id = $1",
      [id],
    );
    const c = cur.rows[0];
    if (c?.prize_status === "pendiente" && c.expired) return { error: "Este premio venció: pasaron más de 24 horas. No se puede entregar." };
    return { error: "Este premio ya fue entregado o no existe." };
  }
  revalidatePath("/panel", "layout");
  return { ok: `Premio ${rows[0].prize_code} marcado como entregado.` };
}

/** Solo administradores: da 24 horas más (desde ahora) a un premio pendiente o vencido. */
export async function extendPrizeAction(form: FormData) {
  const s = await getSession();
  if (!s || s.role !== "admin") return;
  const id = Number(form.get("id"));
  const db = await getDb();
  await db.query(
    `UPDATE surveys SET prize_expires_at = now() + make_interval(hours => $2::int)
     WHERE id = $1 AND is_winner AND prize_status = 'pendiente'`,
    [id, PRIZE_CLAIM_HOURS],
  );
  revalidatePath("/panel", "layout");
}

export async function undoDeliveryAction(form: FormData) {
  const s = await getSession();
  if (!s || s.role !== "admin") return;
  const id = Number(form.get("id"));
  const db = await getDb();
  await db.query(
    `UPDATE surveys SET prize_status = 'pendiente', prize_description = NULL, prize_delivered_at = NULL, prize_delivered_by = NULL
     WHERE id = $1 AND is_winner`,
    [id],
  );
  revalidatePath("/panel", "layout");
}

// ---------- Usuarios ----------

const USER_RE = /^[a-z0-9._-]{3,30}$/;

export async function createUserAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const s = await getSession();
  if (!s || s.role !== "admin") return { error: "Solo un administrador puede crear usuarios." };
  const username = String(form.get("username") ?? "").trim().toLowerCase();
  const name = cleanText(String(form.get("name") ?? ""));
  const role = String(form.get("role") ?? "");
  const password = String(form.get("password") ?? "");
  if (!USER_RE.test(username)) return { error: "Usuario: 3 a 30 caracteres, solo letras minúsculas, números, punto, guion." };
  if (name.length < 2 || name.length > 60) return { error: "Escribí el nombre de la persona." };
  if (role !== "admin" && role !== "caja") return { error: "Elegí un rol." };
  if (password.length < 8) return { error: "La contraseña debe tener al menos 8 caracteres." };

  const db = await getDb();
  try {
    await db.query("INSERT INTO staff_users (username, name, password_hash, role) VALUES ($1, $2, $3, $4)", [
      username, name, await bcrypt.hash(password, 10), role,
    ]);
  } catch (e) {
    if ((e as { code?: string }).code === "23505" || String(e).includes("duplicate")) return { error: "Ese usuario ya existe." };
    throw e;
  }
  revalidatePath("/panel/usuarios");
  return { ok: `Usuario ${username} creado.` };
}

export async function toggleUserAction(form: FormData) {
  const s = await getSession();
  if (!s || s.role !== "admin") return;
  const id = Number(form.get("id"));
  if (id === s.uid) return; // no se puede desactivar a sí mismo
  const db = await getDb();
  await db.query("UPDATE staff_users SET active = NOT active WHERE id = $1", [id]);
  revalidatePath("/panel/usuarios");
}

export async function resetPasswordAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const s = await getSession();
  if (!s || s.role !== "admin") return { error: "Solo un administrador puede cambiar contraseñas." };
  const id = Number(form.get("id"));
  const password = String(form.get("password") ?? "");
  if (password.length < 8) return { error: "Mínimo 8 caracteres." };
  const db = await getDb();
  await db.query("UPDATE staff_users SET password_hash = $2 WHERE id = $1", [id, await bcrypt.hash(password, 10)]);
  return { ok: "Contraseña actualizada." };
}
