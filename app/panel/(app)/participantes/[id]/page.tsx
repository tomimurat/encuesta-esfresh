import Link from "next/link";
import { notFound } from "next/navigation";
import { requireSession } from "@/lib/auth";
import { getParticipant } from "@/lib/participants";
import { ORIGINS, type OriginId } from "@/lib/config";
import { formatArPhone } from "@/lib/validation";
import { DeliverForm } from "@/components/panel/DeliverForm";
import { extendPrizeAction, undoDeliveryAction } from "../../../actions";

export const dynamic = "force-dynamic";

const WORDS = ["Muy mala", "Mala", "Regular", "Buena", "Excelente"];
const dt = (d: string) =>
  new Date(d).toLocaleString("es-AR", { dateStyle: "full", timeStyle: "short", timeZone: "America/Argentina/Cordoba", hourCycle: "h23" });

export default async function Detalle({ params }: { params: Promise<{ id: string }> }) {
  await requireSession("admin");
  const { id } = await params;
  const r = await getParticipant(Number(id));
  if (!r) notFound();

  return (
    <div className="mx-auto max-w-3xl">
      <Link href="/panel/participantes" className="text-sm text-marca-texto underline-offset-4 hover:underline">Volver a participantes</Link>
      <div className="mt-3 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-extrabold tracking-tight">{r.full_name}</h1>
          <p className="text-sm text-gris">Encuesta N° {r.seq}, {dt(r.created_at)}</p>
        </div>
        {r.is_winner && (
          <span
            className={`rounded-full px-3 py-1 text-sm font-bold ${
              r.prize_state === "entregado" ? "bg-marca-suave text-marca-texto" : r.prize_state === "vencido" ? "bg-error text-white" : "bg-marca text-white"
            }`}
          >
            Ganador: {r.prize_code}
          </span>
        )}
      </div>

      {r.is_winner && (
        <section className="mt-5 rounded-xl border border-linea bg-white p-5">
          <h2 className="font-display text-lg font-bold">Premio</h2>
          {r.prize_status === "entregado" ? (
            <div className="mt-2 text-sm">
              <p><strong>{r.prize_description}</strong></p>
              <p className="text-gris">Entregado por {r.prize_delivered_by} el {dt(r.prize_delivered_at!)}.</p>
              <form action={undoDeliveryAction} className="mt-3">
                <input type="hidden" name="id" value={r.id} />
                <button className="text-sm text-error underline underline-offset-4">Deshacer entrega</button>
              </form>
            </div>
          ) : r.prize_state === "vencido" ? (
            <div className="mt-2 text-sm">
              <p className="font-semibold text-error">Venció el {dt(r.prize_expires_at!)} sin que lo retiraran.</p>
              <form action={extendPrizeAction} className="mt-3">
                <input type="hidden" name="id" value={r.id} />
                <button className="rounded-lg border border-linea px-3 py-1.5 text-sm font-semibold">Extender 24 h desde ahora</button>
              </form>
            </div>
          ) : (
            <>
              <p className="mt-1 text-sm text-gris">
                {r.prize_expires_at ? `Pendiente. Vence el ${dt(r.prize_expires_at)}.` : "Pendiente, sin vencimiento (ganó antes de la regla de 24 horas)."}
              </p>
              <DeliverForm id={r.id} code={r.prize_code!} />
            </>
          )}
        </section>
      )}

      <section className="mt-5 rounded-xl border border-linea bg-white p-5">
        <h2 className="font-display text-lg font-bold">Contacto</h2>
        <dl className="mt-3 grid grid-cols-[10rem_1fr] gap-y-2 text-sm">
          <dt className="text-gris">Email</dt><dd><a className="text-marca-texto underline-offset-4 hover:underline" href={`mailto:${r.email}`}>{r.email}</a></dd>
          <dt className="text-gris">Celular</dt>
          <dd>
            {formatArPhone(r.phone)}{" "}
            <a className="ml-2 text-marca-texto underline-offset-4 hover:underline" href={`https://wa.me/549${r.phone}`} target="_blank" rel="noreferrer">Abrir WhatsApp</a>
          </dd>
          <dt className="text-gris">Acepta ofertas</dt><dd>{r.marketing_opt_in ? "Sí" : "No"}</dd>
          <dt className="text-gris">Llegó por</dt><dd>{ORIGINS[r.origin as OriginId] ?? r.origin}</dd>
        </dl>
      </section>

      <section className="mt-5 rounded-xl border border-linea bg-white p-5">
        <h2 className="font-display text-lg font-bold">Respuestas</h2>
        <dl className="mt-3 space-y-3 text-sm">
          <Answer q="Calidad de los productos" a={`${r.q_quality} de 5 (${WORDS[r.q_quality - 1]})`} />
          <Answer q="¿Encontró todo lo que buscaba?" a={r.q_found_all ? "Sí" : "No"} />
          {!r.q_found_all && <Answer q="Productos que le gustaría encontrar" a={r.q_missing_products ?? ""} />}
          <Answer q="Amabilidad y atención del personal" a={`${r.q_staff} de 5 (${WORDS[r.q_staff - 1]})`} />
          <Answer q="¿Le ofrecieron promociones, descuentos o facilidades de pago?" a={r.q_promos_offered ? "Sí" : "No"} />
          <Answer q="Limpieza y orden" a={`${r.q_cleanliness} de 5 (${WORDS[r.q_cleanliness - 1]})`} />
          <Answer q="¿Recomendaría Es Fresh? (0 a 10)" a={String(r.q_nps)} />
          <Answer q="Comentario" a={r.comment ?? "Sin comentario"} />
        </dl>
      </section>

      <details className="mt-5 rounded-xl border border-linea bg-white p-5 text-sm">
        <summary className="cursor-pointer font-semibold">Datos técnicos anti-repetición</summary>
        <dl className="mt-3 grid grid-cols-[10rem_1fr] gap-y-2 break-all text-gris">
          <dt>Alertas</dt><dd>{r.flags.length ? r.flags.join(", ") : "Ninguna"}</dd>
          <dt>Huella</dt><dd>{r.fingerprint ?? "–"}</dd>
          <dt>Navegador</dt><dd>{r.user_agent}</dd>
        </dl>
      </details>
    </div>
  );
}

function Answer({ q, a }: { q: string; a: string }) {
  return (
    <div className="border-b border-linea pb-3 last:border-0">
      <dt className="text-gris">{q}</dt>
      <dd className="mt-0.5 font-medium text-tinta">{a}</dd>
    </div>
  );
}
