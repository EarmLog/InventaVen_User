"use client";

import { ETIQUETA_VERSION } from "@/lib/version";

export default function VersionApp({ className = "" }) {
  return (
    <div
      className={[
        "pointer-events-none fixed bottom-2 right-2 z-30 select-none rounded-md border border-[var(--borde)] bg-[var(--superficie)]/85 px-1.5 py-0.5 text-[9px] font-semibold text-[var(--texto-tenue)] shadow-sm backdrop-blur-sm",
        className,
      ].join(" ")}
      title={`InventaVen ${ETIQUETA_VERSION}`}
      aria-label={`Versión de InventaVen ${ETIQUETA_VERSION}`}
    >
      {ETIQUETA_VERSION}
    </div>
  );
}
