"use client";

import { useEffect, useState } from "react";
import confetti from "canvas-confetti";
import { Wordmark } from "./Wordmark";
import { BRANCHES, DEFAULT_BRANCH } from "@/lib/config";

interface Props {
  firstName: string | null;
  code: string;
  seq: number | null;
  inStore: boolean;
  prizeStatus?: string | null;
  celebrate?: boolean;
  demo?: boolean;
  onRestart?: () => void;
}

const branch = BRANCHES[DEFAULT_BRANCH];

function useClock() {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);
  return now;
}

export function WinnerScreen({ firstName, code, seq, inStore, prizeStatus, celebrate = true, demo = false, onRestart }: Props) {
  const now = useClock();
  const delivered = prizeStatus === "entregado";

  useEffect(() => {
    if (!celebrate || delivered) return;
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
  }, [celebrate, delivered]);

  const time = now?.toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit", second: "2-digit" }) ?? "--:--:--";
  const rawDate = now?.toLocaleDateString("es-AR", { weekday: "long", day: "numeric", month: "long" }) ?? "";
  const date = rawDate.charAt(0).toUpperCase() + rawDate.slice(1);

  return (
    <main
      className="relative min-h-dvh overflow-hidden text-white"
      style={{ background: "linear-gradient(180deg, #f06838 0%, #f06838 45%, #c2461a 100%)" }}
      aria-live="polite"
    >
      {/* Rayos de fondo */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-15"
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
          {delivered ? "Premio entregado" : "¡Ganaste!"}
        </h1>
        <p className="anim-rise mt-4 text-center text-lg leading-snug [animation-delay:250ms]">
          {firstName ? `${firstName}, tu` : "Tu"} encuesta{seq ? ` fue la número ${seq} y` : ""} se lleva un{" "}
          <strong className="font-bold">premio sorpresa</strong>.
        </p>

        {/* Cupón */}
        <div className="anim-rise relative mt-7 [animation-delay:450ms]">
          <div
            className={`ticket relative overflow-hidden rounded-2xl bg-white px-6 py-6 text-center text-tinta shadow-[0_18px_40px_-12px_rgba(80,30,0,0.55)] ${delivered ? "" : "anim-pulse"}`}
          >
            {demo && (
              <p
                className="-mx-6 -mt-6 mb-4 py-1.5 text-sm font-bold text-white"
                style={{ background: "repeating-linear-gradient(-45deg, #231a15 0 12px, #3a2c24 12px 24px)" }}
              >
                PRUEBA: no válido para retirar premio
              </p>
            )}
            {!delivered && (
              <span aria-hidden className="anim-sweep absolute inset-y-0 left-0 w-1/4 bg-gradient-to-r from-transparent via-lima/50 to-transparent" />
            )}
            <p className="text-sm text-gris">Código de premio</p>
            <p className="mt-1 select-all font-display text-[2.6rem] font-extrabold tracking-wider text-marca-texto tabular-nums">
              {code}
            </p>
            <div className="mx-auto my-4 border-t-2 border-dashed border-linea" />
            {delivered ? (
              <p className="font-semibold text-marca-texto">Este premio ya fue retirado. ¡Gracias por participar!</p>
            ) : inStore ? (
              <>
                <p className="font-display text-2xl font-bold leading-tight">Mostrale esta pantalla al cajero</p>
                <p className="mt-2 text-sm text-gris">
                  Si te vas antes, retiralo cuando vuelvas a {branch.name}. El premio no vence.
                </p>
              </>
            ) : (
              <>
                <p className="font-display text-2xl font-bold leading-tight">Retiralo en {branch.name}</p>
                <p className="mt-1 text-base">{branch.address}</p>
                <p className="mt-2 text-sm text-gris">Mostrá este código en la caja. El premio no vence.</p>
              </>
            )}
          </div>
        </div>

        <div className="mt-auto pt-8 text-center text-sm text-white/90">
          {!delivered && <p>Si perdés el código, con tu número de celular lo encontramos.</p>}
          <p className="mt-1 text-white/75">La hora en vivo confirma que esta pantalla no es una captura.</p>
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
