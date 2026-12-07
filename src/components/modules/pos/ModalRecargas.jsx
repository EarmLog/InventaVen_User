"use client";

import { useEffect, useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import {
  Banknote,
  CircleDollarSign,
  CheckCircle2,
  CreditCard,
  FileSpreadsheet,
  FileText,
  Fingerprint,
  History,
  Smartphone,
  Wallet,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import Modal from "@/components/ui/Modal";
import Boton from "@/components/ui/Boton";
import Campo from "@/components/ui/Campo";
import Entrada from "@/components/ui/Entrada";
import Selector from "@/components/ui/Selector";
import Alerta from "@/components/ui/Alerta";
import Etiqueta from "@/components/ui/Etiqueta";
import { db } from "@/lib/db/baseDatos";
import { useSesion } from "@/context/SesionContext";
import {
  anularRecarga,
  listarOperadoresRecarga,
  registrarRecarga,
} from "@/lib/db/recargas";
import { CLAVES_AJUSTES } from "@/lib/utilidades/constantes";
import {
  calcularTotalesRecarga,
  etiquetaEstadoRecarga,
  etiquetaMetodoPagoRecarga,
  METODOS_PAGO_RECARGA,
  MONTES_ACCESO_RAPIDO_RECARGA,
  resumirRecargas,
} from "@/lib/utilidades/recargas";
import { guardarAjuste } from "@/lib/db/repositorios";
import {
  formatearFechaHora,
  formatearNumero,
  formatearUsd,
  formatearVes,
} from "@/lib/utilidades/formato";
import { exportarExcelReporte, exportarPdfReporte } from "@/lib/utilidades/exportar";

const hoy = () => new Date().toISOString().slice(0, 10);
const ICONOS_PAGO = {
  efectivo: Banknote,
  tarjeta: CreditCard,
  biopago: Fingerprint,
  pagomovil: Smartphone,
};

function inicioDeMes() {
  const fecha = new Date();
  fecha.setDate(1);
  return fecha.toISOString().slice(0, 10);
}

export default function ModalRecargas({ abierto, onCerrar, tasa = 0, perfil = null }) {
  const { sesion } = useSesion();
  const [vista, setVista] = useState("vender");
  const [operadorId, setOperadorId] = useState("");
  const [monto, setMonto] = useState("");
  const [telefono, setTelefono] = useState("");
  const [metodoPago, setMetodoPago] = useState("efectivo");
  const [referencia, setReferencia] = useState("");
  const [notas, setNotas] = useState("");
  const [error, setError] = useState("");
  const [procesando, setProcesando] = useState(false);
  const [desde, setDesde] = useState(inicioDeMes());
  const [hasta, setHasta] = useState(hoy());
  const [anulandoId, setAnulandoId] = useState("");
  const [motivoAnulacion, setMotivoAnulacion] = useState("");
  const [mostrarDetalles, setMostrarDetalles] = useState(false);
  const [configRapidaAbierta, setConfigRapidaAbierta] = useState(false);
  const [montosRapidosEdit, setMontosRapidosEdit] = useState("");

  const operadores =
    useLiveQuery(() => listarOperadoresRecarga(), [], []) || [];
  const recargas = useLiveQuery(
    () => (db ? db.recargas.orderBy("fecha").reverse().toArray() : []),
    [],
    []
  ) || [];
  const ajusteComision = useLiveQuery(
    () => (db ? db.ajustes.get(CLAVES_AJUSTES.COMISION_RECARGAS_PCT) : null),
    [],
    null
  );
  const ajusteCargoPunto = useLiveQuery(
    () => (db ? db.ajustes.get(CLAVES_AJUSTES.CARGO_PUNTO_PCT) : null),
    [],
    null
  );
  const ajusteMontosRapidos = useLiveQuery(
    () => (db ? db.ajustes.get(CLAVES_AJUSTES.MONTOS_RAPIDOS_RECARGA) : null),
    [],
    null
  );
  const montosRapidos = useMemo(() => {
    const raw = ajusteMontosRapidos?.valor;
    const lista = Array.isArray(raw) ? raw : (typeof raw === "string" ? raw.split(/[,\s]+/) : []);
    const nums = lista.map((v) => Number(v)).filter((n) => Number.isFinite(n) && n > 0);
    const unicos = [...new Set(nums)].sort((a,b)=>a-b);
    return unicos.length ? unicos : MONTES_ACCESO_RAPIDO_RECARGA;
  }, [ajusteMontosRapidos]);

  const operadoresActivos = useMemo(
    () => operadores.filter((operador) => operador.activo !== false),
    [operadores]
  );
  const comisionPct = Math.min(
    100,
    Math.max(0, Number(ajusteComision?.valor ?? 20))
  );
  const cargoPuntoPct = Math.min(
    100,
    Math.max(0, Number(ajusteCargoPunto?.valor) || 0)
  );
  const totales = useMemo(
    () =>
      calcularTotalesRecarga({
        montoBase: monto,
        comisionPct,
        cargoPuntoPct,
        metodoPago,
      }),
    [monto, comisionPct, cargoPuntoPct, metodoPago]
  );

  const recargasFiltradas = useMemo(() => {
    return recargas.filter((registro) => {
      const fecha = String(registro.fecha || "").slice(0, 10);
      if (desde && fecha < desde) return false;
      if (hasta && fecha > hasta) return false;
      return true;
    });
  }, [recargas, desde, hasta]);
  const resumen = useMemo(
    () => resumirRecargas(recargasFiltradas),
    [recargasFiltradas]
  );

  useEffect(() => {
    if (!abierto) return;
    setVista("vender");
    setError("");
    setTelefono("");
    setReferencia("");
    setNotas("");
    setMetodoPago("efectivo");
    setAnulandoId("");
    setMotivoAnulacion("");
    setMostrarDetalles(false);
  }, [abierto]);

  useEffect(() => {
    if (!abierto) return;
    if (!operadoresActivos.length) {
      setOperadorId("");
      return;
    }
    if (!operadoresActivos.some((operador) => operador.id === operadorId)) {
      setOperadorId(operadoresActivos[0].id);
    }
  }, [abierto, operadoresActivos, operadorId]);


  async function venderRecarga() {
    setError("");
    if (!operadorId) {
      setError("Selecciona un operador de recarga.");
      return;
    }
    if (!totales.montoBase) {
      setError("Selecciona un monto de recarga válido.");
      return;
    }
    setProcesando(true);
    try {
      const guardada = await registrarRecarga({
        operadorId,
        montoBase: totales.montoBase,
        telefono,
        metodoPago,
        referencia,
        notas,
        comisionPct,
        tasaUsd: tasa,
        usuarioId: sesion?.user?.id || null,
        usuarioNombre: perfil?.nombre || sesion?.user?.email || "",
      });
      toast.success(
        `Recarga ${guardada.codigo} registrada por ${formatearVes(guardada.totalCobrado)}.`
      );
      setTelefono("");
      setReferencia("");
      setNotas("");
    } catch (err) {
      setError(err.message || "No se pudo registrar la recarga.");
    } finally {
      setProcesando(false);
    }
  }

  async function confirmarAnulacion(recarga) {
    try {
      await anularRecarga(recarga.id, {
        motivo: motivoAnulacion,
        usuarioId: sesion?.user?.id || null,
        usuarioNombre: perfil?.nombre || sesion?.user?.email || "",
      });
      toast.success(`Recarga ${recarga.codigo} anulada.`);
      setAnulandoId("");
      setMotivoAnulacion("");
    } catch (err) {
      toast.error(err.message || "No se pudo anular la recarga.");
    }
  }

  const filasReporte = recargasFiltradas.map((recarga) => ({
    Código: recarga.codigo,
    Fecha: formatearFechaHora(recarga.fecha),
    Operador: recarga.operadorNombre,
    Teléfono: recarga.telefono || "",
    Monto: recarga.montoBase,
    "Comisión %": recarga.comisionPct,
    Comisión: recarga.comisionMonto,
    "Cargo punto %": recarga.cargoPuntoPct,
    "Cargo punto": recarga.cargoPuntoMonto,
    "Total cobrado": recarga.totalCobrado,
    Ganancia: recarga.ganancia,
    Pago: etiquetaMetodoPagoRecarga(recarga.metodoPago),
    Estado: etiquetaEstadoRecarga(recarga.estado),
  }));

  const resumenExportacion = [
    { Indicador: "Recargas completadas", Valor: formatearNumero(resumen.cantidad) },
    { Indicador: "Recargas anuladas", Valor: formatearNumero(resumen.anuladas) },
    { Indicador: "Monto base", Valor: formatearVes(resumen.montoBase) },
    { Indicador: "Comisiones", Valor: formatearVes(resumen.comision) },
    { Indicador: "Cargo por punto", Valor: formatearVes(resumen.cargoPunto) },
    { Indicador: "Total cobrado", Valor: formatearVes(resumen.totalCobrado) },
    { Indicador: "Ganancia neta", Valor: formatearVes(resumen.ganancia) },
    { Indicador: "Monto anulado", Valor: formatearVes(resumen.montoAnulado) },
  ];

  function exportarExcel() {
    try {
      if (!recargasFiltradas.length) {
        toast.error("No hay recargas en el período.");
        return;
      }
      exportarExcelReporte(
        filasReporte,
        "Recargas",
        `recargas-${desde}-a-${hasta}.xlsx`,
        [{ nombre: "Resumen", datos: resumenExportacion }]
      );
      toast.success("Excel generado correctamente.");
    } catch {
      toast.error("No se pudo generar el Excel.");
    }
  }

  function exportarPdf() {
    try {
      if (!recargasFiltradas.length) {
        toast.error("No hay recargas en el período.");
        return;
      }
      exportarPdfReporte({
        titulo: "Reporte de recargas",
        columnas: [
          "Código",
          "Fecha",
          "Operador",
          "Monto",
          "Comisión",
          "Cargo punto",
          "Total cobrado",
          "Ganancia",
          "Estado",
        ],
        filas: recargasFiltradas.map((recarga) => [
          recarga.codigo,
          formatearFechaHora(recarga.fecha),
          recarga.operadorNombre,
          formatearVes(recarga.montoBase),
          formatearVes(recarga.comisionMonto),
          formatearVes(recarga.cargoPuntoMonto),
          formatearVes(recarga.totalCobrado),
          formatearVes(recarga.ganancia),
          etiquetaEstadoRecarga(recarga.estado),
        ]),
        resumen: resumenExportacion.map((fila) => [fila.Indicador, fila.Valor]),
        nombreArchivo: `recargas-${desde}-a-${hasta}.pdf`,
        negocio: {
          nombre: perfil?.nombreNegocio || null,
          rif: perfil?.rif || null,
          direccion: perfil?.direccion || null,
          zonaPostal: perfil?.zonaPostal || null,
        },
        notas: [
          "Reporte interno de recargas; no incluye IVA ni factura fiscal.",
          "La comisión es ingreso del negocio y el cargo por punto es un gasto financiero.",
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
        <Boton variante="secundario" onClick={onCerrar} disabled={procesando}>
          Cerrar
        </Boton>
        <Boton
          onClick={venderRecarga}
          cargando={procesando}
          disabled={!operadoresActivos.length}
        >
          <Wallet className="h-4 w-4" />
          Registrar recarga · {formatearVes(totales.totalCobrado)}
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
      titulo="Recargas"
      descripcion="Registra recargas de operadores y consulta su reporte interno."
      ancho="xl"
      bloqueado={procesando}
      pie={pie}
    >
      <div className="space-y-4">
        {error ? <Alerta tipo="error">{error}</Alerta> : null}

        <div className="inline-flex rounded-xl border border-[var(--borde)] bg-[var(--superficie-2)] p-0.5">
          {[
            { valor: "vender", etiqueta: "Vender recarga", Icono: Smartphone },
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
            {!operadoresActivos.length ? (
              <Alerta tipo="advertencia" titulo="Sin configuración de recargas">
                Agrega operadores activos en Configuración para poder vender.
              </Alerta>
            ) : null}

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-[var(--texto-suave)]">Accesos rápidos</p>
                <button type="button" className="text-[10px] font-semibold text-[var(--primario)] hover:underline" onClick={() => { setMontosRapidosEdit(montosRapidos.join(", ")); setConfigRapidaAbierta((v) => !v); }}>
                  {configRapidaAbierta ? "Cerrar configuración rápida" : "Configuración rápida"}
                </button>
              </div>
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                {montosRapidos.map((montoRapido) => (
                  <button key={montoRapido} type="button" onClick={() => setMonto(String(montoRapido))} className="rounded-xl border border-[var(--borde)] bg-[var(--superficie-2)] px-3 py-2 text-sm font-semibold text-[var(--texto)] transition hover:brightness-95">
                    Recargar {formatearVes(montoRapido)}
                  </button>
                ))}
              </div>
              {configRapidaAbierta ? (
                <div className="rounded-xl border border-[var(--borde)] bg-[var(--superficie-2)] p-3">
                  <p className="text-[11px] font-semibold">Montos de accesos rápidos</p>
                  <p className="mt-0.5 text-[10px] text-[var(--texto-suave)]">Escribe los montos separados por coma (ej: 500, 1000, 1500, 2000). Se guardan y se aplican al instante.</p>
                  <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                    <Entrada value={montosRapidosEdit} onChange={(e) => setMontosRapidosEdit(e.target.value)} placeholder="500, 1000, 1500, 2000" />
                    <Boton variante="secundario" onClick={async () => {
                      const nums = montosRapidosEdit.split(/[ ,;\n\t]+/).map((v) => Number(v)).filter((n) => Number.isFinite(n) && n > 0);
                      const unicos = [...new Set(nums)].sort((a, b) => a - b);
                      if (!unicos.length) { toast.error("Indica al menos un monto válido."); return; }
                      await guardarAjuste(CLAVES_AJUSTES.MONTOS_RAPIDOS_RECARGA, unicos);
                      toast.success("Accesos rápidos actualizados.");
                      setConfigRapidaAbierta(false);
                    }}>Guardar</Boton>
                  </div>
                </div>
              ) : null}
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <Campo etiqueta="Operador" requerido>
                <Selector
                  value={operadorId}
                  onChange={(evento) => setOperadorId(evento.target.value)}
                >
                  {operadoresActivos.map((operador) => (
                    <option key={operador.id} value={operador.id}>
                      {operador.nombre}
                    </option>
                  ))}
                </Selector>
              </Campo>
              <Campo etiqueta="Monto de recarga" requerido>
                <Entrada
                  type="number"
                  min="0"
                  step="0.01"
                  inputMode="decimal"
                  value={monto}
                  onChange={(evento) => setMonto(evento.target.value)}
                  placeholder="0.00"
                />
              </Campo>
              <Campo etiqueta="Método de pago">
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {METODOS_PAGO_RECARGA.map((metodo) => {
                    const Icono = ICONOS_PAGO[metodo.valor] || Banknote;
                    const activo = metodoPago === metodo.valor;
                    return (
                      <button
                        key={metodo.valor}
                        type="button"
                        onClick={() => setMetodoPago(metodo.valor)}
                        className={[
                          "flex flex-col items-center gap-1.5 rounded-xl border px-2 py-3 text-xs font-semibold transition",
                          activo
                            ? "border-[var(--primario)] bg-[var(--primario-suave)] text-[var(--primario-fuerte)]"
                            : "border-[var(--borde)] bg-[var(--superficie)] text-[var(--texto-suave)] hover:bg-[var(--superficie-2)]",
                        ].join(" ")}
                      >
                        <Icono className="h-5 w-5" />
                        {metodo.etiqueta}
                      </button>
                    );
                  })}
                </div>
              </Campo>
              <div className="flex items-end">
                <p className="text-[11px] text-[var(--texto-suave)]">
                  Comisión configurada: <span className="font-semibold text-[var(--texto)]">{formatearNumero(comisionPct)}%</span> (se cambia en Configuración &gt; Recargas y cargo por punto).
                </p>
              </div>
            </div>

            <details className="rounded-xl border border-[var(--borde)] bg-[var(--superficie-2)] p-3" open={mostrarDetalles} onToggle={(e) => setMostrarDetalles(e.currentTarget.open)}>
              <summary className="cursor-pointer text-xs font-semibold text-[var(--texto-suave)]">Detalles opcionales (teléfono, referencia, notas)</summary>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <Campo etiqueta="Teléfono (opcional)">
                  <Entrada
                    value={telefono}
                    onChange={(evento) => setTelefono(evento.target.value)}
                    placeholder="0414-1234567"
                    maxLength={30}
                  />
                </Campo>
                <Campo etiqueta="Referencia (opcional)">
                  <Entrada
                    value={referencia}
                    onChange={(evento) => setReferencia(evento.target.value)}
                    placeholder="Nro. de referencia"
                    maxLength={80}
                  />
                </Campo>
                <Campo etiqueta="Notas (opcional)" className="sm:col-span-2">
                  <textarea
                    className="campo min-h-16 resize-y"
                    value={notas}
                    onChange={(evento) => setNotas(evento.target.value)}
                    maxLength={300}
                    placeholder="Observaciones de la recarga..."
                  />
                </Campo>
              </div>
            </details>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-xl border border-[var(--borde)] bg-[var(--superficie-2)] p-3">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-[var(--texto-suave)]">
                  Monto base
                </p>
                <p className="mt-1 text-lg font-bold">{formatearVes(totales.montoBase)}</p>
              </div>
              <div className="rounded-xl border border-[var(--borde)] bg-[var(--superficie-2)] p-3">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-[var(--texto-suave)]">
                  Comisión
                </p>
                <p className="mt-1 text-lg font-bold text-[var(--primario-fuerte)]">
                  {formatearVes(totales.comisionMonto)}
                </p>
              </div>
              <div className="rounded-xl border border-[var(--borde)] bg-[var(--superficie-2)] p-3">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-[var(--texto-suave)]">
                  Total a cobrar
                </p>
                <p className="mt-1 text-lg font-bold">
                  {formatearVes(totales.totalCobrado)}
                </p>
                <p className="text-[10px] text-[var(--texto-tenue)]">
                  {formatearUsd(totales.totalCobrado / (Number(tasa) || 1))}
                </p>
              </div>
            </div>

            {cargoPuntoPct > 0 ? (
              <Alerta tipo="info">
                Cargo por punto configurado: {cargoPuntoPct}%. Se aplica solo a Tarjeta /
                Punto y Biopago. En esta recarga: {formatearVes(totales.cargoPuntoMonto)}.
                Ganancia neta estimada: {formatearVes(totales.ganancia)}.
              </Alerta>
            ) : null}
          </>
        ) : (
          <>
            <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto]">
              <Campo etiqueta="Desde">
                <Entrada
                  type="date"
                  value={desde}
                  onChange={(evento) => setDesde(evento.target.value)}
                />
              </Campo>
              <Campo etiqueta="Hasta">
                <Entrada
                  type="date"
                  value={hasta}
                  onChange={(evento) => setHasta(evento.target.value)}
                />
              </Campo>
              <div className="flex items-end">
                <Etiqueta variante="info">
                  <CircleDollarSign className="h-3 w-3" />
                  {formatearNumero(resumen.cantidad)} recargas
                </Etiqueta>
              </div>
            </div>

            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
              {[
                { etiqueta: "Monto base", valor: formatearVes(resumen.montoBase) },
                { etiqueta: "Comisión", valor: formatearVes(resumen.comision) },
                { etiqueta: "Cargo por punto", valor: formatearVes(resumen.cargoPunto) },
                { etiqueta: "Ganancia neta", valor: formatearVes(resumen.ganancia) },
              ].map((fila) => (
                <div
                  key={fila.etiqueta}
                  className="rounded-xl border border-[var(--borde)] bg-[var(--superficie-2)] p-3"
                >
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-[var(--texto-suave)]">
                    {fila.etiqueta}
                  </p>
                  <p className="mt-1 text-sm font-bold">{fila.valor}</p>
                </div>
              ))}
            </div>

            <div className="overflow-hidden rounded-xl border border-[var(--borde)]">
              <div className="hidden grid-cols-[1fr_1fr_1fr_1fr_auto] gap-2 border-b border-[var(--borde)] bg-[var(--superficie-2)] px-3 py-2 text-[10px] font-semibold uppercase tracking-wide text-[var(--texto-suave)] sm:grid">
                <span>Recarga</span>
                <span>Operador / pago</span>
                <span>Montos</span>
                <span>Ganancia</span>
                <span>Acción</span>
              </div>
              <div className="divide-y divide-[var(--borde)]">
                {recargasFiltradas.length === 0 ? (
                  <p className="px-3 py-6 text-center text-xs text-[var(--texto-suave)]">
                    No hay recargas en el período seleccionado.
                  </p>
                ) : (
                  recargasFiltradas.map((recarga) => (
                    <div
                      key={recarga.id}
                      className="grid gap-2 px-3 py-3 text-[11px] sm:grid-cols-[1fr_1fr_1fr_1fr_auto] sm:items-center"
                    >
                      <div>
                        <p className="font-mono font-semibold">{recarga.codigo}</p>
                        <p className="text-[10px] text-[var(--texto-tenue)]">
                          {formatearFechaHora(recarga.fecha)}
                        </p>
                      </div>
                      <div>
                        <p className="font-semibold">{recarga.operadorNombre}</p>
                        <p className="text-[10px] text-[var(--texto-tenue)]">
                          {etiquetaMetodoPagoRecarga(recarga.metodoPago)}
                        </p>
                      </div>
                      <div>
                        <p className="font-semibold">{formatearVes(recarga.totalCobrado)}</p>
                        <p className="text-[10px] text-[var(--texto-tenue)]">
                          Base {formatearVes(recarga.montoBase)} · com.{" "}
                          {formatearVes(recarga.comisionMonto)}
                        </p>
                      </div>
                      <div>
                        <p className="font-semibold">{formatearVes(recarga.ganancia)}</p>
                        <p className="text-[10px] text-[var(--texto-tenue)]">
                          Punto {formatearVes(recarga.cargoPuntoMonto)}
                        </p>
                      </div>
                      <div className="flex flex-col items-start gap-1 sm:items-end">
                        <Etiqueta
                          variante={recarga.estado === "anulada" ? "peligro" : "exito"}
                        >
                          {recarga.estado === "anulada" ? (
                            <XCircle className="h-3 w-3" />
                          ) : (
                            <CheckCircle2 className="h-3 w-3" />
                          )}
                          {etiquetaEstadoRecarga(recarga.estado)}
                        </Etiqueta>
                        {recarga.estado !== "anulada" ? (
                          <button
                            type="button"
                            className="text-[10px] font-semibold text-[var(--peligro)] hover:underline"
                            onClick={() => {
                              setAnulandoId(recarga.id);
                              setMotivoAnulacion("");
                            }}
                          >
                            Anular
                          </button>
                        ) : null}
                      </div>

                      {anulandoId === recarga.id ? (
                        <div className="sm:col-span-5">
                          <div className="mt-2 rounded-lg border border-[var(--peligro)]/30 bg-[var(--peligro-suave)] p-2.5">
                            <p className="text-[11px] font-semibold text-[var(--peligro)]">
                              Motivo de anulación
                            </p>
                            <div className="mt-1.5 flex flex-col gap-2 sm:flex-row">
                              <Entrada
                                value={motivoAnulacion}
                                onChange={(evento) => setMotivoAnulacion(evento.target.value)}
                                placeholder="Ej: monto incorrecto"
                                className="h-9 text-xs"
                                maxLength={300}
                              />
                              <div className="flex gap-2">
                                <Boton
                                  variante="peligroSuave"
                                  tamano="sm"
                                  onClick={() => confirmarAnulacion(recarga)}
                                >
                                  Confirmar
                                </Boton>
                                <Boton
                                  variante="secundario"
                                  tamano="sm"
                                  onClick={() => setAnulandoId("")}
                                >
                                  Cancelar
                                </Boton>
                              </div>
                            </div>
                          </div>
                        </div>
                      ) : null}

                      {recarga.estado === "anulada" && recarga.motivoAnulacion ? (
                        <p className="text-[10px] text-[var(--texto-tenue)] sm:col-span-5">
                          Motivo: {recarga.motivoAnulacion}
                        </p>
                      ) : null}
                    </div>
                  ))
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}
