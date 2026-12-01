"use client";

import { useState } from "react";

export function CopyButton({ text }: { text: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        await navigator.clipboard.writeText(text);
        setDone(true);
        setTimeout(() => setDone(false), 1800);
      }}
      className="rounded-lg bg-marca px-3 py-1.5 text-sm font-semibold text-white"
    >
      {done ? "Copiado" : "Copiar link"}
    </button>
  );
}
