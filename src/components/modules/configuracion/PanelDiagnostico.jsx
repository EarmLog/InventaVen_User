"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Bug,
  Copy,
  RefreshCw,
  Send,
  Trash2,
  Wifi,
} from "lucide-react";
import { toast } from "sonner";
import Boton from "@/components/ui/Boton";
import Campo from "@/components/ui/Campo";
import Selector from "@/components/ui/Selector";
import Interruptor from "@/components/ui/Interruptor";
import Etiqueta from "@/components/ui/Etiqueta";
import Alerta from "@/components/ui/Alerta";
import Modal from "@/components/ui/Modal";
import {
  limpiarEventosDiagnostico,
  obtenerEntornoDiagnostico,
  obtenerEventosDiagnostico,
} from "@/lib/diagnostico/registro";
import {
  CATEGORIAS_DIAGNOSTICO,
} from "@/lib/diagnostico/saneamiento";
import {
  crearReporteDiagnostico,
  descartarReportesPendientes,
  eliminarReportePendiente,
  listarReportesPendientes,
  registrarYEnviarReporte,
  sincronizarReportesPendientes,
} from "@/lib/diagnostico/reportes";
import { formatearFechaHora } from "@/lib/utilidades/formato";

function etiquetaCategoria(valor) {
  return (
    CATEGORIAS_DIAGNOSTICO.find((item) => item.valor === valor)?.etiqueta ||
    "Otro problema"
  );
}

async function copiarAlPortapapeles(texto) {
  try {
    await navigator.clipboard.writeText(texto);
    return true;
  } catch {
    try {
      const area = document.createElement("textarea");
      area.value = texto;
      area.style.position = "fixed";
      area.style.opacity = "0";
      document.body.appendChild(area);
      area.select();
      const copiado = document.execCommand("copy");
      area.remove();
      return copiado;
    } catch {
      return false;
    }
  }
}

