"use client";

import {
  Bar, BarChart, CartesianGrid, Cell, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";

// Tokens de gráfico: una sola serie usa el naranja de marca; las escalas malo→bueno son divergentes (rojo↔verde) con gris neutro al medio.
// Paleta validada para daltonismo (ΔE adyacente ≥ 11,7) con el validador de dataviz.
const C = {
  series: "#e0531f",
  grid: "#ece7e3",
  axis: "#6b6460",
  text: "#231a15",
  surface: "#ffffff",
};
export const RATING_COLORS = ["#b42318", "#ee8c76", "#d3ccc7", "#5fb47f", "#1f7a47"];
export const RATING_LABELS = ["Muy mala", "Mala", "Regular", "Buena", "Excelente"];
export const NPS_COLORS = { detractor: "#b42318", pasivo: "#d3ccc7", promotor: "#1f7a47" } as const;

const axisProps = {
  stroke: C.grid,
  tick: { fill: C.axis, fontSize: 12 },
  tickLine: false,
} as const;

function TipBox({ title, rows }: { title: string; rows: { label: string; value: string; color?: string }[] }) {
  return (
    <div className="rounded-lg border border-linea bg-white px-3 py-2 text-xs shadow-lg">
      <p className="mb-1 font-semibold text-tinta">{title}</p>
      {rows.map((r) => (
        <p key={r.label} className="flex items-center gap-2 text-tinta">
          {r.color && <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: r.color }} />}
          <span className="text-gris">{r.label}</span>
          <span className="ml-auto font-semibold tabular-nums">{r.value}</span>
        </p>
      ))}
    </div>
  );
}

const fmtDay = (d: string) => {
  const [, m, day] = d.split("-");
  return `${Number(day)}/${Number(m)}`;
};

// ---------- Encuestas por día ----------

export function DailyChart({ data }: { data: { day: string; n: number; score: number | null }[] }) {
  if (!data.length) return <Empty />;
  return (
    <div className="h-64" role="img" aria-label="Encuestas por día">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: -18 }}>
          <CartesianGrid vertical={false} stroke={C.grid} />
          <XAxis dataKey="day" tickFormatter={fmtDay} {...axisProps} minTickGap={24} />
          <YAxis allowDecimals={false} {...axisProps} axisLine={false} width={44} />
          <Tooltip
            cursor={{ stroke: C.axis, strokeWidth: 1 }}
            content={({ active, payload }) =>
              active && payload?.length ? (
                <TipBox
                  title={new Date(`${payload[0].payload.day}T12:00:00`).toLocaleDateString("es-AR", { weekday: "long", day: "numeric", month: "long" })}
                  rows={[
                    { label: "Encuestas", value: String(payload[0].payload.n), color: C.series },
                    ...(payload[0].payload.score != null
                      ? [{ label: "Satisfacción promedio", value: `${payload[0].payload.score.toFixed(1)} / 5` }]
                      : []),
                  ]}
                />
              ) : null
            }
          />
          <Line type="monotone" dataKey="n" stroke={C.series} strokeWidth={2} dot={data.length <= 31 ? { r: 3, fill: C.series, strokeWidth: 0 } : false} activeDot={{ r: 5, stroke: C.surface, strokeWidth: 2 }} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

// ---------- Distribución 1 a 5 (barras apiladas al 100 %) ----------

