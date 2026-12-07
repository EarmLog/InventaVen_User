"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { ALargeSmall } from "lucide-react";
import { toast } from "sonner";
import { db } from "@/lib/db/baseDatos";
import { CLAVES_AJUSTES } from "@/lib/utilidades/constantes";
import { aplicarModoAccesible, modoAccesibleActivo } from "@/lib/utilidades/accesibilidad";

// Interruptor fijo del modo letras grandes (ON/OFF) en la esquina inferior derecha.
// El estado se guarda en la base de datos local del usuario.
export default function InterruptorAumento() {
  const fila = useLiveQuery(
    () => (db ? db.ajustes.get(CLAVES_AJUSTES.MODO_ACCESIBLE) : null),
    [],
    null
  );
  const activo = fila ? modoAccesibleActivo(fila.valor) : false;

  async function alternar() {
    const nuevo = !activo;
    aplicarModoAccesible(nuevo); // Se aplica al instante mientras se guarda
    try {
      await db.ajustes.put({ clave: CLAVES_AJUSTES.MODO_ACCESIBLE, valor: nuevo });
      window.dispatchEvent(new Event("inventaven-ajustes"));
    } catch {
      aplicarModoAccesible(!nuevo); // Se revierte si el guardado falla
      toast.error("No se pudo cambiar el modo de letras grandes.");
    }
  }

  return (
    <button
      type="button"
      onClick={alternar}
      aria-pressed={activo}
      aria-label="Modo letras grandes"
      title={activo ? "Letras grandes: ON (clic para apagar)" : "Letras grandes: OFF (clic para encender)"}
      className={[
        "fixed bottom-[4.5rem] right-3 z-50 flex items-center gap-2 rounded-full border bg-[var(--superficie)]/90 py-1.5 pl-3 pr-1.5 shadow-lg backdrop-blur-md transition print:hidden lg:bottom-4 lg:right-4",
        activo ? "border-[var(--primario)]/60" : "border-[var(--borde)]",
      ].join(" ")}
    >
      <ALargeSmall
        className={[
          "h-5 w-5 transition",
          activo ? "text-[var(--primario-fuerte)]" : "text-[var(--texto-suave)]",
        ].join(" ")}
      />
      <span
        className={[
          "text-[11px] font-bold transition",
          activo ? "text-[var(--primario-fuerte)]" : "text-[var(--texto-suave)]",
        ].join(" ")}
      >
        {activo ? "ON" : "OFF"}
      </span>
      <span
        className={[
          "relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors",
          activo ? "bg-[var(--primario)]" : "bg-[var(--borde-fuerte)]",
        ].join(" ")}
      >
        <span
          className={[
            "absolute h-4 w-4 rounded-full bg-white shadow transition-all",
            activo ? "left-[1.125rem]" : "left-0.5",
          ].join(" ")}
        />
      </span>
    </button>
  );
}
