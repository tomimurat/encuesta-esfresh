"use client";

import { useActionState } from "react";
import { deliverPrizeAction, type ActionState } from "@/app/panel/actions";

export function DeliverForm({ id, code }: { id: number; code: string }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(deliverPrizeAction, {});
  if (state.ok) {
    return <p role="status" className="mt-2 rounded-lg bg-marca-suave p-3 text-sm font-semibold text-marca-texto">{state.ok}</p>;
  }
  return (
    <form action={action} className="mt-3">
      <input type="hidden" name="id" value={id} />
      <label htmlFor={`prize-${id}`} className="block text-sm font-semibold">¿Qué premio se entregó?</label>
      <div className="mt-1.5 flex flex-col gap-2 sm:flex-row">
        <input
          id={`prize-${id}`}
          name="prize"
          required
          minLength={2}
          maxLength={120}
          placeholder="Ej: caja de alfajores, 10 % de descuento"
          className="min-w-0 flex-1 rounded-lg border-2 border-linea px-3 py-2 text-sm outline-none focus:border-marca"
        />
        <button disabled={pending} className="whitespace-nowrap rounded-lg bg-marca px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">
          {pending ? "Guardando…" : `Entregar ${code}`}
        </button>
      </div>
      {state.error && <p role="alert" className="mt-2 text-sm font-medium text-error">{state.error}</p>}
    </form>
  );
}
