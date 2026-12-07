"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { ALargeSmall } from "lucide-react";
import { toast } from "sonner";
import { db } from "@/lib/db/baseDatos";
import { CLAVES_AJUSTES } from "@/lib/utilidades/constantes";

export default function InterruptorAccesibilidad() {
  const modoAccesibleActivo = useLiveQuery(
    async () => {
      if (!db) return false;
      const fila = await db.ajustes.get(CLAVES_AJUSTES.MODO_ACCESIBLE);
      return fila ? Boolean(fila.valor) : false;
    },
    [],
    false
  );

  async function alternar() {
    const nuevoValor = !modoAccesibleActivo;
    try {
      await db.ajustes.put({
        clave: CLAVES_AJUSTES.MODO_ACCESIBLE,
        valor: nuevoValor,
      });
      window.dispatchEvent(new Event("inventaven-ajustes"));
      toast.info(`Modo Accesible ${nuevoValor ? "activado (ON)" : "desactivado (OFF)"}. Fuentes ${nuevoValor ? "grandes" : "normales"}.`);
    } catch {
      toast.error("No se pudo cambiar el modo de accesibilidad.");
    }
  }

  return (
    <button
      type="button"
      onClick={alternar}
      className={[
        "flex items-center gap-1.5 rounded-xl border px-2.5 py-2 text-xs font-semibold transition shadow-sm",
        modoAccesibleActivo
          ? "border-[var(--primario)]/40 bg-[var(--primario-suave)] text-[var(--primario)] hover:border-[var(--primario)]"
          : "border-[var(--advertencia)]/40 bg-[var(--advertencia-suave)] text-[var(--advertencia)] hover:border-[var(--advertencia)]",
      ].join(" ")}
      title={modoAccesibleActivo ? "Modo Accesible ON: fuentes grandes activadas" : "Modo Accesible OFF: fuentes normales"}
    >
      <ALargeSmall className="h-3.5 w-3.5 shrink-0" />
      <span>Accesibilidad: {modoAccesibleActivo ? "ON" : "OFF"}</span>
    </button>
  );
}
