"use client";

import { useEffect, useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import {
  FileSpreadsheet,
  FileText,
  History,
  Printer,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import Modal from "@/components/ui/Modal";
import Boton from "@/components/ui/Boton";
import Entrada from "@/components/ui/Entrada";
import Selector from "@/components/ui/Selector";
import Alerta from "@/components/ui/Alerta";
import Etiqueta from "@/components/ui/Etiqueta";
import { useTasa } from "@/context/TasaContext";
import { useSesion } from "@/context/SesionContext";
import {
  fechaParaInput,
  formatearFechaHora,
  formatearNumero,
  formatearUsd,
  formatearVes,
} from "@/lib/utilidades/formato";
import {
  calcularImpresion,
  etiquetaEstadoImpresion,
  etiquetaModoImpresion,
  etiquetaTipoImpresion,
  resumirImpresiones,
} from "@/lib/utilidades/impresiones";
import { CLAVES_AJUSTES, PORCENTAJE_IVA } from "@/lib/utilidades/constantes";
import { db } from "@/lib/db/baseDatos";
import {
  anularImpresion,
  listarImpresiones,
  obtenerConfigImpresiones,
  registrarImpresion,
} from "@/lib/db/impresiones";
import { exportarExcelReporte, exportarPdfReporte } from "@/lib/utilidades/exportar";

const hoy = () => fechaParaInput(new Date());

function inicioDeMes() {
  const fecha = new Date();
  fecha.setDate(1);
  return fechaParaInput(fecha);
}

const MODOS = [
  { valor: "bn", etiqueta: "Blanco y negro" },
  { valor: "color", etiqueta: "Color" },
];

const SERVICIOS = [
  { valor: "impresion", etiqueta: "Impresión" },
  { valor: "copia", etiqueta: "Copia" },
];

export default function ModalImpresionesCopias({
  abierto,
  onCerrar,
  tipo = "impresion",
  onRegistrada,
}) {
  const { tasa } = useTasa();
  const { perfil, sesion } = useSesion();
  const [vista, setVista] = useState("vender");
  const [config, setConfig] = useState(null);
  const [tipoActual, setTipoActual] = useState(tipo);
  const [modo, setModo] = useState("bn");
  const [cantidad, setCantidad] = useState("1");
  const [notas, setNotas] = useState("");
  const [registrando, setRegistrando] = useState(false);
  const [desde, setDesde] = useState(inicioDeMes());
  const [hasta, setHasta] = useState(hoy());
  const [anulandoId, setAnulandoId] = useState("");
  const [motivoAnulacion, setMotivoAnulacion] = useState("");

  const impresiones =
    useLiveQuery(() => listarImpresiones(), [], []) || [];

  const ajusteIva = useLiveQuery(
    () => (db ? db.ajustes.get(CLAVES_AJUSTES.IVA_ACTIVO) : null),
    [],
    null
  );
  const ivaActivo = ajusteIva ? ajusteIva.valor === true : false;

  const esCopia = tipoActual === "copia";

  useEffect(() => {
    if (!abierto) return;
    obtenerConfigImpresiones().then(setConfig).catch(() => {});
    setVista("vender");
    setTipoActual(tipo);
    setCantidad("1");
    setNotas("");
    setAnulandoId("");
    setMotivoAnulacion("");
  }, [abierto, tipo]);

  const calculo = useMemo(
    () =>
      calcularImpresion({
        tipo: tipoActual,
        modo,
        cantidad,
        config: config || {},
        tasaUsd: Number(tasa) || 0,
        ivaActivo,
      }),
    [tipoActual, modo, cantidad, config, tasa, ivaActivo]
  );

  const impresionesFiltradas = useMemo(() => {
    return impresiones.filter((item) => {
      if (!item?.fecha) return false;
      const fechaStr = fechaParaInput(new Date(item.fecha));
      if (desde && fechaStr < desde) return false;
      if (hasta && fechaStr > hasta) return false;
      return true;
    });
  }, [impresiones, desde, hasta]);

  const resumen = useMemo(
    () => resumirImpresiones(impresionesFiltradas),
    [impresionesFiltradas]
  );

  async function registrar() {
    setRegistrando(true);
    try {
      const registro = await registrarImpresion({
        tipo: tipoActual,
        modo,
        cantidad,
        tasaUsd: Number(tasa) || 0,
        notas,
        usuarioId: perfil?.id || sesion?.user?.id || null,
        usuarioNombre: perfil?.nombre || sesion?.user?.email || "",
      });
      toast.success(`${esCopia ? "Copia" : "Impresión"} registrada (${registro.cantidad} pág).`);
      setCantidad("1");
      setNotas("");
      onRegistrada?.(registro);
      onCerrar?.();
    } catch (error) {
      toast.error(error?.message || "No se pudo registrar.");
    } finally {
      setRegistrando(false);
    }
  }

  async function confirmarAnulacion(item) {
    try {
      await anularImpresion(item.id, {
        motivo: motivoAnulacion,
        usuarioId: perfil?.id || sesion?.user?.id || null,
        usuarioNombre: perfil?.nombre || sesion?.user?.email || "",
      });
      toast.success("Impresión/copia anulada y stock de hojas devuelto.");
      setAnulandoId("");
      setMotivoAnulacion("");
    } catch (err) {
      toast.error(err.message || "No se pudo anular.");
    }
  }

  const filasReporte = impresionesFiltradas.map((item) => ({
    Fecha: formatearFechaHora(item.fecha),
    Tipo: etiquetaTipoImpresion(item.tipo),
    Modo: etiquetaModoImpresion(item.modo),
    Páginas: item.cantidad,
    "Base VES": item.baseVes,
    "IVA VES": item.ivaVes,
    "Total VES": item.totalVes,
    "Ganancia VES": item.gananciaVes,
    Estado: etiquetaEstadoImpresion(item.estado),
    Usuario: item.usuarioNombre || "",
    Nota: item.notas || "",
  }));

  const resumenExportacion = [
    { Indicador: "Operaciones completadas", Valor: formatearNumero(resumen.cantidad) },
    { Indicador: "Operaciones anuladas", Valor: formatearNumero(resumen.anuladas) },
    { Indicador: "Páginas impresas/copiadas", Valor: formatearNumero(resumen.paginas) },
    { Indicador: "Páginas B/N", Valor: formatearNumero(resumen.bnPaginas) },
    { Indicador: "Páginas Color", Valor: formatearNumero(resumen.colorPaginas) },
    { Indicador: "Total cobrado (VES)", Valor: formatearVes(resumen.totalVes) },
    { Indicador: "Total cobrado (USD)", Valor: formatearUsd(resumen.totalUsd) },
    { Indicador: "Ganancia neta (VES)", Valor: formatearVes(resumen.gananciaVes) },
  ];

  function exportarExcel() {
    try {
      if (!impresionesFiltradas.length) {
        toast.error("No hay registros en el período.");
        return;
      }
      exportarExcelReporte(
        filasReporte,
        "Impresiones y Copias",
        `impresiones-${desde}-a-${hasta}.xlsx`,
        [{ nombre: "Resumen", datos: resumenExportacion }]
      );
      toast.success("Excel generado correctamente.");
    } catch {
      toast.error("No se pudo generar el Excel.");
    }
  }

  function exportarPdf() {
    try {
      if (!impresionesFiltradas.length) {
        toast.error("No hay registros en el período.");
        return;
      }
      exportarPdfReporte({
        titulo: "Reporte de impresiones y copias",
        columnas: [
          "Fecha",
          "Tipo",
          "Modo",
          "Páginas",
          "Total VES",
          "Ganancia VES",
          "Estado",
          "Usuario",
        ],
        filas: impresionesFiltradas.map((item) => [
          formatearFechaHora(item.fecha),
          etiquetaTipoImpresion(item.tipo),
          etiquetaModoImpresion(item.modo),
          formatearNumero(item.cantidad),
          formatearVes(item.totalVes),
          formatearVes(item.gananciaVes),
          etiquetaEstadoImpresion(item.estado),
          item.usuarioNombre || "—",
        ]),
        resumen: resumenExportacion.map((fila) => [fila.Indicador, fila.Valor]),
        nombreArchivo: `impresiones-${desde}-a-${hasta}.pdf`,
        negocio: {
          nombre: perfil?.nombreNegocio || null,
          rif: perfil?.rif || null,
          direccion: perfil?.direccion || null,
        },
        notas: [
          "Reporte interno de papelería e impresiones.",
          "Las anulaciones devuelven automáticamente el stock de hojas al inventario.",
        ],
      });
      toast.success("PDF generado correctamente.");
    } catch {
      toast.error("No se pudo generar el PDF.");
    }
  }

  const pie =
    vista === "vender" ? (
      <>
        <Boton variante="secundario" onClick={onCerrar} disabled={registrando}>
          Cerrar
        </Boton>
        <Boton
          onClick={registrar}
          cargando={registrando}
          disabled={calculo.cantidad <= 0 || calculo.baseVes <= 0}
        >
          <Printer className="h-4 w-4" />
          Cobrar {formatearVes(calculo.totalVes)}
        </Boton>
      </>
    ) : (
      <>
        <Boton variante="secundario" onClick={onCerrar}>
          Cerrar
        </Boton>
        <Boton variante="secundario" onClick={exportarExcel}>
          <FileSpreadsheet className="h-4 w-4" />
          Excel
        </Boton>
        <Boton variante="secundario" onClick={exportarPdf}>
          <FileText className="h-4 w-4" />
          PDF
        </Boton>
      </>
    );

  return (
    <Modal
      abierto={abierto}
      onCerrar={onCerrar}
      titulo="Impresiones y copias"
      descripcion="Registra servicios de papelería y consulta su historial y reporte interno."
      ancho={vista === "vender" ? "md" : "xl"}
      bloqueado={registrando}
      pie={pie}
    >
      <div className="space-y-4">
        <div className="inline-flex rounded-xl border border-[var(--borde)] bg-[var(--superficie-2)] p-0.5">
          {[
            { valor: "vender", etiqueta: "Registrar servicio", Icono: Printer },
            { valor: "reporte", etiqueta: "Historial y reporte", Icono: History },
          ].map((opcion) => (
            <button
              key={opcion.valor}
              type="button"
              onClick={() => setVista(opcion.valor)}
              className={[
                "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition",
                vista === opcion.valor
                  ? "bg-[var(--superficie)] text-[var(--texto)] shadow-sm"
                  : "text-[var(--texto-suave)] hover:text-[var(--texto)]",
              ].join(" ")}
            >
              <opcion.Icono className="h-3.5 w-3.5" />
              {opcion.etiqueta}
            </button>
          ))}
        </div>

        {vista === "vender" ? (
          <>
            <div className="grid grid-cols-2 gap-2">
              {SERVICIOS.map((servicio) => {
                const activo = tipoActual === servicio.valor;
                return (
                  <button
                    key={servicio.valor}
                    type="button"
                    onClick={() => setTipoActual(servicio.valor)}
                    className={[
                      "rounded-xl border px-3 py-2.5 text-sm font-semibold transition",
                      activo
                        ? "border-[var(--primario)] bg-[var(--primario-suave)] text-[var(--primario-fuerte)]"
                        : "border-[var(--borde)] bg-[var(--superficie)] text-[var(--texto-suave)] hover:bg-[var(--superficie-2)]",
                    ].join(" ")}
                  >
                    {servicio.etiqueta}
                  </button>
                );
              })}
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--texto-suave)]">Color</label>
                <Selector value={modo} onChange={(e) => setModo(e.target.value)}>
                  {MODOS.map((opcion) => (
                    <option key={opcion.valor} value={opcion.valor}>{opcion.etiqueta}</option>
                  ))}
                </Selector>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--texto-suave)]">Cantidad de páginas</label>
                <Entrada type="number" min="1" step="1" value={cantidad} onChange={(e) => setCantidad(e.target.value)} placeholder="Ej: 1" />
              </div>
            </div>

            <div className="rounded-2xl border border-[var(--borde)] bg-[var(--superficie-2)] p-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-[var(--texto-suave)]">Total a cobrar</p>
                  <p className="mt-1 text-2xl font-bold text-[var(--texto)]">{formatearVes(calculo.totalVes)}</p>
                  <p className="text-xs text-[var(--texto-suave)]">{formatearUsd(calculo.totalUsd)}</p>
                </div>
                <div className="text-right text-xs text-[var(--texto-suave)]">
                  <p>Precio unit. base: {formatearVes(calculo.precioUnitarioVes)}</p>
                  {calculo.ivaVes > 0 ? (
                    <p>
                      Base {formatearVes(calculo.baseVes)} + IVA {PORCENTAJE_IVA}%{" "}
                      {formatearVes(calculo.ivaVes)}
                    </p>
                  ) : null}
                  <p>Hojas disponibles: {Math.max(0, Number(config?.stockHojas || 0))}</p>
                </div>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--texto-suave)]">Nota (opcional)</label>
              <Entrada value={notas} onChange={(e) => setNotas(e.target.value)} placeholder="Ej: copia de cédula" />
            </div>
          </>
        ) : (
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl border border-[var(--borde)] bg-[var(--superficie-2)] p-3">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-[var(--texto-suave)]">Servicios completados</p>
                <p className="mt-1 text-lg font-bold">{formatearNumero(resumen.cantidad)}</p>
                <p className="text-[10px] text-[var(--texto-tenue)]">Páginas: {formatearNumero(resumen.paginas)}</p>
              </div>
              <div className="rounded-xl border border-[var(--borde)] bg-[var(--superficie-2)] p-3">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-[var(--texto-suave)]">Total cobrado</p>
                <p className="mt-1 text-lg font-bold">{formatearVes(resumen.totalVes)}</p>
                <p className="text-[10px] text-[var(--texto-tenue)]">{formatearUsd(resumen.totalUsd)}</p>
              </div>
              <div className="rounded-xl border border-[var(--borde)] bg-[var(--superficie-2)] p-3">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-[var(--texto-suave)]">Ganancia neta</p>
                <p className="mt-1 text-lg font-bold text-[var(--primario-fuerte)]">{formatearVes(resumen.gananciaVes)}</p>
                <p className="text-[10px] text-[var(--texto-tenue)]">B/N: {resumen.bnPaginas} | Color: {resumen.colorPaginas}</p>
              </div>
              <div className="rounded-xl border border-[var(--borde)] bg-[var(--superficie-2)] p-3">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-[var(--texto-suave)]">Anuladas</p>
                <p className="mt-1 text-lg font-bold text-[var(--peligro)]">{formatearNumero(resumen.anuladas)}</p>
                <p className="text-[10px] text-[var(--texto-tenue)]">{formatearVes(resumen.montoAnulado)}</p>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--texto-suave)]">Desde</label>
                <Entrada type="date" value={desde} onChange={(e) => setDesde(e.target.value)} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--texto-suave)]">Hasta</label>
                <Entrada type="date" value={hasta} onChange={(e) => setHasta(e.target.value)} />
              </div>
            </div>

            <div className="max-h-[380px] overflow-y-auto rounded-xl border border-[var(--borde)]">
              {impresionesFiltradas.length === 0 ? (
                <div className="p-8 text-center text-xs text-[var(--texto-suave)]">
                  No hay registros de impresiones o copias en el período seleccionado.
                </div>
              ) : (
                <div className="divide-y divide-[var(--borde)]">
                  {impresionesFiltradas.map((item) => {
                    const anulada = item.estado === "anulada";
                    const enProcesoAnulacion = anulandoId === item.id;
                    return (
                      <div key={item.id} className={["p-3 transition hover:bg-[var(--superficie-2)]", anulada ? "bg-[var(--peligro-suave)]/30 opacity-75" : ""].join(" ")}>
                        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-bold">{etiquetaTipoImpresion(item.tipo)}</span>
                              <Etiqueta variante={anulada ? "peligro" : "info"}>
                                {etiquetaModoImpresion(item.modo)} · {item.cantidad} pág.
                              </Etiqueta>
                              <Etiqueta variante={anulada ? "peligro" : "exito"}>
                                {etiquetaEstadoImpresion(item.estado)}
                              </Etiqueta>
                            </div>
                            <p className="mt-1 text-[11px] text-[var(--texto-suave)]">
                              {formatearFechaHora(item.fecha)} {item.usuarioNombre ? `· ${item.usuarioNombre}` : ""}
                            </p>
                            {item.notas ? <p className="text-[11px] text-[var(--texto-tenue)]">Nota: {item.notas}</p> : null}
                            {anulada && item.motivoAnulacion ? (
                              <p className="text-[11px] text-[var(--peligro)]">Motivo anulación: {item.motivoAnulacion}</p>
                            ) : null}
                          </div>
                          <div className="flex items-center justify-between gap-3 sm:justify-end">
                            <div className="text-right">
                              <p className="text-xs font-bold">{formatearVes(item.totalVes)}</p>
                              <p className="text-[10px] text-[var(--texto-suave)]">{formatearUsd(item.totalUsd)}</p>
                            </div>
                            {!anulada ? (
                              <Boton
                                variante="peligroSuave"
                                tamano="sm"
                                onClick={() => {
                                  setAnulandoId(item.id);
                                  setMotivoAnulacion("");
                                }}
                              >
                                Anular
                              </Boton>
                            ) : null}
                          </div>
                        </div>

                        {enProcesoAnulacion ? (
                          <div className="mt-3 rounded-lg border border-[var(--peligro)]/30 bg-[var(--peligro-suave)] p-3 space-y-2">
                            <p className="text-xs font-semibold text-[var(--peligro)]">Indica el motivo de la anulación (se repondrán {item.cantidad} hojas al stock):</p>
                            <Entrada
                              value={motivoAnulacion}
                              onChange={(e) => setMotivoAnulacion(e.target.value)}
                              placeholder="Ej: impresión equivocada / error de cliente..."
                            />
                            <div className="flex justify-end gap-2">
                              <Boton variante="secundario" tamano="sm" onClick={() => setAnulandoId("")}>
                                Cancelar
                              </Boton>
                              <Boton variante="peligro" tamano="sm" onClick={() => confirmarAnulacion(item)} disabled={!motivoAnulacion.trim()}>
                                Confirmar anulación
                              </Boton>
                            </div>
                          </div>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
