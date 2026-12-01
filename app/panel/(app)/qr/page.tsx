import QRCode from "qrcode";
import { headers } from "next/headers";
import { requireSession } from "@/lib/auth";
import { CopyButton } from "@/components/panel/CopyButton";

export const dynamic = "force-dynamic";

const LINKS = [
  { o: "qr", title: "QR para la sucursal", use: "Imprimilo y pegalo en las cajas. Quien entra por acá ve “Mostrale esta pantalla al cajero” si gana." },
  { o: "wa", title: "Link para WhatsApp", use: "Para estados, listas de difusión o grupos." },
  { o: "redes", title: "Link para redes", use: "Para Instagram, Facebook o la bio." },
];

export default async function QrPage() {
  await requireSession("admin");
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  const base = process.env.PUBLIC_URL?.replace(/\/$/, "") || `${proto}://${host}`;

  const items = await Promise.all(
    LINKS.map(async (l) => {
      const url = `${base}/?o=${l.o}`;
      const svg = await QRCode.toString(url, { type: "svg", margin: 1, errorCorrectionLevel: "M", color: { dark: "#231a15", light: "#ffffff" } });
      const png = await QRCode.toDataURL(url, { width: 1200, margin: 2, errorCorrectionLevel: "M", color: { dark: "#231a15", light: "#ffffff" } });
      return { ...l, url, svg, png };
    }),
  );

  return (
    <div className="mx-auto max-w-5xl">
      <h1 className="font-display text-3xl font-extrabold tracking-tight">QR y links</h1>
      <p className="text-sm text-gris">Cada link registra por dónde llegó el cliente, así el resumen muestra qué canal funciona mejor.</p>
      <div className="mt-6 grid gap-4 md:grid-cols-3">
        {items.map((it) => (
          <section key={it.o} className="rounded-xl border border-linea bg-white p-5">
            <h2 className="font-display text-lg font-bold">{it.title}</h2>
            <p className="mt-1 text-sm text-gris">{it.use}</p>
            <div className="mx-auto mt-4 w-48" dangerouslySetInnerHTML={{ __html: it.svg }} />
            <p className="mt-3 break-all rounded-lg bg-fondo px-3 py-2 text-xs">{it.url}</p>
            <div className="mt-3 flex gap-2">
              <CopyButton text={it.url} />
              <a href={it.png} download={`encuesta-esfresh-${it.o}.png`} className="rounded-lg border border-linea px-3 py-1.5 text-sm font-semibold text-marca-texto">
                Descargar PNG
              </a>
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
