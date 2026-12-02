import { requireSession } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { Wordmark } from "@/components/Wordmark";
import { NavLinks, type NavItem } from "@/components/panel/NavLinks";
import { logoutAction } from "../actions";

export const dynamic = "force-dynamic";

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const s = await requireSession();
  const db = await getDb();
  const { rows } = await db.query<{ n: string }>("SELECT count(*)::text AS n FROM surveys WHERE prize_status = 'pendiente' AND (prize_expires_at IS NULL OR prize_expires_at > now())");
  const pending = Number(rows[0].n);

  const items: NavItem[] =
    s.role === "admin"
      ? [
          { href: "/panel", label: "Resumen" },
          { href: "/panel/participantes", label: "Participantes" },
          { href: "/panel/premios", label: "Premios", badge: pending },
          { href: "/panel/qr", label: "QR y links" },
          { href: "/panel/usuarios", label: "Usuarios" },
        ]
      : [{ href: "/panel/premios", label: "Premios", badge: pending }];

  return (
    <div className="min-h-dvh md:flex">
      <aside className="bg-carbon text-white md:sticky md:top-0 md:flex md:h-dvh md:w-60 md:shrink-0 md:flex-col">
        <div className="flex items-center justify-between px-4 pt-4 md:block md:px-5 md:pt-6">
          <Wordmark light className="h-7" />
          <p className="hidden text-xs text-white/60 md:mt-1 md:block">Panel de encuestas</p>
          <form action={logoutAction} className="md:hidden">
            <button className="text-sm text-white/80 underline-offset-4 hover:underline">Salir</button>
          </form>
        </div>
        <nav aria-label="Secciones del panel" className="px-3 py-3 md:mt-4 md:flex-1">
          <NavLinks items={items} />
        </nav>
        <div className="hidden border-t border-white/10 px-5 py-4 md:block">
          <p className="text-sm font-semibold">{s.name}</p>
          <p className="text-xs text-white/60">{s.role === "admin" ? "Administrador" : "Caja"}</p>
          <form action={logoutAction}>
            <button className="mt-2 text-sm text-white/80 underline-offset-4 hover:underline">Cerrar sesión</button>
          </form>
        </div>
      </aside>
      <main className="min-w-0 flex-1 bg-fondo px-4 py-6 md:px-8 md:py-8">{children}</main>
    </div>
  );
}
