"use client";

import { useEffect, useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Cloud,
  CloudDownload,
  CloudOff,
  CloudUpload,
  Database,
  HardDrive,
  RefreshCw,
  ShieldAlert,
  Wifi,
  WifiOff,
} from "lucide-react";
import { toast } from "sonner";
import { db } from "@/lib/db/baseDatos";
import Modal from "@/components/ui/Modal";
import Boton from "@/components/ui/Boton";
import Selector from "@/components/ui/Selector";
import Alerta from "@/components/ui/Alerta";
import { useEstadoConexion } from "@/hooks/useEstadoConexion";
import { ejecutarCopiaAutomatica } from "@/lib/db/copiaAutomatica";
import {
  descargarRespaldoNube,
  listarRespaldosNube,
} from "@/lib/db/respaldoNube";
import { restaurarRespaldo } from "@/lib/db/respaldo";
import { sincronizarConSupabase } from "@/lib/db/sincronizacion";
import { CLAVES_AJUSTES } from "@/lib/utilidades/constantes";
import { formatearFechaHora, formatearNumero } from "@/lib/utilidades/formato";

function formatearTamano(bytes) {
  const valor = Number(bytes) || 0;
  if (valor < 1024) return `${valor} B`;
  if (valor < 1024 * 1024) return `${(valor / 1024).toFixed(1)} KB`;
  return `${(valor / (1024 * 1024)).toFixed(1)} MB`;
}

function totalesResumen(resultado) {
  const totales = resultado?.totales || {};
  return [
    `${formatearNumero(totales.productos || 0)} productos`,
    `${formatearNumero(totales.ventas || 0)} ventas`,
    `${formatearNumero(totales.recargas || 0)} recargas`,
  ].join(" · ");
}

