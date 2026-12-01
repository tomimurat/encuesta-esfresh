import Link from "next/link";

const PRESETS = [
  { r: "7", label: "7 días" },
  { r: "30", label: "30 días" },
  { r: "90", label: "90 días" },
  { r: "todo", label: "Todo" },
];

/** Filtro de período en una sola fila. Funciona sin JavaScript (links + formulario GET). */
export function RangeFilter({ base, preset, from, to, extra = {} }: { base: string; preset: string; from: string | null; to: string | null; extra?: Record<string, string> }) {
  const qs = (o: Record<string, string>) => "?" + new URLSearchParams({ ...extra, ...o }).toString();
  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="flex rounded-lg border border-linea bg-white p-0.5" role="group" aria-label="Período">
        {PRESETS.map((p) => (
          <Link
            key={p.r}
            href={base + qs({ r: p.r })}
            aria-current={preset === p.r ? "true" : undefined}
            className={`rounded-md px-3 py-1.5 text-sm font-medium ${preset === p.r ? "bg-marca text-white" : "text-gris hover:text-tinta"}`}
          >
            {p.label}
          </Link>
        ))}
      </div>
      <form method="get" action={base} className="flex items-center gap-1.5 text-sm">
        {Object.entries(extra).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
        <input type="hidden" name="r" value="custom" />
        <label className="sr-only" htmlFor="desde">Desde</label>
        <input id="desde" type="date" name="desde" defaultValue={from ?? ""} className="rounded-lg border border-linea bg-white px-2 py-1.5" />
        <span className="text-gris">a</span>
        <label className="sr-only" htmlFor="hasta">Hasta</label>
        <input id="hasta" type="date" name="hasta" defaultValue={to ?? ""} className="rounded-lg border border-linea bg-white px-2 py-1.5" />
        <button className={`rounded-lg px-3 py-1.5 font-medium ${preset === "custom" ? "bg-marca text-white" : "border border-linea bg-white text-tinta"}`}>Aplicar</button>
      </form>
    </div>
  );
}