export default function PanelDiagnostico() {
  const [eventos, setEventos] = useState([]);
  const [pendientes, setPendientes] = useState([]);
  const [modalAbierto, setModalAbierto] = useState(false);
  const [categoria, setCategoria] = useState("escaner");
  const [descripcion, setDescripcion] = useState("");
  const [incluirEventos, setIncluirEventos] = useState(true);
  const [enviando, setEnviando] = useState(false);
  const [sincronizando, setSincronizando] = useState(false);
  const [error, setError] = useState("");

  const actualizar = useCallback(async () => {
    setEventos(obtenerEventosDiagnostico());
    setPendientes(await listarReportesPendientes());
  }, []);

  useEffect(() => {
    actualizar();
    const alCambiar = () => actualizar();
    window.addEventListener("inventaven-diagnostico", alCambiar);
    window.addEventListener("online", alCambiar);
    return () => {
      window.removeEventListener("inventaven-diagnostico", alCambiar);
      window.removeEventListener("online", alCambiar);
    };
  }, [actualizar]);

  const errores = eventos.filter((evento) => evento.nivel === "error").length;
  const advertencias = eventos.filter(
    (evento) => evento.nivel === "advertencia"
  ).length;
  const eventosRecientes = [...eventos].slice(-8).reverse();

  const textoLogs = useMemo(
    () =>
      JSON.stringify(
        {
          entorno: obtenerEntornoDiagnostico(),
          eventos,
        },
        null,
        2
      ),
    [eventos]
  );

  const textoReporte = useMemo(
    () =>
      JSON.stringify(
        crearReporteDiagnostico({
          categoria,
          descripcion,
          eventos: incluirEventos ? eventos : [],
          entorno: obtenerEntornoDiagnostico(),
        }),
        null,
        2
      ),
    [categoria, descripcion, eventos, incluirEventos]
  );

  function abrirModal() {
    setError("");
    setCategoria("escaner");
    setDescripcion("");
    setIncluirEventos(true);
    setModalAbierto(true);
  }

  async function copiarLogs() {
    const copiado = await copiarAlPortapapeles(textoLogs);
    if (copiado) {
      toast.success("Registro copiado al portapapeles.");
    } else {
      toast.error("No se pudo copiar el registro.");
    }
  }

  async function copiarReporte() {
    const copiado = await copiarAlPortapapeles(textoReporte);
    if (copiado) {
      toast.success("Vista previa copiada.");
    } else {
      toast.error("No se pudo copiar la vista previa.");
    }
  }

  function limpiarLogs() {
    limpiarEventosDiagnostico();
    setEventos([]);
    toast.success("Registro local de eventos limpiado.");
  }

  async function enviarReporte() {
    if (!descripcion.trim()) {
      toast.error("Describe brevemente lo que estaba intentando hacer.");
      return;
    }
    setError("");
    setEnviando(true);
    try {
      const resultado = await registrarYEnviarReporte({
        categoria,
        descripcion,
        eventos: incluirEventos ? obtenerEventosDiagnostico() : [],
        entorno: obtenerEntornoDiagnostico(),
      });
      if (resultado.estado === "enviado") {
        toast.success("Reporte enviado. Gracias por ayudar a mejorar InventaVen.");
        setModalAbierto(false);
        setDescripcion("");
      } else {
        toast.info(
          "No hay conexión. El reporte quedó guardado y se enviará automáticamente al recuperar internet."
        );
        setModalAbierto(false);
      }
      await actualizar();
    } catch (fallo) {
      setError(fallo.message);
      toast.error(fallo.message);
    } finally {
      setEnviando(false);
    }
  }

  async function reintentarPendientes() {
    setSincronizando(true);
    try {
      const resultado = await sincronizarReportesPendientes();
      if (resultado.enviados > 0) {
        toast.success(`Se enviaron ${resultado.enviados} reporte(s).`);
      } else if (resultado.pendientes > 0) {
        toast.warning("No se pudieron enviar todavía. Se reintentará más tarde.");
      } else {
        toast.info("No hay reportes pendientes.");
      }
      await actualizar();
    } catch (fallo) {
      toast.error(fallo.message || "No se pudieron enviar los reportes.");
    } finally {
      setSincronizando(false);
    }
  }

  async function borrarPendiente(id) {
    await eliminarReportePendiente(id);
    await actualizar();
    toast.success("Reporte pendiente eliminado.");
  }

  async function borrarTodosPendientes() {
    await descartarReportesPendientes();
    await actualizar();
    toast.success("Reportes pendientes eliminados.");
  }

  return (
    <div className="space-y-4">
      <Alerta tipo="info" titulo="Solo se guarda en este dispositivo">
        Los errores y advertencias recientes se conservan localmente para que puedas
        enviarlos cuando tengas un problema. No se envían automáticamente ni incluyen
        contraseñas, tokens, correos ni teléfonos.
      </Alerta>

      <div className="grid grid-cols-3 gap-2 text-center">
        <div className="rounded-xl bg-[var(--superficie-2)] p-2.5">
          <p className="text-lg font-bold">{eventos.length}</p>
          <p className="text-[10px] text-[var(--texto-tenue)]">eventos guardados</p>
        </div>
        <div className="rounded-xl bg-[var(--peligro-suave)] p-2.5 text-[var(--peligro)]">
          <p className="text-lg font-bold">{errores}</p>
          <p className="text-[10px]">errores</p>
        </div>
        <div className="rounded-xl bg-[var(--advertencia-suave)] p-2.5 text-[var(--advertencia)]">
          <p className="text-lg font-bold">{advertencias}</p>
          <p className="text-[10px]">advertencias</p>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <Boton onClick={abrirModal}>
          <Bug className="h-4 w-4" />
          Preparar reporte
        </Boton>
        <Boton variante="secundario" onClick={copiarLogs} disabled={!eventos.length}>
          <Copy className="h-4 w-4" />
          Copiar registro
        </Boton>
        <Boton variante="secundario" onClick={actualizar}>
          <RefreshCw className="h-4 w-4" />
          Actualizar
        </Boton>
        <Boton
          variante="fantasma"
          onClick={limpiarLogs}
          disabled={!eventos.length}
          className="text-[var(--peligro)]"
        >
          <Trash2 className="h-4 w-4" />
          Limpiar
        </Boton>
      </div>

      <div className="rounded-xl border border-[var(--borde)] bg-[var(--superficie-2)]">
        <div className="flex items-center justify-between gap-2 border-b border-[var(--borde)] px-3 py-2">
          <p className="text-xs font-semibold">Últimos eventos</p>
          <Etiqueta variante={errores ? "peligro" : "neutra"}>
            {errores ? `${errores} error(es)` : "Sin errores"}
          </Etiqueta>
        </div>
        {eventosRecientes.length ? (
          <div className="max-h-56 divide-y divide-[var(--borde)] overflow-y-auto">
            {eventosRecientes.map((evento) => (
              <div key={evento.id} className="px-3 py-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Etiqueta
                    variante={
                      evento.nivel === "error"
                        ? "peligro"
                        : evento.nivel === "advertencia"
                          ? "advertencia"
                          : "neutra"
                    }
                  >
                    {evento.nivel}
                  </Etiqueta>
                  <span className="text-[10px] text-[var(--texto-tenue)]">
                    {formatearFechaHora(evento.creadoEn)} · {evento.origen}
                  </span>
                </div>
                <p className="mt-1 break-words text-[11px] leading-relaxed">
                  {evento.mensaje}
                </p>
              </div>
            ))}
          </div>
        ) : (
          <p className="px-3 py-4 text-xs text-[var(--texto-suave)]">
            Todavía no hay eventos guardados. Si algo falla, aparecerá aquí.
          </p>
        )}
      </div>

      {pendientes.length ? (
        <div className="rounded-xl border border-[var(--borde)]">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--borde)] px-3 py-2">
            <div className="flex items-center gap-2">
              <Wifi className="h-4 w-4 text-[var(--advertencia)]" />
              <p className="text-xs font-semibold">
                {pendientes.length} reporte(s) pendiente(s)
              </p>
            </div>
            <div className="flex gap-1">
              <Boton
                variante="secundario"
                tamano="sm"
                onClick={reintentarPendientes}
                cargando={sincronizando}
              >
                <Send className="h-3.5 w-3.5" />
                Reintentar
              </Boton>
              <Boton
                variante="fantasma"
                tamano="sm"
                onClick={borrarTodosPendientes}
                className="text-[var(--peligro)]"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Descartar
              </Boton>
            </div>
          </div>
          <div className="divide-y divide-[var(--borde)]">
            {pendientes.map((reporte) => (
              <div
                key={reporte.id}
                className="flex items-start justify-between gap-2 px-3 py-2.5"
              >
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold">
                    {etiquetaCategoria(reporte.categoria)}
                  </p>
                  <p className="text-[10px] text-[var(--texto-tenue)]">
                    {formatearFechaHora(reporte.creadoEn)}
                    {reporte.intentos
                      ? ` · ${reporte.intentos} intento(s)`
                      : ""}
                  </p>
                  {reporte.ultimoError ? (
                    <p className="mt-0.5 break-words text-[10px] text-[var(--peligro)]">
                      {reporte.ultimoError}
                    </p>
                  ) : null}
                </div>
                <Boton
                  variante="fantasma"
                  tamano="icono"
                  title="Eliminar reporte pendiente"
                  onClick={() => borrarPendiente(reporte.id)}
                >
                  <Trash2 className="h-3.5 w-3.5 text-[var(--peligro)]" />
                </Boton>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      <Modal
        abierto={modalAbierto}
        onCerrar={() => {
          if (!enviando) setModalAbierto(false);
        }}
        titulo="Preparar reporte de diagnóstico"
        descripcion="Cuéntanos qué pasó y revisa los datos técnicos antes de enviarlos."
        ancho="lg"
        bloqueado={enviando}
        pie={
          <>
            <Boton
              variante="secundario"
              onClick={copiarReporte}
              disabled={enviando}
            >
              <Copy className="h-4 w-4" />
              Copiar vista previa
            </Boton>
            <Boton
              variante="secundario"
              onClick={() => setModalAbierto(false)}
              disabled={enviando}
            >
              Cancelar
            </Boton>
            <Boton onClick={enviarReporte} cargando={enviando}>
              <Send className="h-4 w-4" />
              Enviar reporte
            </Boton>
          </>
        }
      >
        <div className="space-y-3">
          {error ? <Alerta tipo="error">{error}</Alerta> : null}
          <div className="grid gap-3 sm:grid-cols-2">
            <Campo etiqueta="Categoría" requerido>
              <Selector
                value={categoria}
                onChange={(evento) => setCategoria(evento.target.value)}
              >
                {CATEGORIAS_DIAGNOSTICO.map((item) => (
                  <option key={item.valor} value={item.valor}>
                    {item.etiqueta}
                  </option>
                ))}
              </Selector>
            </Campo>
            <Campo
              etiqueta="Resumen automático"
              ayuda={`${errores} error(es) y ${advertencias} advertencia(s) disponibles.`}
            >
              <div className="rounded-xl border border-[var(--borde)] bg-[var(--superficie-2)] px-3 py-2.5 text-xs text-[var(--texto-suave)]">
                Se enviará la versión de la app, la ruta actual, el navegador y los
                eventos seleccionados.
              </div>
            </Campo>
          </div>

          <Campo
            etiqueta="¿Qué estabas haciendo?"
            ayuda="Máximo 1800 caracteres. No escribas contraseñas ni datos de clientes."
            requerido
          >
            <textarea
              className="campo min-h-24 resize-y"
              value={descripcion}
              onChange={(evento) => setDescripcion(evento.target.value)}
              maxLength={1800}
              placeholder="Ejemplo: intenté escanear un código con la cámara de mi laptop y apareció un error."
            />
          </Campo>

          <Interruptor
            activo={incluirEventos}
            onCambio={setIncluirEventos}
            etiqueta="Incluir últimos eventos técnicos"
            descripcion="Recomendado. Se ocultan correos, teléfonos, documentos, tokens y claves."
          />

          <div>
            <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-[var(--texto-suave)]">
              Vista previa saneada
            </p>
            <pre className="max-h-56 overflow-auto rounded-xl bg-slate-950 p-3 text-[10px] leading-relaxed text-slate-100">
              {textoReporte}
            </pre>
          </div>
        </div>
      </Modal>
    </div>
  );
}
