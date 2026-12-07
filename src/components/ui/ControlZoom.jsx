"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { ZoomIn, ZoomOut } from "lucide-react";
import { toast } from "sonner";
import { db } from "@/lib/db/baseDatos";
import { AJUSTES_ZOOM, CLAVES_AJUSTES } from "@/lib/utilidades/constantes";

function leerZoom(fila) {
  if (!fila) return AJUSTES_ZOOM.DEFECTO;
  if (typeof fila.valor === "number") return fila.valor;
  return fila.valor === true ? 115 : AJUSTES_ZOOM.DEFECTO;
}

function aplicarZoomVisual(zoom) {
  const raiz = document.documentElement;
  if (zoom > AJUSTES_ZOOM.DEFECTO) {
    raiz.classList.add("modo-accesible");
    raiz.style.fontSize = `${zoom}%`;
  } else {
    raiz.classList.remove("modo-accesible");
    raiz.style.removeProperty("font-size");
  }
}

// Controles fijos de lupa +/- en la esquina inferior derecha.
// El nivel elegido se guarda en la base de datos local del usuario.
export default function ControlZoom() {
  const filaZoom = useLiveQuery(
    () => (db ? db.ajustes.get(CLAVES_AJUSTES.MODO_ACCESIBLE) : null),
    [],
    null
  );
  const zoom = leerZoom(filaZoom);
  const puedeAumentar = zoom + AJUSTES_ZOOM.PASO <= AJUSTES_ZOOM.MAXIMO;
  const puedeReducir = zoom - AJUSTES_ZOOM.PASO >= AJUSTES_ZOOM.MINIMO;

  async function ajustar(delta) {
    const nuevo = Math.min(AJUSTES_ZOOM.MAXIMO, Math.max(AJUSTES_ZOOM.MINIMO, zoom + delta));
    if (nuevo === zoom) return;
    aplicarZoomVisual(nuevo); // Se aplica al instante mientras se guarda
    try {
      await db.ajustes.put({ clave: CLAVES_AJUSTES.MODO_ACCESIBLE, valor: nuevo });
      window.dispatchEvent(new Event("inventaven-ajustes"));
    } catch {
      aplicarZoomVisual(zoom); // Se revierte si el guardado falla
      toast.error("No se pudo guardar el tamaño de letra.");
    }
  }

  return (
    <div className="fixed bottom-[4.5rem] right-3 z-50 flex items-center gap-1 rounded-full border border-[var(--borde)] bg-[var(--superficie)]/90 p-1 shadow-lg backdrop-blur-md print:hidden lg:bottom-4 lg:right-4">
      <button
        type="button"
        onClick={() => ajustar(-AJUSTES_ZOOM.PASO)}
        disabled={!puedeReducir}
        className="flex h-10 w-10 items-center justify-center rounded-full border border-[var(--borde)] bg-[var(--superficie)] text-[var(--texto-suave)] transition hover:border-[var(--primario)]/50 hover:text-[var(--primario)] disabled:cursor-not-allowed disabled:opacity-40"
        aria-label="Reducir tamaño de letra"
        title="Reducir letra (-10%)"
      >
        <ZoomOut className="h-5 w-5" />
      </button>
      <span className="min-w-[2.6rem] text-center text-[10px] font-bold text-[var(--texto-suave)]">
        {zoom}%
      </span>
      <button
        type="button"
        onClick={() => ajustar(AJUSTES_ZOOM.PASO)}
        disabled={!puedeAumentar}
        className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--primario)] text-white shadow transition hover:bg-[var(--primario-fuerte)] disabled:cursor-not-allowed disabled:opacity-40"
        aria-label="Aumentar tamaño de letra"
        title="Aumentar letra (+10%)"
      >
        <ZoomIn className="h-5 w-5" />
      </button>
    </div>
  );
}
