"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  HardDrive,
  RefreshCw,
  ShieldCheck,
  Wifi,
  XCircle,
} from "lucide-react";
import Boton from "@/components/ui/Boton";
import Etiqueta from "@/components/ui/Etiqueta";
import Alerta from "@/components/ui/Alerta";
import {
  EVENTO_CACHE_APP,
  auditarCacheApp,
  describirEstadoCache,
  leerEstadoCacheApp,
} from "@/lib/cacheApp";
import { ETIQUETA_VERSION } from "@/lib/version";
import { formatearFechaHora } from "@/lib/utilidades/formato";

function formatearTamano(bytes) {
  const valor = Number(bytes) || 0;
  if (valor < 1024) return `${valor} B`;
  if (valor < 1024 * 1024) return `${(valor / 1024).toFixed(1)} KB`;
  if (valor < 1024 * 1024 * 1024) {
    return `${(valor / (1024 * 1024)).toFixed(1)} MB`;
  }
  return `${(valor / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function Dato({ titulo, valor, detalle, icono: Icono, tono = "neutra" }) {
  const clases = {
    exito: "border-[var(--primario)]/25 bg-[var(--primario-suave)]/50",
    advertencia: "border-[var(--advertencia)]/25 bg-[var(--advertencia-suave)]/50",
    peligro: "border-[var(--peligro)]/25 bg-[var(--peligro-suave)]/50",
    neutra: "border-[var(--borde)] bg-[var(--superficie-2)]",
  };

  return (
    <div className={["rounded-xl border px-3 py-2.5", clases[tono] || clases.neutra].join(" ")}>
      <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide text-[var(--texto-suave)]">
        <Icono className="h-3.5 w-3.5" />
        {titulo}
      </div>
      <p className="mt-1 text-sm font-bold text-[var(--texto)]">{valor}</p>
      {detalle ? (
        <p className="mt-0.5 text-[10px] text-[var(--texto-tenue)]">{detalle}</p>
      ) : null}
    </div>
  );
}

export default function EstadoOffline({ preparando, onPreparar }) {
  const [estado, setEstado] = useState(null);
  const [verificando, setVerificando] = useState(false);
  const [error, setError] = useState("");

  const verificar = useCallback(async () => {
    setVerificando(true);
    setError("");
    try {
      const resultado = await auditarCacheApp();
      setEstado(resultado);
    } catch (err) {
      setError(err?.message || "No se pudo verificar la caché.");
    } finally {
      setVerificando(false);
    }
  }, []);

  useEffect(() => {
    setEstado(leerEstadoCacheApp());
    const temporizador = window.setTimeout(verificar, 400);

    function alCambiarEstado(evento) {
      if (evento.detail) {
        setEstado(evento.detail);
        setVerificando(false);
      } else {
        setEstado(leerEstadoCacheApp());
      }
    }

    window.addEventListener(EVENTO_CACHE_APP, alCambiarEstado);
    return () => {
      window.clearTimeout(temporizador);
      window.removeEventListener(EVENTO_CACHE_APP, alCambiarEstado);
    };
  }, [verificar]);

  const informacion = describirEstadoCache(estado);
  const varianteEstado =
    informacion.variante === "exito"
      ? "exito"
      : informacion.variante === "advertencia"
        ? "advertencia"
        : informacion.variante === "peligro"
          ? "peligro"
          : "neutra";
  const persistencia =
    estado?.persistido === true
      ? "Concedida"
      : estado?.persistido === false
        ? "No concedida"
        : "No disponible";
  const estadoServiceWorker = !estado
    ? "Revisando"
    : estado.actualizacionPendiente
      ? "Actualización pendiente"
      : estado.controlador
        ? "Activo"
        : estado.registrado
          ? "Registrado sin control"
          : "No registrado";

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Etiqueta variante={varianteEstado}>{informacion.texto}</Etiqueta>
          <Etiqueta variante="info">{ETIQUETA_VERSION}</Etiqueta>
          {estado?.actualizacionPendiente ? (
            <Etiqueta variante="advertencia">
              <AlertTriangle className="h-3 w-3" />
              Hay una actualización esperando
            </Etiqueta>
          ) : null}
        </div>
        <Boton
          variante="fantasma"
          tamano="sm"
          onClick={verificar}
          cargando={verificando}
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Verificar caché
        </Boton>
      </div>

      <p className="text-[11px] text-[var(--texto-suave)]">{informacion.detalle}</p>

      {error ? <Alerta tipo="error">{error}</Alerta> : null}

      <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
        <Dato
          titulo="Rutas guardadas"
          valor={
            estado
              ? `${estado.rutasGuardadas} de ${estado.rutasTotales}`
              : "Revisando"
          }
          detalle={
            estado?.rutasFaltantes
              ? `Faltan ${estado.rutasFaltantes}`
              : "Pantallas principales completas"
          }
          icono={Database}
          tono={
            estado?.rutasFaltantes === 0
              ? "exito"
              : estado?.rutasGuardadas
                ? "advertencia"
                : "neutra"
          }
        />
        <Dato
          titulo="Almacenamiento"
          valor={estado ? formatearTamano(estado.usoBytes) : "Revisando"}
          detalle={
            estado?.cuotaBytes
              ? `Cuota disponible: ${formatearTamano(estado.cuotaBytes)}`
              : "El navegador no informó la cuota"
          }
          icono={HardDrive}
        />
        <Dato
          titulo="Persistencia"
          valor={persistencia}
          detalle="Evita que el navegador borre la caché por falta de espacio."
          icono={ShieldCheck}
          tono={estado?.persistido ? "exito" : "advertencia"}
        />
        <Dato
          titulo="Service Worker"
          valor={estadoServiceWorker}
          detalle={
            estado?.fecha
              ? `Verificado: ${formatearFechaHora(estado.fecha)}`
              : "Sin verificación"
          }
          icono={Wifi}
          tono={
            estado?.controlador && !estado?.actualizacionPendiente
              ? "exito"
              : estado?.registrado
                ? "advertencia"
                : "peligro"
          }
        />
      </div>

      {!estado?.disponible ? (
        <Alerta tipo="info">
          El modo sin conexión solo se activa en la versión publicada. En desarrollo el
          Service Worker está desactivado a propósito.
        </Alerta>
      ) : null}

      {estado?.errores?.length ? (
        <Alerta tipo="advertencia" titulo="Detalles de la verificación">
          <ul className="list-inside list-disc space-y-0.5 text-[11px]">
            {estado.errores.map((detalle) => (
              <li key={detalle}>{detalle}</li>
            ))}
          </ul>
        </Alerta>
      ) : null}

      <Boton
        variante="secundario"
        onClick={onPreparar}
        cargando={preparando}
        className="w-full"
      >
        <Wifi className="h-4 w-4" />
        Preparar o actualizar modo sin conexión
      </Boton>

      <div className="rounded-xl border border-[var(--borde)] bg-[var(--superficie-2)] p-3">
        <p className="mb-2 text-[10px] font-semibold uppercase tracking-wide text-[var(--texto-suave)]">
          Rutas verificadas
        </p>
        <div className="grid gap-1.5 sm:grid-cols-2">
          {(estado?.rutas || []).map((ruta) => (
            <div
              key={ruta.ruta}
              className="flex items-center gap-1.5 text-[11px]"
              title={ruta.guardada ? ruta.cache || ruta.ruta : ruta.error || ruta.ruta}
            >
              {ruta.guardada ? (
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[var(--primario)]" />
              ) : (
                <XCircle className="h-3.5 w-3.5 shrink-0 text-[var(--texto-tenue)]" />
              )}
              <span
                className={
                  ruta.guardada
                    ? "truncate text-[var(--texto)]"
                    : "truncate text-[var(--texto-tenue)]"
                }
              >
                {ruta.nombre}
              </span>
            </div>
          ))}
        </div>
        {!estado?.rutas?.length ? (
          <p className="text-[11px] text-[var(--texto-tenue)]">
            Todavía no hay una verificación guardada.
          </p>
        ) : null}
      </div>

      <p className="text-[10px] text-[var(--texto-tenue)]">
        En PC funciona mejor con Chrome o Edge. En teléfonos el soporte puede variar. Los
        datos de ventas e inventario se guardan aparte en IndexedDB.
      </p>
    </div>
  );
}
