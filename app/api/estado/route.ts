import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { participationFor } from "@/lib/surveys";

export const dynamic = "force-dynamic";

/** Consulta si este dispositivo ya participó (cookie o id guardado en el navegador). */
export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const ls = typeof body.deviceLs === "string" && /^[a-f0-9-]{36}$/.test(body.deviceLs) ? body.deviceLs : undefined;
  const store = await cookies();
  const status = await participationFor(store.get("esf_dev")?.value, ls);
  return NextResponse.json(status);
}
