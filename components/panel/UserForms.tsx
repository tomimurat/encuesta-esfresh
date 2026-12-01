"use client";

import { useActionState, useState } from "react";
import { createUserAction, resetPasswordAction, type ActionState } from "@/app/panel/actions";

const input = "mt-1 w-full rounded-lg border-2 border-linea bg-white px-3 py-2 text-sm outline-none focus:border-marca";

export function UserForms() {
  const [state, action, pending] = useActionState<ActionState, FormData>(createUserAction, {});
  return (
    <form action={action} className="mt-8 rounded-xl border border-linea bg-white p-5" key={state.ok}>
      <h2 className="font-display text-lg font-bold">Crear usuario</h2>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <label className="text-sm font-semibold">Nombre
          <input name="name" required placeholder="Ej: Matías (caja 2)" className={input} />
        </label>
        <label className="text-sm font-semibold">Usuario
          <input name="username" required pattern="[a-z0-9._\-]{3,30}" autoCapitalize="none" placeholder="ej: caja2" className={input} />
        </label>
        <label className="text-sm font-semibold">Contraseña
          <input name="password" type="password" required minLength={8} autoComplete="new-password" className={input} />
        </label>
        <label className="text-sm font-semibold">Rol
          <select name="role" defaultValue="caja" className={input}>
            <option value="caja">Caja (solo premios)</option>
            <option value="admin">Administrador</option>
          </select>
        </label>
      </div>
      {state.error && <p role="alert" className="mt-3 text-sm font-medium text-error">{state.error}</p>}
      {state.ok && <p role="status" className="mt-3 text-sm font-semibold text-marca-texto">{state.ok}</p>}
      <button disabled={pending} className="mt-4 rounded-lg bg-marca px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">
        {pending ? "Creando…" : "Crear usuario"}
      </button>
    </form>
  );
}

export function ResetPassword({ id }: { id: number }) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState<ActionState, FormData>(resetPasswordAction, {});
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="rounded-lg border border-linea px-3 py-1.5 text-sm">
        Cambiar contraseña
      </button>
    );
  }
  if (state.ok) return <span className="text-sm font-semibold text-marca-texto">{state.ok}</span>;
  return (
    <form action={action} className="flex items-center gap-1.5">
      <input type="hidden" name="id" value={id} />
      <label className="sr-only" htmlFor={`pw-${id}`}>Nueva contraseña</label>
      <input id={`pw-${id}`} name="password" type="password" minLength={8} required autoFocus placeholder="Nueva (mín. 8)" autoComplete="new-password"
        className="w-40 rounded-lg border-2 border-linea px-2 py-1 text-sm outline-none focus:border-marca" />
      <button disabled={pending} className="rounded-lg bg-marca px-3 py-1.5 text-sm font-semibold text-white">Guardar</button>
      {state.error && <span className="text-xs text-error">{state.error}</span>}
    </form>
  );
}
