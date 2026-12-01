"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Wordmark } from "./Wordmark";
import { WinnerScreen } from "./WinnerScreen";
import { browserFingerprint, getOrCreateDeviceLs } from "@/lib/fingerprint";
import { emailSchema, nameSchema, phoneSchema, suggestEmail, formatArPhone, normalizeName } from "@/lib/validation";
import { BRANCHES, DEFAULT_BRANCH, PRIZE_EVERY } from "@/lib/config";

// ---------- Tipos ----------

interface Answers {
  fullName: string;
  email: string;
  phone: string;
  consent: boolean;
  marketingOptIn: boolean;
  quality: number | null;
  foundAll: boolean | null;
  missingProducts: string;
  staff: number | null;
  promosOffered: boolean | null;
  cleanliness: number | null;
  nps: number | null;
  comment: string;
}

export interface Status {
  participated: boolean;
  winner: boolean;
  code: string | null;
  seq: number | null;
  prizeStatus: string | null;
  firstName: string | null;
}

type Errors = Partial<Record<keyof Answers | "_", string>>;

const EMPTY: Answers = {
  fullName: "",
  email: "",
  phone: "",
  consent: false,
  marketingOptIn: false,
  quality: null,
  foundAll: null,
  missingProducts: "",
  staff: null,
  promosOffered: null,
  cleanliness: null,
  nps: null,
  comment: "",
};

const STEPS = ["Tus datos", "Tu compra", "Para cerrar"] as const;
const STEP_FIELDS: (keyof Answers)[][] = [
  ["fullName", "email", "phone", "consent"],
  ["quality", "foundAll", "missingProducts", "staff", "promosOffered", "cleanliness"],
  ["nps", "comment"],
];

const branch = BRANCHES[DEFAULT_BRANCH];

// ---------- Validación por campo (misma regla que el servidor) ----------

function validateField(k: keyof Answers, a: Answers): string | undefined {
  switch (k) {
    case "fullName": {
      const r = nameSchema.safeParse(a.fullName);
      return r.success ? undefined : r.error.issues[0].message;
    }
    case "email": {
      const r = emailSchema.safeParse(a.email);
      return r.success ? undefined : r.error.issues[0].message;
    }
    case "phone": {
      const r = phoneSchema.safeParse(a.phone);
      return r.success ? undefined : r.error.issues[0].message;
    }
    case "consent":
      return a.consent ? undefined : "Necesitamos tu consentimiento para registrar la encuesta";
    case "quality":
      return a.quality ? undefined : "Calificá la calidad de los productos";
    case "foundAll":
      return a.foundAll === null ? "Elegí Sí o No" : undefined;
    case "missingProducts": {
      if (a.foundAll !== false) return undefined;
      const v = a.missingProducts.trim();
      if (v.length < 3) return "Contanos qué productos no encontraste";
      if (!/\p{L}{2,}/u.test(v)) return "Escribí el nombre de los productos";
      return undefined;
    }
    case "staff":
      return a.staff ? undefined : "Calificá la atención del personal";
    case "promosOffered":
      return a.promosOffered === null ? "Elegí Sí o No" : undefined;
    case "cleanliness":
      return a.cleanliness ? undefined : "Calificá la limpieza y el orden";
    case "nps":
      return a.nps === null ? "Elegí un número del 0 al 10" : undefined;
    case "comment":
      return a.comment.length > 500 ? "Máximo 500 caracteres" : undefined;
    default:
      return undefined;
  }
}

function validateStep(step: number, a: Answers): Errors {
  const e: Errors = {};
  for (const k of STEP_FIELDS[step]) {
    const m = validateField(k, a);
    if (m) e[k] = m;
  }
  return e;
}

// ---------- Componente principal ----------

export type DemoMode = "ganador" | "perdedor";

