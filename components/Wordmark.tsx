/** Marca provisoria: reemplazar por el logo oficial (public/logo.svg) cuando esté disponible. */
export function Wordmark({ className = "", light = false }: { className?: string; light?: boolean }) {
  return (
    <span className={`inline-flex items-center gap-1.5 font-display font-extrabold tracking-tight ${className}`}>
      <svg viewBox="0 0 24 24" aria-hidden className="h-[1.1em] w-[1.1em]">
        <path
          d="M20 3C11 3 5 8 5 15c0 1.6.4 3 1 4.2C8 14 12 10.5 16 9c-3.4 2-6.6 5.4-8.3 10.6A7.6 7.6 0 0 0 11 21c6.2 0 10-6 9-18Z"
          fill={light ? "var(--color-lima)" : "var(--color-hoja)"}
        />
      </svg>
      <span className={light ? "text-white" : "text-hoja"}>es fresh</span>
    </span>
  );
}
