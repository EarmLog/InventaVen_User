"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { WifiOff } from "lucide-react";
import { toast } from "sonner";
import { useConfiguracion } from "@/context/ConfiguracionContext";
import { useEstadoConexion } from "@/hooks/useEstadoConexion";
import { CLAVES_AJUSTES } from "@/lib/utilidades/constantes";

const CLAVE_INICIO_OFFLINE = "inventaven-inicio-offline";
const DURACION_AVISO_MS = 15 * 60 * 1000;
const DURACION_RESPALDO_MS = 24 * 60 * 60 * 1000;

function leerInicioOffline() {
  if (typeof window === "undefined") return null;
  try {
    const valor = Number(window.sessionStorage.getItem(CLAVE_INICIO_OFFLINE) || 0);
    return valor > 0 ? valor : null;
  } catch {
    return null;
  }
}

function guardarInicioOffline() {
  if (typeof window === "undefined") return;
  try {
    if (!window.sessionStorage.getItem(CLAVE_INICIO_OFFLINE)) {
      window.sessionStorage.setItem(CLAVE_INICIO_OFFLINE, String(Date.now()));
    }
  } catch {
  }
}

function limpiarInicioOffline() {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(CLAVE_INICIO_OFFLINE);
  } catch {
  }
}

function calcularRespaldoVencido(fecha) {
  const momento = new Date(fecha || 0).getTime();
  return !momento || Date.now() - momento > DURACION_RESPALDO_MS;
}

export default function IndicadorConexion() {
  const router = useRouter();
  const { configuracion } = useConfiguracion();
  const { sinConexion, verificando } = useEstadoConexion();
  const respaldo = {
    fecha: configuracion[CLAVES_AJUSTES.COPIA_NUBE_ULTIMA_FECHA] || null,
    activa: Boolean(configuracion[CLAVES_AJUSTES.COPIA_NUBE_ACTIVA]),
  };

  useEffect(() => {
    if (verificando) return;
    if (sinConexion) {
      guardarInicioOffline();
      return;
    }

    const inicio = leerInicioOffline();
    if (!inicio) return;
    limpiarInicioOffline();
    if (Date.now() - inicio < DURACION_AVISO_MS) return;

    if (respaldo.activa) {
      toast.info("Conexión recuperada. La copia automática se actualizará ahora.");
      return;
    }

    toast.info("Conexión recuperada. Tus cambios están guardados en este equipo.", {
      action: {
        label: "Revisar copia",
        onClick: () => router.push("/panel/configuracion"),
      },
    });
  }, [respaldo.activa, router, sinConexion, verificando]);

  if (verificando || !sinConexion) return null;

  return (
    <div className="fixed bottom-4 left-4 z-40 max-w-[calc(100vw-2rem)] rounded-2xl border border-[var(--advertencia)]/30 bg-[var(--advertencia-suave)] px-3 py-2 text-[11px] font-semibold text-[var(--advertencia)] shadow-lg">
      <div className="flex items-center gap-2">
        <WifiOff className="h-3.5 w-3.5 shrink-0" />
        <span>Sin conexión · datos locales</span>
      </div>
      {calcularRespaldoVencido(respaldo.fecha) ? (
        <p className="mt-1 pl-5 text-[10px] font-medium">Copia pendiente</p>
      ) : null}
    </div>
  );
}
