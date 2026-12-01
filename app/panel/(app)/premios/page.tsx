import Link from "next/link";
import { requireSession } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { formatArPhone, normalizeArPhone } from "@/lib/validation";
import { DeliverForm } from "@/components/panel/DeliverForm";

export const dynamic = "force-dynamic";

interface PrizeRow {
  id: number; seq: number; created_at: string; full_name: string; phone: string; email: string;
  prize_code: string; prize_status: string; prize_description: string | null; prize_delivered_at: string | null; prize_delivered_by: string | null;
}

const COLS = "id, seq, created_at, full_name, phone, email, prize_code, prize_status, prize_description, prize_delivered_at, prize_delivered_by";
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

  const [pending, delivered] = await Promise.all([
    db.query<PrizeRow>(`SELECT ${COLS} FROM surveys WHERE prize_status = 'pendiente' ORDER BY seq`),
    db.query<PrizeRow>(`SELECT ${COLS} FROM surveys WHERE prize_status = 'entregado' ORDER BY prize_delivered_at DESC LIMIT 15`),
  ]);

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
              <article key={r.id} className={`mb-3 rounded-xl border-2 p-5 ${r.prize_status === "pendiente" ? "border-marca bg-white" : "border-linea bg-white"}`}>
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="font-display text-3xl font-extrabold tracking-wide text-marca-texto">{r.prize_code}</p>
                  <StatusPill status={r.prize_status} />
                </div>
                <p className="mt-1 text-lg font-semibold">{r.full_name}</p>
                <p className="text-sm text-gris">
                  Celular {formatArPhone(r.phone)}. Encuesta N° {r.seq} del {dt(r.created_at)} h
                </p>
                {r.prize_status === "pendiente" ? (
                  <DeliverForm id={r.id} code={r.prize_code} />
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
        {pending.rows.length ? (
          <ul className="mt-3 divide-y divide-linea rounded-xl border border-linea bg-white">
            {pending.rows.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm">
                <div>
                  <p className="font-semibold">{r.full_name}</p>
                  <p className="text-gris">{formatArPhone(r.phone)}, ganó el {dt(r.created_at)} (encuesta N° {r.seq})</p>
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
  return status === "entregado" ? (
    <span className="rounded-full bg-marca-suave px-3 py-1 text-sm font-bold text-marca-texto">Entregado</span>
  ) : (
    <span className="rounded-full bg-marca px-3 py-1 text-sm font-bold text-white">Pendiente de entrega</span>
  );
}
