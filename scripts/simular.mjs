#!/usr/bin/env node
/**
 * Simulador de la encuesta: prueba validaciones, anti-repetición, anti-bots,
 * concurrencia y que el ganador sea siempre la encuesta N° 10, 20, 30...
 *
 * Uso:  1) levantar un servidor de prueba con EXPOSE_SEQ=1 (así la API devuelve el número de encuesta)
 *          EXPOSE_SEQ=1 npm run dev
 *       2) BASE_URL=http://localhost:3000 npm run simular
 * ¡Ojo! Crea encuestas reales: correrlo contra una base de prueba, nunca contra producción.
 */
import { randomUUID } from "node:crypto";

const BASE = process.env.BASE_URL || "http://localhost:3000";
const EVERY = 10;
let pass = 0, fail = 0;
let ipCounter = 1;

const ok = (cond, msg, extra) => {
  if (cond) { pass++; console.log(`  ✔ ${msg}`); }
  else { fail++; console.log(`  ✘ ${msg}`, extra ?? ""); }
};

let uniq = Date.now() % 1_000_000;
function person() {
  uniq++;
  const n = String(uniq).padStart(7, "0");
  return {
    fullName: "Cliente Prueba",
    email: `cliente.${n}@gmail.com`,
    phone: `351${n}`,
    consent: true,
    marketingOptIn: uniq % 2 === 0,
    quality: 1 + (uniq % 5),
    foundAll: uniq % 3 !== 0,
    missingProducts: uniq % 3 === 0 ? "leche de almendras, tofu" : undefined,
    staff: 1 + ((uniq * 7) % 5),
    promosOffered: uniq % 2 === 1,
    cleanliness: 1 + ((uniq * 3) % 5),
    nps: uniq % 11,
    comment: "Simulación automática",
  };
}

async function send(answers, { device = randomUUID(), deviceLs = randomUUID(), elapsedMs = 15000, website = "", ip } = {}) {
  const res = await fetch(`${BASE}/api/encuesta`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      cookie: `esf_dev=${device}`,
      // Simula clientes distintos (en Vercel este header lo pone la plataforma y no se puede falsificar)
      "x-forwarded-for": ip ?? `10.0.${Math.floor(ipCounter / 250)}.${ipCounter++ % 250}`,
    },
    body: JSON.stringify({ answers, meta: { deviceLs, elapsedMs, origin: "qr", website } }),
  });
  return { status: res.status, body: await res.json() };
}

