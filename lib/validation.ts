import { z } from "zod";

// ---------- Normalizadores (se usan en el navegador y en el servidor) ----------

/** Quita tildes y pasa a minúsculas. */
export function fold(s: string) {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

/** Limpia caracteres de control y espacios repetidos. */
export function cleanText(s: string) {
  return s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").replace(/[ \t]+/g, " ").trim();
}

/** "juan  PÉREZ" -> "Juan Pérez" */
export function normalizeName(s: string) {
  return cleanText(s)
    .toLowerCase()
    .split(" ")
    .map((w) => w.replace(/(^|[-'])(\p{L})/gu, (_m, p, l) => p + l.toUpperCase()))
    .join(" ");
}

/**
 * Normaliza un celular argentino a 10 dígitos (código de área + número, sin 0 ni 15).
 * Acepta: "351 522-6065", "+54 9 351 522 6065", "0351 15 522-6065", "3515226065".
 * Devuelve null si no es un celular argentino válido.
 */
export function normalizeArPhone(raw: string): string | null {
  let d = raw.replace(/\D/g, "");
  if (d.startsWith("54")) {
    d = d.slice(2);
    if (d.startsWith("9")) d = d.slice(1);
  }
  if (d.startsWith("0")) d = d.slice(1);
  if (d.length === 12) {
    // Formato local con 15: área (2 a 4 dígitos) + 15 + número
    for (const areaLen of [2, 3, 4]) {
      if (d.slice(areaLen, areaLen + 2) === "15") {
        const candidate = d.slice(0, areaLen) + d.slice(areaLen + 2);
        if (candidate.length === 10) {
          d = candidate;
          break;
        }
      }
    }
  }
  if (d.length !== 10) return null;
  if (!/^[1-9]/.test(d)) return null;
  if (/^(\d)\1{9}$/.test(d)) return null; // 1111111111, etc.
  return d;
}

/** 3515226065 -> "351 522-6065" (formato legible) */
export function formatArPhone(d: string) {
  if (d.length !== 10) return d;
  // Áreas de 2 (11 = AMBA), 3 o 4 dígitos: usamos el corte más habitual
  if (d.startsWith("11")) return `11 ${d.slice(2, 6)}-${d.slice(6)}`;
  return `${d.slice(0, 3)} ${d.slice(3, 6)}-${d.slice(6)}`;
}

const EMAIL_RE = /^[a-z0-9](?:[a-z0-9._%+-]{0,62}[a-z0-9_%+-])?@[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)*\.[a-z]{2,}$/;

const DISPOSABLE = new Set([
  "mailinator.com", "yopmail.com", "guerrillamail.com", "10minutemail.com", "tempmail.com",
  "temp-mail.org", "trashmail.com", "sharklasers.com", "getnada.com", "dispostable.com",
  "maildrop.cc", "throwawaymail.com", "fakeinbox.com", "mintemail.com", "emailondeck.com",
  "mohmal.com", "tempmailo.com", "tmail.ws", "spamgourmet.com", "mailnesia.com",
]);

const COMMON_DOMAINS = ["gmail.com", "hotmail.com", "outlook.com", "yahoo.com", "yahoo.com.ar", "live.com", "icloud.com", "hotmail.com.ar"];

/** Sugiere corrección de dominio mal escrito (gmial.com -> gmail.com). */
export function suggestEmail(email: string): string | null {
  const [user, domain] = email.toLowerCase().split("@");
  if (!user || !domain) return null;
  if (COMMON_DOMAINS.includes(domain)) return null;
  let best: string | null = null;
  let bestDist = 3;
  for (const c of COMMON_DOMAINS) {
    const dist = levenshtein(domain, c);
    if (dist < bestDist) {
      bestDist = dist;
      best = c;
    }
  }
  return best && bestDist <= 2 ? `${user}@${best}` : null;
}

function levenshtein(a: string, b: string) {
  const m = a.length, n = b.length;
  const dp = Array.from({ length: m + 1 }, (_, i) => [i, ...Array(n).fill(0)]);
  for (let j = 1; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++)
    for (let j = 1; j <= n; j++)
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return dp[m][n];
}

// ---------- Esquemas ----------

const NAME_RE = /^[\p{L}][\p{L}' -]*[\p{L}]$/u;

export const nameSchema = z
  .string({ error: "Ingresá tu nombre y apellido" })
  .transform(normalizeName)
  .pipe(
    z
      .string()
      .min(5, "Ingresá tu nombre y apellido")
      .max(80, "Máximo 80 caracteres")
      .regex(NAME_RE, "Solo letras, espacios, guiones o apóstrofes (sin números ni símbolos)")
      .refine((v) => v.split(" ").filter((w) => w.replace(/['-]/g, "").length >= 2).length >= 2, "Ingresá nombre y apellido"),
  );

export const emailSchema = z
  .string({ error: "Ingresá tu email" })
  .transform((s) => s.trim().toLowerCase())
  .pipe(
    z
      .string()
      .min(1, "Ingresá tu email")
      .max(120, "Email demasiado largo")
      .regex(EMAIL_RE, "El email no tiene un formato válido (ej: nombre@gmail.com)")
      .refine((v) => !DISPOSABLE.has(v.split("@")[1]), "No se aceptan emails temporales"),
  );

export const phoneSchema = z
  .string({ error: "Ingresá tu celular" })
  .refine((v) => v.trim().length > 0, "Ingresá tu celular")
  .refine((v) => /^[\d\s()+-]*$/.test(v), "Solo números (podés usar espacios o guiones)")
  .transform((v, ctx) => {
    const n = normalizeArPhone(v);
    if (!n) {
      ctx.addIssue({ code: "custom", message: "Celular inválido: ingresá código de área + número (ej: 351 522-6065)" });
      return z.NEVER;
    }
    return n;
  });

const rating = (label: string) =>
  z.number({ error: `Calificá ${label}` }).int().min(1, `Calificá ${label}`).max(5, `Calificá ${label}`);

const yesNo = (msg: string) => z.boolean({ error: msg });

export const surveySchema = z
  .object({
    fullName: nameSchema,
    email: emailSchema,
    phone: phoneSchema,
    consent: z.literal(true, { error: "Necesitamos tu consentimiento para registrar la encuesta" }),
    marketingOptIn: z.boolean().default(false),

    quality: rating("la calidad de los productos"),
    foundAll: yesNo("Indicá si encontraste todo lo que buscabas"),
    missingProducts: z
      .string()
      .optional()
      .transform((v) => (v == null ? undefined : cleanText(v))),
    staff: rating("la atención del personal"),
    promosOffered: yesNo("Indicá si te ofrecieron promociones"),
    cleanliness: rating("la limpieza y el orden"),
    nps: z.number({ error: "Elegí un número del 0 al 10" }).int().min(0, "Elegí un número del 0 al 10").max(10, "Elegí un número del 0 al 10"),
    comment: z
      .string()
      .optional()
      .transform((v) => (v == null ? undefined : cleanText(v)))
      .pipe(z.string().max(500, "Máximo 500 caracteres").optional()),
  })
  .superRefine((d, ctx) => {
    if (d.foundAll === false) {
      const mp = d.missingProducts ?? "";
      if (mp.length < 3) {
        ctx.addIssue({ code: "custom", path: ["missingProducts"], message: "Contanos qué productos no encontraste" });
      } else if (mp.length > 300) {
        ctx.addIssue({ code: "custom", path: ["missingProducts"], message: "Máximo 300 caracteres" });
      } else if (!/\p{L}{2,}/u.test(mp)) {
        ctx.addIssue({ code: "custom", path: ["missingProducts"], message: "Escribí el nombre de los productos" });
      }
    }
  })
  .transform((d) => ({
    ...d,
    missingProducts: d.foundAll ? null : d.missingProducts!,
    comment: d.comment ? d.comment : null,
  }));

export type SurveyInput = z.input<typeof surveySchema>;
export type SurveyData = z.output<typeof surveySchema>;

/** Campos técnicos anti-abuso que viajan junto con la encuesta. */
export const metaSchema = z.object({
  deviceLs: z.string().regex(/^[a-f0-9-]{36}$/).optional(),
  fingerprint: z.string().regex(/^[a-f0-9]{16,64}$/).optional(),
  elapsedMs: z.number().int().nonnegative(),
  origin: z.string().max(20).optional(),
  website: z.string().max(200).optional(), // honeypot: debe venir vacío
});

/** Devuelve el primer mensaje de error por campo. */
export function fieldErrors(err: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of err.issues) {
    const key = String(issue.path[0] ?? "_");
    if (!out[key]) out[key] = issue.message;
  }
  return out;
}
