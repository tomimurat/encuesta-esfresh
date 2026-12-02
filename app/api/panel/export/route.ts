import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { parseRange } from "@/lib/stats";
import { allParticipants, parseParticipantFilters } from "@/lib/participants";
import { ORIGINS, type OriginId } from "@/lib/config";

export const dynamic = "force-dynamic";

const esc = (v: unknown) => {
  const s = v == null ? "" : String(v);
  // Evita inyección de fórmulas al abrir en Excel
  const safe = /^[=+\-@]/.test(s) ? `'${s}` : s;
  return /[";\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

export async function GET(req: Request) {
  const s = await getSession();
  if (!s || s.role !== "admin") return NextResponse.json({ error: "No autorizado" }, { status: 401 });

  const sp = Object.fromEntries(new URL(req.url).searchParams);
  const range = parseRange({ ...sp, r: sp.r ?? "todo" });
  const pf = parseParticipantFilters(sp);
  const rows = await allParticipants({ ...range, q: pf.q, winners: pf.winners, flagged: pf.flagged });

  const header = [
    "N°", "Fecha", "Nombre y apellido", "Email", "Celular", "Acepta ofertas", "Calidad (1-5)", "Encontró todo",
    "Productos que buscaba", "Atención (1-5)", "Le ofrecieron promos", "Limpieza (1-5)", "Recomendación (0-10)",
    "Comentario", "Origen", "Ganador", "Código", "Estado premio", "Vence", "Premio entregado", "Entregado por", "Fecha entrega", "Alertas",
  ];
  const fmt = (d: string | null) => (d ? new Date(d).toLocaleString("es-AR", { timeZone: "America/Argentina/Cordoba", hourCycle: "h23" }) : "");
  const lines = rows.map((r) =>
    [
      r.seq, fmt(r.created_at), r.full_name, r.email, r.phone, r.marketing_opt_in ? "Sí" : "No", r.q_quality,
      r.q_found_all ? "Sí" : "No", r.q_missing_products, r.q_staff, r.q_promos_offered ? "Sí" : "No", r.q_cleanliness, r.q_nps,
      r.comment, ORIGINS[r.origin as OriginId] ?? r.origin, r.is_winner ? "Sí" : "No", r.prize_code, r.prize_state, fmt(r.prize_expires_at),
      r.prize_description, r.prize_delivered_by, fmt(r.prize_delivered_at), r.flags.join(" "),
    ].map(esc).join(";"),
  );
  // Separador ; y BOM UTF-8 para que Excel en español lo abra bien
  const csv = "﻿" + [header.join(";"), ...lines].join("\r\n");
  const date = new Date().toISOString().slice(0, 10);
  return new NextResponse(csv, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="encuestas-esfresh-${date}.csv"`,
    },
  });
}