async function main() {
  console.log(`Simulando contra ${BASE}\n`);
  const probe = await send(person());
  if (probe.status === 200 && probe.body.seq === undefined) {
    console.error("El servidor no devuelve el número de encuesta. Levantalo con EXPOSE_SEQ=1 (solo en local).");
    process.exit(1);
  }

  console.log("1) Formatos erróneos");
  const bad = [
    ["email sin dominio", { email: "juan@gmail" }, "email"],
    ["email temporal", { email: "x@yopmail.com" }, "email"],
    ["celular corto", { phone: "12345" }, "phone"],
    ["celular con letras", { phone: "351abc6065" }, "phone"],
    ["nombre con números", { fullName: "Juan 123 Pérez" }, "fullName"],
    ["nombre sin apellido", { fullName: "Juan" }, "fullName"],
    ["calificación fuera de rango (7)", { quality: 7 }, "quality"],
    ["calificación como texto", { staff: "cinco" }, "staff"],
    ["Sí/No como texto", { foundAll: "no" }, "foundAll"],
    ["NPS 11", { nps: 11 }, "nps"],
    ["sin consentimiento", { consent: false }, "consent"],
    ["comentario de 600 caracteres", { comment: "a".repeat(600) }, "comment"],
  ];
  for (const [name, patch, field] of bad) {
    const r = await send({ ...person(), ...patch });
    ok(r.status === 422 && r.body.fields?.[field], `rechaza ${name}`, r);
  }
  {
    const r = await send({ ...person(), foundAll: false, missingProducts: "" });
    ok(r.status === 422 && r.body.fields?.missingProducts, "exige productos faltantes si respondió No", r);
  }

  console.log("\n2) Bots");
  ok((await send(person(), { elapsedMs: 1500 })).status === 400, "rechaza encuesta completada en 1,5 s");
  ok((await send(person(), { website: "http://spam" })).status === 400, "rechaza si se completa el campo trampa");

  console.log("\n3) Repetición");
  const p = person();
  const device = randomUUID();
  const ls = randomUUID();
  const first = await send(p, { device, deviceLs: ls });
  ok(first.status === 200, "primera encuesta aceptada", first);
  ok((await send({ ...person(), email: p.email })).body.fields?.email, "rechaza email repetido");
  ok((await send({ ...person(), email: p.email.toUpperCase() })).body.fields?.email, "rechaza email repetido en mayúsculas");
  const fmt = `+54 9 ${p.phone.slice(0, 3)} 15 ${p.phone.slice(3, 6)}-${p.phone.slice(6)}`.replace(" 15 ", " ");
  ok((await send({ ...person(), phone: fmt })).body.fields?.phone, `rechaza celular repetido con otro formato (${fmt})`);
  ok((await send({ ...person(), phone: `0${p.phone.slice(0, 3)} 15 ${p.phone.slice(3)}` })).body.fields?.phone, "rechaza celular repetido con 0 y 15");
  ok((await send(person(), { device })).body.already === true, "rechaza mismo dispositivo (cookie) con otros datos");
  ok((await send(person(), { deviceLs: ls })).body.already === true, "rechaza mismo navegador aunque borre cookies");

  console.log("\n4) 10 envíos simultáneos con el mismo email");
  const shared = person();
  const race = await Promise.all(Array.from({ length: 10 }, (_, i) => send({ ...person(), email: shared.email, phone: `35199${String(uniq + i).slice(-5)}` })));
  ok(race.filter((r) => r.status === 200).length === 1, "solo 1 de 10 es aceptado", race.map((r) => r.status));

  console.log("\n5) Concurrencia y ganadores");
  const results = await Promise.all(Array.from({ length: 45 }, () => send(person())));
  const accepted = results.filter((r) => r.status === 200).map((r) => r.body);
  ok(accepted.length === 45, "45 envíos simultáneos aceptados", results.filter((r) => r.status !== 200).slice(0, 3));
  const seqs = accepted.map((r) => r.seq).sort((a, b) => a - b);
  ok(new Set(seqs).size === seqs.length, "ningún número de encuesta repetido");
  ok(seqs.every((s, i) => i === 0 || s === seqs[i - 1] + 1), `números consecutivos sin huecos (${seqs[0]}–${seqs.at(-1)})`);
  const wrong = accepted.filter((r) => r.winner !== (r.seq % EVERY === 0));
  ok(wrong.length === 0, `ganan exactamente las múltiplos de ${EVERY}: ${accepted.filter((r) => r.winner).map((r) => r.seq).sort((a, b) => a - b).join(", ")}`, wrong);
  ok(accepted.filter((r) => r.winner).every((r) => /^EF-[A-Z2-9]{6}$/.test(r.code)), "cada ganador recibe un código EF-XXXXXX");
  ok(accepted.filter((r) => !r.winner).every((r) => r.code === null && r.expiresAt === null), "los no ganadores no reciben código ni vencimiento");
  const H24 = 24 * 3600_000;
  ok(
    accepted.filter((r) => r.winner).every((r) => Math.abs(new Date(r.expiresAt).getTime() - Date.now() - H24) < 5 * 60_000),
    "cada premio vence a las 24 h de ganarlo",
  );

  console.log("\n6) Límite por conexión");
  const ip = "203.0.113.77";
  const burst = [];
  for (let i = 0; i < 26; i++) burst.push(await send(person(), { ip }));
  ok(burst.slice(0, 25).every((r) => r.status === 200) && burst[25].status === 429, "la encuesta 26 desde la misma IP en una hora se bloquea");

  console.log(`\nResultado: ${pass} OK, ${fail} con error`);
  process.exit(fail ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