export function DistributionChart({ data }: { data: Record<string, number | string>[] }) {
  const pct = data.map((r) => {
    const total = Number(r.total) || 1;
    const out: Record<string, number | string> = { dim: r.dim, total: Number(r.total) };
    for (let v = 1; v <= 5; v++) {
      out[`v${v}`] = (Number(r[`v${v}`]) / total) * 100;
      out[`n${v}`] = Number(r[`v${v}`]);
    }
    return out;
  });
  if (!data.some((r) => Number(r.total) > 0)) return <Empty />;
  return (
    <div>
      <Legend items={RATING_LABELS.map((l, i) => ({ label: `${i + 1}: ${l}`, color: RATING_COLORS[i] }))} />
      <div className="h-44" role="img" aria-label="Distribución de calificaciones por dimensión">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={pct} layout="vertical" margin={{ top: 4, right: 8, bottom: 0, left: 0 }} barCategoryGap={14}>
            <XAxis type="number" domain={[0, 100]} tickFormatter={(v) => `${v}%`} {...axisProps} />
            <YAxis type="category" dataKey="dim" width={150} {...axisProps} axisLine={false} tick={{ fill: C.text, fontSize: 12 }} />
            <Tooltip
              cursor={{ fill: "rgba(240,104,56,0.08)" }}
              content={({ active, payload }) =>
                active && payload?.length ? (
                  <TipBox
                    title={String(payload[0].payload.dim)}
                    rows={[5, 4, 3, 2, 1].map((v) => ({
                      label: `${v}: ${RATING_LABELS[v - 1]}`,
                      value: `${Number(payload[0].payload[`v${v}`]).toFixed(0)} % (${payload[0].payload[`n${v}`]})`,
                      color: RATING_COLORS[v - 1],
                    }))}
                  />
                ) : null
              }
            />
            {[1, 2, 3, 4, 5].map((v) => (
              <Bar key={v} dataKey={`v${v}`} stackId="a" fill={RATING_COLORS[v - 1]} stroke={C.surface} strokeWidth={2}
                radius={v === 1 ? [4, 0, 0, 4] : v === 5 ? [0, 4, 4, 0] : 0} isAnimationActive={false} />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

// ---------- NPS 0–10 ----------

export function NpsChart({ data }: { data: { v: number; n: number; group: string }[] }) {
  if (!data.some((d) => d.n > 0)) return <Empty />;
  return (
    <div>
      <Legend
        items={[
          { label: "Detractores (0–6)", color: NPS_COLORS.detractor },
          { label: "Pasivos (7–8)", color: NPS_COLORS.pasivo },
          { label: "Promotores (9–10)", color: NPS_COLORS.promotor },
        ]}
      />
      <div className="h-52" role="img" aria-label="Distribución de respuestas de recomendación del 0 al 10">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 8, right: 4, bottom: 0, left: -18 }} barCategoryGap={3}>
            <CartesianGrid vertical={false} stroke={C.grid} />
            <XAxis dataKey="v" {...axisProps} />
            <YAxis allowDecimals={false} {...axisProps} axisLine={false} width={44} />
            <Tooltip
              cursor={{ fill: "rgba(240,104,56,0.08)" }}
              content={({ active, payload }) =>
                active && payload?.length ? (
                  <TipBox title={`Puntaje ${payload[0].payload.v}`} rows={[{ label: "Respuestas", value: String(payload[0].payload.n), color: NPS_COLORS[payload[0].payload.group as keyof typeof NPS_COLORS] }]} />
                ) : null
              }
            />
            <Bar dataKey="n" radius={[4, 4, 0, 0]} isAnimationActive={false}>
              {data.map((d) => (
                <Cell key={d.v} fill={NPS_COLORS[d.group as keyof typeof NPS_COLORS]} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

// ---------- Columnas simples (horas) ----------

export function HoursChart({ data }: { data: { h: number; n: number }[] }) {
  if (!data.some((d) => d.n > 0)) return <Empty />;
  return (
    <div className="h-52" role="img" aria-label="Encuestas por hora del día">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 4, bottom: 0, left: -18 }} barCategoryGap={3}>
          <CartesianGrid vertical={false} stroke={C.grid} />
          <XAxis dataKey="h" tickFormatter={(h) => `${h}h`} {...axisProps} interval="preserveStartEnd" />
          <YAxis allowDecimals={false} {...axisProps} axisLine={false} width={44} />
          <Tooltip
            cursor={{ fill: "rgba(240,104,56,0.08)" }}
            content={({ active, payload }) =>
              active && payload?.length ? (
                <TipBox title={`${payload[0].payload.h}:00 a ${payload[0].payload.h}:59`} rows={[{ label: "Encuestas", value: String(payload[0].payload.n), color: C.series }]} />
              ) : null
            }
          />
          <Bar dataKey="n" fill={C.series} radius={[4, 4, 0, 0]} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

// ---------- Barras horizontales rankeadas (HTML, con valor visible) ----------

export function RankBars({ data, unit = "" }: { data: { label: string; n: number }[]; unit?: string }) {
  if (!data.length) return <Empty />;
  const max = Math.max(...data.map((d) => d.n), 1);
  return (
    <ul className="space-y-2.5">
      {data.map((d) => (
        <li key={d.label} className="grid grid-cols-[minmax(0,10rem)_1fr_auto] items-center gap-3 text-sm" title={`${d.label}: ${d.n}${unit}`}>
          <span className="truncate text-tinta">{d.label}</span>
          <span className="h-3 rounded-r bg-marca-suave">
            <span className="block h-full rounded-r" style={{ width: `${(d.n / max) * 100}%`, background: C.series, borderRadius: "0 4px 4px 0" }} />
          </span>
          <span className="w-8 text-right font-semibold tabular-nums text-tinta">{d.n}</span>
        </li>
      ))}
    </ul>
  );
}

export function Legend({ items }: { items: { label: string; color: string }[] }) {
  return (
    <ul className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-gris">
      {items.map((i) => (
        <li key={i.label} className="flex items-center gap-1.5">
          <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: i.color }} />
          {i.label}
        </li>
      ))}
    </ul>
  );
}

function Empty() {
  return <p className="grid h-32 place-items-center text-sm text-gris">Sin respuestas en este período.</p>;
}
