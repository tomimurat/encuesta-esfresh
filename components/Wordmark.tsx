/** Logo de Es Fresh. `light` = versión blanca para fondos naranjas u oscuros. La altura se controla con className (ej: h-7). */
export function Wordmark({ className = "h-7", light = false }: { className?: string; light?: boolean }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={light ? "/logo-blanco.png" : "/logo-naranja.png"}
      alt="Es Fresh"
      width={678}
      height={225}
      className={`w-auto select-none ${className}`}
      draggable={false}
    />
  );
}
