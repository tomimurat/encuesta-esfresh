import type { Metadata, Viewport } from "next";
import "@fontsource-variable/bricolage-grotesque";
import "@fontsource-variable/figtree";
import "./globals.css";

export const metadata: Metadata = {
  title: "Encuesta Es Fresh — Queremos conocer tu opinión",
  description: "Contanos cómo fue tu compra en Es Fresh. Cada 10 encuestas, una gana un premio sorpresa.",
  robots: { index: false },
};

export const viewport: Viewport = {
  themeColor: "#1d6b3b",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es-AR">
      <body className="min-h-dvh antialiased">{children}</body>
    </html>
  );
}
