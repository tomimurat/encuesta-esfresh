import Link from "next/link";
import { requireSession } from "@/lib/auth";
import { dashboardStats, parseRange } from "@/lib/stats";
import { ORIGINS, PRIZE_EVERY, type OriginId } from "@/lib/config";
import { RangeFilter } from "@/components/panel/RangeFilter";
import { DailyChart, DistributionChart, HoursChart, NpsChart, RankBars } from "@/components/panel/Charts";

export const dynamic = "force-dynamic";

const f1 = (n: number) => n.toLocaleString("es-AR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const pct = (n: number | null) => (n == null ? "–" : `${Math.round(n * 100)} %`);

export default async function Dashboard({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireSession("admin");
  const sp = await searchParams;
  const range = parseRange(sp);
  const s = await dashboardStats(range);

  const avgAll = s.avg.quality == null ? null : (s.avg.quality + (s.avg.staff ?? 0) + (s.avg.clean ?? 0)) / 3;

  return (
    <div className="mx-auto max-w-6xl">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-extrabold tracking-tight">Resumen de la encuesta</h1>
          <p className="text-sm text-gris">
            {s.totalAllTime} encuestas desde el inicio. La próxima ganadora llega en{" "}
            <strong className="text-tinta">{s.nextWinnerIn === PRIZE_EVERY ? PRIZE_EVERY : s.nextWinnerIn}</strong>{" "}
            {s.nextWinnerIn === 1 ? "encuesta" : "encuestas"}.
          </p>
        </div>
        <RangeFilter base="/panel" preset={range.preset} from={range.from} to={range.to} />
      </div>

      {/* Indicadores */}
      <section aria-label="Indicadores" className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-6">
        <Stat label="Encuestas" value={String(s.total)} sub={range.from ? "en el período" : "en total"} />
        <Stat label="Satisfacción" value={avgAll == null ? "–" : f1(avgAll)} unit="/ 5" sub="calidad, atención y limpieza" />
        <Stat
          label="NPS"
          value={s.nps == null ? "–" : (s.nps > 0 ? "+" : "") + s.nps}
          sub={s.npsShares ? `${pct(s.npsShares.promoters)} promotores, ${pct(s.npsShares.detractors)} detractores` : "sin datos"}
        />
        <Stat label="Encontraron todo" value={pct(s.foundAll)} sub="de lo que buscaban" />
        <Stat label="Les ofrecieron promos" value={pct(s.promos)} sub="bancarias o descuentos" />
        <Link href="/panel/premios" className="rounded-xl border border-linea bg-white p-4 transition hover:border-marca/40">
          <p className="text-sm text-gris">Premios</p>
          <p className="mt-1 font-display text-3xl font-extrabold tabular-nums text-marca-texto">{s.prizes.pending}</p>
          <p className="text-xs text-gris">
            por entregar, {s.prizes.delivered} {s.prizes.delivered === 1 ? "entregado" : "entregados"}
            {s.prizes.expired ? `, ${s.prizes.expired} ${s.prizes.expired === 1 ? "vencido" : "vencidos"}` : ""}
          </p>
        </Link>
      </section>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card title="Encuestas por día" className="lg:col-span-2">
          <DailyChart data={s.days} />
        </Card>
        <Card title="Promedio por aspecto">
          <ul className="space-y-4 pt-1">
            {[
              ["Calidad de productos", s.avg.quality],
              ["Atención del personal", s.avg.staff],
              ["Limpieza y orden", s.avg.clean],
            ].map(([label, v]) => (
              <li key={label as string}>
                <div className="flex items-baseline justify-between text-sm">
                  <span>{label}</span>
                  <span className="font-display text-xl font-bold tabular-nums">{v == null ? "–" : f1(v as number)}</span>
                </div>
                <div className="mt-1 h-2 rounded-full bg-marca-suave">
                  <div className="h-full rounded-full bg-marca" style={{ width: v == null ? 0 : `${(((v as number) - 1) / 4) * 100}%` }} />
                </div>
              </li>
            ))}
            <li className="border-t border-linea pt-3 text-sm text-gris">
              {pct(s.optIn)} aceptó recibir ofertas y novedades.
            </li>
          </ul>
        </Card>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card title="Cómo calificaron cada aspecto">
          <DistributionChart data={s.distribution} />
        </Card>
        <Card title="¿Recomendarían Es Fresh? (0 a 10)">
          <NpsChart data={s.npsDist} />
        </Card>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card title="Productos que no encontraron" subtitle="Menciones en la respuesta “¿Qué te gustaría encontrar?”">
          <RankBars data={s.missingTop} />
        </Card>
        <Card title="A qué hora responden">
          <HoursChart data={s.hourDist} />
        </Card>
        <Card title="Por dónde llegaron">
          <RankBars data={s.origins.map((o) => ({ label: ORIGINS[o.origin as OriginId] ?? o.origin, n: o.n }))} />
        </Card>
      </div>

      <Card title="Últimos comentarios" className="mt-4">
        {s.comments.length ? (
          <ul className="divide-y divide-linea">
            {s.comments.map((c) => (
              <li key={c.id} className="py-3">
                <Link href={`/panel/participantes/${c.id}`} className="group block">
                  <p className="text-tinta group-hover:underline">“{c.comment}”</p>
                  <p className="mt-1 text-xs text-gris">
                    {c.full_name}, encuesta N° {c.seq}, {new Date(c.created_at).toLocaleDateString("es-AR")}. Calidad {c.q_quality}, atención {c.q_staff}, limpieza {c.q_cleanliness}, NPS {c.q_nps}
                  </p>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-gris">Todavía no hay comentarios en este período.</p>
        )}
      </Card>
    </div>
  );
}

function Stat({ label, value, unit, sub }: { label: string; value: string; unit?: string; sub?: string }) {
  return (
    <div className="rounded-xl border border-linea bg-white p-4">
      <p className="text-sm text-gris">{label}</p>
      <p className="mt-1 font-display text-3xl font-extrabold tabular-nums text-tinta">
        {value}
        {unit && <span className="ml-1 text-base font-semibold text-gris">{unit}</span>}
      </p>
      {sub && <p className="text-xs text-gris">{sub}</p>}
    </div>
  );
}

function Card({ title, subtitle, children, className = "" }: { title: string; subtitle?: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={`rounded-xl border border-linea bg-white p-5 ${className}`}>
      <h2 className="font-display text-lg font-bold">{title}</h2>
      {subtitle && <p className="text-xs text-gris">{subtitle}</p>}
      <div className="mt-3">{children}</div>
    </section>
  );
}
