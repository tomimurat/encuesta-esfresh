import { requireSession } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { UserForms, ResetPassword } from "@/components/panel/UserForms";
import { toggleUserAction } from "../../actions";

export const dynamic = "force-dynamic";

export default async function Usuarios() {
  const s = await requireSession("admin");
  const db = await getDb();
  const { rows } = await db.query<{ id: number; username: string; name: string; role: string; active: boolean; created_at: string }>(
    "SELECT id, username, name, role, active, created_at FROM staff_users ORDER BY active DESC, role, name",
  );
  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="font-display text-3xl font-extrabold tracking-tight">Usuarios del panel</h1>
      <p className="text-sm text-gris">
        Administrador ve todo. Caja solo busca y entrega premios.
      </p>

      <ul className="mt-5 divide-y divide-linea rounded-xl border border-linea bg-white">
        {rows.map((u) => (
          <li key={u.id} className={`flex flex-wrap items-center justify-between gap-3 px-4 py-3 ${u.active ? "" : "opacity-55"}`}>
            <div>
              <p className="font-semibold">
                {u.name} <span className="font-normal text-gris">({u.username})</span>
              </p>
              <p className="text-sm text-gris">
                {u.role === "admin" ? "Administrador" : "Caja"}
                {!u.active && ", desactivado"}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <ResetPassword id={u.id} />
              {u.id !== s.uid && (
                <form action={toggleUserAction}>
                  <input type="hidden" name="id" value={u.id} />
                  <button className="rounded-lg border border-linea px-3 py-1.5 text-sm">{u.active ? "Desactivar" : "Activar"}</button>
                </form>
              )}
            </div>
          </li>
        ))}
      </ul>

      <UserForms />
    </div>
  );
}
