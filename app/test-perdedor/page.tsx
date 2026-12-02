import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { SurveyApp } from "@/components/SurveyApp";
import { parseOrigin } from "@/lib/config";

export const metadata: Metadata = { title: "Prueba: encuesta Es Fresh (perdedor)", robots: { index: false } };

const NONE = { participated: false, winner: false, code: null, prizeStatus: null, expiresAt: null, firstName: null };

/** Versión de prueba: misma encuesta, resultado forzado, no guarda nada. Se apaga con DISABLE_TEST_ROUTES=1. */
export default async function Test({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  if (process.env.DISABLE_TEST_ROUTES === "1") notFound();
  const sp = await searchParams;
  // Por defecto simula que el cliente escaneó el QR de la sucursal; ?o=wa muestra la versión "retiralo en la sucursal"
  const origin = typeof sp.o === "string" ? parseOrigin(sp.o) : "qr";
  return <SurveyApp initialStatus={NONE} origin={origin} demo="perdedor" />;
}
