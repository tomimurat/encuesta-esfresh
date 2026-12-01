"use client";

import { useState } from "react";

export function LoginForm() {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/panel/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ username: form.get("username"), password: form.get("password") }),
      });
      const data = await res.json();
      if (res.ok && data.redirectTo) {
        window.location.replace(data.redirectTo);
        return;
      }
      setError(data.error ?? "No pudimos iniciar sesión.");
    } catch {
      setError("Sin conexión. Revisá internet e intentá de nuevo.");
    }
    setBusy(false);
  }

  return (
    <form onSubmit={onSubmit}>
      <label className="mt-6 block text-sm font-semibold" htmlFor="username">Usuario</label>
      <input id="username" name="username" autoComplete="username" required autoCapitalize="none"
        className="mt-1.5 w-full rounded-lg border-2 border-linea px-3 py-2.5 outline-none focus:border-marca" />
      <label className="mt-4 block text-sm font-semibold" htmlFor="password">Contraseña</label>
      <input id="password" name="password" type="password" autoComplete="current-password" required
        className="mt-1.5 w-full rounded-lg border-2 border-linea px-3 py-2.5 outline-none focus:border-marca" />
      {error && <p role="alert" className="mt-4 text-sm font-medium text-error">{error}</p>}
      <button disabled={busy} className="mt-6 w-full rounded-lg bg-marca py-3 font-semibold text-white disabled:opacity-60">
        {busy ? "Ingresando…" : "Ingresar"}
      </button>
    </form>
  );
}
