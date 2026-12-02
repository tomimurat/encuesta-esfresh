import Link from "next/link";
import { requireSession } from "@/lib/auth";
import { parseRange } from "@/lib/stats";
import { listParticipants, parseParticipantFilters } from "@/lib/participants";
import { ORIGINS, type OriginId } from "@/lib/config";
import { formatArPhone } from "@/lib/validation";
import { RangeFilter } from "@/components/panel/RangeFilter";

export const dynamic = "force-dynamic";

const FLAG_LABELS: Record<string, string> = {
  huella_repetida: "Huella de navegador repetida",
  sin_cookie: "Navegador sin cookies",
};

export default async function Participantes({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireSession("admin");
  const sp = await searchParams;
  const range = parseRange({ ...sp, r: typeof sp.r === "string" ? sp.r : "todo" });
  const pf = parseParticipantFilters(sp);
  const filters = { ...range, q: pf.q, winners: pf.winners, flagged: pf.flagged };
  const { rows, total } = await listParticipants(filters, pf.page);
  const pages = Math.max(1, Math.ceil(total / 50));

  const keep: Record<string, string> = {};
  if (pf.q) keep.q = pf.q;
  if (pf.winners) keep.g = pf.winners;
  if (pf.flagged) keep.f = "1";
  const rangeQs: Record<string, string> = { r: range.preset };
  if (range.preset === "custom") {
    if (range.from) rangeQs.desde = range.from;
    if (range.to) rangeQs.hasta = range.to;
  }
  const qs = (o: Record<string, string>) => "?" + new URLSearchParams({ ...rangeQs, ...keep, ...o }).toString();

  return (
    <div className="mx-auto max-w-7xl">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-extrabold tracking-tight">Participantes</h1>
          <p className="text-sm text-gris">{total} {total === 1 ? "encuesta" : "encuestas"} con estos filtros.</p>
        </div>
        <a
          href={`/api/panel/export${qs({})}`}
          className="rounded-lg border border-linea bg-white px-4 py-2 text-sm font-semibold text-marca-texto hover:border-marca/50"
        >
          Descargar CSV
        </a>
      </div>

      <div className="mt-5 flex flex-col gap-3">
        <RangeFilter base="/panel/participantes" preset={range.preset} from={range.from} to={range.to} extra={keep} />
        <form method="get" className="flex flex-wrap items-center gap-2 text-sm">
          {Object.entries(rangeQs).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
          <label htmlFor="q" className="sr-only">Buscar</label>
          <input id="q" name="q" defaultValue={pf.q} placeholder="Nombre, email, celular, código o N°"
            className="w-72 max-w-full rounded-lg border border-linea bg-white px-3 py-2" />
          <label htmlFor="g" className="sr-only">Ganadores</label>
          <select id="g" name="g" defaultValue={pf.winners} className="rounded-lg border border-linea bg-white px-3 py-2">
            <option value="">Todas las encuestas</option>
            <option value="todos">Solo ganadores</option>
            <option value="pendientes">Ganadores con premio pendiente</option>
            <option value="entregados">Ganadores con premio entregado</option>
            <option value="vencidos">Ganadores con premio vencido</option>
          </select>
          <label className="flex items-center gap-2 rounded-lg border border-linea bg-white px-3 py-2">
            <input type="checkbox" name="f" value="1" defaultChecked={pf.flagged} className="accent-[var(--color-marca)]" />
            Solo con alertas
          </label>
          <button className="rounded-lg bg-marca px-4 py-2 font-semibold text-white">Filtrar</button>
          {(pf.q || pf.winners || pf.flagged) && (
            <Link href={`/panel/participantes?${new URLSearchParams(rangeQs)}`} className="px-2 text-gris underline underline-offset-4">Limpiar</Link>
          )}
        </form>
      </div>

      <div className="mt-4 overflow-x-auto rounded-xl border border-linea bg-white">
        <table className="w-full min-w-[1180px] text-left text-sm">
          <thead className="border-b border-linea bg-fondo text-xs text-gris">
            <tr>
              <th className="px-3 py-2.5 font-semibold">N°</th>
              <th className="px-3 py-2.5 font-semibold">Fecha</th>
              <th className="px-3 py-2.5 font-semibold">Participante</th>
              <th className="px-3 py-2.5 font-semibold">Celular</th>
              <th className="px-3 py-2.5 text-center font-semibold">Calidad</th>
              <th className="px-3 py-2.5 text-center font-semibold">Atención</th>
              <th className="px-3 py-2.5 text-center font-semibold">Limpieza</th>
              <th className="px-3 py-2.5 text-center font-semibold">NPS</th>
              <th className="px-3 py-2.5 font-semibold">Encontró todo</th>
              <th className="px-3 py-2.5 font-semibold">Origen</th>
              <th className="px-3 py-2.5 font-semibold">Premio</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-linea">
            {rows.map((r) => (
              <tr key={r.id} className={`hover:bg-marca-suave/50 ${r.is_winner ? "bg-lima/15" : ""}`}>
                <td className="px-3 py-2.5 font-semibold tabular-nums">
                  <Link href={`/panel/participantes/${r.id}`} className="text-marca-texto underline-offset-4 hover:underline">{r.seq}</Link>
                </td>
                <td className="whitespace-nowrap px-3 py-2.5 tabular-nums text-gris">
                  {new Date(r.created_at).toLocaleString("es-AR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "America/Argentina/Cordoba", hourCycle: "h23" })}
                </td>
                <td className="px-3 py-2.5">
                  <Link href={`/panel/participantes/${r.id}`} className="font-medium hover:underline">{r.full_name}</Link>
                  <span className="block text-xs text-gris">{r.email}</span>
                  {r.flags.length > 0 && (
                    <span className="mt-0.5 inline-block rounded bg-marca/15 px-1.5 text-xs text-marca-texto" title={r.flags.map((f) => FLAG_LABELS[f] ?? f).join(", ")}>
                      Alerta: {r.flags.map((f) => FLAG_LABELS[f] ?? f).join(", ")}
                    </span>
                  )}
                </td>
                <td className="whitespace-nowrap px-3 py-2.5 tabular-nums">{formatArPhone(r.phone)}</td>
                <td className="px-3 py-2.5 text-center tabular-nums">{r.q_quality}</td>
                <td className="px-3 py-2.5 text-center tabular-nums">{r.q_staff}</td>
                <td className="px-3 py-2.5 text-center tabular-nums">{r.q_cleanliness}</td>
                <td className="px-3 py-2.5 text-center tabular-nums">{r.q_nps}</td>
                <td className="whitespace-nowrap px-3 py-2.5">
                  {r.q_found_all ? "Sí" : <span title={r.q_missing_products ?? ""}>No: <span className="text-gris">{truncate(r.q_missing_products ?? "", 24)}</span></span>}
                </td>
                <td className="whitespace-nowrap px-3 py-2.5 text-gris">{ORIGINS[r.origin as OriginId] ?? r.origin}</td>
                <td className="whitespace-nowrap px-3 py-2.5">
                  {r.is_winner ? (
                    <span className="block">
                      <span className="font-semibold tabular-nums">{r.prize_code}</span>
                      <span
                        className={`ml-2 rounded-full px-2 py-0.5 text-xs font-bold ${
                          r.prize_state === "entregado" ? "bg-marca-suave text-marca-texto" : r.prize_state === "vencido" ? "bg-error text-white" : "bg-marca text-white"
                        }`}
                      >
                        {r.prize_state === "entregado" ? "Entregado" : r.prize_state === "vencido" ? "Vencido" : "Pendiente"}
                      </span>
                    </span>
                  ) : (
                    <span className="text-gris">–</span>
                  )}
                </td>
              </tr>
            ))}
            {!rows.length && (
              <tr>
                <td colSpan={11} className="px-3 py-10 text-center text-gris">
                  No hay encuestas con estos filtros. Probá con otro período o limpiá la búsqueda.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {pages > 1 && (
        <nav aria-label="Páginas" className="mt-4 flex items-center justify-between text-sm">
          <span className="text-gris">Página {pf.page} de {pages}</span>
          <div className="flex gap-2">
            {pf.page > 1 && <Link href={`/panel/participantes${qs({ p: String(pf.page - 1) })}`} className="rounded-lg border border-linea bg-white px-3 py-1.5">Anterior</Link>}
            {pf.page < pages && <Link href={`/panel/participantes${qs({ p: String(pf.page + 1) })}`} className="rounded-lg border border-linea bg-white px-3 py-1.5">Siguiente</Link>}
          </div>
        </nav>
      )}
    </div>
  );
}

function truncate(s: string, n: number) {
  return s.length > n ? s.slice(0, n - 1) + "…" : s;
}
