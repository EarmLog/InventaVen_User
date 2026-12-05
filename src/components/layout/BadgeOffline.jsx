"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, CloudOff, HardDrive, RefreshCw } from "lucide-react";
import {
  EVENTO_CACHE_APP,
  auditarCacheApp,
  describirEstadoCache,
  leerEstadoCacheApp,
} from "@/lib/cacheApp";

const VARIANTES = {
  exito:
    "border-[var(--primario)]/30 bg-[var(--primario-suave)] text-[var(--primario-fuerte)]",
  advertencia:
    "border-[var(--advertencia)]/30 bg-[var(--advertencia-suave)] text-[var(--advertencia)]",
  peligro:
    "border-[var(--peligro)]/30 bg-[var(--peligro-suave)] text-[var(--peligro)]",
  neutra:
    "border-[var(--borde)] bg-[var(--superficie-2)] text-[var(--texto-suave)]",
};

export default function BadgeOffline() {
  const router = useRouter();
  const [estado, setEstado] = useState(null);
  const [verificando, setVerificando] = useState(true);

  const actualizar = useCallback(async () => {
    setVerificando(true);
    try {
      const resultado = await auditarCacheApp();
      setEstado(resultado);
    } catch {
      setEstado(leerEstadoCacheApp());
    } finally {
      setVerificando(false);
    }
  }, []);

  useEffect(() => {
    setEstado(leerEstadoCacheApp());

    const temporizador = window.setTimeout(() => {
      actualizar();
    }, 1200);

    function alCambiarEstado(evento) {
      if (evento.detail) {
        setEstado(evento.detail);
        setVerificando(false);
      } else {
        setEstado(leerEstadoCacheApp());
      }
    }

    function alRecuperarControl() {
      actualizar();
    }

    window.addEventListener(EVENTO_CACHE_APP, alCambiarEstado);
    navigator.serviceWorker?.addEventListener(
      "controllerchange",
      alRecuperarControl
    );

    return () => {
      window.clearTimeout(temporizador);
      window.removeEventListener(EVENTO_CACHE_APP, alCambiarEstado);
      navigator.serviceWorker?.removeEventListener(
        "controllerchange",
        alRecuperarControl
      );
    };
  }, [actualizar]);

  const informacion = describirEstadoCache(estado);
  const variante = VARIANTES[informacion.variante] || VARIANTES.neutra;
  const Icono =
    informacion.variante === "exito"
      ? CheckCircle2
      : estado?.disponible === false
        ? CloudOff
        : HardDrive;

  return (
    <button
      type="button"
      onClick={() => router.push("/panel/configuracion?seccion=offline")}
      className={[
        "flex items-center gap-1.5 rounded-xl border px-2.5 py-2 text-xs font-semibold transition hover:brightness-95",
        variante,
      ].join(" ")}
      title={`${informacion.texto}: ${informacion.detalle}`}
      aria-label={`${informacion.texto}. Abrir configuración sin conexión.`}
    >
      {verificando && !estado ? (
        <RefreshCw className="h-3.5 w-3.5 animate-spin" />
      ) : (
        <Icono className="h-3.5 w-3.5" />
      )}
      <span className="hidden xl:inline">{informacion.texto}</span>
    </button>
  );
}
