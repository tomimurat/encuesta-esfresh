import "server-only";
import { getDb } from "./db";
import { PRIZE_EVERY, TZ } from "./config";
import { fold } from "./validation";

export interface Range {
  from: string | null; // YYYY-MM-DD (hora de Córdoba)
  to: string | null;
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function parseRange(sp: Record<string, string | string[] | undefined>): Range & { preset: string } {
  const preset = typeof sp.r === "string" ? sp.r : "30";
  const today = new Date(new Date().toLocaleString("en-US", { timeZone: TZ }));
  const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  if (preset === "custom") {
    const from = typeof sp.desde === "string" && DATE_RE.test(sp.desde) ? sp.desde : null;
    const to = typeof sp.hasta === "string" && DATE_RE.test(sp.hasta) ? sp.hasta : null;
    return { from, to, preset };
  }
  if (preset === "todo") return { from: null, to: null, preset };
  const days = ["7", "30", "90"].includes(preset) ? Number(preset) : 30;
  const from = new Date(today);
  from.setDate(from.getDate() - (days - 1));
  return { from: iso(from), to: iso(today), preset: String(days) };
}

/** Condición SQL para el rango (usa $1 y $2). */
export function rangeWhere(alias = "") {
  const col = `${alias}created_at`;
  return `($1::date IS NULL OR (${col} AT TIME ZONE '${TZ}')::date >= $1::date)
      AND ($2::date IS NULL OR (${col} AT TIME ZONE '${TZ}')::date <= $2::date)`;
}

const num = (v: unknown) => (v == null ? 0 : Number(v));

export async function dashboardStats(range: Range) {
  const db = await getDb();
  const p = [range.from, range.to];
  const W = rangeWhere();

  const [kpi, daily, dist, nps, hours, origins, missing, comments, counter, prizes] = await Promise.all([
    db.query(
      `SELECT count(*) AS total,
              avg(q_quality) AS quality, avg(q_staff) AS staff, avg(q_cleanliness) AS clean,
              avg(CASE WHEN q_found_all THEN 1 ELSE 0 END) AS found_all,
              avg(CASE WHEN q_promos_offered THEN 1 ELSE 0 END) AS promos,
              avg(CASE WHEN q_nps >= 9 THEN 1 ELSE 0 END) AS promoters,
              avg(CASE WHEN q_nps <= 6 THEN 1 ELSE 0 END) AS detractors,
              avg(CASE WHEN marketing_opt_in THEN 1 ELSE 0 END) AS opt_in,
              count(*) FILTER (WHERE is_winner) AS winners
       FROM surveys WHERE ${W}`,
      p,
    ),
    db.query(
      `SELECT to_char((created_at AT TIME ZONE '${TZ}')::date, 'YYYY-MM-DD') AS day, count(*) AS n,
              avg((q_quality + q_staff + q_cleanliness) / 3.0) AS score
       FROM surveys WHERE ${W} GROUP BY 1 ORDER BY 1`,
      p,
    ),
    db.query(
      `SELECT 'quality' AS q, q_quality AS v, count(*) AS n FROM surveys WHERE ${W} GROUP BY 2
       UNION ALL SELECT 'staff', q_staff, count(*) FROM surveys WHERE ${W} GROUP BY 2
       UNION ALL SELECT 'clean', q_cleanliness, count(*) FROM surveys WHERE ${W} GROUP BY 2`,
      p,
    ),
    db.query(`SELECT q_nps AS v, count(*) AS n FROM surveys WHERE ${W} GROUP BY 1`, p),
    db.query(
      `SELECT extract(hour FROM created_at AT TIME ZONE '${TZ}')::int AS h, count(*) AS n FROM surveys WHERE ${W} GROUP BY 1`,
      p,
    ),
    db.query(`SELECT origin, count(*) AS n FROM surveys WHERE ${W} GROUP BY 1 ORDER BY 2 DESC`, p),
    db.query(`SELECT q_missing_products AS t FROM surveys WHERE ${W} AND q_missing_products IS NOT NULL`, p),
    db.query(
      `SELECT id, seq, created_at, full_name, comment, q_quality, q_staff, q_cleanliness, q_nps
       FROM surveys WHERE ${W} AND comment IS NOT NULL ORDER BY created_at DESC LIMIT 8`,
      p,
    ),
    db.query(`SELECT value FROM counters WHERE id = 'encuestas'`),
    db.query(
      `SELECT count(*) FILTER (WHERE prize_status = 'pendiente' AND (prize_expires_at IS NULL OR prize_expires_at > now())) AS pending,
              count(*) FILTER (WHERE prize_status = 'pendiente' AND prize_expires_at <= now()) AS expired,
              count(*) FILTER (WHERE prize_status = 'entregado') AS delivered
       FROM surveys WHERE is_winner`,
    ),
  ]);

  const k = kpi.rows[0] as Record<string, unknown>;
  const total = num(k.total);

  // Distribución 1–5 por dimensión
  const dims = { quality: "Calidad de productos", staff: "Atención del personal", clean: "Limpieza y orden" } as const;
  const distribution = (Object.keys(dims) as (keyof typeof dims)[]).map((q) => {
    const row: Record<string, number | string> = { dim: dims[q] };
    let sum = 0;
    for (let v = 1; v <= 5; v++) {
      const n = num((dist.rows as { q: string; v: number; n: unknown }[]).find((r) => r.q === q && Number(r.v) === v)?.n);
      row[`v${v}`] = n;
      sum += n;
    }
    row.total = sum;
    return row;
  });

  // Días sin encuestas en 0 para que la línea no mienta
  const dailyMap = new Map((daily.rows as { day: string; n: unknown; score: unknown }[]).map((r) => [r.day, r]));
  const days: { day: string; n: number; score: number | null }[] = [];
  const first = range.from ?? (daily.rows[0] as { day?: string })?.day;
  const last = range.to ?? (daily.rows.at(-1) as { day?: string })?.day;
  if (first && last) {
    const d = new Date(`${first}T12:00:00Z`);
    const end = new Date(`${last}T12:00:00Z`);
    while (d <= end && days.length < 400) {
      const key = d.toISOString().slice(0, 10);
      const r = dailyMap.get(key);
      days.push({ day: key, n: num(r?.n), score: r ? Number(Number(r.score).toFixed(2)) : null });
      d.setUTCDate(d.getUTCDate() + 1);
    }
  }

  const npsDist = Array.from({ length: 11 }, (_, v) => ({
    v,
    n: num((nps.rows as { v: number; n: unknown }[]).find((r) => Number(r.v) === v)?.n),
    group: v <= 6 ? "detractor" : v <= 8 ? "pasivo" : "promotor",
  }));

  const hourDist = Array.from({ length: 24 }, (_, h) => ({
    h,
    n: num((hours.rows as { h: number; n: unknown }[]).find((r) => Number(r.h) === h)?.n),
  })).filter((r, _i, arr) => {
    // Recorta las horas vacías de la madrugada
    const firstHour = arr.findIndex((x) => x.n > 0);
    const lastHour = arr.length - 1 - [...arr].reverse().findIndex((x) => x.n > 0);
    return firstHour === -1 ? r.h >= 8 && r.h <= 22 : r.h >= Math.min(firstHour, 8) && r.h <= Math.max(lastHour, 21);
  });

  const nextWinnerIn = PRIZE_EVERY - (num(counter.rows[0]?.value) % PRIZE_EVERY);

  return {
    total,
    avg: {
      quality: k.quality == null ? null : Number(k.quality),
      staff: k.staff == null ? null : Number(k.staff),
      clean: k.clean == null ? null : Number(k.clean),
    },
    foundAll: k.found_all == null ? null : Number(k.found_all),
    promos: k.promos == null ? null : Number(k.promos),
    optIn: k.opt_in == null ? null : Number(k.opt_in),
    nps: total ? Math.round((Number(k.promoters) - Number(k.detractors)) * 100) : null,
    npsShares: total ? { promoters: Number(k.promoters), detractors: Number(k.detractors) } : null,
    winnersInRange: num(k.winners),
    prizes: { pending: num(prizes.rows[0]?.pending), delivered: num(prizes.rows[0]?.delivered), expired: num(prizes.rows[0]?.expired) },
    totalAllTime: num(counter.rows[0]?.value),
    nextWinnerIn,
    days,
    distribution,
    npsDist,
    hourDist,
    origins: (origins.rows as { origin: string; n: unknown }[]).map((r) => ({ origin: r.origin, n: num(r.n) })),
    missingTop: topProducts((missing.rows as { t: string }[]).map((r) => r.t)),
    comments: comments.rows as {
      id: number; seq: number; created_at: string; full_name: string; comment: string;
      q_quality: number; q_staff: number; q_cleanliness: number; q_nps: number;
    }[],
  };
}

/** Separa "leche de almendras, tofu y yerba" en productos y cuenta los más pedidos. */
function topProducts(texts: string[]) {
  const counts = new Map<string, { label: string; n: number }>();
  for (const t of texts) {
    const items = t
      .split(/,|;|\/|\n| y | e |\+/i)
      .map((s) => s.trim().replace(/^[-•.\s]+|[.\s]+$/g, ""))
      .filter((s) => s.length >= 3);
    const seen = new Set<string>();
    for (const item of items) {
      const key = fold(item).replace(/\s+/g, " ").replace(/s$/, "");
      if (seen.has(key)) continue;
      seen.add(key);
      const prev = counts.get(key);
      if (prev) prev.n++;
      else counts.set(key, { label: item.charAt(0).toUpperCase() + item.slice(1).toLowerCase(), n: 1 });
    }
  }
  return [...counts.values()].sort((a, b) => b.n - a.n || a.label.localeCompare(b.label)).slice(0, 10);
}

export type DashboardStats = Awaited<ReturnType<typeof dashboardStats>>;
