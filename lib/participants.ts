import "server-only";
import { getDb } from "./db";
import { rangeWhere, type Range } from "./stats";
import { PRIZE_STATUS_SQL } from "./surveys";

export interface ParticipantFilters extends Range {
  q: string;
  winners: "" | "todos" | "pendientes" | "entregados" | "vencidos";
  flagged: boolean;
}

export function parseParticipantFilters(sp: Record<string, string | string[] | undefined>) {
  const q = typeof sp.q === "string" ? sp.q.trim().slice(0, 80) : "";
  const w = typeof sp.g === "string" && ["todos", "pendientes", "entregados", "vencidos"].includes(sp.g) ? (sp.g as ParticipantFilters["winners"]) : "";
  const flagged = sp.f === "1";
  const page = Math.max(1, Number(typeof sp.p === "string" ? sp.p : 1) || 1);
  return { q, winners: w, flagged, page };
}

function where(f: ParticipantFilters) {
  const params: unknown[] = [f.from, f.to];
  const conds = [rangeWhere()];
  if (f.q) {
    const digits = f.q.replace(/\D/g, "");
    params.push(`%${f.q.toLowerCase()}%`);
    const i = params.length;
    let c = `(lower(full_name) LIKE $${i} OR email LIKE $${i} OR lower(coalesce(prize_code,'')) LIKE $${i} OR seq::text = $${i + 1}`;
    params.push(f.q.replace(/^#|^n°\s*/i, ""));
    if (digits.length >= 4) {
      params.push(`%${digits.replace(/^(54)?9?0?/, "")}%`);
      c += ` OR phone LIKE $${params.length}`;
    }
    conds.push(c + ")");
  }
  if (f.winners === "todos") conds.push("is_winner");
  if (f.winners === "pendientes") conds.push("prize_status = 'pendiente' AND (prize_expires_at IS NULL OR prize_expires_at > now())");
  if (f.winners === "vencidos") conds.push("prize_status = 'pendiente' AND prize_expires_at <= now()");
  if (f.winners === "entregados") conds.push("prize_status = 'entregado'");
  if (f.flagged) conds.push("cardinality(flags) > 0");
  return { sql: conds.join(" AND "), params };
}

export interface ParticipantRow {
  id: number; seq: number; created_at: string; full_name: string; email: string; phone: string; origin: string;
  marketing_opt_in: boolean; q_quality: number; q_found_all: boolean; q_missing_products: string | null; q_staff: number;
  q_promos_offered: boolean; q_cleanliness: number; q_nps: number; comment: string | null; is_winner: boolean;
  prize_code: string | null; prize_status: string | null; prize_description: string | null; prize_delivered_at: string | null;
  prize_delivered_by: string | null; flags: string[]; prize_expires_at: string | null; prize_state: string | null;
}

const COLS = `id, seq, created_at, full_name, email, phone, origin, marketing_opt_in, q_quality, q_found_all, q_missing_products,
  q_staff, q_promos_offered, q_cleanliness, q_nps, comment, is_winner, prize_code, prize_status, prize_description,
  prize_delivered_at, prize_delivered_by, flags, prize_expires_at, ${PRIZE_STATUS_SQL} AS prize_state`;

export async function listParticipants(f: ParticipantFilters, page: number, pageSize = 50) {
  const db = await getDb();
  const w = where(f);
  const [rows, count] = await Promise.all([
    db.query<ParticipantRow>(
      `SELECT ${COLS} FROM surveys WHERE ${w.sql} ORDER BY seq DESC LIMIT ${pageSize} OFFSET ${(page - 1) * pageSize}`,
      w.params,
    ),
    db.query<{ n: string }>(`SELECT count(*)::text AS n FROM surveys WHERE ${w.sql}`, w.params),
  ]);
  return { rows: rows.rows, total: Number(count.rows[0].n) };
}

export async function allParticipants(f: ParticipantFilters) {
  const db = await getDb();
  const w = where(f);
  const { rows } = await db.query<ParticipantRow>(`SELECT ${COLS} FROM surveys WHERE ${w.sql} ORDER BY seq`, w.params);
  return rows;
}

export async function getParticipant(id: number) {
  const db = await getDb();
  const { rows } = await db.query<ParticipantRow & { user_agent: string; fingerprint: string | null }>(
    `SELECT ${COLS}, user_agent, fingerprint FROM surveys WHERE id = $1`,
    [id],
  );
  return rows[0] ?? null;
}
