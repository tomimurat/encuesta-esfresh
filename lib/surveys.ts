import "server-only";
import { randomInt } from "crypto";
import { getDb } from "./db";
import { MAX_PER_IP_PER_HOUR, MIN_FILL_MS, PRIZE_CLAIM_HOURS, PRIZE_EVERY, DEFAULT_BRANCH, type OriginId } from "./config";
import type { SurveyData } from "./validation";

export interface SubmitContext {
  deviceId: string;
  deviceLs?: string;
  fingerprint?: string;
  ipHash: string;
  userAgent: string;
  origin: OriginId;
  elapsedMs: number;
  honeypot?: string;
  extraFlags?: string[];
}

export type SubmitResult =
  | { ok: true; seq: number; winner: boolean; code: string | null; expiresAt: string | null }
  | { ok: false; status: number; error: string; field?: string; already?: boolean };

const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; // sin 0/O, 1/I/L

export function newPrizeCode() {
  let s = "";
  for (let i = 0; i < 6; i++) s += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)];
  return `EF-${s}`;
}

const DUP_MESSAGES: Record<string, { field?: string; msg: string }> = {
  email: { field: "email", msg: "Este email ya participó de la encuesta." },
  phone: { field: "phone", msg: "Este celular ya participó de la encuesta." },
  device: { msg: "Desde este dispositivo ya se respondió la encuesta. Es una sola participación por persona." },
};

export async function submitSurvey(data: SurveyData, ctx: SubmitContext): Promise<SubmitResult> {
  // 1) Trampa para bots: campo oculto que una persona nunca completa
  if (ctx.honeypot && ctx.honeypot.trim() !== "") {
    return { ok: false, status: 400, error: "No pudimos registrar la encuesta." };
  }
  // 2) Tiempo mínimo de completado
  if (ctx.elapsedMs < MIN_FILL_MS) {
    return { ok: false, status: 400, error: "La encuesta se completó demasiado rápido. Revisá tus respuestas e intentá de nuevo." };
  }

  const db = await getDb();

  // 3) Límite por IP (alto: el WiFi de la sucursal es compartido)
  const rl = await db.query<{ n: string }>(
    "SELECT count(*)::text AS n FROM surveys WHERE ip_hash = $1 AND created_at > now() - interval '1 hour'",
    [ctx.ipHash],
  );
  if (Number(rl.rows[0].n) >= MAX_PER_IP_PER_HOUR) {
    return { ok: false, status: 429, error: "Recibimos demasiadas encuestas desde esta conexión. Probá más tarde." };
  }

  // 4) Duplicados (mensajes claros antes de intentar insertar)
  const dup = await db.query<{ email: boolean; phone: boolean; device: boolean }>(
    `SELECT
       bool_or(email = $1) AS email,
       bool_or(phone = $2) AS phone,
       bool_or(device_id = $3 OR ($4::text IS NOT NULL AND device_ls = $4::text)) AS device
     FROM surveys
     WHERE email = $1 OR phone = $2 OR device_id = $3 OR ($4::text IS NOT NULL AND device_ls = $4::text)`,
    [data.email, data.phone, ctx.deviceId, ctx.deviceLs ?? null],
  );
  const d = dup.rows[0];
  for (const k of ["device", "email", "phone"] as const) {
    if (d?.[k]) return { ok: false, status: 409, error: DUP_MESSAGES[k].msg, field: DUP_MESSAGES[k].field, already: k === "device" };
  }

  // 5) Huella del navegador repetida: no bloquea (dos celulares iguales pueden coincidir), pero queda marcada
  const flags = [...(ctx.extraFlags ?? [])];
  if (ctx.fingerprint) {
    const fp = await db.query("SELECT 1 FROM surveys WHERE fingerprint = $1 LIMIT 1", [ctx.fingerprint]);
    if (fp.rows.length) flags.push("huella_repetida");
  }

  // 6) Inserción atómica: el contador y la encuesta se graban en la misma sentencia.
  //    El UPDATE bloquea la fila del contador, así que dos envíos simultáneos nunca reciben el mismo número,
  //    y si el INSERT falla (duplicado) el contador vuelve atrás: no quedan huecos.
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const { rows } = await db.query<{ seq: number; is_winner: boolean; prize_code: string | null; prize_expires_at: string | Date | null }>(
        `WITH c AS (
           UPDATE counters SET value = value + 1 WHERE id = 'encuestas' RETURNING value
         )
         INSERT INTO surveys (
           seq, branch, origin, full_name, email, phone, marketing_opt_in,
           q_quality, q_found_all, q_missing_products, q_staff, q_promos_offered, q_cleanliness, q_nps, comment,
           device_id, device_ls, fingerprint, ip_hash, user_agent, flags,
           is_winner, prize_code, prize_status, prize_expires_at
         )
         SELECT
           c.value, $1, $2, $3, $4, $5, $6,
           $7, $8, $9, $10, $11, $12, $13, $14,
           $15, $16, $17, $18, $19, $20::text[],
           (c.value % $21::int = 0),
           CASE WHEN c.value % $21::int = 0 THEN $22::text END,
           CASE WHEN c.value % $21::int = 0 THEN 'pendiente' END,
           CASE WHEN c.value % $21::int = 0 THEN now() + make_interval(hours => $23::int) END
         FROM c
         RETURNING seq, is_winner, prize_code, prize_expires_at`,
        [
          DEFAULT_BRANCH, ctx.origin, data.fullName, data.email, data.phone, data.marketingOptIn,
          data.quality, data.foundAll, data.missingProducts, data.staff, data.promosOffered, data.cleanliness, data.nps, data.comment,
          ctx.deviceId, ctx.deviceLs ?? null, ctx.fingerprint ?? null, ctx.ipHash, ctx.userAgent.slice(0, 300), flags,
          PRIZE_EVERY, newPrizeCode(), PRIZE_CLAIM_HOURS,
        ],
      );
      const r = rows[0];
      return {
        ok: true,
        seq: Number(r.seq),
        winner: r.is_winner,
        code: r.prize_code,
        expiresAt: r.prize_expires_at ? new Date(r.prize_expires_at).toISOString() : null,
      };
    } catch (e: unknown) {
      const err = e as { code?: string; constraint?: string; message?: string };
      if (err.code === "23505") {
        const c = `${err.constraint ?? ""} ${err.message ?? ""}`;
        if (c.includes("prize_code")) continue; // colisión de código: reintenta con otro
        if (c.includes("email")) return { ok: false, status: 409, error: DUP_MESSAGES.email.msg, field: "email" };
        if (c.includes("phone")) return { ok: false, status: 409, error: DUP_MESSAGES.phone.msg, field: "phone" };
        if (c.includes("dev")) return { ok: false, status: 409, error: DUP_MESSAGES.device.msg, already: true };
      }
      throw e;
    }
  }
  return { ok: false, status: 500, error: "No pudimos registrar la encuesta. Intentá de nuevo." };
}

