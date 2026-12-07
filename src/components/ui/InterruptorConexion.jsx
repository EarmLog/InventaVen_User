"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { Wifi, WifiOff } from "lucide-react";
import { toast } from "sonner";
import { db } from "@/lib/db/baseDatos";
import { CLAVES_AJUSTES } from "@/lib/utilidades/constantes";
import { sincronizarConSupabase } from "@/lib/db/sincronizacion";

export default function InterruptorConexion() {
  const modoActivo = useLiveQuery(
    async () => {
      if (!db) return true;
      const fila = await db.ajustes.get(CLAVES_AJUSTES.MODO_CONEXION_ACTIVO);
      return fila ? Boolean(fila.valor) : true;
    },
    [],
    true
  );

  async function alternar() {
    const nuevoValor = !modoActivo;
    try {
      await db.ajustes.put({
        clave: CLAVES_AJUSTES.MODO_CONEXION_ACTIVO,
        valor: nuevoValor,
      });
      window.dispatchEvent(new Event("inventaven-ajustes"));

      if (nuevoValor) {
        toast.success("Modo Conexión activado (ON). Sincronizando con Supabase...");
        sincronizarConSupabase()
          .then((res) => {
            if (res && !res.sinDatos) {
              toast.success("Datos sincronizados con éxito desde Supabase.");
            }
          })
          .catch(() => {
            toast.warning("Modo Conexión ON, pero no se pudo sincronizar en este momento (sin internet).");
          });
      } else {
        toast.info("Modo Conexión desactivado (OFF). Trabajando solo de forma local.");
      }
    } catch {
      toast.error("No se pudo cambiar el modo de conexión.");
    }
  }

  return (
    <button
      type="button"
      onClick={alternar}
      className={[
        "flex items-center gap-1.5 rounded-xl border px-2.5 py-2 text-xs font-semibold transition shadow-sm",
        modoActivo
          ? "border-[var(--exito)]/40 bg-[var(--exito-suave)] text-[var(--exito)] hover:border-[var(--exito)]"
          : "border-[var(--advertencia)]/40 bg-[var(--advertencia-suave)] text-[var(--advertencia)] hover:border-[var(--advertencia)]",
      ].join(" ")}
      title={
        modoActivo
          ? "Modo Conexión ON: sincronizando automáticamente con Supabase"
          : "Modo Conexión OFF: operando en local (sin internet/Supabase)"
      }
    >
      {modoActivo ? (
        <>
          <Wifi className="h-3.5 w-3.5 shrink-0" />
          <span>Conexión: ON</span>
        </>
      ) : (
        <>
          <WifiOff className="h-3.5 w-3.5 shrink-0" />
          <span>Conexión: OFF</span>
        </>
      )}
    </button>
  );
}
