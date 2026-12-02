import "server-only";
import bcrypt from "bcryptjs";

/**
 * Adaptador de base de datos.
 * - Producción (Vercel): Postgres vía DATABASE_URL / POSTGRES_URL (Neon, Supabase, etc.).
 * - Desarrollo sin URL: PGlite (Postgres embebido) persistido en ./.data
 * Ambos usan la misma sintaxis SQL con parámetros $1, $2...
 */

type Row = Record<string, unknown>;
export interface Db {
  query<T = Row>(sql: string, params?: unknown[]): Promise<{ rows: T[] }>;
  exec(sql: string): Promise<void>;
}

const SCHEMA = /* sql */ `
CREATE TABLE IF NOT EXISTS counters (
  id    text PRIMARY KEY,
  value integer NOT NULL DEFAULT 0
);
INSERT INTO counters (id, value) VALUES ('encuestas', 0) ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS surveys (
  id                  bigserial PRIMARY KEY,
  seq                 integer NOT NULL UNIQUE,
  created_at          timestamptz NOT NULL DEFAULT now(),
  branch              text NOT NULL,
  origin              text NOT NULL,
  full_name           text NOT NULL,
  email               text NOT NULL,
  phone               text NOT NULL,
  marketing_opt_in    boolean NOT NULL DEFAULT false,
  q_quality           smallint NOT NULL CHECK (q_quality BETWEEN 1 AND 5),
  q_found_all         boolean NOT NULL,
  q_missing_products  text,
  q_staff             smallint NOT NULL CHECK (q_staff BETWEEN 1 AND 5),
  q_promos_offered    boolean NOT NULL,
  q_cleanliness       smallint NOT NULL CHECK (q_cleanliness BETWEEN 1 AND 5),
  q_nps               smallint NOT NULL CHECK (q_nps BETWEEN 0 AND 10),
  comment             text,
  device_id           text NOT NULL,
  device_ls           text,
  fingerprint         text,
  ip_hash             text,
  user_agent          text,
  flags               text[] NOT NULL DEFAULT '{}',
  is_winner           boolean NOT NULL DEFAULT false,
  prize_code          text UNIQUE,
  prize_status        text CHECK (prize_status IN ('pendiente','entregado')),
  prize_description   text,
  prize_delivered_at  timestamptz,
  prize_delivered_by  text,
  prize_expires_at    timestamptz,
  CONSTRAINT found_all_consistency CHECK (q_found_all OR q_missing_products IS NOT NULL)
);
-- Bases creadas antes del vencimiento de premios
ALTER TABLE surveys ADD COLUMN IF NOT EXISTS prize_expires_at timestamptz;

CREATE UNIQUE INDEX IF NOT EXISTS surveys_email_uq   ON surveys (email);
CREATE UNIQUE INDEX IF NOT EXISTS surveys_phone_uq   ON surveys (phone);
CREATE UNIQUE INDEX IF NOT EXISTS surveys_device_uq  ON surveys (device_id);
CREATE UNIQUE INDEX IF NOT EXISTS surveys_devls_uq   ON surveys (device_ls) WHERE device_ls IS NOT NULL;
CREATE INDEX IF NOT EXISTS surveys_created_idx ON surveys (created_at);
CREATE INDEX IF NOT EXISTS surveys_ip_idx      ON surveys (ip_hash, created_at);
CREATE INDEX IF NOT EXISTS surveys_fp_idx      ON surveys (fingerprint);

CREATE TABLE IF NOT EXISTS staff_users (
  id             serial PRIMARY KEY,
  username       text NOT NULL UNIQUE,
  name           text NOT NULL,
  password_hash  text NOT NULL,
  role           text NOT NULL CHECK (role IN ('admin','caja')),
  active         boolean NOT NULL DEFAULT true,
  created_at     timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS login_attempts (
  id          bigserial PRIMARY KEY,
  ip_hash     text NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS login_attempts_idx ON login_attempts (ip_hash, created_at);
`;

declare global {
  // eslint-disable-next-line no-var
  var __esfDb: Promise<Db> | undefined;
}

async function createDb(): Promise<Db> {
  const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  let db: Db;

  if (url) {
    const { Pool } = await import("pg");
    const local = /localhost|127\.0\.0\.1/.test(url);
    const pool = new Pool({
      connectionString: url,
      ssl: local ? undefined : { rejectUnauthorized: false },
      max: 5,
    });
    db = {
      query: async (sql, params) => {
        const r = await pool.query(sql, params as unknown[]);
        return { rows: r.rows };
      },
      exec: async (sql) => {
        await pool.query(sql);
      },
    };
  } else {
    if (process.env.VERCEL) {
      throw new Error("Falta DATABASE_URL: conectá una base Postgres (Neon) al proyecto en Vercel.");
    }
    const { PGlite } = await import("@electric-sql/pglite");
    const { mkdirSync } = await import("fs");
    const dir = process.env.PGLITE_DIR || "./.data/pglite";
    mkdirSync(dir, { recursive: true });
    const pg = new PGlite(dir);
    db = {
      query: async (sql, params) => {
        const r = await pg.query(sql, params as unknown[]);
        return { rows: r.rows as never[] };
      },
      exec: async (sql) => {
        await pg.exec(sql);
      },
    };
  }

  await db.exec(SCHEMA);
  await seedAdmin(db);
  return db;
}

async function seedAdmin(db: Db) {
  const { rows } = await db.query<{ n: string }>("SELECT count(*)::text AS n FROM staff_users");
  if (Number(rows[0].n) > 0) return;

  let user = process.env.ADMIN_USER?.trim();
  let pass = process.env.ADMIN_PASSWORD;
  if (!user || !pass) {
    if (process.env.NODE_ENV === "production" && process.env.VERCEL) return; // en Vercel se exige configurar las variables
    user = "admin";
    pass = "esfresh-dev";
  }
  const hash = await bcrypt.hash(pass, 10);
  await db.query(
    "INSERT INTO staff_users (username, name, password_hash, role) VALUES ($1, $2, $3, 'admin') ON CONFLICT DO NOTHING",
    [user.toLowerCase(), "Administrador", hash],
  );
}

export function getDb(): Promise<Db> {
  if (!globalThis.__esfDb) {
    globalThis.__esfDb = createDb().catch((e) => {
      globalThis.__esfDb = undefined;
      throw e;
    });
  }
  return globalThis.__esfDb;
}