export default function EstadoDatos() {
  const { enLinea, verificando, sinConexion, verificar } = useEstadoConexion();
  const [abierto, setAbierto] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [sincronizando, setSincronizando] = useState(false);
  const [cargandoLista, setCargandoLista] = useState(false);
  const [respaldos, setRespaldos] = useState([]);
  const [seleccionado, setSeleccionado] = useState("");
  const [restaurando, setRestaurando] = useState(false);
  const [confirmando, setConfirmando] = useState(false);
  const [avanzadoAbierto, setAvanzadoAbierto] = useState(false);
  const [resultadoSincro, setResultadoSincro] = useState(null);
  const [error, setError] = useState("");

  const ajustes =
    useLiveQuery(
      async () => {
        if (!db) return {};
        const filas = await db.ajustes.toArray();
        return filas.reduce((acumulado, fila) => {
          acumulado[fila.clave] = fila.valor;
          return acumulado;
        }, {});
      },
      [],
      {}
    ) || {};
  const productos = useLiveQuery(() => (db ? db.productos.count() : 0), [], 0) || 0;
  const ventas = useLiveQuery(() => (db ? db.ventas.count() : 0), [], 0) || 0;
  const recargas = useLiveQuery(() => (db ? db.recargas.count() : 0), [], 0) || 0;

  const ultimaCopia = ajustes[CLAVES_AJUSTES.COPIA_NUBE_ULTIMA];
  const fechaUltimaCopia = ajustes[CLAVES_AJUSTES.COPIA_NUBE_ULTIMA_FECHA];
  const ultimaSincro = ajustes[CLAVES_AJUSTES.ULTIMA_SINCRO_FECHA];
  const errorCopia = ajustes[CLAVES_AJUSTES.COPIA_NUBE_ULTIMO_ERROR];

  const respaldoSeleccionado = useMemo(
    () => respaldos.find((respaldo) => respaldo.nombre === seleccionado) || null,
    [respaldos, seleccionado]
  );

  useEffect(() => {
    if (!abierto) return;
    setError("");
    setConfirmando(false);
    setResultadoSincro(null);
  }, [abierto]);

  async function guardarCopia() {
    setError("");
    setGuardando(true);
    try {
      const resultado = await ejecutarCopiaAutomatica({ forzar: true });
      if (!resultado.ejecutada) {
        throw new Error(resultado.motivo || "No se pudo crear la copia.");
      }
      toast.success(`Copia guardada en Supabase: ${resultado.nombre}.`);
    } catch (err) {
      setError(err.message || "No se pudo guardar la copia.");
    } finally {
      setGuardando(false);
    }
  }

  async function sincronizar() {
    setError("");
    setResultadoSincro(null);
    setSincronizando(true);
    try {
      const resultado = await sincronizarConSupabase();
      if (resultado.sinDatos) {
        toast.info(resultado.mensaje);
        return;
      }
      setResultadoSincro(resultado);
      if (resultado.errorSubida) {
        toast.warning("Se fusionaron los datos locales, pero no se pudo actualizar Supabase.");
      } else {
        toast.success("Datos sincronizados correctamente.");
      }
    } catch (err) {
      setError(err.message || "No se pudo sincronizar con Supabase.");
    } finally {
      setSincronizando(false);
    }
  }

  async function cargarLista() {
    setError("");
    setCargandoLista(true);
    try {
      const lista = await listarRespaldosNube();
      setRespaldos(lista);
      setSeleccionado((actual) => {
        if (actual && lista.some((respaldo) => respaldo.nombre === actual)) {
          return actual;
        }
        return lista[0]?.nombre || "";
      });
      if (!lista.length) {
        setError("Todavía no hay copias guardadas en Supabase.");
      }
    } catch (err) {
      setError(err.message || "No se pudieron cargar las copias.");
    } finally {
      setCargandoLista(false);
    }
  }

  function alternarAvanzado() {
    const nuevoEstado = !avanzadoAbierto;
    setAvanzadoAbierto(nuevoEstado);
    setConfirmando(false);
    if (nuevoEstado && !respaldos.length) {
      cargarLista();
    }
  }

  async function confirmarRestauracion() {
    if (!respaldoSeleccionado) return;
    setError("");
    setRestaurando(true);
    try {
      const blob = await descargarRespaldoNube(respaldoSeleccionado.nombre);
      const archivo = new File([blob], respaldoSeleccionado.nombre, {
        type: "application/zip",
      });
      const resultado = await restaurarRespaldo(archivo, { reemplazar: true });
      toast.success(
        `Datos cargados: ${resultado.productos} productos y ${resultado.ventas} ventas.`
      );
      setAbierto(false);
      setTimeout(() => window.location.reload(), 900);
    } catch (err) {
      setError(err.message || "No se pudo restaurar la copia.");
    } finally {
      setRestaurando(false);
    }
  }

  const conectado = !verificando && enLinea;
  const etiquetaConexion = verificando
    ? "Verificando..."
    : conectado
      ? "En línea"
      : "Sin conexión";

  return (
    <>
      <button
        type="button"
        onClick={() => setAbierto(true)}
        className="flex items-center gap-1.5 rounded-xl border border-[var(--borde)] bg-[var(--superficie-2)] px-2 py-2 text-xs font-semibold text-[var(--texto)] transition hover:border-[var(--primario)]/40 sm:px-2.5"
        title="Estado de la base de datos local y sincronización con Supabase"
      >
        {conectado ? (
          <Wifi className="h-3.5 w-3.5 text-[var(--primario)]" />
        ) : (
          <WifiOff className="h-3.5 w-3.5 text-[var(--advertencia)]" />
        )}
        <span className="hidden items-center gap-1 sm:flex">
          <span
            className={[
              "h-1.5 w-1.5 rounded-full",
              conectado ? "bg-[var(--primario)]" : "bg-[var(--advertencia)]",
            ].join(" ")}
          />
          {etiquetaConexion}
        </span>
        <span className="hidden text-[var(--texto-tenue)] sm:inline">· Local</span>
        <Cloud className="h-3.5 w-3.5 text-[var(--texto-tenue)]" />
      </button>

      <Modal
        abierto={abierto}
        onCerrar={() => setAbierto(false)}
        titulo="Datos y conexión"
        descripcion="Tus datos se guardan en este navegador y se fusionan con Supabase sin reemplazar todo."
        ancho="lg"
        bloqueado={restaurando || guardando || sincronizando}
      >
        <div className="space-y-4">
          {error ? <Alerta tipo="error">{error}</Alerta> : null}

          <div className="grid gap-2 sm:grid-cols-3">
            <div className="rounded-xl border border-[var(--borde)] bg-[var(--superficie-2)] p-3">
              <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide text-[var(--texto-suave)]">
                <Wifi className="h-3 w-3" />
                Conexión
              </p>
              <p className="mt-1 text-sm font-bold">
                {verificando ? "Verificando..." : conectado ? "En línea" : "Sin conexión"}
              </p>
              <button
                type="button"
                onClick={verificar}
                className="mt-1 inline-flex items-center gap-1 text-[10px] font-semibold text-[var(--primario)] hover:underline"
              >
                <RefreshCw className="h-3 w-3" />
                Verificar ahora
              </button>
            </div>
            <div className="rounded-xl border border-[var(--borde)] bg-[var(--superficie-2)] p-3">
              <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide text-[var(--texto-suave)]">
                <HardDrive className="h-3 w-3" />
                Base local
              </p>
              <p className="mt-1 text-sm font-bold">Activa</p>
              <p className="text-[10px] text-[var(--texto-tenue)]">
                {formatearNumero(productos)} productos · {formatearNumero(ventas)} ventas ·{" "}
                {formatearNumero(recargas)} recargas
              </p>
            </div>
            <div className="rounded-xl border border-[var(--borde)] bg-[var(--superficie-2)] p-3">
              <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide text-[var(--texto-suave)]">
                <Cloud className="h-3 w-3" />
                Supabase
              </p>
              <p className="mt-1 text-sm font-bold">
                {ultimaCopia ? "Copia disponible" : "Sin copias"}
              </p>
              <p className="truncate text-[10px] text-[var(--texto-tenue)]">
                {ultimaSincro
                  ? `Sincronizado: ${formatearFechaHora(ultimaSincro)}`
                  : fechaUltimaCopia
                    ? `Copia: ${formatearFechaHora(fechaUltimaCopia)}`
                    : "Sincroniza para crear la primera copia"}
              </p>
            </div>
          </div>

          {errorCopia ? (
            <Alerta tipo="advertencia" titulo="Último error de copia">
              {errorCopia}
            </Alerta>
          ) : null}

          {resultadoSincro ? (
            <Alerta
              tipo={resultadoSincro.errorSubida ? "advertencia" : "info"}
              titulo={
                resultadoSincro.modo === "importacion"
                  ? "Datos importados desde Supabase"
                  : "Sincronización completada"
              }
            >
              <p>{totalesResumen(resultadoSincro)}.</p>
              <p className="mt-1">
                {resultadoSincro.cambiosRemotos} cambios traídos de la nube ·{" "}
                {resultadoSincro.cambiosLocales} cambios locales enviados ·{" "}
                {resultadoSincro.stockAjustado} productos con stock ajustado.
              </p>
              {resultadoSincro.ventasRenumeradas?.length ? (
                <p className="mt-1">
                  Se corrigieron {resultadoSincro.ventasRenumeradas.length} facturas
                  duplicadas.
                </p>
              ) : null}
              {resultadoSincro.errorSubida ? (
                <p className="mt-1">
                  La fusión local quedó guardada, pero Supabase no se actualizó:{" "}
                  {resultadoSincro.errorSubida}
                </p>
              ) : null}
            </Alerta>
          ) : null}

          <Alerta tipo="info">
            <strong>Importante:</strong> sincronizar compara fechas y conserva lo más
            reciente. Las ventas de otros equipos se agregan y el stock se reconcilia
            con los movimientos, sin restaurar una copia vieja encima de tus datos.
          </Alerta>

          <div className="rounded-xl border border-[var(--borde)] p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="flex items-center gap-1.5 text-sm font-bold">
                  <RefreshCw className="h-4 w-4 text-[var(--primario)]" />
                  Sincronizar con Supabase
                </p>
                <p className="text-[11px] text-[var(--texto-suave)]">
                  Descarga la copia más reciente, fusiona por fecha y sube los cambios
                  locales.
                </p>
              </div>
              <Boton
                onClick={sincronizar}
                cargando={sincronizando}
                disabled={!conectado || guardando || restaurando}
              >
                <RefreshCw className="h-4 w-4" />
                Sincronizar ahora
              </Boton>
            </div>
            {!conectado ? (
              <p className="mt-2 text-[10px] text-[var(--advertencia)]">
                Necesitas conexión para sincronizar. Puedes seguir trabajando en local.
              </p>
            ) : null}
          </div>

          <div className="rounded-xl border border-[var(--borde)] p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="flex items-center gap-1.5 text-sm font-bold">
                  <CloudUpload className="h-4 w-4 text-[var(--primario)]" />
                  Guardar copia en Supabase
                </p>
                <p className="text-[11px] text-[var(--texto-suave)]">
                  Sube un ZIP sin fusionar. Útil para crear un punto de respaldo manual.
                </p>
              </div>
              <Boton
                variante="secundario"
                onClick={guardarCopia}
                cargando={guardando}
                disabled={!conectado || sincronizando || restaurando}
              >
                <CloudUpload className="h-4 w-4" />
                Guardar copia
              </Boton>
            </div>
          </div>

          <div className="rounded-xl border border-[var(--borde)] p-3">
            <button
              type="button"
              onClick={alternarAvanzado}
              className="flex w-full items-center justify-between gap-2 text-left"
            >
              <span>
                <span className="flex items-center gap-1.5 text-sm font-bold">
                  <ShieldAlert className="h-4 w-4 text-[var(--advertencia)]" />
                  Restauración avanzada de copias
                </span>
                <span className="mt-0.5 block text-[11px] text-[var(--texto-suave)]">
                  Solo para recuperación. Reemplaza toda la base local y puede reintroducir
                  stock viejo.
                </span>
              </span>
              {avanzadoAbierto ? (
                <ChevronUp className="h-4 w-4 shrink-0" />
              ) : (
                <ChevronDown className="h-4 w-4 shrink-0" />
              )}
            </button>

            {avanzadoAbierto ? (
              <div className="mt-3 space-y-3 border-t border-[var(--borde)] pt-3">
                <Alerta tipo="advertencia">
                  Usa esta opción solo si necesitas volver a una copia histórica. Para el
                  uso normal, cierra esta sección y pulsa <strong>Sincronizar ahora</strong>.
                </Alerta>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[11px] text-[var(--texto-suave)]">
                    Copias disponibles en Supabase.
                  </p>
                  <Boton
                    variante="secundario"
                    tamano="sm"
                    onClick={cargarLista}
                    cargando={cargandoLista}
                    disabled={!conectado || sincronizando}
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Ver copias
                  </Boton>
                </div>

                {respaldos.length ? (
                  <div className="space-y-2">
                    <Selector
                      value={seleccionado}
                      onChange={(evento) => {
                        setSeleccionado(evento.target.value);
                        setConfirmando(false);
                      }}
                    >
                      {respaldos.map((respaldo) => (
                        <option key={respaldo.nombre} value={respaldo.nombre}>
                          {respaldo.nombre} · {formatearTamano(respaldo.tamano)}
                        </option>
                      ))}
                    </Selector>
                    {respaldoSeleccionado ? (
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[var(--superficie-2)] px-3 py-2 text-[10px] text-[var(--texto-suave)]">
                        <span className="flex items-center gap-1">
                          <Database className="h-3 w-3" />
                          {respaldoSeleccionado.nombre}
                        </span>
                        <span>{formatearTamano(respaldoSeleccionado.tamano)}</span>
                      </div>
                    ) : null}

                    {confirmando ? (
                      <div className="rounded-lg border border-[var(--peligro)]/30 bg-[var(--peligro-suave)] p-3">
                        <p className="text-[11px] font-semibold text-[var(--peligro)]">
                          Esta acción reemplaza todos los datos locales actuales y puede
                          devolver stock o ventas antiguas. ¿Continuar?
                        </p>
                        <div className="mt-2 flex flex-wrap gap-2">
                          <Boton
                            variante="peligroSuave"
                            tamano="sm"
                            onClick={confirmarRestauracion}
                            cargando={restaurando}
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Sí, restaurar copia histórica
                          </Boton>
                          <Boton
                            variante="secundario"
                            tamano="sm"
                            onClick={() => setConfirmando(false)}
                            disabled={restaurando}
                          >
                            Cancelar
                          </Boton>
                        </div>
                      </div>
                    ) : (
                      <Boton
                        variante="peligroSuave"
                        onClick={() => setConfirmando(true)}
                        disabled={restaurando || sincronizando}
                      >
                        <CloudDownload className="h-4 w-4" />
                        Restaurar copia seleccionada
                      </Boton>
                    )}
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>

          <div className="flex items-center gap-2 text-[10px] text-[var(--texto-tenue)]">
            {sinConexion ? (
              <CloudOff className="h-3.5 w-3.5" />
            ) : (
              <CheckCircle2 className="h-3.5 w-3.5 text-[var(--primario)]" />
            )}
            La app funciona sin internet; Supabase se usa para respaldar y sincronizar.
          </div>
        </div>
      </Modal>
    </>
  );
}
