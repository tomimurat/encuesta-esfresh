"use client";

import { useEffect, useState } from "react";
import confetti from "canvas-confetti";
import { Wordmark } from "./Wordmark";
import { BRANCHES, DEFAULT_BRANCH, TZ } from "@/lib/config";

interface Props {
  firstName: string | null;
  code: string;
  /** ISO del vencimiento; null = sin vencimiento */
  expiresAt: string | null;
  inStore: boolean;
  prizeStatus?: string | null;
  celebrate?: boolean;
  demo?: boolean;
  onRestart?: () => void;
}

const branch = BRANCHES[DEFAULT_BRANCH];

/** "miércoles 3 de diciembre a las 15:42 h" */
export function formatDeadline(iso: string) {
  const d = new Date(iso);
  const day = d.toLocaleDateString("es-AR", { weekday: "long", day: "numeric", month: "long", timeZone: TZ });
  const time = d.toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: TZ });
  return `${day.replace(",", "")} a las ${time} h`;
}

function remaining(ms: number) {
  const t = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const sec = t % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
}

function useClock() {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);
  return now;
}

export function WinnerScreen({ firstName, code, expiresAt, inStore, prizeStatus, celebrate = true, demo = false, onRestart }: Props) {
  const now = useClock();
  const delivered = prizeStatus === "entregado";
  const msLeft = expiresAt && now ? new Date(expiresAt).getTime() - now.getTime() : null;
  const expired = !delivered && (prizeStatus === "vencido" || (msLeft !== null && msLeft <= 0));
  const active = !delivered && !expired;
  const deadline = expiresAt ? formatDeadline(expiresAt) : null;

  useEffect(() => {
    if (!celebrate || !active) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const colors = ["#ffffff", "#ffd166", "#d4e94b", "#231a15"];
    const end = Date.now() + 2200;
    const shoot = () => {
      confetti({ particleCount: 6, angle: 60, spread: 70, origin: { x: 0, y: 0.7 }, colors, scalar: 1.1 });
      confetti({ particleCount: 6, angle: 120, spread: 70, origin: { x: 1, y: 0.7 }, colors, scalar: 1.1 });
      if (Date.now() < end) requestAnimationFrame(shoot);
    };
    const t = setTimeout(() => {
      confetti({ particleCount: 140, spread: 100, startVelocity: 45, origin: { y: 0.35 }, colors });
      shoot();
    }, 350);
    // Vibración corta en celulares que lo permiten
    try { navigator.vibrate?.([120, 60, 120]); } catch {}
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [celebrate]);

  const time = now?.toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23", timeZone: TZ }) ?? "--:--:--";
  const rawDate = now?.toLocaleDateString("es-AR", { weekday: "long", day: "numeric", month: "long", timeZone: TZ }) ?? "";
  const date = rawDate.charAt(0).toUpperCase() + rawDate.slice(1);

  return (
    <main
      className="relative min-h-dvh overflow-hidden text-white"
      style={{
        background: active
          ? "linear-gradient(180deg, #f06838 0%, #f06838 45%, #c2461a 100%)"
          : "linear-gradient(180deg, #5a4a42 0%, #231a15 100%)",
      }}
      aria-live="polite"
    >
      {/* Rayos de fondo */}
      <div
        aria-hidden
        className={`pointer-events-none absolute inset-0 ${active ? "opacity-15" : "opacity-0"}`}
        style={{
          background:
            "repeating-conic-gradient(from 0deg at 50% 32%, #ffffff 0deg 9deg, transparent 9deg 22.5deg)",
        }}
      />

      <div className="relative mx-auto flex min-h-dvh max-w-md flex-col px-5 pb-8 pt-5">
        <div className="flex items-center justify-between">
          <Wordmark light className="h-7" />
          <div className="rounded-xl bg-black/20 px-3 py-1.5 text-right leading-tight">
            <div className="font-display text-lg font-bold tabular-nums" aria-label="Hora actual">{time}</div>
            <div className="text-xs font-medium text-white">{date}</div>
          </div>
        </div>

        <h1 className="anim-pop mt-8 text-center font-display text-[4.6rem] font-extrabold leading-[0.85] tracking-tight drop-shadow-[0_4px_0_rgba(0,0,0,0.12)]">
          {delivered ? "Premio entregado" : expired ? "Premio vencido" : "¡Ganaste!"}
        </h1>
        <p className="anim-rise mt-4 text-center text-lg leading-snug [animation-delay:250ms]">
          {expired ? (
            <>{firstName ? `${firstName}, el` : "El"} plazo para retirar tu premio terminó{deadline ? ` el ${deadline}` : ""}.</>
          ) : (
            <>
              {firstName ? `${firstName}, tu` : "Tu"} encuesta se lleva un <strong className="font-bold">premio sorpresa</strong>.
            </>
          )}
        </p>

        {/* Cupón */}
        <div className="anim-rise relative mt-7 [animation-delay:450ms]">
          <div
            className={`ticket relative overflow-hidden rounded-2xl bg-white px-6 py-6 text-center text-tinta shadow-[0_18px_40px_-12px_rgba(80,30,0,0.55)] ${active ? "anim-pulse" : ""}`}
          >
            {demo && (
              <p
                className="-mx-6 -mt-6 mb-4 py-1.5 text-sm font-bold text-white"
                style={{ background: "repeating-linear-gradient(-45deg, #231a15 0 12px, #3a2c24 12px 24px)" }}
              >
                PRUEBA: no válido para retirar premio
              </p>
            )}
            {active && (
              <span aria-hidden className="anim-sweep absolute inset-y-0 left-0 w-1/4 bg-gradient-to-r from-transparent via-lima/50 to-transparent" />
            )}
            <p className="text-sm text-gris">Código de premio</p>
            <p className={`mt-1 select-all font-display text-[2.6rem] font-extrabold tracking-wider tabular-nums ${active ? "text-marca-texto" : "text-gris line-through"}`}>
              {code}
            </p>
            <div className="mx-auto my-4 border-t-2 border-dashed border-linea" />
            {delivered ? (
              <p className="font-semibold text-marca-texto">Este premio ya fue retirado. ¡Gracias por participar!</p>
            ) : expired ? (
              <p className="text-base text-gris">Este código ya no se puede canjear. Si creés que hay un error, consultalo en la caja de {branch.name}.</p>
            ) : (
              <>
                {inStore ? (
                  <p className="font-display text-2xl font-bold leading-tight">Mostrale esta pantalla al cajero</p>
                ) : (
                  <>
                    <p className="font-display text-2xl font-bold leading-tight">Retiralo en {branch.name}</p>
                    <p className="mt-1 text-base">{branch.address}</p>
                  </>
                )}
                {msLeft !== null && (
                  <div className="mt-4 rounded-xl bg-marca-suave px-4 py-3">
                    <p className="text-sm text-tinta">Tenés tiempo para retirarlo</p>
                    <p className="font-display text-3xl font-extrabold tabular-nums text-marca-texto" aria-label="Tiempo restante para retirar el premio">
                      {remaining(msLeft)}
                    </p>
                    <p className="text-sm text-gris">hasta el {deadline}</p>
                  </div>
                )}
                <p className="mt-3 text-sm text-gris">
                  {!inStore
                    ? "Mostrá este código en la caja."
                    : expiresAt
                      ? `Si te vas antes, podés retirarlo dentro de ese plazo en ${branch.name}.`
                      : `Si te vas antes, podés retirarlo cuando vuelvas a ${branch.name}.`}
                </p>
              </>
            )}
          </div>
        </div>

        <div className="mt-auto pt-8 text-center text-sm text-white/90">
          {active && <p>Si perdés el código, con tu número de celular lo encontramos.</p>}
          {active && <p className="mt-1 text-white/75">La hora en vivo confirma que esta pantalla no es una captura.</p>}
          {onRestart && (
            <button type="button" onClick={onRestart} className="mt-5 w-full rounded-2xl bg-white/15 py-3 font-semibold text-white ring-1 ring-white/40">
              Probar de nuevo
            </button>
          )}
        </div>
      </div>
    </main>
  );
}
