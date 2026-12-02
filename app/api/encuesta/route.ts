import { NextResponse } from "next/server";
import { cookies, headers } from "next/headers";
import { surveySchema, metaSchema, fieldErrors } from "@/lib/validation";
import { submitSurvey } from "@/lib/surveys";
import { parseOrigin } from "@/lib/config";
import { clientIp, hashIp } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Solicitud inválida." }, { status: 400 });
  }

  const parsed = surveySchema.safeParse(body.answers);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: "Revisá los datos marcados.", fields: fieldErrors(parsed.error) },
      { status: 422 },
    );
  }
  const meta = metaSchema.safeParse(body.meta);
  if (!meta.success) {
    return NextResponse.json({ ok: false, error: "No pudimos validar el envío. Recargá la página." }, { status: 400 });
  }

  const store = await cookies();
  const h = await headers();
  const flags: string[] = [];
  let deviceId = store.get("esf_dev")?.value;
  if (!deviceId || !/^[a-f0-9-]{36}$/.test(deviceId)) {
    deviceId = `sin-cookie-${crypto.randomUUID()}`;
    flags.push("sin_cookie");
  }

  try {
    const result = await submitSurvey(parsed.data, {
      deviceId,
      deviceLs: meta.data.deviceLs,
      fingerprint: meta.data.fingerprint,
      ipHash: hashIp(clientIp(h)),
      userAgent: h.get("user-agent") ?? "",
      origin: parseOrigin(meta.data.origin),
      elapsedMs: meta.data.elapsedMs,
      honeypot: meta.data.website,
      extraFlags: flags,
    });
    if (!result.ok) {
      return NextResponse.json(
        { ok: false, error: result.error, fields: result.field ? { [result.field]: result.error } : undefined, already: result.already },
        { status: result.status },
      );
    }
    // El número de encuesta no se devuelve: revelaría cuántas faltan para el próximo premio.
    // Solo el simulador lo recibe (servidor de prueba con EXPOSE_SEQ=1).
    const exposeSeq = process.env.EXPOSE_SEQ === "1" && !process.env.VERCEL;
    return NextResponse.json({
      ok: true,
      winner: result.winner,
      code: result.code,
      expiresAt: result.expiresAt,
      ...(exposeSeq ? { seq: result.seq } : {}),
    });
  } catch (e) {
    console.error("Error al guardar encuesta", e);
    return NextResponse.json({ ok: false, error: "Tuvimos un problema al guardar. Intentá de nuevo en un momento." }, { status: 500 });
  }
}
