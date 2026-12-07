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
    document.documentElement.classList.toggle("modo-accesible", nuevoValor);
    try {
      await db.ajustes.put({
        clave: CLAVES_AJUSTES.MODO_ACCESIBLE,
        valor: nuevoValor,
      });
      window.dispatchEvent(new Event("inventaven-ajustes"));
      toast.info(`Modo Accesible ${nuevoValor ? "activado (ON): letras grandes" : "desactivado (OFF): letras normales"}.`);
    } catch {
      document.documentElement.classList.toggle("modo-accesible", !nuevoValor);
      toast.error("No se pudo cambiar el modo de accesibilidad.");
    }
  }

  return (
    <button
      type="button"
      onClick={alternar}
      className={[
        "rounded-xl border p-2 transition",
        modoAccesibleActivo
          ? "border-[var(--primario)] bg-[var(--primario-suave)] text-[var(--primario-fuerte)] hover:border-[var(--primario-fuerte)]"
          : "border-[var(--borde)] text-[var(--texto-suave)] hover:bg-[var(--superficie-2)] hover:text-[var(--texto)]",
      ].join(" ")}
      aria-pressed={modoAccesibleActivo}
      aria-label={modoAccesibleActivo ? "Desactivar letra grande" : "Activar letra grande"}
      title={modoAccesibleActivo ? "Letra grande: activada (clic para desactivar)" : "Letra grande: desactivada (clic para activar)"}
    >
      <ALargeSmall className="h-[18px] w-[18px]" />
    </button>
  );
}