export interface ParticipationStatus {
  participated: boolean;
  winner: boolean;
  code: string | null;
  /** pendiente | entregado | vencido */
  prizeStatus: string | null;
  /** ISO. null = sin vencimiento (ganadores anteriores a esta regla) */
  expiresAt: string | null;
  firstName: string | null;
}

/** SQL del estado del premio con el vencimiento ya aplicado. */
export const PRIZE_STATUS_SQL = `CASE WHEN prize_status = 'pendiente' AND prize_expires_at IS NOT NULL AND prize_expires_at <= now()
  THEN 'vencido' ELSE prize_status END`;

/** Estado de participación de un dispositivo (por cookie o por localStorage). No expone el número de encuesta. */
export async function participationFor(deviceId?: string, deviceLs?: string): Promise<ParticipationStatus> {
  const none: ParticipationStatus = { participated: false, winner: false, code: null, prizeStatus: null, expiresAt: null, firstName: null };
  if (!deviceId && !deviceLs) return none;
  const db = await getDb();
  const { rows } = await db.query<{ is_winner: boolean; prize_code: string | null; status: string | null; prize_expires_at: string | Date | null; full_name: string }>(
    `SELECT is_winner, prize_code, ${PRIZE_STATUS_SQL} AS status, prize_expires_at, full_name FROM surveys
     WHERE device_id = $1 OR ($2::text IS NOT NULL AND device_ls = $2::text) LIMIT 1`,
    [deviceId ?? "", deviceLs ?? null],
  );
  const r = rows[0];
  if (!r) return none;
  return {
    participated: true,
    winner: r.is_winner,
    code: r.prize_code,
    prizeStatus: r.status,
    expiresAt: r.prize_expires_at ? new Date(r.prize_expires_at).toISOString() : null,
    firstName: r.full_name.split(" ")[0],
  };
}
