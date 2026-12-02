// Configuración central del sistema de encuestas.

/** Cada cuántas encuestas hay un ganador (la N-ésima gana). */
export const PRIZE_EVERY = 10;

/** Horas que tiene el ganador para retirar el premio en la sucursal. */
export const PRIZE_CLAIM_HOURS = 24;

/** Sucursal activa. Preparado para sumar más adelante. */
export const BRANCHES = {
  colon: {
    id: "colon",
    name: "Es Fresh Colón",
    address: "Av. Colón 3080, Córdoba",
  },
} as const;

export type BranchId = keyof typeof BRANCHES;
export const DEFAULT_BRANCH: BranchId = "colon";

/** Orígenes posibles del tráfico, según el parámetro ?o= del link. */
export const ORIGINS = {
  qr: "QR en sucursal",
  wa: "WhatsApp",
  redes: "Redes sociales",
  link: "Link directo",
} as const;
export type OriginId = keyof typeof ORIGINS;

export function parseOrigin(raw: string | null | undefined): OriginId {
  const v = (raw ?? "").toLowerCase();
  if (v === "qr") return "qr";
  if (v === "wa" || v === "whatsapp") return "wa";
  if (v === "redes" || v === "ig" || v === "fb" || v === "instagram" || v === "facebook") return "redes";
  return "link";
}

/** Tiempo mínimo (ms) para completar la encuesta: por debajo es un bot. */
export const MIN_FILL_MS = 8000;

/** Máximo de encuestas por IP en una hora (alto, porque el WiFi de la sucursal es compartido). */
export const MAX_PER_IP_PER_HOUR = 25;

export const TZ = "America/Argentina/Cordoba";
