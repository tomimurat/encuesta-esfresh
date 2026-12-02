import Link from "next/link";
import { requireSession } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { formatArPhone, normalizeArPhone } from "@/lib/validation";
import { DeliverForm } from "@/components/panel/DeliverForm";
import { PRIZE_STATUS_SQL } from "@/lib/surveys";
import { extendPrizeAction } from "../../actions";

export const dynamic = "force-dynamic";

interface PrizeRow {
  id: number; seq: number; created_at: string; full_name: string; phone: string; email: string;
  prize_code: string; prize_status: string; prize_description: string | null; prize_delivered_at: string | null; prize_delivered_by: string | null;
  prize_expires_at: string | null; state: "pendiente" | "entregado" | "vencido";
}

const COLS = `id, seq, created_at, full_name, phone, email, prize_code, prize_status, prize_description, prize_delivered_at, prize_delivered_by,
  prize_expires_at, ${PRIZE_STATUS_SQL} AS state`;

/** "vence en 5 h 20 min" / "vence en 12 min" */
function timeLeft(iso: string) {
  const min = Math.max(0, Math.round((new Date(iso).getTime() - Date.now()) / 60000));
  const h = Math.floor(min / 60);
  return h ? `${h} h ${min % 60} min` : `${min} min`;
}
const dt = (d: string) => new Date(d).toLocaleString("es-AR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "America/Argentina/Cordoba", hourCycle: "h23" });

export default async function Premios({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const s = await requireSession();
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim().slice(0, 40) : "";
  const db = await getDb();

  let found: PrizeRow[] | null = null;
  if (q) {
    const code = q.toUpperCase().replace(/[^A-Z0-9]/g, "").replace(/^EF/, "");
    const phone = normalizeArPhone(q);
    const { rows } = await db.query<PrizeRow>(
      `SELECT ${COLS} FROM surveys WHERE is_winner AND (prize_code = $1 OR ($2::text IS NOT NULL AND phone = $2::text)) ORDER BY seq`,
      [`EF-${code}`, phone],
    );
    found = rows;
  }

  const [pending, expired, delivered] = await Promise.all([
    db.query<PrizeRow>(
      `SELECT ${COLS} FROM surveys WHERE prize_status = 'pendiente' AND (prize_expires_at IS NULL OR prize_expires_at > now())
       ORDER BY prize_expires_at NULLS LAST, seq`,
    ),
    db.query<PrizeRow>(
      `SELECT ${COLS} FROM surveys WHERE prize_status = 'pendiente' AND prize_expires_at <= now() ORDER BY prize_expires_at DESC LIMIT 15`,
    ),
    db.query<PrizeRow>(`SELECT ${COLS} FROM surveys WHERE prize_status = 'entregado' ORDER BY prize_delivered_at DESC LIMIT 15`),
  ]);
  const isAdmin = s.role === "admin";

  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="font-display text-3xl font-extrabold tracking-tight">Premios</h1>
      <p className="text-sm text-gris">
        Pedile al cliente el código que ve en su celular (o su número de celular) y buscalo acá antes de entregar.
      </p>

      <form method="get" className="mt-5 flex gap-2">
        <label htmlFor="q" className="sr-only">Código de premio o celular</label>
        <input
          id="q"
          name="q"
          defaultValue={q}
          autoFocus
          autoComplete="off"
          autoCapitalize="characters"
          placeholder="Código EF-XXXXXX o celular"
          className="min-w-0 flex-1 rounded-xl border-2 border-linea bg-white px-4 py-3 font-display text-xl font-bold tracking-wide outline-none placeholder:font-sans placeholder:text-base placeholder:font-normal placeholder:tracking-normal focus:border-marca"
        />
        <button className="rounded-xl bg-marca px-5 font-semibold text-white">Buscar</button>
      </form>

      {found && (
        <section aria-live="polite" className="mt-4">
          {found.length === 0 ? (
            <p className="rounded-xl border-2 border-error/40 bg-error/5 p-4 font-semibold text-error">
              No hay ningún premio con “{q}”. Revisá el código letra por letra: no usa 0, O, 1, I ni L.
            </p>
          ) : (
            found.map((r) => (
              <article
                key={r.id}
                className={`mb-3 rounded-xl border-2 bg-white p-5 ${r.state === "pendiente" ? "border-marca" : r.state === "vencido" ? "border-error/50" : "border-linea"}`}
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className={`font-display text-3xl font-extrabold tracking-wide ${r.state === "vencido" ? "text-gris line-through" : "text-marca-texto"}`}>
                    {r.prize_code}
                  </p>
                  <StatusPill status={r.state} />
                </div>
                <p className="mt-1 text-lg font-semibold">{r.full_name}</p>
                <p className="text-sm text-gris">
                  Celular {formatArPhone(r.phone)}. Encuesta N° {r.seq} del {dt(r.created_at)} h
                </p>
                {r.state === "pendiente" ? (
                  <>
                    {r.prize_expires_at && (
                      <p className="mt-2 text-sm font-semibold text-tinta">
                        Vence en {timeLeft(r.prize_expires_at)} ({dt(r.prize_expires_at)} h).
                      </p>
                    )}
                    <DeliverForm id={r.id} code={r.prize_code} />
                  </>
                ) : r.state === "vencido" ? (
                  <div className="mt-3 rounded-lg bg-error/5 p-3 text-sm">
                    <p className="font-semibold text-error">
                      Venció el {dt(r.prize_expires_at!)} h. No corresponde entregarlo.
                    </p>
                    {isAdmin ? (
                      <ExtendButton id={r.id} />
                    ) : (
                      <p className="mt-1 text-gris">Si el cliente insiste, consultá con un administrador: puede extender el plazo.</p>
                    )}
                  </div>
                ) : (
                  <p className="mt-3 rounded-lg bg-marca-suave p-3 text-sm">
                    Ya se entregó: <strong>{r.prize_description}</strong>, por {r.prize_delivered_by} el {dt(r.prize_delivered_at!)} h. No lo entregues de nuevo.
                  </p>
                )}
              </article>
            ))
          )}
        </section>
      )}

      <section className="mt-8">
        <h2 className="font-display text-xl font-bold">Por entregar ({pending.rows.length})</h2>
        <p className="text-sm text-gris">Ordenados por vencimiento: primero los que vencen antes.</p>
        {pending.rows.length ? (
          <ul className="mt-3 divide-y divide-linea rounded-xl border border-linea bg-white">
            {pending.rows.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm">
                <div>
                  <p className="font-semibold">{r.full_name}</p>
                  <p className="text-gris">
                    {formatArPhone(r.phone)}, ganó el {dt(r.created_at)} h.{" "}
                    {r.prize_expires_at ? <strong className="text-tinta">Vence en {timeLeft(r.prize_expires_at)}</strong> : "Sin vencimiento"}
                  </p>
                </div>
                <Link href={`/panel/premios?q=${r.prize_code}`} className="rounded-lg border border-linea px-3 py-1.5 font-semibold text-marca-texto hover:border-marca/50">
                  {r.prize_code}
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-sm text-gris">No hay premios pendientes.</p>
        )}
      </section>

      {expired.rows.length > 0 && (
        <section className="mt-8">
          <h2 className="font-display text-xl font-bold">Vencidos sin retirar</h2>
          <ul className="mt-3 divide-y divide-linea rounded-xl border border-linea bg-white">
            {expired.rows.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm">
                <div>
                  <p className="font-semibold">{r.full_name}</p>
                  <p className="text-gris">{formatArPhone(r.phone)}, venció el {dt(r.prize_expires_at!)} h</p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-gris line-through">{r.prize_code}</span>
                  {isAdmin && <ExtendButton id={r.id} compact />}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="mt-8">
        <h2 className="font-display text-xl font-bold">Últimos entregados</h2>
        {delivered.rows.length ? (
          <ul className="mt-3 divide-y divide-linea rounded-xl border border-linea bg-white">
            {delivered.rows.map((r) => (
              <li key={r.id} className="px-4 py-3 text-sm">
                <p><span className="font-semibold">{r.prize_code}</span> a {r.full_name}: {r.prize_description}</p>
                <p className="text-gris">Entregó {r.prize_delivered_by}, {dt(r.prize_delivered_at!)}</p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-sm text-gris">Todavía no se entregó ningún premio.</p>
        )}
      </section>
      {s.role === "caja" && <p className="mt-8 text-xs text-gris">Sesión de caja: {s.name}.</p>}
    </div>
  );
}

function StatusPill({ status }: { status: string }) {
  if (status === "entregado") return <span className="rounded-full bg-marca-suave px-3 py-1 text-sm font-bold text-marca-texto">Entregado</span>;
  if (status === "vencido") return <span className="rounded-full bg-error px-3 py-1 text-sm font-bold text-white">Vencido</span>;
  return <span className="rounded-full bg-marca px-3 py-1 text-sm font-bold text-white">Pendiente de entrega</span>;
}

function ExtendButton({ id, compact = false }: { id: number; compact?: boolean }) {
  return (
    <form action={extendPrizeAction} className={compact ? "" : "mt-2"}>
      <input type="hidden" name="id" value={id} />
      <button className="rounded-lg border border-linea bg-white px-3 py-1.5 text-sm font-semibold text-tinta hover:border-marca/50">
        Extender 24 h
      </button>
    </form>
  );
}
