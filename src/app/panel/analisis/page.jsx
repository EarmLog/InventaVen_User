"use client";

import { useMemo, useState, useEffect, useRef } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import {
  ArrowDownRight,
  ArrowUpRight,
  BarChart3,
  CheckCircle2,
  CircleDollarSign,
  Eye,
  HandCoins,
  FileSpreadsheet,
  FileText,
  Minus,
  Printer,
  ReceiptText,
  ShoppingBag,
  Smartphone,
  TrendingUp,
  TriangleAlert,
  Trash2,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { db } from "@/lib/db/baseDatos";
import { useSesion } from "@/context/SesionContext";
import Tarjeta from "@/components/ui/Tarjeta";
import Boton from "@/components/ui/Boton";
import Etiqueta from "@/components/ui/Etiqueta";
import EstadoVacio from "@/components/ui/EstadoVacio";
import FiltroFechas from "@/components/ui/FiltroFechas";
import Selector from "@/components/ui/Selector";
import ModalDetalleMetrica from "@/components/ui/ModalDetalleMetrica";
import ModalFactura from "@/components/modules/pos/ModalFactura";
import ModalReportarError from "@/components/modules/analisis/ModalReportarError";
import ActualizacionPrecios from "@/components/modules/analisis/ActualizacionPrecios";
import {
  GraficoCategorias,
  GraficoComparacion,
  GraficoDeudores,
  GraficoGananciaMargen,
  GraficoPagos,
  GraficoProductos,
  MapaCalorHorarios,
} from "@/components/modules/analisis/Graficos";
import { CLAVES_AJUSTES, TIPOS_PAGO } from "@/lib/utilidades/constantes";
import {
  agruparPorCategoria,
  agruparPorHoraDia,
  agruparVentas,
  calcularTotales,
  calcularVariacion,
  construirComparacion,
  granularidadAutomatica,
  obtenerPeriodoAnterior,
  rankingProductos,
  rankingProductosMenosVendidos,
} from "@/lib/utilidades/analisis";
import { calcularTotalesRecargas } from "@/lib/utilidades/analisisRecargas";
import { resumirFacturacion, resumirCompras } from "@/lib/utilidades/fiscalidad";
import {
  eliminarCompra,
  listarAbonos,
  listarDeudas,
} from "@/lib/db/repositorios";
import { listarRecargas } from "@/lib/db/recargas";
import { listarImpresiones } from "@/lib/db/impresiones";
import { imprimirComprobanteCompra } from "@/lib/utilidades/impresora";
import {
  fechaParaInput,
  finDeMes,
  formatearFecha,
  formatearFechaHora,
  formatearNumero,
  formatearPorcentaje,
  formatearUsd,
  formatearVes,
  inicioDeMes,
  redondear,
  sumarDias,
  ventasEnRango,
} from "@/lib/utilidades/formato";
import {
  exportarAnalisisExcel,
  exportarAnalisisPdf,
} from "@/lib/utilidades/exportar";
import {
  desglosePagosTexto,
  esVentaEnAnalisis,
  etiquetaEstadoVenta,
  etiquetaMetodoPago,
  pagosDeVenta,
} from "@/lib/utilidades/ventas";

const MONEDAS_UI = [
  { valor: "VES", etiqueta: "Bs." },
  { valor: "USD", etiqueta: "USD" },
];

const CRITERIOS_PRODUCTOS = [
  { valor: "unidades", etiqueta: "Unidades" },
  { valor: "ingresos", etiqueta: "Ingresos" },
  { valor: "ganancia", etiqueta: "Ganancia" },
];

function formatearMonto(usd, ves, moneda) {
  return moneda === "USD" ? formatearUsd(usd) : formatearVes(ves);
}

function valorMoneda(registro, campo, moneda) {
  return moneda === "USD" ? registro?.[`${campo}Usd`] : registro?.[`${campo}Ves`];
}

function registroEnRango(registro, desde, hasta) {
  if (!registro?.fecha) return true;
  const fecha = new Date(registro.fecha);
  if (Number.isNaN(fecha.getTime())) return false;
  if (desde && fecha < new Date(`${desde}T00:00:00`)) return false;
  if (hasta && fecha > new Date(`${hasta}T23:59:59`)) return false;
  return true;
}

function variacionVisual(variacion) {
  if (!variacion) return null;
  if (variacion.tipo === "sin-base") {
    return {
      texto: "Sin base anterior",
      clase: "text-[var(--texto-tenue)]",
      Icono: Minus,
    };
  }
  if (variacion.tipo === "igual") {
    return {
      texto: "Igual que el anterior",
      clase: "text-[var(--texto-tenue)]",
      Icono: Minus,
    };
  }
  const sube = variacion.porcentaje > 0;
  return {
    texto: `${sube ? "+" : ""}${formatearPorcentaje(variacion.porcentaje)} vs anterior`,
    clase: sube ? "text-[var(--primario)]" : "text-[var(--peligro)]",
    Icono: sube ? ArrowUpRight : ArrowDownRight,
  };
}

function Indicador({
  Icono,
  etiqueta,
  valor,
  detalle,
  tono = "verde",
  variacion = null,
  onClick,
}) {
  const tonos = {
    verde: "bg-[var(--primario-suave)] text-[var(--primario-fuerte)]",
    azul: "bg-[var(--info-suave)] text-[var(--info)]",
    ambar: "bg-[var(--advertencia-suave)] text-[var(--advertencia)]",
    violeta: "bg-violet-50 text-violet-600 dark:bg-violet-950/40 dark:text-violet-300",
  };
  const visual = variacionVisual(variacion);
  const IconoVariacion = visual?.Icono;
  return (
    <Tarjeta
      as={onClick ? "button" : "section"}
      type={onClick ? "button" : undefined}
      onClick={onClick}
      title={onClick ? `Ver detalle de ${etiqueta}` : undefined}
      className={[
        "flex items-center gap-3 p-4 text-left",
        onClick
          ? "cursor-pointer transition hover:-translate-y-0.5 hover:border-[var(--primario)]/40 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primario)]/40"
          : "",
      ].join(" ")}
    >
      <span
        className={[
          "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl",
          tonos[tono],
        ].join(" ")}
      >
        <Icono className="h-5 w-5" />
      </span>
      <div className="min-w-0">
        <p className="text-[10px] font-semibold uppercase tracking-wide text-[var(--texto-suave)]">
          {etiqueta}
        </p>
        <p className="truncate text-lg font-bold tracking-tight">{valor}</p>
        <p className="truncate text-[10px] text-[var(--texto-tenue)]">{detalle}</p>
        {visual ? (
          <p
            className={[
              "mt-1 flex items-center gap-0.5 text-[10px] font-semibold",
              visual.clase,
            ].join(" ")}
          >
            <IconoVariacion className="h-3 w-3" />
            {visual.texto}
          </p>
        ) : null}
        {onClick ? (
          <p className="mt-1 text-[10px] font-semibold text-[var(--primario)]">
            Ver detalle
          </p>
        ) : null}
      </div>
    </Tarjeta>
  );
}

function varianteEstado(estado) {
  if (estado === "reportada") return "peligro";
  if (estado === "cancelada") return "neutra";
  return "exito";
}

export default function PaginaAnalisis() {
  const { perfil } = useSesion();
  const ventas =
    useLiveQuery(
      () => (db ? db.ventas.orderBy("fecha").reverse().toArray() : []),
      [],
      []
    ) || [];
  const productos =
    useLiveQuery(() => (db ? db.productos.toArray() : []), [], []) || [];
  const compras =
    useLiveQuery(
      () => (db ? db.compras.orderBy("fecha").reverse().toArray() : []),
      [],
      []
    ) || [];
  const deudas = useLiveQuery(() => listarDeudas(), [], []) || [];
  const abonos = useLiveQuery(() => listarAbonos(), [], []) || [];
  const recargas =
    useLiveQuery(() => (db ? db.recargas.toArray() : []), [], []) || [];
  const impresiones =
    useLiveQuery(() => (db ? db.impresiones.toArray() : []), [], []) || [];
  const ajusteIvaGlobal = useLiveQuery(
    () => (db ? db.ajustes.get(CLAVES_AJUSTES.IVA_ACTIVO) : null),
    [],
    null
  );
  const [desde, setDesde] = useState(() =>
    fechaParaInput(inicioDeMes(new Date()))
  );
  const [hasta, setHasta] = useState(() =>
    fechaParaInput(finDeMes(new Date()))
  );
  const [factura, setFactura] = useState(null);
  const [ventaReportar, setVentaReportar] = useState(null);
  const [moneda, setMoneda] = useState("VES");
  const [granularidad, setGranularidad] = useState("auto");
  const [criterioProductos, setCriterioProductos] = useState("unidades");
  const [detalleMetrica, setDetalleMetrica] = useState(null);
  const [incluirIvaExportManual, setIncluirIvaExportManual] = useState(null);
  const incluirIvaExport =
    incluirIvaExportManual ??
    (ajusteIvaGlobal ? ajusteIvaGlobal.valor === true : false);
  const sincronizoIvaDesdeConfig = useRef(false);
  const ajusteIvaCargado = ajusteIvaGlobal !== null;
  useEffect(() => {
    if (ajusteIvaCargado && !sincronizoIvaDesdeConfig.current) {
      sincronizoIvaDesdeConfig.current = true;
      setIncluirIvaExportManual(ajusteIvaGlobal.valor === true);
    }
  }, [ajusteIvaCargado, ajusteIvaGlobal]);

  const esUsd = moneda === "USD";

  const ventasValidas = useMemo(
    () => ventas.filter((venta) => esVentaEnAnalisis(venta)),
    [ventas]
  );

  const enRango = useMemo(
    () => ventasEnRango(ventasValidas, desde, hasta),
    [ventasValidas, desde, hasta]
  );

  const periodoAnterior = useMemo(
    () => obtenerPeriodoAnterior(desde, hasta),
    [desde, hasta]
  );

  const ventasAnteriores = useMemo(
    () =>
      periodoAnterior
        ? ventasEnRango(ventasValidas, periodoAnterior.desde, periodoAnterior.hasta)
        : [],
    [ventasValidas, periodoAnterior]
  );

  const totales = useMemo(() => calcularTotales(enRango), [enRango]);
  const totalesAnteriores = useMemo(
    () => calcularTotales(ventasAnteriores),
    [ventasAnteriores]
  );
  const totalesRecargas = useMemo(
    () => calcularTotalesRecargas(recargas, desde, hasta),
    [recargas, desde, hasta]
  );
  const totalesImpresiones = useMemo(() => {
    const filtradas = (impresiones || []).filter((item) => {
      if (!item?.fecha) return false;
      const fecha = fechaParaInput(new Date(item.fecha));
      if (desde && fecha < desde) return false;
      if (hasta && fecha > hasta) return false;
      return true;
    });
    const base = {
      cantidad: 0,
      totalUsd: 0,
      totalVes: 0,
      costoUsd: 0,
      costoVes: 0,
      gananciaUsd: 0,
      gananciaVes: 0,
      bn: { cantidad: 0, totalVes: 0, totalUsd: 0, gananciaVes: 0, gananciaUsd: 0 },
      color: { cantidad: 0, totalVes: 0, totalUsd: 0, gananciaVes: 0, gananciaUsd: 0 },
      copias: 0,
      impresiones: 0,
    };
    filtradas.forEach((item) => {
      const cantidad = Number(item.cantidad) || 0;
      const totalUsd = Number(item.totalUsd) || 0;
      const totalVes = Number(item.totalVes) || 0;
      const costoUsd = Number(item.costoTotalUsd) || 0;
      const costoVes = Number(item.costoTotalVes) || 0;
      const gananciaUsd = Number(item.gananciaUsd) || 0;
      const gananciaVes = Number(item.gananciaVes) || 0;
      base.cantidad += cantidad;
      base.totalUsd += totalUsd;
      base.totalVes += totalVes;
      base.costoUsd += costoUsd;
      base.costoVes += costoVes;
      base.gananciaUsd += gananciaUsd;
      base.gananciaVes += gananciaVes;
      const modo = item.modo === "color" ? "color" : "bn";
      base[modo].cantidad += cantidad;
      base[modo].totalVes += totalVes;
      base[modo].totalUsd += totalUsd;
      base[modo].gananciaVes += gananciaVes;
      base[modo].gananciaUsd += gananciaUsd;
      if (item.tipo === "copia") base.copias += cantidad;
      else base.impresiones += cantidad;
    });
    const red = (n) => redondear(n);
    return {
      ...base,
      totalUsd: red(base.totalUsd),
      totalVes: red(base.totalVes),
      costoUsd: red(base.costoUsd),
      costoVes: red(base.costoVes),
      gananciaUsd: red(base.gananciaUsd),
      gananciaVes: red(base.gananciaVes),
      bn: { ...base.bn, totalVes: red(base.bn.totalVes), totalUsd: red(base.bn.totalUsd), gananciaVes: red(base.bn.gananciaVes), gananciaUsd: red(base.bn.gananciaUsd) },
      color: { ...base.color, totalVes: red(base.color.totalVes), totalUsd: red(base.color.totalUsd), gananciaVes: red(base.color.gananciaVes), gananciaUsd: red(base.color.gananciaUsd) },
      margen: base.totalVes > 0 ? redondear((base.gananciaVes / base.totalVes) * 100, 1) : 0,
    };
  }, [impresiones, desde, hasta]);

  const variacionVentas = useMemo(
    () =>
      calcularVariacion(
        valorMoneda(totales, "total", moneda),
        valorMoneda(totalesAnteriores, "total", moneda)
      ),
    [totales, totalesAnteriores, moneda]
  );

  const variacionGanancia = useMemo(
    () =>
      calcularVariacion(
        valorMoneda(totales, "ganancia", moneda),
        valorMoneda(totalesAnteriores, "ganancia", moneda)
      ),
    [totales, totalesAnteriores, moneda]
  );

  const variacionTicket = useMemo(
    () =>
      calcularVariacion(
        valorMoneda(totales, "ticket", moneda),
        valorMoneda(totalesAnteriores, "ticket", moneda)
      ),
    [totales, totalesAnteriores, moneda]
  );

  const variacionUnidades = useMemo(
    () => calcularVariacion(totales.unidades, totalesAnteriores.unidades),
    [totales.unidades, totalesAnteriores.unidades]
  );

  const granularidadEfectiva = useMemo(
    () =>
      granularidad === "auto"
        ? granularidadAutomatica(desde, hasta)
        : granularidad,
    [granularidad, desde, hasta]
  );

  const datosPeriodo = useMemo(
    () => agruparVentas(enRango, desde, hasta, granularidadEfectiva),
    [enRango, desde, hasta, granularidadEfectiva]
  );

  const datosAnteriores = useMemo(
    () =>
      periodoAnterior
        ? agruparVentas(
            ventasAnteriores,
            periodoAnterior.desde,
            periodoAnterior.hasta,
            granularidadEfectiva
          )
        : [],
    [ventasAnteriores, periodoAnterior, granularidadEfectiva]
  );

  const datosComparacion = useMemo(
    () => construirComparacion(datosPeriodo, datosAnteriores),
    [datosPeriodo, datosAnteriores]
  );

  const facturacionFiscal = useMemo(() => resumirFacturacion(enRango), [enRango]);

  const comprasEnRango = useMemo(() => {
    const desdeLimite = desde ? new Date(`${desde}T00:00:00`) : null;
    const hastaLimite = hasta ? new Date(`${hasta}T23:59:59`) : null;
    return compras.filter((compra) => {
      if (compra.estado === "cancelada") return false;
      if (!compra.fecha) return true;
      const fechaCompra = new Date(compra.fecha);
      if (desdeLimite && fechaCompra < desdeLimite) return false;
      if (hastaLimite && fechaCompra > hastaLimite) return false;
      return true;
    });
  }, [compras, desde, hasta]);

  const resumenCompras = useMemo(() => resumirCompras(comprasEnRango), [comprasEnRango]);

  const deudasEnRango = useMemo(
    () => deudas.filter((deuda) => registroEnRango(deuda, desde, hasta)),
    [deudas, desde, hasta]
  );

  const abonosEnRango = useMemo(
    () => abonos.filter((abono) => registroEnRango(abono, desde, hasta)),
    [abonos, desde, hasta]
  );

  const resumenDeudas = useMemo(() => {
    const activas = deudas.filter((deuda) => deuda.estado !== "pagada");
    const deudasSaldadasPeriodo = deudas.filter((deuda) => {
      if (deuda.estado !== "pagada") return false;
      const ref = deuda.fechaUltimoAbono || deuda.actualizadoEn || deuda.fecha;
      return registroEnRango({ fecha: ref }, desde, hasta);
    });
    const clientesActivos = new Set(
      activas.map((deuda) => deuda.clienteId || deuda.id).filter(Boolean)
    );
    return {
      porCobrarUsd: redondear(
        activas.reduce((total, deuda) => total + Number(deuda.saldoUsd || 0), 0)
      ),
      porCobrarVes: redondear(
        activas.reduce((total, deuda) => total + Number(deuda.saldoVes || 0), 0)
      ),
      abonadoUsd: redondear(
        abonosEnRango.reduce((total, abono) => total + Number(abono.montoUsd || 0), 0)
      ),
      abonadoVes: redondear(
        abonosEnRango.reduce((total, abono) => total + Number(abono.montoVes || 0), 0)
      ),
      deudoresActivos: clientesActivos.size,
      pagadas: deudasSaldadasPeriodo.length,
      saldadasMontoUsd: redondear(deudasSaldadasPeriodo.reduce((t, d) => t + Number(d.capitalUsd || 0), 0)),
      saldadasMontoVes: redondear(deudasSaldadasPeriodo.reduce((t, d) => t + Number(d.capitalVes || 0), 0)),
    };
  }, [deudas, abonosEnRango, desde, hasta]);

  const datosDeudores = useMemo(() => {
    if (!desde || !hasta) return [];
    const dias = [];
    let actual = new Date(`${desde}T00:00:00`);
    const limite = new Date(`${hasta}T00:00:00`);
    while (actual <= limite) {
      dias.push({
        clave: fechaParaInput(actual),
        etiqueta: formatearFecha(actual),
        saldoUsd: 0,
        saldoVes: 0,
        abonadoUsd: 0,
        abonadoVes: 0,
      });
      actual = sumarDias(actual, 1);
    }
    const porDia = new Map(dias.map((dia) => [dia.clave, dia]));
    deudasEnRango.forEach((deuda) => {
      if (deuda.estado === "pagada" || !deuda.fecha) return;
      const dia = porDia.get(fechaParaInput(deuda.fecha));
      if (!dia) return;
      dia.saldoUsd += Number(deuda.saldoUsd) || 0;
      dia.saldoVes += Number(deuda.saldoVes) || 0;
    });
    abonosEnRango.forEach((abono) => {
      const dia = porDia.get(fechaParaInput(abono.fecha));
      if (!dia) return;
      dia.abonadoUsd += Number(abono.montoUsd) || 0;
      dia.abonadoVes += Number(abono.montoVes) || 0;
    });
    return dias
      .map((dia) => ({
        etiqueta: dia.etiqueta,
        saldoUsd: redondear(dia.saldoUsd),
        saldoVes: redondear(dia.saldoVes),
        abonadoUsd: redondear(dia.abonadoUsd),
        abonadoVes: redondear(dia.abonadoVes),
      }))
      .filter(
        (dia) =>
          dia.saldoUsd > 0 ||
          dia.saldoVes > 0 ||
          dia.abonadoUsd > 0 ||
          dia.abonadoVes > 0
      );
  }, [deudasEnRango, abonosEnRango, desde, hasta]);

  const datosPagos = useMemo(() => {
    const mapa = new Map();
    const acumular = (metodo, montoVes, montoUsd) => {
      const clave = metodo || "efectivo";
      const actual = mapa.get(clave) || {
        metodo: clave,
        nombre: etiquetaMetodoPago(clave),
        totalUsd: 0,
        totalVes: 0,
        cantidad: 0,
      };
      actual.totalVes += Number(montoVes) || 0;
      actual.totalUsd += Number(montoUsd) || 0;
      actual.cantidad += 1;
      mapa.set(clave, actual);
    };

    enRango.forEach((venta) => {
      if (venta.esCredito || venta.deudaId) return;
      for (const pago of pagosDeVenta(venta)) {
        acumular(pago.metodo, pago.totalCobradoVes, pago.totalCobradoUsd);
      }
    });
    abonosEnRango.forEach((abono) => {
      acumular(abono.metodoPago, abono.montoVes, abono.montoUsd);
    });

    return [...mapa.values()]
      .map((registro) => ({
        ...registro,
        totalUsd: redondear(registro.totalUsd),
        totalVes: redondear(registro.totalVes),
      }))
      .filter((registro) => registro.totalUsd > 0 || registro.totalVes > 0);
  }, [enRango, abonosEnRango]);

  const categorias = useMemo(
    () => agruparPorCategoria(enRango, productos),
    [enRango, productos]
  );

  const categoriasGrafico = useMemo(
    () =>
      categorias.slice(0, 8).map((categoria) => ({
        ...categoria,
        nombreCorto:
          categoria.nombre.length > 18
            ? `${categoria.nombre.slice(0, 17)}…`
            : categoria.nombre,
        valor: esUsd ? categoria.totalUsd : categoria.totalVes,
      })),
    [categorias, esUsd]
  );

  const ranking = useMemo(
    () => rankingProductos(enRango, criterioProductos, moneda),
    [enRango, criterioProductos, moneda]
  );

  const topProductos = useMemo(
    () =>
      ranking.slice(0, 8).map((producto) => ({
        ...producto,
        nombreCorto:
          producto.nombre.length > 22
            ? `${producto.nombre.slice(0, 21)}…`
            : producto.nombre,
      })),
    [ranking]
  );

  const menosVendidos = useMemo(
    () =>
      rankingProductosMenosVendidos(enRango, criterioProductos, moneda, 8).map(
        (producto) => ({
          ...producto,
          nombreCorto:
            producto.nombre.length > 22
              ? `${producto.nombre.slice(0, 21)}…`
              : producto.nombre,
        })
      ),
    [enRango, criterioProductos, moneda]
  );

  const resumenHorario = useMemo(() => agruparPorHoraDia(enRango), [enRango]);

  const recientes = ventas.slice(0, 12);
  const desdeVisible = formatearFecha(new Date(`${desde}T12:00:00`));
  const hastaVisible = formatearFecha(new Date(`${hasta}T12:00:00`));
  const periodoAnteriorVisible = periodoAnterior
    ? `${formatearFecha(new Date(`${periodoAnterior.desde}T12:00:00`))} al ${formatearFecha(
        new Date(`${periodoAnterior.hasta}T12:00:00`)
      )}`
    : "Sin período anterior";

  const margen = esUsd ? totales.margenUsd : totales.margenVes;
  const otraMoneda = esUsd ? "VES" : "USD";

  const resumenExportacion = [
    { Indicador: "Período", Valor: `${desdeVisible} al ${hastaVisible}` },
    { Indicador: "Facturas", Valor: enRango.length },
    { Indicador: "Ventas USD", Valor: formatearUsd(totales.totalUsd) },
    { Indicador: "Ventas VES", Valor: formatearVes(totales.totalVes) },
    { Indicador: "Ganancia bruta USD", Valor: formatearUsd(totales.gananciaUsd) },
    { Indicador: "Ganancia bruta VES", Valor: formatearVes(totales.gananciaVes) },
    { Indicador: "Margen USD", Valor: formatearPorcentaje(totales.margenUsd) },
    { Indicador: "Margen VES", Valor: formatearPorcentaje(totales.margenVes) },
    { Indicador: "Ticket promedio USD", Valor: formatearUsd(totales.ticketUsd) },
    { Indicador: "Ticket promedio VES", Valor: formatearVes(totales.ticketVes) },
    { Indicador: "Unidades vendidas", Valor: formatearNumero(totales.unidades) },
    { Indicador: "Descuentos USD", Valor: formatearUsd(totales.descuentoUsd) },
    { Indicador: "Descuentos VES", Valor: formatearVes(totales.descuentoVes) },
    { Indicador: "IVA USD", Valor: formatearUsd(totales.ivaUsd) },
    { Indicador: "IVA VES", Valor: formatearVes(totales.ivaVes) },
    { Indicador: "Cargo por punto USD", Valor: formatearUsd(totales.cargoPuntoUsd) },
    { Indicador: "Cargo por punto VES", Valor: formatearVes(totales.cargoPuntoVes) },
    { Indicador: "Ganancia neta USD", Valor: formatearUsd(totales.gananciaNetaUsd) },
    { Indicador: "Ganancia neta VES", Valor: formatearVes(totales.gananciaNetaVes) },
    { Indicador: "Abonos cobrados USD", Valor: formatearUsd(resumenDeudas.abonadoUsd) },
    { Indicador: "Abonos cobrados VES", Valor: formatearVes(resumenDeudas.abonadoVes) },
  ];

  const facturasExportacion = enRango.map((venta) => {
    const tasa = Number(venta.tasaUsd) || 0;
    const gananciaUsd = Number(venta.gananciaUsd) || 0;
    const baseUsd = Number(venta.baseUsd) || 0;
    return {
      Factura: venta.numeroFactura,
      Fecha: formatearFechaHora(venta.fecha),
      Estado: etiquetaEstadoVenta(venta.estado),
      Pago:
        TIPOS_PAGO.find((tipo) => tipo.valor === venta.tipoPago)?.etiqueta ||
        venta.tipoPago,
      "Desglose de pagos": desglosePagosTexto(venta, { incluirCargo: true }),
      Cliente: venta.clienteNombre || "Consumidor final",
      "Base USD": redondear(baseUsd),
      "Descuento USD": redondear(venta.descuentoUsd),
      "IVA USD": redondear(incluirIvaExport ? venta.ivaUsd : 0),
      "Total USD": redondear(incluirIvaExport ? venta.totalUsd : ((Number(venta.baseUsd)||0) - (Number(venta.descuentoUsd)||0))),
      "Costo USD": redondear(venta.costoTotalUsd),
      "Ganancia USD": redondear(gananciaUsd),
      "Cargo punto USD": redondear(venta.cargoPuntoUsd),
      "Ganancia neta USD": redondear(
        gananciaUsd - (Number(venta.cargoPuntoUsd) || 0)
      ),
      "Margen %": baseUsd > 0 ? redondear((gananciaUsd / baseUsd) * 100, 1) : 0,
      "Total VES": redondear(incluirIvaExport ? venta.totalVes : ((Number(venta.baseVes)||0) - (Number(venta.descuentoVes)||0))),
      "IVA VES": redondear(incluirIvaExport ? venta.ivaVes : 0),
      "Ganancia VES": redondear(gananciaUsd * tasa),
    };
  });

  const productosExportacion = ranking.map((producto) => ({
    Producto: producto.nombre,
    SKU: producto.sku,
    Unidades: producto.cantidad,
    "Ingresos USD": producto.totalUsd,
    "Ingresos VES": producto.totalVes,
    "Ganancia USD": producto.gananciaUsd,
    "Ganancia VES": producto.gananciaVes,
    "Margen USD %": producto.margenUsd,
    "Margen VES %": producto.margenVes,
  }));

  const categoriasExportacion = categorias.map((categoria) => ({
    Categoría: categoria.nombre,
    Facturas: categoria.facturas,
    Unidades: categoria.unidades,
    "Ingresos USD": categoria.totalUsd,
    "Ingresos VES": categoria.totalVes,
    "Ganancia USD": categoria.gananciaUsd,
    "Ganancia VES": categoria.gananciaVes,
    "Margen USD %": categoria.margenUsd,
    "Margen VES %": categoria.margenVes,
  }));

  function exportarExcel() {
    try {
      if (!enRango.length && !totalesRecargas.cantidad && !totalesImpresiones.cantidad) {
        toast.error("No hay datos en el período para exportar.");
        return;
      }
      const recargasExportacion = (recargas || [])
        .filter((r) => r?.fecha && r.estado !== "anulada" && fechaParaInput(new Date(r.fecha)) >= desde && fechaParaInput(new Date(r.fecha)) <= hasta)
        .map((r) => ({
          Fecha: formatearFechaHora(r.fecha),
          Operador: r.operadorNombre || r.operador || "",
          "Monto base VES": Number(r.montoBaseVes || r.baseVes || 0),
          "Comisión VES": Number(r.comisionVes || r.montoComisionVes || 0),
          "Total VES": Number(r.totalVes || r.totalCobradoVes || 0),
          Estado: r.estado || "completada",
        }));
      const impresionesExportacion = (impresiones || [])
        .filter((i) => i?.fecha && fechaParaInput(new Date(i.fecha)) >= desde && fechaParaInput(new Date(i.fecha)) <= hasta)
        .map((i) => ({
          Fecha: formatearFechaHora(i.fecha),
          Tipo: i.tipo || "",
          Modo: i.modo || "",
          Cantidad: Number(i.cantidad || 0),
          "Total VES": Number(i.totalVes || 0),
          "Costo VES": Number(i.costoTotalVes || 0),
          "Ganancia VES": Number(i.gananciaVes || 0),
        }));
      exportarAnalisisExcel({
        resumen: [
          ...resumenExportacion,
          ["IVA incluido en exportación", incluirIvaExport ? "Sí" : "No"],
          ["Recargas (cantidad)", String(totalesRecargas.cantidad)],
          ["Recargas total VES", formatearVes(totalesRecargas.totalVes)],
          ["Recargas comisión VES", formatearVes(totalesRecargas.comisionVes)],
          ["Impresiones/copias (páginas)", String(totalesImpresiones.cantidad)],
          ["Impresiones total VES", formatearVes(totalesImpresiones.totalVes)],
          ["Impresiones ganancia VES", formatearVes(totalesImpresiones.gananciaVes)],
          ["Abonos recibidos (cantidad)", String(abonosEnRango.length)],
          ["Abonos recibidos USD", formatearUsd(resumenDeudas.abonadoUsd)],
          ["Abonos recibidos VES", formatearVes(resumenDeudas.abonadoVes)],
          ["Deudas saldadas (cantidad)", String(resumenDeudas.pagadas)],
          ["Deudas saldadas USD", formatearUsd(resumenDeudas.saldadasMontoUsd)],
          ["Deudas saldadas VES", formatearVes(resumenDeudas.saldadasMontoVes)],
        ],
        facturas: facturasExportacion,
        productos: productosExportacion,
        categorias: categoriasExportacion,
        recargas: recargasExportacion,
        impresiones: impresionesExportacion,
        nombreArchivo: `analisis-${desde}-a-${hasta}.xlsx`,
      });
      toast.success("Excel generado correctamente.");
    } catch {
      toast.error("No se pudo generar el Excel.");
    }
  }

  function exportarPdf() {
    try {
      if (!enRango.length && !totalesRecargas.cantidad && !totalesImpresiones.cantidad) {
        toast.error("No hay datos en el período para exportar.");
        return;
      }
      const columnas = [
        "Producto",
        "SKU",
        "Unidades",
        "Ingresos USD",
        "Ganancia USD",
        "Margen %",
      ];
      const filas = ranking.slice(0, 12).map((producto) => [
        producto.nombre,
        producto.sku,
        formatearNumero(producto.cantidad),
        formatearUsd(producto.totalUsd),
        formatearUsd(producto.gananciaUsd),
        formatearPorcentaje(producto.margenUsd),
      ]);
      exportarAnalisisPdf({
        titulo: "Análisis de ventas",
        subtitulo: `Del ${desdeVisible} al ${hastaVisible}${incluirIvaExport ? "" : " (sin IVA)"}`,
        resumen: [
          ...resumenExportacion.map((fila) => [fila.Indicador, fila.Valor]),
          ["IVA incluido en exportación", incluirIvaExport ? "Sí" : "No"],
          ["Recargas (cantidad)", String(totalesRecargas.cantidad)],
          ["Recargas total", formatearVes(totalesRecargas.totalVes)],
          ["Recargas comisión", formatearVes(totalesRecargas.comisionVes)],
          ["Impresiones/copias (páginas)", String(totalesImpresiones.cantidad)],
          ["Impresiones total", formatearVes(totalesImpresiones.totalVes)],
          ["Impresiones ganancia", formatearVes(totalesImpresiones.gananciaVes)],
          ["Abonos recibidos", `${abonosEnRango.length} · ${formatearUsd(resumenDeudas.abonadoUsd)} / ${formatearVes(resumenDeudas.abonadoVes)}`],
          ["Deudas saldadas", `${resumenDeudas.pagadas} · ${formatearUsd(resumenDeudas.saldadasMontoUsd)} / ${formatearVes(resumenDeudas.saldadasMontoVes)}`],
        ],
        columnas,
        filas,
        nombreArchivo: `analisis-${desde}-a-${hasta}.pdf`,
      });
      toast.success("PDF generado correctamente.");
    } catch {
      toast.error("No se pudo generar el PDF.");
    }
  }

  async function imprimirCompra(compra) {
    try {
      await imprimirComprobanteCompra(compra, {
        nombre: perfil?.nombreNegocio,
        rif: perfil?.rif,
        descripcion: perfil?.descripcion,
        codigoZonaPostal: perfil?.codigoZonaPostal,
        caja: perfil?.caja,
      });
      toast.success("Comprobante de compra enviado a imprimir.");
    } catch (error) {
      toast.error(error.message || "No se pudo imprimir la compra.");
    }
  }

  async function eliminarCompraRegistrada(compra) {
    try {
      await eliminarCompra(compra.id);
      toast.success("Compra eliminada.");
    } catch (error) {
      toast.error(error.message || "No se pudo eliminar la compra.");
    }
  }

  const formatearProducto = (producto) => {
    if (criterioProductos === "unidades") {
      return `${formatearNumero(producto.cantidad)} uds.`;
    }
    if (criterioProductos === "ingresos") {
      return formatearMonto(producto.totalUsd, producto.totalVes, moneda);
    }
    return formatearMonto(producto.gananciaUsd, producto.gananciaVes, moneda);
  };

  const sufijoProductos = criterioProductos === "unidades" ? " uds." : "";
  const monedaProductos = criterioProductos === "unidades" ? null : moneda;
  const nombreProductos =
    criterioProductos === "unidades"
      ? "Unidades"
      : criterioProductos === "ingresos"
        ? "Ingresos"
        : "Ganancia";

  const baseComposicion = esUsd ? totales.baseUsd : totales.baseVes;
  const costoComposicionMoneda = esUsd ? totales.costoUsd : totales.costoVes;
  const gananciaComposicion = esUsd
    ? totales.gananciaUsd
    : totales.gananciaVes;
  const costoBarra =
    baseComposicion > 0
      ? Math.min(100, Math.max(0, (costoComposicionMoneda / baseComposicion) * 100))
      : 0;
  const gananciaBarra =
    baseComposicion > 0
      ? Math.min(100, Math.max(0, (gananciaComposicion / baseComposicion) * 100))
      : 0;

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 xl:flex-row xl:items-end xl:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Análisis de ventas</h1>
          <p className="mt-1 text-sm text-[var(--texto-suave)]">
            Del {desdeVisible} al {hastaVisible}. Las ventas reportadas no se incluyen.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-2 rounded-xl border border-[var(--borde-suave)] bg-[var(--fondo-tarjeta)] px-3 py-2 text-xs text-[var(--texto-secundario)]">
            <input type="checkbox" checked={incluirIvaExport} onChange={(e) => setIncluirIvaExportManual(e.target.checked)} />
            Incluir IVA en exportación
          </label>
          <div className="inline-flex rounded-xl border border-[var(--borde)] bg-[var(--superficie-2)] p-0.5">
            {MONEDAS_UI.map((opcion) => (
              <button
                key={opcion.valor}
                type="button"
                onClick={() => setMoneda(opcion.valor)}
                className={[
                  "rounded-lg px-3 py-1.5 text-[11px] font-semibold transition",
                  moneda === opcion.valor
                    ? "bg-[var(--superficie)] text-[var(--texto)] shadow-sm"
                    : "text-[var(--texto-suave)] hover:text-[var(--texto)]",
                ].join(" ")}
              >
                {opcion.etiqueta}
              </button>
            ))}
          </div>
          <Selector
            value={granularidad}
            onChange={(evento) => setGranularidad(evento.target.value)}
            className="h-9 w-auto text-xs"
            aria-label="Agrupar por"
          >
            <option value="auto">Agrupar: Auto</option>
            <option value="dia">Día</option>
            <option value="semana">Semana</option>
            <option value="mes">Mes</option>
          </Selector>
          <Boton
            variante="secundario"
            tamano="sm"
            onClick={exportarExcel}
            disabled={!enRango.length}
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            Excel
          </Boton>
          <Boton
            variante="secundario"
            tamano="sm"
            onClick={exportarPdf}
            disabled={!enRango.length}
          >
            <FileText className="h-3.5 w-3.5" />
            PDF
          </Boton>
          <Etiqueta variante="exito">
            <ReceiptText className="h-3 w-3" />
            {enRango.length} factura{enRango.length === 1 ? "" : "s"}
          </Etiqueta>
        </div>
      </div>

      <FiltroFechas
        desde={desde}
        hasta={hasta}
        onCambiar={({ desde: nuevoDesde, hasta: nuevoHasta }) => {
          setDesde(nuevoDesde);
          setHasta(nuevoHasta);
        }}
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Indicador
          Icono={CircleDollarSign}
          etiqueta="Ventas del período"
          valor={formatearMonto(totales.totalUsd, totales.totalVes, moneda)}
          detalle={`${enRango.length} factura${enRango.length === 1 ? "" : "s"} · ${formatearMonto(
            totales.totalUsd,
            totales.totalVes,
            otraMoneda
          )}`}
          variacion={variacionVentas}
          onClick={() =>
            setDetalleMetrica({
              titulo: "Ventas del período",
              descripcion: "Total facturado en el rango de fechas seleccionado.",
              resumen: [
                { etiqueta: "Facturas", valor: formatearNumero(enRango.length) },
                {
                  etiqueta: "Total en Bs",
                  valor: formatearVes(totales.totalVes),
                },
                {
                  etiqueta: "Total en USD",
                  valor: formatearUsd(totales.totalUsd),
                },
                {
                  etiqueta: "Período anterior",
                  valor: formatearMonto(
                    totalesAnteriores.totalUsd,
                    totalesAnteriores.totalVes,
                    moneda
                  ),
                },
              ],
            })
          }
        />
        <Indicador
          Icono={TrendingUp}
          etiqueta="Ganancia bruta"
          valor={formatearMonto(
            totales.gananciaUsd,
            totales.gananciaVes,
            moneda
          )}
          detalle={`${formatearPorcentaje(margen)} de margen · antes de gastos`}
          tono="azul"
          variacion={variacionGanancia}
          onClick={() =>
            setDetalleMetrica({
              titulo: "Ganancia bruta",
              descripcion: "Ingresos menos el costo de los productos vendidos, antes de gastos operativos.",
              resumen: [
                {
                  etiqueta: "Ganancia en Bs",
                  valor: formatearVes(totales.gananciaVes),
                },
                {
                  etiqueta: "Ganancia en USD",
                  valor: formatearUsd(totales.gananciaUsd),
                },
                { etiqueta: "Margen", valor: formatearPorcentaje(margen) },
                {
                  etiqueta: "Período anterior",
                  valor: formatearMonto(
                    totalesAnteriores.gananciaUsd,
                    totalesAnteriores.gananciaVes,
                    moneda
                  ),
                },
              ],
            })
          }
        />
        <Indicador
          Icono={ReceiptText}
          etiqueta="Ticket promedio"
          valor={formatearMonto(
            totales.ticketUsd,
            totales.ticketVes,
            moneda
          )}
          detalle="Por factura emitida"
          tono="violeta"
          variacion={variacionTicket}
          onClick={() =>
            setDetalleMetrica({
              titulo: "Ticket promedio",
              descripcion: "Monto promedio por cada factura válida del período.",
              resumen: [
                {
                  etiqueta: "Ticket en Bs",
                  valor: formatearVes(totales.ticketVes),
                },
                {
                  etiqueta: "Ticket en USD",
                  valor: formatearUsd(totales.ticketUsd),
                },
                { etiqueta: "Facturas", valor: formatearNumero(enRango.length) },
                {
                  etiqueta: "Período anterior",
                  valor: formatearMonto(
                    totalesAnteriores.ticketUsd,
                    totalesAnteriores.ticketVes,
                    moneda
                  ),
                },
              ],
            })
          }
        />
        <Indicador
          Icono={ShoppingBag}
          etiqueta="Unidades vendidas"
          valor={formatearNumero(totales.unidades)}
          detalle="Incluye variantes y bultos"
          tono="ambar"
          variacion={variacionUnidades}
          onClick={() =>
            setDetalleMetrica({
              titulo: "Unidades vendidas",
              descripcion: "Cantidad total de unidades y variantes vendidas en el período.",
              resumen: [
                { etiqueta: "Unidades", valor: formatearNumero(totales.unidades) },
                {
                  etiqueta: "Período anterior",
                  valor: formatearNumero(totalesAnteriores.unidades),
                },
                { etiqueta: "Facturas", valor: formatearNumero(enRango.length) },
              ],
            })
          }
        />
        <Indicador
          Icono={Smartphone}
          etiqueta="Recargas (período)"
          valor={formatearVes(totalesRecargas.totalCobrado)}
          detalle={`${totalesRecargas.cantidad} recarga(s) · ganancia ${formatearVes(totalesRecargas.ganancia)}`}
          tono="azul"
          onClick={() =>
            setDetalleMetrica({
              titulo: "Reporte de recargas",
              descripcion: "Recargas de operadores móviles y servicios realizadas en el período.",
              resumen: [
                { etiqueta: "Cantidad", valor: formatearNumero(totalesRecargas.cantidad) },
                { etiqueta: "Anuladas", valor: formatearNumero(totalesRecargas.anuladas) },
                { etiqueta: "Monto base", valor: formatearVes(totalesRecargas.montoBase) },
                { etiqueta: "Total cobrado", valor: formatearVes(totalesRecargas.totalCobrado) },
                { etiqueta: "Ganancia neta", valor: formatearVes(totalesRecargas.ganancia) },
              ],
            })
          }
        />
        <Indicador
          Icono={Printer}
          etiqueta="Papelería / Impresiones"
          valor={formatearVes(totalesImpresiones.totalVes)}
          detalle={`${formatearNumero(totalesImpresiones.paginas)} páginas · ganancia ${formatearVes(totalesImpresiones.gananciaVes)}`}
          tono="violeta"
          onClick={() =>
            setDetalleMetrica({
              titulo: "Reporte de impresiones y copias",
              descripcion: "Servicios de impresiones y copias prestados en el período.",
              resumen: [
                { etiqueta: "Operaciones", valor: formatearNumero(totalesImpresiones.cantidad) },
                { etiqueta: "Páginas totales", valor: formatearNumero(totalesImpresiones.paginas) },
                { etiqueta: "Páginas B/N", valor: formatearNumero(totalesImpresiones.bnPaginas) },
                { etiqueta: "Páginas Color", valor: formatearNumero(totalesImpresiones.colorPaginas) },
                { etiqueta: "Total cobrado", valor: formatearVes(totalesImpresiones.totalVes) },
                { etiqueta: "Ganancia neta", valor: formatearVes(totalesImpresiones.gananciaVes) },
              ],
            })
          }
        />
      </div>

      <ActualizacionPrecios />

      <Tarjeta className="p-4">
        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wide text-[var(--texto-suave)]">
              Cargo por punto
            </p>
            <p className="mt-1 text-lg font-bold">
              {formatearMonto(
                totales.cargoPuntoUsd,
                totales.cargoPuntoVes,
                moneda
              )}
            </p>
            <p className="text-[10px] text-[var(--texto-tenue)]">
              Gasto financiero de tarjeta/punto y Biopago.
            </p>
          </div>
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wide text-[var(--texto-suave)]">
              Ganancia neta
            </p>
            <p className="mt-1 text-lg font-bold text-[var(--primario-fuerte)]">
              {formatearMonto(
                totales.gananciaNetaUsd,
                totales.gananciaNetaVes,
                moneda
              )}
            </p>
            <p className="text-[10px] text-[var(--texto-tenue)]">
              Ganancia bruta menos cargo por punto.
            </p>
          </div>
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wide text-[var(--texto-suave)]">
              Total cobrado con punto
            </p>
            <p className="mt-1 text-lg font-bold">
              {formatearMonto(
                totales.totalCobradoUsd,
                totales.totalCobradoVes,
                moneda
              )}
            </p>
            <p className="text-[10px] text-[var(--texto-tenue)]">
              Incluye el cargo sumado al total del cliente.
            </p>
          </div>
        </div>
      </Tarjeta>

      <div className="grid gap-4 xl:grid-cols-[1.5fr_1fr]">
        <Tarjeta className="min-w-0 p-4 sm:p-5">
          <div className="mb-3 flex items-start justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold">Ventas vs período anterior</h2>
              <p className="text-[11px] text-[var(--texto-suave)]">
                Comparado con {periodoAnteriorVisible}.
              </p>
            </div>
            <Etiqueta variante="exito">
              <BarChart3 className="h-3 w-3" />
              {formatearMonto(totales.totalUsd, totales.totalVes, moneda)}
            </Etiqueta>
          </div>
          <GraficoComparacion
            datos={datosComparacion}
            moneda={moneda}
            altura={270}
            onClickDato={(punto) =>
              setDetalleMetrica({
                titulo: `Comparación: ${punto.etiqueta || "Período"}`,
                descripcion: "Detalle del punto seleccionado en la comparación de períodos.",
                resumen: [
                  { etiqueta: "Actual", valor: formatearMonto(punto.actualUsd, punto.actualVes, moneda) },
                  { etiqueta: "Anterior", valor: formatearMonto(punto.anteriorUsd, punto.anteriorVes, moneda) },
                ],
                detalles: [],
              })
            }
          />
        </Tarjeta>

        <Tarjeta className="min-w-0 p-4 sm:p-5">
          <div className="mb-2">
            <h2 className="text-sm font-bold">Métodos de pago</h2>
            <p className="text-[11px] text-[var(--texto-suave)]">
              Distribución de los ingresos del período.
            </p>
          </div>
          <GraficoPagos
            datos={datosPagos}
            moneda={moneda}
            altura={260}
            onClickDato={(entrada) =>
              setDetalleMetrica({
                titulo: `Método de pago: ${entrada.nombre}`,
                descripcion: "Detalle del método de pago seleccionado.",
                resumen: [
                  { etiqueta: "Total", valor: formatearMonto(entrada.totalUsd, entrada.totalVes, moneda) },
                  { etiqueta: "Transacciones", valor: String(entrada.cantidad || 0) },
                ],
                detalles: [],
              })
            }
          />
        </Tarjeta>
      </div>

      <div className="grid gap-4 xl:grid-cols-[1.5fr_1fr]">
        <Tarjeta className="min-w-0 p-4 sm:p-5">
          <div className="mb-3 flex items-start justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold">Ganancia bruta y margen</h2>
              <p className="text-[11px] text-[var(--texto-suave)]">
                Evolución del margen antes de gastos operativos.
              </p>
            </div>
            <Etiqueta variante="info">
              <TrendingUp className="h-3 w-3" />
              {formatearMonto(totales.gananciaUsd, totales.gananciaVes, moneda)}
            </Etiqueta>
          </div>
          <GraficoGananciaMargen
            datos={datosPeriodo}
            moneda={moneda}
            altura={270}
            onClickDato={(punto) =>
              setDetalleMetrica({
                titulo: `Ganancia: ${punto.etiqueta || "Período"}`,
                descripcion: "Detalle del punto seleccionado en ganancia y margen.",
                resumen: [
                  { etiqueta: "Ganancia", valor: formatearMonto(punto.gananciaUsd, punto.gananciaVes, moneda) },
                  { etiqueta: "Margen", valor: formatearPorcentaje(moneda === "USD" ? punto.margenUsd : punto.margenVes) },
                ],
                detalles: [],
              })
            }
          />
        </Tarjeta>

        <Tarjeta className="min-w-0 p-4 sm:p-5">
          <div className="mb-2">
            <h2 className="text-sm font-bold">Ventas por categoría</h2>
            <p className="text-[11px] text-[var(--texto-suave)]">
              Ingresos y margen por categoría en el período.
            </p>
          </div>
          <GraficoCategorias
            datos={categoriasGrafico}
            moneda={moneda}
            altura={260}
            onClickDato={(categoria) =>
              setDetalleMetrica({
                titulo: `Categoría: ${categoria.nombre}`,
                descripcion: "Detalle de la categoría seleccionada.",
                resumen: [
                  { etiqueta: "Ingresos", valor: formatearMonto(categoria.totalUsd, categoria.totalVes, moneda) },
                  { etiqueta: "Ganancia", valor: formatearMonto(categoria.gananciaUsd, categoria.gananciaVes, moneda) },
                  { etiqueta: "Unidades", valor: formatearNumero(categoria.unidades) },
                  { etiqueta: "Margen", valor: formatearPorcentaje(moneda === "USD" ? categoria.margenUsd : categoria.margenVes) },
                ],
                detalles: [
                  { etiqueta: "Facturas", valor: String(categoria.facturas || 0) },
                ],
              })
            }
          />
          {categorias.length ? (
            <div className="mt-3 space-y-1.5 border-t border-[var(--borde)] pt-3">
              {categorias.slice(0, 4).map((categoria) => (
                <div
                  key={categoria.nombre}
                  className="flex items-center justify-between gap-2 text-[11px]"
                >
                  <span className="min-w-0 flex-1 truncate text-[var(--texto-suave)]">
                    {categoria.nombre}
                  </span>
                  <span className="shrink-0 font-semibold">
                    {formatearMonto(
                      categoria.totalUsd,
                      categoria.totalVes,
                      moneda
                    )}
                  </span>
                  <span className="w-12 shrink-0 text-right text-[10px] text-[var(--texto-tenue)]">
                    {formatearPorcentaje(
                      esUsd ? categoria.margenUsd : categoria.margenVes
                    )}
                  </span>
                </div>
              ))}
            </div>
          ) : null}
        </Tarjeta>
      </div>

      <Tarjeta className="min-w-0 p-4 sm:p-5">
        <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h2 className="text-sm font-bold">Deudas y cobranzas</h2>
            <p className="text-[11px] text-[var(--texto-suave)]">
              Saldos pendientes e ingresos por abonos del período seleccionado.
            </p>
          </div>
          <Etiqueta variante="exito">
            <HandCoins className="h-3 w-3" />
            {formatearMonto(
              resumenDeudas.abonadoUsd,
              resumenDeudas.abonadoVes,
              moneda
            )}
          </Etiqueta>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Indicador
            Icono={CircleDollarSign}
            etiqueta="Por cobrar"
            valor={formatearMonto(
              resumenDeudas.porCobrarUsd,
              resumenDeudas.porCobrarVes,
              moneda
            )}
            detalle={formatearMonto(
              resumenDeudas.porCobrarUsd,
              resumenDeudas.porCobrarVes,
              otraMoneda
            )}
            tono="ambar"
            onClick={() =>
              setDetalleMetrica({
                titulo: "Por cobrar",
                descripcion: "Saldo pendiente de clientes con deudas activas en el período.",
                resumen: [
                  {
                    etiqueta: "Por cobrar en Bs",
                    valor: formatearVes(resumenDeudas.porCobrarVes),
                  },
                  {
                    etiqueta: "Por cobrar en USD",
                    valor: formatearUsd(resumenDeudas.porCobrarUsd),
                  },
                  {
                    etiqueta: "Deudores activos",
                    valor: formatearNumero(resumenDeudas.deudoresActivos),
                  },
                ],
              })
            }
          />
          <Indicador
            Icono={HandCoins}
            etiqueta="Ingresos por abonos"
            valor={formatearMonto(
              resumenDeudas.abonadoUsd,
              resumenDeudas.abonadoVes,
              moneda
            )}
            detalle={`${abonosEnRango.length} abono${abonosEnRango.length === 1 ? "" : "s"} registrado${abonosEnRango.length === 1 ? "" : "s"}`}
            onClick={() =>
              setDetalleMetrica({
                titulo: "Ingresos por abonos",
                descripcion: "Pagos parciales recibidos de clientes durante el período.",
                resumen: [
                  {
                    etiqueta: "Abonos en Bs",
                    valor: formatearVes(resumenDeudas.abonadoVes),
                  },
                  {
                    etiqueta: "Abonos en USD",
                    valor: formatearUsd(resumenDeudas.abonadoUsd),
                  },
                  {
                    etiqueta: "Cantidad de abonos",
                    valor: formatearNumero(abonosEnRango.length),
                  },
                ],
              })
            }
          />
          <Indicador
            Icono={Users}
            etiqueta="Deudores activos"
            valor={formatearNumero(resumenDeudas.deudoresActivos)}
            detalle="Clientes con saldo pendiente"
            tono="violeta"
            onClick={() =>
              setDetalleMetrica({
                titulo: "Deudores activos",
                descripcion: "Clientes que mantienen un saldo pendiente de pago.",
                resumen: [
                  {
                    etiqueta: "Deudores",
                    valor: formatearNumero(resumenDeudas.deudoresActivos),
                  },
                  {
                    etiqueta: "Saldo total en Bs",
                    valor: formatearVes(resumenDeudas.porCobrarVes),
                  },
                  {
                    etiqueta: "Saldo total en USD",
                    valor: formatearUsd(resumenDeudas.porCobrarUsd),
                  },
                ],
              })
            }
          />
          <Indicador
            Icono={CheckCircle2}
            etiqueta="Deudas pagadas"
            valor={formatearNumero(resumenDeudas.pagadas)}
            detalle="Saldadas en el período"
            tono="azul"
            onClick={() =>
              setDetalleMetrica({
                titulo: "Deudas pagadas",
                descripcion: "Deudas que quedaron saldadas dentro del rango seleccionado.",
                resumen: [
                  {
                    etiqueta: "Deudas pagadas",
                    valor: formatearNumero(resumenDeudas.pagadas),
                  },
                  {
                    etiqueta: "Deudas en el período",
                    valor: formatearNumero(deudasEnRango.length),
                  },
                  {
                    etiqueta: "Abonos registrados",
                    valor: formatearNumero(abonosEnRango.length),
                  },
                ],
              })
            }
          />
        </div>
        <div className="mt-4 border-t border-[var(--borde)] pt-4">
          <GraficoDeudores
            datos={datosDeudores}
            moneda={moneda}
            altura={270}
            onClickDato={(punto) =>
              setDetalleMetrica({
                titulo: `Deudores: ${punto.etiqueta || "Período"}`,
                descripcion: "Detalle del punto seleccionado en deudores y cobranzas.",
                resumen: [
                  { etiqueta: "Saldo", valor: formatearMonto(punto.saldoUsd, punto.saldoVes, moneda) },
                  { etiqueta: "Abonado", valor: formatearMonto(punto.abonadoUsd, punto.abonadoVes, moneda) },
                ],
                detalles: [],
              })
            }
          />
        </div>
      </Tarjeta>

      <div className="grid gap-4 xl:grid-cols-3">
        <Tarjeta className="min-w-0 p-4 sm:p-5">
          <div className="mb-2">
            <h2 className="text-sm font-bold">Facturación/Cierre de Caja</h2>
            <p className="text-[11px] text-[var(--texto-suave)]">
              Facturación, comprobantes y resumen imponible del período seleccionado.
            </p>
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            <button
              type="button"
              onClick={() =>
                setDetalleMetrica({
                  titulo: "Comprobantes fiscales",
                  descripcion: "Comprobantes válidos incluidos en el resumen del período.",
                  resumen: [
                    {
                      etiqueta: "Comprobantes",
                      valor: formatearNumero(facturacionFiscal.totalComprobantes),
                    },
                    {
                      etiqueta: "Base imponible en Bs",
                      valor: formatearVes(facturacionFiscal.baseImponibleVes),
                    },
                    {
                      etiqueta: "IVA en Bs",
                      valor: formatearVes(facturacionFiscal.ivaVes),
                    },
                  ],
                })
              }
              className="rounded-xl bg-[var(--superficie-2)] p-3 text-left transition hover:bg-[var(--superficie-3)]"
            >
              <p className="text-[10px] font-semibold uppercase tracking-wide text-[var(--texto-suave)]">
                Comprobantes
              </p>
              <p className="mt-1 text-xl font-bold">{facturacionFiscal.totalComprobantes}</p>
            </button>
            <button
              type="button"
              onClick={() =>
                setDetalleMetrica({
                  titulo: "Base imponible",
                  descripcion: "Monto base sobre el cual se calculó el IVA del período.",
                  resumen: [
                    {
                      etiqueta: "Base imponible en Bs",
                      valor: formatearVes(facturacionFiscal.baseImponibleVes),
                    },
                    {
                      etiqueta: "Base imponible en USD",
                      valor: formatearUsd(facturacionFiscal.baseImponibleUsd),
                    },
                    {
                      etiqueta: "Tipo de IVA",
                      valor: `${facturacionFiscal.tipoIva}%`,
                    },
                  ],
                })
              }
              className="rounded-xl bg-[var(--superficie-2)] p-3 text-left transition hover:bg-[var(--superficie-3)]"
            >
              <p className="text-[10px] font-semibold uppercase tracking-wide text-[var(--texto-suave)]">
                Base imponible
              </p>
              <p className="mt-1 text-xl font-bold">
                {formatearMonto(
                  facturacionFiscal.baseImponibleUsd,
                  facturacionFiscal.baseImponibleVes,
                  moneda
                )}
              </p>
            </button>
            <button
              type="button"
              onClick={() =>
                setDetalleMetrica({
                  titulo: "IVA del período",
                  descripcion: "IVA acumulado de los comprobantes válidos del período.",
                  resumen: [
                    {
                      etiqueta: "IVA en Bs",
                      valor: formatearVes(facturacionFiscal.ivaVes),
                    },
                    {
                      etiqueta: "IVA en USD",
                      valor: formatearUsd(facturacionFiscal.ivaUsd),
                    },
                    {
                      etiqueta: "Tipo de IVA",
                      valor: `${facturacionFiscal.tipoIva}%`,
                    },
                  ],
                })
              }
              className="rounded-xl bg-[var(--superficie-2)] p-3 text-left transition hover:bg-[var(--superficie-3)]"
            >
              <p className="text-[10px] font-semibold uppercase tracking-wide text-[var(--texto-suave)]">
                IVA
              </p>
              <p className="mt-1 text-xl font-bold">
                {formatearMonto(
                  facturacionFiscal.ivaUsd,
                  facturacionFiscal.ivaVes,
                  moneda
                )}
              </p>
            </button>
            <button
              type="button"
              onClick={() =>
                setDetalleMetrica({
                  titulo: "Total facturado",
                  descripcion: "Total de los comprobantes válidos del período seleccionado.",
                  resumen: [
                    {
                      etiqueta: "Total en Bs",
                      valor: formatearVes(facturacionFiscal.totalVes),
                    },
                    {
                      etiqueta: "Total en USD",
                      valor: formatearUsd(facturacionFiscal.totalUsd),
                    },
                    {
                      etiqueta: "Comprobantes",
                      valor: formatearNumero(facturacionFiscal.totalComprobantes),
                    },
                  ],
                })
              }
              className="rounded-xl bg-[var(--superficie-2)] p-3 text-left transition hover:bg-[var(--superficie-3)]"
            >
              <p className="text-[10px] font-semibold uppercase tracking-wide text-[var(--texto-suave)]">
                Total
              </p>
              <p className="mt-1 text-xl font-bold">
                {formatearMonto(facturacionFiscal.totalUsd, facturacionFiscal.totalVes, moneda)}
              </p>
            </button>
          </div>
          <p className="mt-3 text-[10px] text-[var(--texto-tenue)]">
            Tipo de IVA configurado: {facturacionFiscal.tipoIva}%. Este resumen es local y no
            reemplaza la emisión fiscal del comprobante.
          </p>
        </Tarjeta>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Tarjeta className="min-w-0 p-4 sm:p-5">
          <div className="mb-2 flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <h2 className="text-sm font-bold">Productos más vendidos</h2>
              <p className="text-[11px] text-[var(--texto-suave)]">
                Ranking por {nombreProductos.toLowerCase()} en el período. Toca una barra para ver detalle.
              </p>
            </div>
            <Selector
              value={criterioProductos}
              onChange={(evento) => setCriterioProductos(evento.target.value)}
              className="h-8 w-full text-[11px] sm:w-auto"
              aria-label="Criterio de productos"
            >
              {CRITERIOS_PRODUCTOS.map((criterio) => (
                <option key={criterio.valor} value={criterio.valor}>
                  {criterio.etiqueta}
                </option>
              ))}
            </Selector>
          </div>
          <GraficoProductos
            datos={topProductos.slice(0, 6)}
            altura={290}
            moneda={monedaProductos}
            sufijo={sufijoProductos}
            nombre={nombreProductos}
            onClickDato={(producto) =>
              setDetalleMetrica({
                titulo: `Producto: ${producto.nombre}`,
                descripcion: "Detalle del producto seleccionado en el ranking de más vendidos.",
                resumen: [
                  { etiqueta: "Unidades", valor: formatearNumero(producto.cantidad) },
                  { etiqueta: "Ingresos", valor: formatearMonto(producto.totalUsd, producto.totalVes, moneda) },
                  { etiqueta: "Ganancia", valor: formatearMonto(producto.gananciaUsd, producto.gananciaVes, moneda) },
                  { etiqueta: "Margen", valor: formatearPorcentaje(moneda === "USD" ? producto.margenUsd : producto.margenVes) },
                ],
                detalles: [
                  { etiqueta: "SKU", valor: producto.sku || "—" },
                  { etiqueta: "Criterio actual", valor: nombreProductos },
                ],
              })
            }
          />
          {topProductos.length ? (
            <div className="mt-3 space-y-1.5 border-t border-[var(--borde)] pt-3">
              {topProductos.slice(0, 3).map((producto, indice) => (
                <button
                  type="button"
                  key={producto.sku || producto.nombre}
                  className="flex w-full items-center justify-between gap-2 text-left text-[11px]"
                  onClick={() =>
                    setDetalleMetrica({
                      titulo: `Producto: ${producto.nombre}`,
                      descripcion: "Detalle del producto seleccionado en el ranking de más vendidos.",
                      resumen: [
                        { etiqueta: "Unidades", valor: formatearNumero(producto.cantidad) },
                        { etiqueta: "Ingresos", valor: formatearMonto(producto.totalUsd, producto.totalVes, moneda) },
                        { etiqueta: "Ganancia", valor: formatearMonto(producto.gananciaUsd, producto.gananciaVes, moneda) },
                        { etiqueta: "Margen", valor: formatearPorcentaje(moneda === "USD" ? producto.margenUsd : producto.margenVes) },
                      ],
                      detalles: [
                        { etiqueta: "SKU", valor: producto.sku || "—" },
                        { etiqueta: "Criterio actual", valor: nombreProductos },
                      ],
                    })
                  }
                >
                  <span className="truncate text-[var(--texto-suave)]">
                    {indice + 1}. {producto.nombre}
                  </span>
                  <span className="shrink-0 font-semibold">
                    {formatearProducto(producto)}
                  </span>
                </button>
              ))}
            </div>
          ) : null}
        </Tarjeta>

        <Tarjeta className="min-w-0 p-4 sm:p-5">
          <div className="mb-2">
            <h2 className="text-sm font-bold">Productos menos vendidos</h2>
            <p className="text-[11px] text-[var(--texto-suave)]">
              Productos con menor movimiento por {nombreProductos.toLowerCase()} en el período. Toca una barra para ver detalle.
            </p>
          </div>
          <GraficoProductos
            datos={menosVendidos.slice(0, 6)}
            altura={290}
            moneda={monedaProductos}
            sufijo={sufijoProductos}
            nombre={nombreProductos}
            color="#f59e0b"
            onClickDato={(producto) =>
              setDetalleMetrica({
                titulo: `Producto: ${producto.nombre}`,
                descripcion: "Detalle del producto seleccionado en el ranking de menos vendidos.",
                resumen: [
                  { etiqueta: "Unidades", valor: formatearNumero(producto.cantidad) },
                  { etiqueta: "Ingresos", valor: formatearMonto(producto.totalUsd, producto.totalVes, moneda) },
                  { etiqueta: "Ganancia", valor: formatearMonto(producto.gananciaUsd, producto.gananciaVes, moneda) },
                  { etiqueta: "Margen", valor: formatearPorcentaje(moneda === "USD" ? producto.margenUsd : producto.margenVes) },
                ],
                detalles: [
                  { etiqueta: "SKU", valor: producto.sku || "—" },
                  { etiqueta: "Criterio actual", valor: nombreProductos },
                ],
              })
            }
          />
          {menosVendidos.length ? (
            <div className="mt-3 space-y-1.5 border-t border-[var(--borde)] pt-3">
              {menosVendidos.slice(0, 3).map((producto, indice) => (
                <button
                  type="button"
                  key={`${producto.sku || producto.nombre}-menos`}
                  className="flex w-full items-center justify-between gap-2 text-left text-[11px]"
                  onClick={() =>
                    setDetalleMetrica({
                      titulo: `Producto: ${producto.nombre}`,
                      descripcion: "Detalle del producto seleccionado en el ranking de menos vendidos.",
                      resumen: [
                        { etiqueta: "Unidades", valor: formatearNumero(producto.cantidad) },
                        { etiqueta: "Ingresos", valor: formatearMonto(producto.totalUsd, producto.totalVes, moneda) },
                        { etiqueta: "Ganancia", valor: formatearMonto(producto.gananciaUsd, producto.gananciaVes, moneda) },
                        { etiqueta: "Margen", valor: formatearPorcentaje(moneda === "USD" ? producto.margenUsd : producto.margenVes) },
                      ],
                      detalles: [
                        { etiqueta: "SKU", valor: producto.sku || "—" },
                        { etiqueta: "Criterio actual", valor: nombreProductos },
                      ],
                    })
                  }
                >
                  <span className="truncate text-[var(--texto-suave)]">
                    {indice + 1}. {producto.nombre}
                  </span>
                  <span className="shrink-0 font-semibold">
                    {formatearProducto(producto)}
                  </span>
                </button>
              ))}
            </div>
          ) : null}
        </Tarjeta>
      </div>

      <Tarjeta className="min-w-0 p-4 sm:p-5">
        <div className="mb-3">
          <h2 className="text-sm font-bold">Ventas por día y hora</h2>
          <p className="text-[11px] text-[var(--texto-suave)]">
            Concentración de ventas para detectar tus mejores momentos.
          </p>
        </div>
        <MapaCalorHorarios resumen={resumenHorario} moneda={moneda} />
      </Tarjeta>

      <Tarjeta className="min-w-0 p-4 sm:p-5">
        <div className="mb-2">
          <h2 className="text-sm font-bold">Compras registradas</h2>
          <p className="text-[11px] text-[var(--texto-suave)]">
            Compras y gastos de reposición del período seleccionado.
          </p>
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          <Indicador
            Icono={ShoppingBag}
            etiqueta="Compras del período"
            valor={formatearMonto(resumenCompras.totalUsd, resumenCompras.totalVes, moneda)}
            detalle={`${comprasEnRango.length} compra${comprasEnRango.length === 1 ? "" : "s"} registrada${comprasEnRango.length === 1 ? "" : "s"}`}
            tono="azul"
            onClick={() =>
              setDetalleMetrica({
                titulo: "Compras del período",
                descripcion: "Total de compras y gastos de reposición registrados.",
                resumen: [
                  {
                    etiqueta: "Compras en Bs",
                    valor: formatearVes(resumenCompras.totalVes),
                  },
                  {
                    etiqueta: "Compras en USD",
                    valor: formatearUsd(resumenCompras.totalUsd),
                  },
                  {
                    etiqueta: "Cantidad de compras",
                    valor: formatearNumero(comprasEnRango.length),
                  },
                ],
              })
            }
          />
          <Indicador
            Icono={CircleDollarSign}
            etiqueta="Base imponible de compras"
            valor={formatearMonto(
              resumenCompras.baseImponibleUsd,
              resumenCompras.baseImponibleVes,
              moneda
            )}
            detalle="Costo total de las compras"
            onClick={() =>
              setDetalleMetrica({
                titulo: "Base imponible de compras",
                descripcion: "Monto base de las compras registradas, antes del IVA.",
                resumen: [
                  {
                    etiqueta: "Base en Bs",
                    valor: formatearVes(resumenCompras.baseImponibleVes),
                  },
                  {
                    etiqueta: "Base en USD",
                    valor: formatearUsd(resumenCompras.baseImponibleUsd),
                  },
                  {
                    etiqueta: "IVA de compras en Bs",
                    valor: formatearVes(resumenCompras.ivaVes),
                  },
                ],
              })
            }
          />
        </div>
        {comprasEnRango.length === 0 ? (
          <EstadoVacio
            icono={ShoppingBag}
            titulo="Sin compras en el período"
            descripcion="No se registraron compras para las fechas seleccionadas."
          />
        ) : (
          <div className="mt-3 space-y-2">
            {comprasEnRango.slice(0, 12).map((compra) => (
              <div
                key={compra.id}
                className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--borde)] pb-2 text-[11px] last:border-b-0 last:pb-0"
              >
                <div>
                  <p className="font-semibold">{compra.numeroFactura || compra.codigo || "Compra local"}</p>
                  <p className="text-[10px] text-[var(--texto-suave)]">{compra.fecha}</p>
                </div>
                <div className="flex items-center gap-4">
                  <span className="uppercase text-[10px] font-semibold text-[var(--texto-suave)]">
                    {compra.tipo || "compra"}
                  </span>
                  <span className="font-semibold">
                    {formatearMonto(compra.totalUsd, compra.totalVes, moneda)}
                  </span>
                  <Boton
                    variante="secundario"
                    tamano="sm"
                    onClick={() => imprimirCompra(compra)}
                  >
                    <Printer className="h-3.5 w-3.5" />
                    Imprimir
                  </Boton>
                  <Boton
                    variante="peligro"
                    tamano="sm"
                    onClick={() => eliminarCompraRegistrada(compra)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Boton>
                </div>
              </div>
            ))}
          </div>
        )}
      </Tarjeta>

      <Tarjeta className="overflow-hidden p-0">
        <div className="flex items-center justify-between gap-3 border-b border-[var(--borde)] px-4 py-3">
          <div>
            <h2 className="text-sm font-bold">Recargas</h2>
            <p className="text-[11px] text-[var(--texto-suave)]">
              Resumen de recargas realizadas en el período seleccionado.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Etiqueta variante="neutra">{totalesRecargas.cantidad} recargas</Etiqueta>
            <Boton
              variante="secundario"
              tamano="sm"
              onClick={() =>
                setDetalleMetrica({
                  titulo: "Detalle de recargas",
                  descripcion: `Recargas del período ${formatearFecha(desde)} al ${formatearFecha(hasta)}.`,
                  resumen: [
                    { etiqueta: "Total cobrado", valor: formatearMonto(totalesRecargas.totalUsd, totalesRecargas.totalVes, moneda) },
                    { etiqueta: "Comisión ganada", valor: formatearMonto(totalesRecargas.comisionUsd, totalesRecargas.comisionVes, moneda) },
                    { etiqueta: "Monto base", valor: formatearMonto(totalesRecargas.baseUsd, totalesRecargas.baseVes, moneda) },
                    { etiqueta: "Cargo punto", valor: formatearMonto(totalesRecargas.cargoPuntoUsd, totalesRecargas.cargoPuntoVes, moneda) },
                  ],
                  detalles: totalesRecargas.porOperador.map((op) => ({
                    etiqueta: `${op.nombre} (${op.cantidad})`,
                    valor: `${formatearMonto(op.totalUsd, op.totalVes, moneda)} · comisión ${formatearMonto(op.comisionUsd, op.comisionVes, moneda)}`,
                  })),
                })
              }
            >
              Ver detalle
            </Boton>
          </div>
        </div>
        <div className="grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-xl border border-[var(--borde)] bg-[var(--superficie-2)] p-3">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-[var(--texto-suave)]">Total cobrado</p>
            <p className="mt-1 text-base font-bold text-[var(--texto)]">
              {formatearMonto(totalesRecargas.totalUsd, totalesRecargas.totalVes, moneda)}
            </p>
          </div>
          <div className="rounded-xl border border-[var(--borde)] bg-[var(--superficie-2)] p-3">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-[var(--texto-suave)]">Monto base</p>
            <p className="mt-1 text-base font-bold text-[var(--texto)]">
              {formatearMonto(totalesRecargas.baseUsd, totalesRecargas.baseVes, moneda)}
            </p>
          </div>
          <div className="rounded-xl border border-[var(--borde)] bg-[var(--superficie-2)] p-3">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-[var(--texto-suave)]">Comisión ganada</p>
            <p className="mt-1 text-base font-bold text-[var(--texto)]">
              {formatearMonto(totalesRecargas.comisionUsd, totalesRecargas.comisionVes, moneda)}
            </p>
          </div>
          <div className="rounded-xl border border-[var(--borde)] bg-[var(--superficie-2)] p-3">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-[var(--texto-suave)]">Cargo punto</p>
            <p className="mt-1 text-base font-bold text-[var(--texto)]">
              {formatearMonto(totalesRecargas.cargoPuntoUsd, totalesRecargas.cargoPuntoVes, moneda)}
            </p>
          </div>
        </div>
        {totalesRecargas.porOperador.length > 0 ? (
          <div className="border-t border-[var(--borde)] px-4 py-3">
            <p className="mb-2 text-xs font-semibold text-[var(--texto-suave)]">Por operador</p>
            <div className="space-y-2">
              {totalesRecargas.porOperador.map((op) => (
                <div key={op.nombre} className="flex items-center justify-between gap-3 rounded-xl border border-[var(--borde)] bg-[var(--superficie)] px-3 py-2 text-sm">
                  <div className="min-w-0">
                    <p className="truncate font-medium text-[var(--texto)]">{op.nombre}</p>
                    <p className="text-[10px] text-[var(--texto-suave)]">{op.cantidad} recarga{op.cantidad === 1 ? "" : "s"}</p>
                  </div>
                  <div className="text-right">
                    <p className="font-semibold text-[var(--texto)]">{formatearMonto(op.totalUsd, op.totalVes, moneda)}</p>
                    <p className="text-[10px] text-[var(--texto-suave)]">Comisión {formatearMonto(op.comisionUsd, op.comisionVes, moneda)}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="border-t border-[var(--borde)] px-4 py-6 text-center text-sm text-[var(--texto-suave)]">
            No hay recargas registradas en este período.
          </div>
        )}
      </Tarjeta>

      <Tarjeta className="overflow-hidden p-0">
        <div className="flex items-center justify-between gap-3 border-b border-[var(--borde)] px-4 py-3">
          <div>
            <h2 className="text-sm font-bold">Impresiones y copias</h2>
            <p className="text-[11px] text-[var(--texto-suave)]">
              Ingresos, costos y ganancia por impresiones/copias en el período.
            </p>
          </div>
          <Etiqueta variante="neutra">{totalesImpresiones.cantidad} páginas</Etiqueta>
        </div>
        <div className="grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-xl border border-[var(--borde)] bg-[var(--superficie-2)] p-3">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-[var(--texto-suave)]">Ingresos</p>
            <p className="mt-1 text-base font-bold text-[var(--texto)]">{formatearMonto(totalesImpresiones.totalUsd, totalesImpresiones.totalVes, moneda)}</p>
            <p className="text-[10px] text-[var(--texto-tenue)]">{totalesImpresiones.impresiones} impresiones · {totalesImpresiones.copias} copias</p>
          </div>
          <div className="rounded-xl border border-[var(--borde)] bg-[var(--superficie-2)] p-3">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-[var(--texto-suave)]">Costo estimado</p>
            <p className="mt-1 text-base font-bold text-[var(--texto)]">{formatearMonto(totalesImpresiones.costoUsd, totalesImpresiones.costoVes, moneda)}</p>
            <p className="text-[10px] text-[var(--texto-tenue)]">Hojas + tinta</p>
          </div>
          <div className="rounded-xl border border-[var(--borde)] bg-[var(--superficie-2)] p-3">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-[var(--texto-suave)]">Ganancia</p>
            <p className={`mt-1 text-base font-bold ${totalesImpresiones.gananciaVes < 0 ? "text-[var(--peligro)]" : "text-[var(--texto)]"}`}>{formatearMonto(totalesImpresiones.gananciaUsd, totalesImpresiones.gananciaVes, moneda)}</p>
            <p className="text-[10px] text-[var(--texto-tenue)]">Margen {formatearPorcentaje(totalesImpresiones.margen)}</p>
          </div>
          <div className="rounded-xl border border-[var(--borde)] bg-[var(--superficie-2)] p-3">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-[var(--texto-suave)]">Factibilidad</p>
            <p className="mt-1 text-base font-bold text-[var(--texto)]">{totalesImpresiones.gananciaVes < 0 ? "No rentable" : totalesImpresiones.totalVes === 0 ? "Sin datos" : "Rentable"}</p>
            <p className="text-[10px] text-[var(--texto-tenue)]">{totalesImpresiones.gananciaVes < 0 ? "El costo supera el ingreso" : "Según precios y costos configurados"}</p>
          </div>
        </div>
        <div className="border-t border-[var(--borde)] px-4 py-3">
          <p className="mb-2 text-xs font-semibold text-[var(--texto-suave)]">Por tipo</p>
          <div className="grid gap-2 sm:grid-cols-2">
            <div className="flex items-center justify-between gap-3 rounded-xl border border-[var(--borde)] bg-[var(--superficie)] px-3 py-2 text-sm">
              <div>
                <p className="font-medium text-[var(--texto)]">Blanco y negro</p>
                <p className="text-[10px] text-[var(--texto-suave)]">{totalesImpresiones.bn.cantidad} páginas</p>
              </div>
              <div className="text-right">
                <p className="font-semibold text-[var(--texto)]">{formatearMonto(totalesImpresiones.bn.totalUsd, totalesImpresiones.bn.totalVes, moneda)}</p>
                <p className="text-[10px] text-[var(--texto-suave)]">Ganancia {formatearMonto(totalesImpresiones.bn.gananciaUsd, totalesImpresiones.bn.gananciaVes, moneda)}</p>
              </div>
            </div>
            <div className="flex items-center justify-between gap-3 rounded-xl border border-[var(--borde)] bg-[var(--superficie)] px-3 py-2 text-sm">
              <div>
                <p className="font-medium text-[var(--texto)]">Color</p>
                <p className="text-[10px] text-[var(--texto-suave)]">{totalesImpresiones.color.cantidad} páginas</p>
              </div>
              <div className="text-right">
                <p className="font-semibold text-[var(--texto)]">{formatearMonto(totalesImpresiones.color.totalUsd, totalesImpresiones.color.totalVes, moneda)}</p>
                <p className="text-[10px] text-[var(--texto-suave)]">Ganancia {formatearMonto(totalesImpresiones.color.gananciaUsd, totalesImpresiones.color.gananciaVes, moneda)}</p>
              </div>
            </div>
          </div>
        </div>
      </Tarjeta>

      <div className="grid gap-4 xl:grid-cols-[1fr_1.4fr]">
        <Tarjeta className="min-w-0 p-4 sm:p-5">
          <div className="mb-3">
            <h2 className="text-sm font-bold">Composición del período</h2>
            <p className="text-[11px] text-[var(--texto-suave)]">
              Cómo se reparte el dinero de tus ventas netas.
            </p>
          </div>
          <div className="space-y-3">
            <div className="flex h-3 overflow-hidden rounded-full bg-[var(--superficie-3)]">
              <div
                className="h-full bg-[var(--advertencia)]"
                style={{ width: `${costoBarra}%` }}
              />
              <div
                className="h-full bg-[var(--primario)]"
                style={{ width: `${gananciaBarra}%` }}
              />
            </div>
            <div className="grid gap-2 text-[11px]">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-[var(--texto-suave)]">
                  <span className="h-2 w-2 rounded-full bg-[var(--advertencia)]" />
                  Costo de productos
                </span>
                <strong>
                  {formatearMonto(
                    totales.costoUsd,
                    costoComposicionMoneda,
                    moneda
                  )}
                </strong>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-[var(--texto-suave)]">
                  <span className="h-2 w-2 rounded-full bg-[var(--primario)]" />
                  Ganancia bruta
                </span>
                <strong>
                  {formatearMonto(
                    totales.gananciaUsd,
                    totales.gananciaVes,
                    moneda
                  )}
                </strong>
              </div>
              <div className="flex items-center justify-between gap-2 border-t border-[var(--borde)] pt-2">
                <span className="text-[var(--texto-suave)]">Descuentos aplicados</span>
                <strong>
                  {formatearMonto(
                    totales.descuentoUsd,
                    totales.descuentoVes,
                    moneda
                  )}
                </strong>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[var(--texto-suave)]">IVA cobrado</span>
                <strong>
                  {formatearMonto(totales.ivaUsd, totales.ivaVes, moneda)}
                </strong>
              </div>
            </div>
          </div>
        </Tarjeta>

        <Tarjeta className="overflow-hidden p-0">
          <div className="flex items-center justify-between gap-3 border-b border-[var(--borde)] px-4 py-3">
            <div>
              <h2 className="text-sm font-bold">Historial de facturas</h2>
              <p className="text-[11px] text-[var(--texto-suave)]">
                Últimas ventas registradas en este dispositivo.
              </p>
            </div>
            <Etiqueta variante="neutra">{ventas.length} total</Etiqueta>
          </div>

          {recientes.length === 0 ? (
            <EstadoVacio
              icono={ReceiptText}
              titulo="Todavía no hay ventas"
              descripcion="Cuando cobres tu primera venta aparecerá aquí con su factura."
            />
          ) : (
            <div className="divide-y divide-[var(--borde)]">
              {recientes.map((venta) => {
                const metodo =
                  TIPOS_PAGO.find((tipo) => tipo.valor === venta.tipoPago)?.etiqueta ||
                  venta.tipoPago;
                return (
                  <div
                    key={venta.id}
                    className="flex items-center justify-between gap-3 px-4 py-2.5"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="font-mono text-[11px] font-semibold">
                          {venta.numeroFactura}
                        </p>
                        <Etiqueta variante={varianteEstado(venta.estado)}>
                          {etiquetaEstadoVenta(venta.estado)}
                        </Etiqueta>
                      </div>
                      <p className="truncate text-[10px] text-[var(--texto-suave)]">
                        {formatearFechaHora(venta.fecha)} · {metodo}
                        {venta.clienteNombre ? ` · ${venta.clienteNombre}` : ""}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <div className="mr-1 text-right">
                        <p className="text-xs font-bold">
                          {formatearVes(venta.totalVes)}
                        </p>
                        <p className="text-[10px] text-[var(--texto-tenue)]">
                          {venta.estado === "reportada"
                            ? "Fuera del análisis"
                            : venta.estado === "cancelada"
                              ? "Sin efecto"
                              : formatearUsd(venta.totalUsd)}
                        </p>
                      </div>
                      <Boton
                        variante="fantasma"
                        tamano="icono"
                        title="Ver factura"
                        onClick={() => setFactura(venta)}
                      >
                        <Eye className="h-4 w-4" />
                      </Boton>
                      {esVentaEnAnalisis(venta) ? (
                        <Boton
                          variante="fantasma"
                          tamano="icono"
                          title="Reportar error"
                          onClick={() => setVentaReportar(venta)}
                        >
                          <TriangleAlert className="h-4 w-4 text-[var(--advertencia)]" />
                        </Boton>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Tarjeta>
      </div>

      <ModalDetalleMetrica
        abierto={Boolean(detalleMetrica)}
        onCerrar={() => setDetalleMetrica(null)}
        titulo={detalleMetrica?.titulo}
        descripcion={detalleMetrica?.descripcion}
        resumen={detalleMetrica?.resumen || []}
        detalles={detalleMetrica?.detalles || []}
      />

      <ModalFactura
        abierto={Boolean(factura)}
        venta={factura}
        perfil={perfil}
        onCerrar={() => setFactura(null)}
      />
      <ModalReportarError
        abierto={Boolean(ventaReportar)}
        venta={ventaReportar}
        onCerrar={() => setVentaReportar(null)}
        onReportada={() => setFactura(null)}
      />
    </div>
  );
}