export function SurveyApp({ initialStatus, origin, demo }: { initialStatus: Status; origin: string; demo?: DemoMode }) {
  const [status, setStatus] = useState<Status>(initialStatus);
  const [justFinished, setJustFinished] = useState(false);
  const [step, setStep] = useState(0);
  const [a, setA] = useState<Answers>(EMPTY);
  const [errors, setErrors] = useState<Errors>({});
  const [touched, setTouched] = useState<Partial<Record<keyof Answers, boolean>>>({});
  const [sending, setSending] = useState(false);
  const [checking, setChecking] = useState(!initialStatus.participated && !demo);
  const startedAt = useRef<number | null>(null);
  const honeypot = useRef<HTMLInputElement>(null);
  const topRef = useRef<HTMLDivElement>(null);
  const inStore = origin === "qr";

  // Segunda capa: id guardado en el navegador (por si borraron las cookies)
  useEffect(() => {
    if (initialStatus.participated || demo) return;
    const ls = getOrCreateDeviceLs();
    fetch("/api/estado", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ deviceLs: ls }) })
      .then((r) => r.json())
      .then((s: Status) => {
        if (s.participated) setStatus(s);
      })
      .catch(() => {})
      .finally(() => setChecking(false));
  }, [initialStatus.participated, demo]);

  const set = <K extends keyof Answers>(k: K, v: Answers[K]) => {
    if (startedAt.current === null) startedAt.current = Date.now();
    setA((prev) => {
      const next = { ...prev, [k]: v };
      // Revalida en vivo los campos ya tocados o con error
      if (touched[k] || errors[k]) {
        setErrors((e) => ({ ...e, [k]: validateField(k, next), _: undefined }));
      }
      if (k === "foundAll" && v === true) setErrors((e) => ({ ...e, missingProducts: undefined }));
      return next;
    });
  };

  const blur = (k: keyof Answers) => {
    setTouched((t) => ({ ...t, [k]: true }));
    setErrors((e) => ({ ...e, [k]: validateField(k, a) }));
  };

  const scrollTop = () => topRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });

  const focusFirstError = (e: Errors) => {
    const first = Object.keys(e).find((k) => e[k as keyof Errors]);
    if (!first) return;
    requestAnimationFrame(() => {
      const el = document.querySelector<HTMLElement>(`[data-field="${first}"]`);
      el?.scrollIntoView({ behavior: "smooth", block: "center" });
      el?.querySelector<HTMLElement>("input,textarea,button")?.focus({ preventScroll: true });
    });
  };

  const next = () => {
    const e = validateStep(step, a);
    setErrors(e);
    if (Object.values(e).some(Boolean)) return focusFirstError(e);
    setStep((s) => s + 1);
    scrollTop();
  };

  const back = () => {
    setStep((s) => Math.max(0, s - 1));
    scrollTop();
  };

  const submit = async () => {
    const e = validateStep(2, a);
    setErrors(e);
    if (Object.values(e).some(Boolean)) return focusFirstError(e);

    setSending(true);

    // Modo prueba: valida igual que la encuesta real, pero no envía ni guarda nada
    if (demo) {
      await new Promise((res) => setTimeout(res, 900));
      setJustFinished(true);
      setStatus({
        participated: true,
        winner: demo === "ganador",
        code: demo === "ganador" ? "EF-PRUEBA" : null,
        seq: demo === "ganador" ? PRIZE_EVERY : PRIZE_EVERY - 3,
        prizeStatus: demo === "ganador" ? "pendiente" : null,
        firstName: normalizeName(a.fullName).split(" ")[0] || null,
      });
      setSending(false);
      window.scrollTo({ top: 0 });
      return;
    }

    try {
      const fingerprint = await browserFingerprint();
      const res = await fetch("/api/encuesta", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          answers: {
            fullName: a.fullName,
            email: a.email,
            phone: a.phone,
            consent: a.consent,
            marketingOptIn: a.marketingOptIn,
            quality: a.quality,
            foundAll: a.foundAll,
            missingProducts: a.foundAll === false ? a.missingProducts : undefined,
            staff: a.staff,
            promosOffered: a.promosOffered,
            cleanliness: a.cleanliness,
            nps: a.nps,
            comment: a.comment || undefined,
          },
          meta: {
            deviceLs: getOrCreateDeviceLs(),
            fingerprint,
            elapsedMs: startedAt.current ? Date.now() - startedAt.current : 0,
            origin,
            website: honeypot.current?.value ?? "",
          },
        }),
      });
      const data = await res.json();
      if (data.ok) {
        setJustFinished(true);
        setStatus({
          participated: true,
          winner: data.winner,
          code: data.code,
          seq: data.seq,
          prizeStatus: data.winner ? "pendiente" : null,
          firstName: normalizeName(a.fullName).split(" ")[0] || null,
        });
        window.scrollTo({ top: 0 });
        return;
      }
      if (data.already) {
        const s = await fetch("/api/estado", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ deviceLs: getOrCreateDeviceLs() }),
        }).then((r) => r.json());
        setStatus(s.participated ? s : { ...EMPTY_STATUS, participated: true });
        return;
      }
      const fields: Errors = data.fields ?? {};
      if (Object.keys(fields).length) {
        const stepWithError = STEP_FIELDS.findIndex((fs) => fs.some((f) => fields[f]));
        setErrors(fields);
        if (stepWithError >= 0) setStep(stepWithError);
        focusFirstError(fields);
      } else {
        setErrors({ _: data.error ?? "No pudimos enviar la encuesta. Intentá de nuevo." });
      }
    } catch {
      setErrors({ _: "Sin conexión. Revisá tu internet y volvé a tocar Enviar encuesta." });
    } finally {
      setSending(false);
    }
  };

  const restart = () => {
    setStatus(EMPTY_STATUS);
    setJustFinished(false);
    setA(EMPTY);
    setErrors({});
    setTouched({});
    setStep(0);
    startedAt.current = null;
    window.scrollTo({ top: 0 });
  };

  // ---------- Pantallas finales ----------

  if (status.participated && status.winner && status.code) {
    return (
      <WinnerScreen
        firstName={status.firstName}
        code={status.code}
        seq={status.seq}
        inStore={inStore}
        prizeStatus={status.prizeStatus}
        celebrate={justFinished}
        demo={!!demo}
        onRestart={demo ? restart : undefined}
      />
    );
  }

  if (status.participated) {
    return (
      <Shell demo={!!demo}>
        <div className="anim-rise py-10">
          <div className="grid h-16 w-16 place-items-center rounded-full bg-marca-suave text-marca-texto" aria-hidden>
            <svg viewBox="0 0 24 24" className="h-8 w-8" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M5 12.5l4.5 4.5L19 7.5" />
            </svg>
          </div>
          {justFinished ? (
            <>
              <h1 className="mt-6 font-display text-4xl font-extrabold leading-[1.05] tracking-tight">
                ¡Gracias{status.firstName ? `, ${status.firstName}` : ""}!
              </h1>
              <p className="mt-3 text-lg text-gris">Tu opinión ya está registrada y la va a leer el equipo de {branch.name}.</p>
              <p className="mt-6 rounded-xl border border-linea bg-white p-4 text-base">
                Esta vez no tocó premio: se lo lleva una de cada {PRIZE_EVERY} encuestas. ¡Gracias por ayudarnos a mejorar!
              </p>
              {demo && (
                <button type="button" onClick={restart} className="mt-6 w-full rounded-2xl border-2 border-linea bg-white py-3 font-semibold">
                  Probar de nuevo
                </button>
              )}
            </>
          ) : (
            <>
              <h1 className="mt-6 font-display text-4xl font-extrabold leading-[1.05] tracking-tight">Ya participaste</h1>
              <p className="mt-3 text-lg text-gris">
                La encuesta se responde una sola vez por persona. Ya tenemos tu opinión registrada{status.firstName ? `, ${status.firstName}` : ""}.
              </p>
            </>
          )}
        </div>
      </Shell>
    );
  }

  // ---------- Formulario ----------

  const progress = ((step + 1) / STEPS.length) * 100;

  return (
    <Shell demo={!!demo}>
      <div ref={topRef} className="scroll-mt-4" />
      {step === 0 && (
        <header className="pb-2 pt-6">
          <h1 className="font-display text-[2.5rem] font-extrabold leading-[1.02] tracking-tight text-tinta">
            ¿Cómo fue tu compra hoy?
          </h1>
          <p className="mt-3 text-lg leading-snug text-gris">
            Son 3 pasos y lleva menos de un minuto. Cada {PRIZE_EVERY} encuestas, una se lleva un premio sorpresa.
          </p>
        </header>
      )}

      {/* Progreso: es una secuencia real de pasos */}
      <nav aria-label="Progreso" className="sticky top-0 z-10 -mx-5 mt-4 bg-fondo/95 px-5 py-3 backdrop-blur">
        <div className="flex items-baseline justify-between text-sm">
          <span className="font-semibold text-tinta">
            Paso {step + 1} de {STEPS.length}: {STEPS[step]}
          </span>
          {step > 0 && (
            <button type="button" onClick={back} className="rounded px-1 font-medium text-marca-texto underline-offset-4 hover:underline">
              Volver
            </button>
          )}
        </div>
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-linea" role="progressbar" aria-valuenow={step + 1} aria-valuemin={1} aria-valuemax={3}>
          <div className="h-full rounded-full bg-marca transition-[width] duration-300" style={{ width: `${progress}%` }} />
        </div>
      </nav>

      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          if (step < 2) next();
          else submit();
        }}
        className="pb-10"
      >
        {/* Honeypot invisible para bots */}
        <div aria-hidden className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
          <label>
            Sitio web
            <input ref={honeypot} type="text" name="website" tabIndex={-1} autoComplete="off" />
          </label>
        </div>

        {step === 0 && (
          <div className="space-y-6 pt-4">
            <TextField
              id="fullName"
              label="Nombre y apellido"
              value={a.fullName}
              autoComplete="name"
              error={errors.fullName}
              onChange={(v) => set("fullName", v.replace(/[^\p{L}' -]/gu, ""))}
              onBlur={() => blur("fullName")}
              maxLength={80}
            />
            <div>
              <TextField
                id="email"
                label="Email"
                type="email"
                inputMode="email"
                autoComplete="email"
                value={a.email}
                error={errors.email}
                onChange={(v) => set("email", v.replace(/\s/g, ""))}
                onBlur={() => blur("email")}
                maxLength={120}
              />
              <EmailSuggestion email={a.email} onAccept={(s) => { set("email", s); setErrors((e) => ({ ...e, email: undefined })); }} />
            </div>
            <TextField
              id="phone"
              label="Celular"
              hint="Con código de área, sin 0 ni 15. Ej: 351 522-6065"
              type="tel"
              inputMode="tel"
              autoComplete="tel-national"
              value={a.phone}
              error={errors.phone}
              onChange={(v) => set("phone", v.replace(/[^\d\s()+-]/g, ""))}
              onBlur={() => {
                blur("phone");
                const r = phoneSchema.safeParse(a.phone);
                if (r.success) set("phone", formatArPhone(r.data));
              }}
              maxLength={22}
            />

            <div className="space-y-3 rounded-xl border border-linea bg-white p-4" data-field="consent">
              <Check
                checked={a.consent}
                onChange={(v) => { set("consent", v); setErrors((e) => ({ ...e, consent: v ? undefined : e.consent })); }}
                error={errors.consent}
              >
                Acepto que Es Fresh guarde mis datos y respuestas para mejorar el servicio y contactarme si gano un premio
                (Ley 25.326 de Protección de Datos Personales).
              </Check>
              <Check checked={a.marketingOptIn} onChange={(v) => set("marketingOptIn", v)}>
                Quiero recibir ofertas y novedades de Es Fresh.
              </Check>
            </div>
          </div>
        )}

        {step === 1 && (
          <div className="space-y-8 pt-4">
            <Rating id="quality" label="¿Cómo calificás la calidad de nuestros productos?" value={a.quality} onChange={(v) => set("quality", v)} error={errors.quality} />

            <div data-field="foundAll">
              <YesNo
                label="¿Encontraste todos los productos que buscabas?"
                value={a.foundAll}
                onChange={(v) => set("foundAll", v)}
                error={errors.foundAll}
              />
              {a.foundAll === false && (
                <div className="anim-slide mt-3" data-field="missingProducts">
                  <label htmlFor="missingProducts" className="block font-semibold">
                    ¿Qué productos te gustaría encontrar?
                  </label>
                  <p className="text-sm text-gris">Separalos con comas. Ej: leche de almendras, yerba orgánica</p>
                  <textarea
                    id="missingProducts"
                    rows={3}
                    maxLength={300}
                    value={a.missingProducts}
                    onChange={(e) => set("missingProducts", e.target.value)}
                    onBlur={() => blur("missingProducts")}
                    aria-invalid={!!errors.missingProducts}
                    aria-describedby={errors.missingProducts ? "missingProducts-err" : undefined}
                    className={inputCls(!!errors.missingProducts) + " mt-2 resize-none"}
                    autoFocus
                  />
                  <FieldError id="missingProducts-err" msg={errors.missingProducts} />
                </div>
              )}
            </div>

            <Rating id="staff" label="¿Cómo fue la amabilidad y la atención del personal?" value={a.staff} onChange={(v) => set("staff", v)} error={errors.staff} />

            <div data-field="promosOffered">
              <YesNo
                label="¿Te ofrecieron promociones bancarias, descuentos o facilidades de pago?"
                value={a.promosOffered}
                onChange={(v) => set("promosOffered", v)}
                error={errors.promosOffered}
              />
            </div>

            <Rating id="cleanliness" label="¿Cómo calificás la limpieza y el orden de la sucursal?" value={a.cleanliness} onChange={(v) => set("cleanliness", v)} error={errors.cleanliness} />
          </div>
        )}

        {step === 2 && (
          <div className="space-y-8 pt-4">
            <Nps value={a.nps} onChange={(v) => set("nps", v)} error={errors.nps} />
            <div data-field="comment">
              <label htmlFor="comment" className="block font-semibold">
                ¿Algo más que quieras contarnos? <span className="font-normal text-gris">(opcional)</span>
              </label>
              <textarea
                id="comment"
                rows={4}
                maxLength={500}
                value={a.comment}
                onChange={(e) => set("comment", e.target.value)}
                className={inputCls(!!errors.comment) + " mt-2 resize-none"}
                placeholder="Lo que más te gustó, lo que mejorarías…"
              />
              <p className="mt-1 text-right text-xs tabular-nums text-gris">{a.comment.length}/500</p>
            </div>
          </div>
        )}

        {errors._ && (
          <p role="alert" className="mt-6 rounded-xl border border-error/30 bg-error/5 p-3 text-sm font-medium text-error">
            {errors._}
          </p>
        )}

        <button
          type="submit"
          disabled={sending || checking}
          className="mt-8 w-full rounded-2xl bg-marca px-6 py-4 font-display text-lg font-bold text-white shadow-[0_6px_0_0_var(--color-marca-oscura)] transition active:translate-y-[3px] active:shadow-[0_3px_0_0_var(--color-marca-oscura)] disabled:opacity-60"
        >
          {step < 2 ? "Continuar" : sending ? "Enviando…" : "Enviar encuesta"}
        </button>
      </form>
    </Shell>
  );
}

const EMPTY_STATUS: Status = { participated: false, winner: false, code: null, seq: null, prizeStatus: null, firstName: null };

// ---------- Piezas de UI ----------

function Shell({ children, demo }: { children: ReactNode; demo?: boolean }) {
  return (
    <>
    {demo && (
      <div role="note" className="bg-carbon px-5 py-2 text-center text-sm font-medium text-white">
        Modo prueba: podés completarla las veces que quieras y no se guarda nada.
      </div>
    )}
    <main className="mx-auto min-h-dvh max-w-md px-5">
      <div className="flex items-center justify-between pt-5">
        <Wordmark className="h-9" />
        <span className="text-sm text-gris">{branch.name.replace("Es Fresh ", "Sucursal ")}</span>
      </div>
      {children}
    </main>
    </>
  );
}

const inputCls = (err: boolean) =>
  `w-full rounded-xl border-2 bg-white px-4 py-3 text-base text-tinta outline-none transition placeholder:text-gris/60 focus:border-marca ${
    err ? "border-error" : "border-linea"
  }`;

function FieldError({ id, msg }: { id: string; msg?: string }) {
  if (!msg) return null;
  return (
    <p id={id} role="alert" className="mt-1.5 text-sm font-medium text-error">
      {msg}
    </p>
  );
}

function TextField(props: {
  id: keyof Answers;
  label: string;
  hint?: string;
  value: string;
  error?: string;
  type?: string;
  inputMode?: "email" | "tel" | "text";
  autoComplete?: string;
  maxLength?: number;
  onChange: (v: string) => void;
  onBlur: () => void;
}) {
  const { id, label, hint, value, error, type = "text", inputMode, autoComplete, maxLength, onChange, onBlur } = props;
  return (
    <div data-field={id}>
      <label htmlFor={id} className="block font-semibold">
        {label}
      </label>
      {hint && <p className="text-sm text-gris">{hint}</p>}
      <input
        id={id}
        name={id}
        type={type}
        inputMode={inputMode}
        autoComplete={autoComplete}
        maxLength={maxLength}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onBlur={onBlur}
        aria-invalid={!!error}
        aria-describedby={error ? `${id}-err` : undefined}
        className={inputCls(!!error) + " mt-2"}
      />
      <FieldError id={`${id}-err`} msg={error} />
    </div>
  );
}

function EmailSuggestion({ email, onAccept }: { email: string; onAccept: (s: string) => void }) {
  const s = email.includes("@") ? suggestEmail(email) : null;
  if (!s) return null;
  return (
    <p className="mt-1.5 text-sm text-tinta">
      ¿Quisiste decir{" "}
      <button type="button" onClick={() => onAccept(s)} className="font-semibold text-marca-texto underline underline-offset-2">
        {s}
      </button>
      ?
    </p>
  );
}

function Check({ checked, onChange, children, error }: { checked: boolean; onChange: (v: boolean) => void; children: ReactNode; error?: string }) {
  return (
    <div>
      <label className="flex cursor-pointer items-start gap-3 text-sm leading-snug">
        <input
          type="checkbox"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          className="mt-0.5 h-5 w-5 shrink-0 cursor-pointer accent-[var(--color-marca)]"
          aria-invalid={!!error}
        />
        <span>{children}</span>
      </label>
      {error && <p role="alert" className="mt-1.5 pl-8 text-sm font-medium text-error">{error}</p>}
    </div>
  );
}

const RATING_WORDS = ["Muy mala", "Mala", "Regular", "Buena", "Excelente"];

function Rating({ id, label, value, onChange, error }: { id: string; label: string; value: number | null; onChange: (v: number) => void; error?: string }) {
  return (
    <fieldset data-field={id}>
      <legend className="font-semibold leading-snug">{label}</legend>
      <div role="radiogroup" aria-label={label} className="mt-3 grid grid-cols-5 gap-2">
        {[1, 2, 3, 4, 5].map((n) => {
          const on = value === n;
          return (
            <button
              key={n}
              type="button"
              role="radio"
              aria-checked={on}
              aria-label={`${n}: ${RATING_WORDS[n - 1]}`}
              onClick={() => onChange(n)}
              className={`flex h-14 items-center justify-center rounded-xl border-2 font-display text-xl font-bold tabular-nums transition ${
                on
                  ? "border-marca bg-marca text-white"
                  : value !== null && n < value
                    ? "border-marca/30 bg-marca-suave text-marca-texto"
                    : error
                      ? "border-error/50 bg-white text-tinta"
                      : "border-linea bg-white text-tinta hover:border-marca/50"
              }`}
            >
              {n}
            </button>
          );
        })}
      </div>
      <div className="mt-1.5 grid grid-cols-5 gap-2 text-center text-[11px] leading-tight text-gris" aria-hidden>
        {RATING_WORDS.map((w, i) => (
          <span key={w} className={value === i + 1 ? "font-bold text-marca-texto" : ""}>{w}</span>
        ))}
      </div>
      <FieldError id={`${id}-err`} msg={error} />
    </fieldset>
  );
}

function YesNo({ label, value, onChange, error }: { label: string; value: boolean | null; onChange: (v: boolean) => void; error?: string }) {
  return (
    <fieldset>
      <legend className="font-semibold leading-snug">{label}</legend>
      <div role="radiogroup" aria-label={label} className="mt-3 grid grid-cols-2 gap-2">
        {[
          { v: true, t: "Sí" },
          { v: false, t: "No" },
        ].map((o) => {
          const on = value === o.v;
          return (
            <button
              key={o.t}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => onChange(o.v)}
              className={`h-13 rounded-xl border-2 py-3 font-display text-lg font-bold transition ${
                on ? "border-marca bg-marca text-white" : error ? "border-error/50 bg-white" : "border-linea bg-white hover:border-marca/50"
              }`}
            >
              {o.t}
            </button>
          );
        })}
      </div>
      {error && <p role="alert" className="mt-1.5 text-sm font-medium text-error">{error}</p>}
    </fieldset>
  );
}

function Nps({ value, onChange, error }: { value: number | null; onChange: (v: number) => void; error?: string }) {
  const label = "Del 0 al 10, ¿qué tan probable es que recomiendes Es Fresh a un amigo?";
  return (
    <fieldset data-field="nps">
      <legend className="font-semibold leading-snug">{label}</legend>
      <div role="radiogroup" aria-label={label} className="mt-3 grid grid-cols-6 gap-1.5 sm:grid-cols-11">
        {Array.from({ length: 11 }, (_, n) => {
          const on = value === n;
          return (
            <button
              key={n}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => onChange(n)}
              className={`h-12 rounded-lg border-2 font-display text-lg font-bold tabular-nums transition ${
                on ? "border-marca bg-marca text-white" : error ? "border-error/50 bg-white" : "border-linea bg-white hover:border-marca/50"
              }`}
            >
              {n}
            </button>
          );
        })}
      </div>
      <div className="mt-1.5 flex justify-between text-xs text-gris">
        <span>0 = nada probable</span>
        <span>10 = muy probable</span>
      </div>
      <FieldError id="nps-err" msg={error} />
    </fieldset>
  );
}
