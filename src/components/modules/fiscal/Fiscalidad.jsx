"use client";

import { useEffect, useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { FileText, Download, Filter, Calendar, Send, Printer, Trash2, Eye, ScrollText, Settings2, Ban } from "lucide-react";
import { db } from "@/lib/db/baseDatos";
import {
  esComprobanteFiscal,
  resumirComprobantesFiscales,
  resumirFacturacion,
  resumirCompras,
} from "@/lib/utilidades/fiscalidad";
import { esVentaEnAnalisis } from "@/lib/utilidades/ventas";
import { CLAVES_AJUSTES, PORCENTAJE_IVA } from "@/lib/utilidades/constantes";
import { calcularCierreCaja, fechaLocalISO } from "@/lib/utilidades/cierreCaja";
import { formatearFechaHora, formatearUsd, formatearVes } from "@/lib/utilidades/formato";
import { eliminarCompra, reconciliarFacturasFiscalesFaltantes } from "@/lib/db/repositorios";
import { imprimirComprobanteCompra } from "@/lib/utilidades/impresora";
import { exportarExcelReporte, exportarPdfReporte } from "@/lib/utilidades/exportar";
import {
  emitirComprobanteFiscal,
  generarReporteCierreCaja,
  generarReporteParcialCierreCaja,
} from "@/lib/fiscal/servicioFacturacion";
import { toast } from "sonner";
import { useSesion } from "@/context/SesionContext";
import Tarjeta from "@/components/ui/Tarjeta";
import ModalReciboAbono from "@/components/modules/deudores/ModalReciboAbono";
import { listarAbonosConContexto } from "@/lib/db/repositorios";
import { imprimirReciboAbono } from "@/lib/utilidades/impresora";
import Boton from "@/components/ui/Boton";
import Entrada from "@/components/ui/Entrada";
import { listarImpresiones } from "@/lib/db/impresiones";
import { resumirRecargas } from "@/lib/utilidades/recargas";
import { resumirImpresiones, etiquetaTipoImpresion, etiquetaModoImpresion, etiquetaEstadoImpresion } from "@/lib/utilidades/impresiones";
import Etiqueta from "@/components/ui/Etiqueta";
import EstadoVacio from "@/components/ui/EstadoVacio";
import ModalDetalleMetrica from "@/components/ui/ModalDetalleMetrica";
import ModalFactura from "@/components/modules/pos/ModalFactura";
import ModalTicket from "@/components/modules/pos/ModalTicket";
import ModalGestionFactura from "@/components/modules/fiscal/ModalGestionFactura";
import ModalAccionTicket from "@/components/modules/fiscal/ModalAccionTicket";

export default function Fiscalidad() {
  const { perfil } = useSesion();
  const ventas = useLiveQuery(() => (db ? db.ventas.toArray() : []), [], []) || [];
  const facturas = useLiveQuery(
    () => (db ? db.facturasFiscales.orderBy("fecha").reverse().toArray() : []),
    [],
    []
  ) || [];

  const compras = useLiveQuery(() => (db ? db.compras.orderBy("fecha").reverse().toArray() : []), [], []) || [];
  const recargas = useLiveQuery(() => (db ? db.recargas.toArray() : []), [], []) || [];
  const impresiones = useLiveQuery(() => listarImpresiones(), [], []) || [];
  const [tabFiscal, setTabFiscal] = useState("ventas");
  const [subTabDeudas, setSubTabDeudas] = useState("recibos");
  const [reciboDetalle, setReciboDetalle] = useState(null);

  const abonos = useLiveQuery(() => (db ? db.abonos.toArray() : []), [], []) || [];
  const abonosContexto = useLiveQuery(() => listarAbonosConContexto(), [], []) || [];
  const deudas = useLiveQuery(() => (db ? db.deudas.toArray() : []), [], []) || [];
  const clientes = useLiveQuery(() => (db ? db.clientes.toArray() : []), [], []) || [];
  const ajustesLocales = useLiveQuery(
    () => (db ? db.ajustes.toArray() : []),
    [],
    []
  ) || [];

  const ajusteIva = useLiveQuery(
    () => (db ? db.ajustes.get(CLAVES_AJUSTES.IVA_ACTIVO) : null),
    [],
    null
  );
  const ivaActivo = ajusteIva?.valor === true;

  const hoy = fechaLocalISO();
  const inicioMes = fechaLocalISO(new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const [fechaInicio, setFechaInicio] = useState(inicioMes);
  const [fechaFin, setFechaFin] = useState(hoy);
  const [horaInicio, setHoraInicio] = useState("00:00");
  const [horaFin, setHoraFin] = useState("23:59");
  const [emitiendo, setEmitiendo] = useState(false);
  const [nivelFiscal, setNivelFiscal] = useState("B");
  const [detalleMetrica, setDetalleMetrica] = useState(null);
  const [facturaDetalle, setFacturaDetalle] = useState(null);
  const [ticketVenta, setTicketVenta] = useState(null);
  const [ventaGestion, setVentaGestion] = useState(null);
  const [accionTicket, setAccionTicket] = useState(null);
  const [comprasAbiertas, setComprasAbiertas] = useState(false);

  const ajustesMap = useMemo(
    () =>
      ajustesLocales.reduce((acumulado, fila) => {
        acumulado[fila.clave] = fila.valor;
        return acumulado;
      }, {}),
    [ajustesLocales]
  );

  const cierre = useMemo(
    () =>
      calcularCierreCaja({
        ventas,
        compras,
        abonos,
        ajustes: ajustesMap,
        desde: fechaInicio,
        hasta: fechaFin,
      }),
    [ventas, compras, abonos, ajustesMap, fechaInicio, fechaFin]
  );

  function aplicarPeriodo(periodo) {
    const actual = new Date();
    if (periodo === "todo") {
      setFechaInicio("");
      setFechaFin("");
      setHoraInicio("00:00");
      setHoraFin("23:59");
      return;
    }
    if (periodo === "hoy") {
      setFechaInicio(hoy);
      setFechaFin(hoy);
      setHoraInicio("00:00");
      setHoraFin("23:59");
      return;
    }
    if (periodo === "semana") {
      const inicioSemana = new Date(actual);
      const dia = inicioSemana.getDay();
      const diferencia = dia === 0 ? 6 : dia - 1;
      inicioSemana.setDate(inicioSemana.getDate() - diferencia);
      setFechaInicio(fechaLocalISO(inicioSemana));
      setFechaFin(hoy);
      setHoraInicio("00:00");
      setHoraFin("23:59");
      return;
    }
    if (periodo === "mes") {
      setFechaInicio(fechaLocalISO(new Date(actual.getFullYear(), actual.getMonth(), 1)));
      setFechaFin(hoy);
      setHoraInicio("00:00");
      setHoraFin("23:59");
      return;
    }
  }

  const desdeIso = fechaInicio ? `${fechaInicio}T${horaInicio || "00:00"}:00` : "";
  const hastaIso = fechaFin ? `${fechaFin}T${horaFin || "23:59"}:59` : "";

  const ventasFiltradas = useMemo(() => {
    return ventas.filter((v) => {
      if (!v.fecha) return true;
      const f = v.fecha;
      if (desdeIso && f < desdeIso) return false;
      if (hastaIso && f > hastaIso) return false;
      return true;
    });
  }, [ventas, desdeIso, hastaIso]);

  const facturasFiltradas = useMemo(() => {
    return facturas.filter((f) => {
      if (!f.fecha) return true;
      const fc = f.fecha;
      if (desdeIso && fc < desdeIso) return false;
      if (hastaIso && fc > hastaIso) return false;
      return true;
    });
  }, [facturas, desdeIso, hastaIso]);

  const comprasFiltradas = useMemo(() => {
    return compras.filter((compra) => {
      if (!compra.fecha) return true;
      const fc = compra.fecha;
      if (desdeIso && fc < desdeIso) return false;
      if (hastaIso && fc > hastaIso) return false;
      return true;
    });
  }, [compras, desdeIso, hastaIso]);

  const resumenCompras = useMemo(() => resumirCompras(comprasFiltradas), [comprasFiltradas]);

  const recargasFiltradas = useMemo(() => {
    return recargas.filter((r) => {
      if (!r.fecha) return true;
      const f = r.fecha;
      if (desdeIso && f < desdeIso) return false;
      if (hastaIso && f > hastaIso) return false;
      return true;
    });
  }, [recargas, desdeIso, hastaIso]);

  const impresionesFiltradas = useMemo(() => {
    return impresiones.filter((i) => {
      if (!i.fecha) return true;
      const f = i.fecha;
      if (desdeIso && f < desdeIso) return false;
      if (hastaIso && f > hastaIso) return false;
      return true;
    });
  }, [impresiones, desdeIso, hastaIso]);

  useEffect(() => {
    reconciliarFacturasFiscalesFaltantes().catch(() => null);
  }, [ventas.length]);

  const resumenRecargasPeriodo = useMemo(() => resumirRecargas(recargasFiltradas), [recargasFiltradas]);
  const resumenImpresionesPeriodo = useMemo(() => resumirImpresiones(impresionesFiltradas), [impresionesFiltradas]);

  const abonosFiltrados = useMemo(() => {
    return abonosContexto.filter((abono) => {
      if (!abono.fecha) return false;
      const fecha = abono.fecha;
      if (desdeIso && fecha < desdeIso) return false;
      if (hastaIso && fecha > hastaIso) return false;
      return true;
    });
  }, [abonosContexto, desdeIso, hastaIso]);

  const mapaClientes = useMemo(() => clientes.reduce((acc, c) => { acc[c.id] = c; return acc; }, {}), [clientes]);

  const deudasSaldadasFiltradas = useMemo(() => {
    return deudas.filter((deuda) => {
      if (deuda.estado !== "pagada") return false;
      const referencia = deuda.fechaUltimoAbono || deuda.actualizadoEn || deuda.fecha;
      if (!referencia) return false;
      if (desdeIso && referencia < desdeIso) return false;
      if (hastaIso && referencia > hastaIso) return false;
      return true;
    }).map((deuda) => ({
      ...deuda,
      cliente: mapaClientes[deuda.clienteId] || null,
      abonos: abonosContexto.filter((a) => a.deudaId === deuda.id),
    })).sort((a,b)=> String(b.fechaUltimoAbono||b.actualizadoEn||"").localeCompare(String(a.fechaUltimoAbono||a.actualizadoEn||"")));
  }, [deudas, abonosContexto, mapaClientes, desdeIso, hastaIso]);
  const ventasPorId = useMemo(
    () => new Map(ventas.map((venta) => [venta.id, venta])),
    [ventas]
  );

  const ventasValidas = useMemo(
    () => ventasFiltradas.filter((venta) => esComprobanteFiscal(venta)),
    [ventasFiltradas]
  );
  const facturasValidas = useMemo(
    () =>
      facturasFiltradas.filter((factura) => {
        if (!factura.ventaId) return true;
        const venta = ventasPorId.get(factura.ventaId);
        return !venta || esVentaEnAnalisis(venta);
      }),
    [facturasFiltradas, ventasPorId]
  );
  const facturasPorVentaId = useMemo(() => {
    const mapa = new Map();
    facturas.forEach((factura) => {
      if (!factura?.ventaId) return;
      const actual = mapa.get(factura.ventaId);
      if (!actual || String(factura.fecha || "") >= String(actual.fecha || "")) {
        mapa.set(factura.ventaId, factura);
      }
    });
    return mapa;
  }, [facturas]);

  const documentosFiscales = useMemo(
    () =>
      ventasValidas
        .map((venta) => {
          const factura = facturasPorVentaId.get(venta.id);
          return {
            ...(factura || {}),
            ...venta,
            ventaId: venta.id,
            facturaId: factura?.id || null,
            numeroFactura: venta.numeroFactura || factura?.numeroFactura || null,
            numeroControl: factura?.numeroControl || null,
            fecha: venta.fecha || factura?.fecha || null,
            tipo: factura?.tipo || "venta",
            estadoFiscal: factura?.estado || (factura ? "emitido" : "sin_comprobante"),
            baseImponibleVes: Number(venta.baseVes || factura?.baseImponibleVes || 0),
            baseImponibleUsd: Number(venta.baseUsd || factura?.baseImponibleUsd || 0),
            totalFiscalVes: Number(factura?.totalVes || venta.totalVes || 0),
            totalFiscalUsd: Number(factura?.totalUsd || venta.totalUsd || 0),
          };
        })
        .sort((a, b) => String(b.fecha || "").localeCompare(String(a.fecha || ""))),
    [ventasValidas, facturasPorVentaId]
  );
  const ventasSinComprobante = useMemo(
    () => documentosFiscales.filter((d) => d.estadoFiscal === "sin_comprobante").length,
    [documentosFiscales]
  );

  const resumen = useMemo(() => resumirFacturacion(ventasValidas), [ventasValidas]);
  const resumenComprobantes = useMemo(
    () => resumirComprobantesFiscales(facturasValidas),
    [facturasValidas]
  );
  const resumenFiscal = resumen;
  const periodoTexto = `${fechaInicio || "Inicio"} al ${fechaFin || "Hoy"}`;

  const filasReporte = useMemo(
    () =>
      documentosFiscales.map((documento) => [
        documento.numeroFactura || "S/N",
        documento.fecha ? documento.fecha.slice(0, 10) : "",
        documento.tipo || "venta",
        documento.estadoFiscal === "sin_comprobante"
          ? "venta sin comprobante"
          : documento.estadoFiscal || documento.estado || "completada",
        `${Number(documento.baseImponibleVes || 0).toFixed(2)} VES`,
        `${Number(documento.ivaVes || 0).toFixed(2)} VES`,
        `${Number(documento.totalVes || documento.totalFiscalVes || 0).toFixed(2)} VES`,
        `${Number(documento.baseImponibleUsd || 0).toFixed(2)} USD`,
        `${Number(documento.ivaUsd || 0).toFixed(2)} USD`,
        `${Number(documento.totalUsd || documento.totalFiscalUsd || 0).toFixed(2)} USD`,
      ]),
    [documentosFiscales]
  );

  const resumenReporte = useMemo(
    () => [
      ["Período fiscal consultado", periodoTexto],
      ["Ventas cobradas (VES)", Number(cierre.cobradoVes || 0).toFixed(2)],
      ["IVA débito fiscal (VES)", Number(cierre.ivaDebitoVes || 0).toFixed(2)],
      ["IVA crédito compras (VES)", Number(cierre.ivaCreditoVes || 0).toFixed(2)],
      ["IVA neto estimado (VES)", Number(cierre.ivaNetoVes || 0).toFixed(2)],
      ["Reservas fiscales (VES)", Number(cierre.reservasVes || 0).toFixed(2)],
      ["Disponible estimado (VES)", Number(cierre.disponibleVes || 0).toFixed(2)],
      ["Comprobantes válidos", String(resumenFiscal.totalComprobantes)],
      [
        "Comprobantes anulados",
        String(resumenFiscal.anuladas ?? 0),
      ],
      ["Base imponible (VES)", Number(resumenFiscal.baseImponibleVes || 0).toFixed(2)],
      ["Base imponible (USD ref.)", Number(resumenFiscal.baseImponibleUsd || 0).toFixed(2)],
      ["IVA (VES)", Number(resumenFiscal.ivaVes || 0).toFixed(2)],
      ["IVA (USD ref.)", Number(resumenFiscal.ivaUsd || 0).toFixed(2)],
      ["Total facturado (VES, IVA+IGTF)", Number(resumenFiscal.totalVes || 0).toFixed(2)],
      ["Total facturado (USD ref., IVA+IGTF)", Number(resumenFiscal.totalUsd || 0).toFixed(2)],
      ["IGTF (VES)", Number(resumenFiscal.igtfVes || 0).toFixed(2)],
      ["IGTF (USD ref.)", Number(resumenFiscal.igtfUsd || 0).toFixed(2)],
      ["Cargo por punto (VES)", Number(resumenFiscal.cargoPuntoVes || 0).toFixed(2)],
      ["Cargo por punto (USD ref.)", Number(resumenFiscal.cargoPuntoUsd || 0).toFixed(2)],
      ["Retenciones ISLR (VES)", Number(resumenFiscal.retencionesVes || 0).toFixed(2)],
      ["Retenciones ISLR (USD ref.)", Number(resumenFiscal.retencionesUsd || 0).toFixed(2)],
      ["Total compras (VES)", Number(resumenCompras.totalVes || 0).toFixed(2)],
      ["Base imponible compras (VES)", Number(resumenCompras.baseImponibleVes || 0).toFixed(2)],
      ["IVA compras (VES)", Number(resumenCompras.ivaVes || 0).toFixed(2)],
      ["Total compras (USD ref.)", Number(resumenCompras.totalUsd || 0).toFixed(2)],
    ],
    [periodoTexto, resumenFiscal, resumenCompras, cierre]
  );

  const notasFiscales = useMemo(
    () => [
      "Este reporte es una base de trabajo para la declaración de ISLR; no sustituye la declaración definitiva ni la asesoría de un contador público.",
      "Complete y respalde: inventario inicial, compras del período, inventario final, gastos operativos deducibles y no deducibles, retenciones de ISLR y anticipos.",
      "Verifique que no falten comprobantes, notas de débito o crédito y facturas anuladas dentro del período fiscal seleccionado.",
      "Conserve los soportes digitales o físicos de ventas, compras, gastos, retenciones y tasas de cambio utilizadas.",
      "El cargo por punto se informa como gasto financiero del negocio; no forma parte de la base imponible ni del IVA.",
      "Reporte principal en VES. Los montos en USD se incluyen como referencia; documente la tasa BCV aplicada y el criterio contable usado.",
      "Revise el marco legal vigente del SENIAT para personas jurídicas antes de presentar la declaración.",
    ],
    []
  );

  const resumenExcel = resumenReporte.map(([Indicador, Valor]) => ({ Indicador, Valor }));
  const comprasExcel = comprasFiltradas.map((compra) => ({
    "Comprobante": compra.numeroFactura || compra.codigo || "Compra local",
    "Fecha": compra.fecha || "",
    "Tipo": compra.tipo || "compra",
    "Base imponible (VES)": compra.baseImponibleVes || 0,
    "IVA (VES)": compra.ivaVes || 0,
    "Total (VES)": compra.totalVes || 0,
    "Base imponible (USD)": compra.baseImponibleUsd || 0,
    "IVA (USD)": compra.ivaUsd || 0,
    "Total (USD)": compra.totalUsd || 0,
  }));
  const requisitosExcel = [
    { "Dato requerido": "Inventario inicial", "Estado": "Pendiente de completar", "Soporte": "Conteo o libro de inventario" },
    { "Dato requerido": "Compras del período", "Estado": "Incluidas en este reporte", "Soporte": "Facturas y comprobantes de compra" },
    { "Dato requerido": "Inventario final", "Estado": "Pendiente de completar", "Soporte": "Conteo físico al cierre" },
    { "Dato requerido": "Gastos operativos deducibles", "Estado": "Pendiente de completar", "Soporte": "Facturas, recibos y nómina" },
    { "Dato requerido": "Gastos no deducibles", "Estado": "Pendiente de completar", "Soporte": "Soportes contables separados" },
    { "Dato requerido": "Retenciones de ISLR y anticipos", "Estado": "Verificar según comprobantes", "Soporte": "Comprobantes de retención" },
    { "Dato requerido": "Notas de débito/crédito y anuladas", "Estado": "Verificar en el período", "Soporte": "Comprobantes emitidos/anulados" },
    { "Dato requerido": "Criterio de moneda y tasa BCV", "Estado": "Definir y documentar", "Soporte": "Histórico de tasas aplicadas" },
  ];

  async function emitirComprobante(venta, nivel = "B") {
    if (!venta) {
      toast.error("Selecciona una venta para emitir el comprobante fiscal.");
      return;
    }
    setEmitiendo(true);
    try {
      const resultado = await emitirComprobanteFiscal({
        venta,
        tipo: venta.tipo || "venta",
        nivel,
        datosMaquina: { registro: "MAQ-0001" },
      });
      toast.success(`Comprobante fiscal emitido (${nivel}). Control: ${resultado.numeroControl}`);
    } catch (error) {
      toast.error(error.message || "No se pudo emitir el comprobante fiscal.");
    } finally {
      setEmitiendo(false);
    }
  }

  async function generarCierreCaja() {
    try {
      const reporte = await generarReporteCierreCaja();
      toast.success(
        `Reporte Z generado. Comprobantes: ${reporte.totalComprobantes}. Total USD: ${reporte.totalUsd}.`
      );
    } catch (error) {
      toast.error(error.message || "No se pudo generar el reporte Z.");
    }
  }

  async function generarParcialCierreCaja() {
    try {
      const reporte = await generarReporteParcialCierreCaja();
      toast.success(
        `Reporte X generado. Comprobantes: ${reporte.totalComprobantes}. Total USD: ${reporte.totalUsd}.`
      );
    } catch (error) {
      toast.error(error.message || "No se pudo generar el reporte X.");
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

  async function resolverVentaDocumento(documento) {
    if (!documento) return null;
    if (Array.isArray(documento.items)) return documento;
    if (documento.ventaId && db) {
      return (await db.ventas.get(documento.ventaId)) || null;
    }
    return null;
  }

  async function abrirDetalleFactura(documento) {
    try {
      const venta = await resolverVentaDocumento(documento);
      if (!venta) {
        toast.error("No se encontró la venta asociada a este comprobante.");
        return;
      }
      setFacturaDetalle(venta);
    } catch (error) {
      toast.error(error.message || "No se pudo abrir el detalle de la factura.");
    }
  }

  async function abrirTicketFactura(documento) {
    try {
      const venta = await resolverVentaDocumento(documento);
      if (!venta) {
        toast.error("No se encontró la venta asociada a este comprobante.");
        return;
      }
      setTicketVenta(venta);
    } catch (error) {
      toast.error(error.message || "No se pudo abrir el ticket.");
    }
  }

  async function abrirGestion(documento) {
    try {
      const venta = await resolverVentaDocumento(documento);
      if (!venta) {
        toast.error("No se encontró la venta asociada a este comprobante.");
        return;
      }
      if (venta.estado !== "completada") {
        toast.error("Solo se pueden gestionar ventas completadas.");
        return;
      }
      setVentaGestion(venta);
    } catch (error) {
      toast.error(error.message || "No se pudo abrir la gestión de la factura.");
    }
  }

  async function abrirAccionTicket(documento, accion) {
    try {
      const venta = await resolverVentaDocumento(documento);
      if (!venta) {
        toast.error("No se encontró la venta asociada a este comprobante.");
        return;
      }
      if (venta.estado !== "completada") {
        toast.error("Solo se pueden cancelar o eliminar ventas completadas.");
        return;
      }
      setAccionTicket({ accion, venta });
    } catch (error) {
      toast.error(error.message || "No se pudo abrir la acción del ticket.");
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

  const generarPdfFiscal = async (mensajeExito) => {
    try {
      if (filasReporte.length === 0) {
        toast.error("No hay datos para exportar en el rango seleccionado.");
        return;
      }

      await exportarPdfReporte({
        titulo: `Declaración Fiscal y Tributaria (${periodoTexto})`,
        columnas: [
          "Comprobante",
          "Fecha",
          "Tipo",
          "Estado",
          "Base (VES)",
          "IVA (VES)",
          "Total (VES)",
          "Base (USD)",
          "IVA (USD)",
          "Total (USD)",
        ],
        filas: filasReporte,
        resumen: resumenReporte,
        notas: notasFiscales,
        orientacion: "landscape",
        nombreArchivo: `Declaracion_Fiscal_${fechaInicio || "inicio"}_al_${fechaFin || "hoy"}.pdf`,
        negocio: {
          nombre: perfil?.nombreNegocio || null,
          rif: perfil?.rif || null,
          direccion: perfil?.direccion || null,
          zonaPostal: perfil?.zonaPostal || null,
        },
      });
      toast.success(mensajeExito);
    } catch (error) {
      console.error(error);
      toast.error("Error al generar el reporte fiscal.");
    }
  };

  const imprimirSeniat = () =>
    generarPdfFiscal("Reporte fiscal generado para imprimir.");

  const exportarExcelSeniat = () => {
    try {
      if (filasReporte.length === 0) {
        toast.error("No hay datos para exportar en el rango seleccionado.");
        return;
      }

      const datosExportar = documentosFiscales.map((documento) => ({
        "Comprobante": documento.numeroFactura || documento.codigo || "S/N",
        "Fecha": documento.fecha || "",
        "Tipo": documento.tipo || "venta",
        "Estado":
          documento.estadoFiscal === "sin_comprobante"
            ? "venta sin comprobante"
            : documento.estadoFiscal || documento.estado || "completada",
        "Base (VES)": documento.baseImponibleVes || 0,
        "IVA (VES)": documento.ivaVes || 0,
        "Total (VES)": documento.totalVes || documento.totalFiscalVes || 0,
        "Base (USD)": documento.baseImponibleUsd || 0,
        "IVA (USD)": documento.ivaUsd || 0,
        "Total (USD)": documento.totalUsd || documento.totalFiscalUsd || 0,
      }));

      exportarExcelReporte(
        datosExportar,
        "Comprobantes",
        `Declaracion_Fiscal_${fechaInicio || "inicio"}_al_${fechaFin || "hoy"}.xlsx`,
        [
          { nombre: "Resumen", datos: resumenExcel },
          { nombre: "Compras", datos: comprasExcel },
          { nombre: "Requisitos_ISLR", datos: requisitosExcel },
        ]
      );
      toast.success("Excel fiscal generado con resumen, comprobantes y compras.");
    } catch (error) {
      console.error(error);
      toast.error("Error al exportar Excel.");
    }
  };

  const exportarPdfSeniat = () =>
    generarPdfFiscal("Reporte PDF para declaración generado exitosamente.");

  return (
    <div className="space-y-4">
      {/* Filtro de fechas y horas */}
      <Tarjeta className="p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <p className="text-xs font-bold uppercase tracking-wider text-[var(--texto-suave)]">
            📅 Rango de Fechas y Horas (Facturación)
          </p>
          <div className="flex flex-wrap items-center gap-1.5">
            <Boton variante="secundario" tamano="sm" onClick={() => aplicarPeriodo("hoy")}>
              Hoy
            </Boton>
            <Boton variante="secundario" tamano="sm" onClick={() => aplicarPeriodo("semana")}>
              Semana
            </Boton>
            <Boton variante="secundario" tamano="sm" onClick={() => aplicarPeriodo("mes")}>
              Este Mes
            </Boton>
            <Boton variante="secundario" tamano="sm" onClick={() => aplicarPeriodo("todo")}>
              Todo
            </Boton>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          {/* Calendario / Fecha e Hora Inicial a la izquierda */}
          <div className="rounded-2xl border border-[var(--borde)] bg-[var(--superficie-2)] p-3 space-y-2">
            <span className="text-[11px] font-bold uppercase tracking-wide text-[var(--primario)] block">
              👈 Fecha y Hora Inicial
            </span>
            <div className="grid grid-cols-[1fr_auto] gap-2">
              <div>
                <label className="text-[10px] font-semibold text-[var(--texto-tenue)] block mb-0.5">Fecha</label>
                <Entrada
                  type="date"
                  value={fechaInicio}
                  max={fechaFin}
                  onChange={(e) => setFechaInicio(e.target.value)}
                  aria-label="Fecha inicial"
                />
              </div>
              <div>
                <label className="text-[10px] font-semibold text-[var(--texto-tenue)] block mb-0.5">Hora</label>
                <Entrada
                  type="time"
                  value={horaInicio}
                  onChange={(e) => setHoraInicio(e.target.value)}
                  aria-label="Hora inicial"
                  className="w-28"
                />
              </div>
            </div>
          </div>

          {/* Calendario / Fecha e Hora Final a la derecha */}
          <div className="rounded-2xl border border-[var(--borde)] bg-[var(--superficie-2)] p-3 space-y-2">
            <span className="text-[11px] font-bold uppercase tracking-wide text-[var(--primario)] block">
              👉 Fecha y Hora Final
            </span>
            <div className="grid grid-cols-[1fr_auto] gap-2">
              <div>
                <label className="text-[10px] font-semibold text-[var(--texto-tenue)] block mb-0.5">Fecha</label>
                <Entrada
                  type="date"
                  value={fechaFin}
                  min={fechaInicio}
                  onChange={(e) => setFechaFin(e.target.value)}
                  aria-label="Fecha final"
                />
              </div>
              <div>
                <label className="text-[10px] font-semibold text-[var(--texto-tenue)] block mb-0.5">Hora</label>
                <Entrada
                  type="time"
                  value={horaFin}
                  onChange={(e) => setHoraFin(e.target.value)}
                  aria-label="Hora final"
                  className="w-28"
                />
              </div>
            </div>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[var(--borde)] pt-3">
          <Boton variante="secundario" onClick={imprimirSeniat}>
            <Printer className="h-4 w-4" />
            Imprimir
          </Boton>
          <Boton variante="secundario" onClick={exportarExcelSeniat} className="inline-flex items-center gap-2">
            <Download className="h-4 w-4" />
            Exportar Excel (Tributario)
          </Boton>
          <Boton variante="primario" onClick={exportarPdfSeniat} className="inline-flex items-center gap-2">
            <FileText className="h-4 w-4" />
            Exportar PDF (Tributario)
          </Boton>
        </div>
      </Tarjeta>

      <Tarjeta className="overflow-hidden p-0">
        <div className="bg-[var(--primario-suave)] px-4 py-4 sm:px-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wide text-[var(--primario-fuerte)]">
                Facturación/Cierre de Caja · {periodoTexto}
              </p>
              <p className="mt-1 text-3xl font-bold tracking-tight text-[var(--primario-fuerte)]">
                {formatearVes(cierre.disponibleVes)}
              </p>
              <p className="text-xs font-semibold text-[var(--primario-fuerte)]/80">
                Disponible estimado · {formatearUsd(cierre.disponibleUsd)}
              </p>
            </div>
            <div className="text-left text-[11px] font-semibold text-[var(--primario-fuerte)]/80 sm:text-right">
              <p>{cierre.totalVentas} venta(s) en el período</p>
              <p>{cierre.abonosPeriodo.length} abono(s) recibido(s)</p>
              <p>{cierre.totalCompras} compra(s) registrada(s)</p>
            </div>
          </div>
        </div>
        <div className="grid gap-0 sm:grid-cols-2 xl:grid-cols-4">
          <div className="border-b border-[var(--borde)] p-4 xl:border-b-0 xl:border-r">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-[var(--texto-suave)]">
              Ventas cobradas
            </p>
            <p className="mt-1 text-lg font-bold">{formatearVes(cierre.cobradoVes)}</p>
            <p className="text-[10px] text-[var(--texto-tenue)]">
              {formatearUsd(cierre.cobradoUsd)} · contado + abonos
            </p>
          </div>
          <div className="border-b border-[var(--borde)] p-4 xl:border-b-0 xl:border-r">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-[var(--texto-suave)]">
              IVA débito
            </p>
            <p className="mt-1 text-lg font-bold">
              {ivaActivo ? formatearVes(cierre.ivaDebitoVes) : "IVA desactivado"}
            </p>
            <p className="text-[10px] text-[var(--texto-tenue)]">
              {ivaActivo ? `Ventas · ${formatearUsd(cierre.ivaDebitoUsd)}` : "IVA desactivado en Configuración"}
            </p>
          </div>
          <div className="border-b border-[var(--borde)] p-4 sm:border-r xl:border-b-0">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-[var(--texto-suave)]">
              IVA crédito
            </p>
            <p className="mt-1 text-lg font-bold">
              {ivaActivo ? formatearVes(cierre.ivaCreditoVes) : "IVA desactivado"}
            </p>
            <p className="text-[10px] text-[var(--texto-tenue)]">
              {ivaActivo ? `Compras · ${formatearUsd(cierre.ivaCreditoUsd)}` : "IVA desactivado en Configuración"}
            </p>
          </div>
          <div className="p-4">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-[var(--texto-suave)]">
              Reservas fiscales
            </p>
            <p className="mt-1 text-lg font-bold text-[var(--advertencia)]">
              {formatearVes(cierre.reservasVes)}
            </p>
            <p className="text-[10px] text-[var(--texto-tenue)]">
              IVA neto:{" "}
              {ivaActivo ? formatearVes(cierre.ivaNetoVes) : "IVA desactivado"} ·{" "}
              {ivaActivo ? formatearUsd(cierre.ivaNetoUsd) : "IVA desactivado en Configuración"}
            </p>
          </div>
        </div>
        {cierre.porMetodo?.length ? (
          <div className="border-t border-[var(--borde)] px-4 py-3">
            <p className="mb-2 text-[10px] font-semibold uppercase tracking-wide text-[var(--texto-suave)]">
              Cobros por método
            </p>
            <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
              {cierre.porMetodo.map((metodo) => (
                <div
                  key={metodo.metodo}
                  className="flex items-center justify-between gap-2 rounded-xl border border-[var(--borde)] bg-[var(--superficie-2)] px-3 py-2"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold">{metodo.etiqueta}</p>
                    <p className="text-[10px] text-[var(--texto-tenue)]">
                      {metodo.cantidad} cobro(s)
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs font-bold">
                      {formatearVes(metodo.cobradoVes)}
                    </p>
                    <p className="text-[10px] text-[var(--texto-tenue)]">
                      {formatearUsd(metodo.cobradoUsd)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : null}
        <div className="border-t border-[var(--borde)] px-4 py-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-semibold text-[var(--texto-suave)]">
              Detalle de reservas:
            </span>
            {cierre.reservas.map((reserva) => {
              const nombre =
                reserva.clave === "iva"
                  ? "IVA"
                  : reserva.clave === "islr"
                    ? "ISLR"
                    : "Municipal";
              return (
                <Etiqueta
                  key={reserva.clave}
                  variante={reserva.activa ? "advertencia" : "neutra"}
                >
                  {nombre}: {reserva.activa ? `${reserva.porcentaje}%` : "inactiva"} ·{" "}
                  {formatearVes(reserva.montoVes)}
                </Etiqueta>
              );
            })}
          </div>
          <p className="mt-2 text-[10px] text-[var(--texto-tenue)]">
            Las ventas a crédito sin abonos no se suman a la caja. Configure las reservas en
            Configuración para ajustar el disponible estimado.
          </p>
        </div>
      </Tarjeta>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Tarjeta
          as="button"
          type="button"
          onClick={() =>
            setDetalleMetrica({
              titulo: "Comprobantes fiscales",
              descripcion: "Documentos válidos y anulados incluidos en el período consultado.",
              resumen: [
                { etiqueta: "Válidos", valor: String(resumenFiscal.totalComprobantes) },
                { etiqueta: "Anulados", valor: String(resumenFiscal.anuladas ?? 0) },
                {
                  etiqueta: "Por tipo",
                  valor: Object.entries(resumenFiscal.porTipo || {})
                    .map(([tipo, cantidad]) => `${tipo}: ${cantidad}`)
                    .join(" · ") || "Sin registros",
                },
              ],
            })
          }
          className="p-4 text-left transition hover:-translate-y-0.5 hover:border-[var(--primario)]/40 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primario)]/40"
        >
          <p className="text-[10px] font-semibold uppercase tracking-wide text-[var(--texto-suave)]">
            Comprobantes / Ventas
          </p>
          <p className="mt-1 text-2xl font-bold">{resumenFiscal.totalComprobantes}</p>
          <p className="mt-1 text-[10px] text-[var(--primario)]">Ver detalle</p>
        </Tarjeta>
        <Tarjeta
          as="button"
          type="button"
          onClick={() =>
            setDetalleMetrica({
              titulo: "Base imponible",
              descripcion: "Monto base de los comprobantes válidos del período.",
              resumen: [
                {
                  etiqueta: "Base en VES",
                  valor: `${Number(resumenFiscal.baseImponibleVes || 0).toLocaleString("es-VE", { maximumFractionDigits: 2 })} VES`,
                },
                {
                  etiqueta: "Base en USD ref.",
                  valor: `${Number(resumenFiscal.baseImponibleUsd || 0).toLocaleString("es-VE", { maximumFractionDigits: 2 })} USD`,
                },
                { etiqueta: "Tipo de IVA", valor: `${resumenFiscal.tipoIva}%` },
              ],
            })
          }
          className="p-4 text-left transition hover:-translate-y-0.5 hover:border-[var(--primario)]/40 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primario)]/40"
        >
          <p className="text-[10px] font-semibold uppercase tracking-wide text-[var(--texto-suave)]">
            Base imponible
          </p>
          <p className="mt-1 text-xl font-bold">
            {Number(resumenFiscal.baseImponibleVes || 0).toLocaleString("es-VE", { maximumFractionDigits: 2 })} VES
          </p>
          <p className="text-[10px] text-[var(--texto-tenue)]">
            {Number(resumenFiscal.baseImponibleUsd || 0).toLocaleString("es-VE", { maximumFractionDigits: 2 })} USD
          </p>
          <p className="mt-1 text-[10px] text-[var(--primario)]">Ver detalle</p>
        </Tarjeta>
        <Tarjeta
          as="button"
          type="button"
          onClick={() =>
            setDetalleMetrica({
              titulo: "IVA del período",
              descripcion: ivaActivo
                ? "IVA acumulado de los comprobantes válidos del período."
                : "El IVA está desactivado en Configuración.",
              resumen: [
                {
                  etiqueta: "IVA en VES",
                  valor: `${Number(resumenFiscal.ivaVes || 0).toLocaleString("es-VE", { maximumFractionDigits: 2 })} VES`,
                },
                {
                  etiqueta: "IVA en USD ref.",
                  valor: `${Number(resumenFiscal.ivaUsd || 0).toLocaleString("es-VE", { maximumFractionDigits: 2 })} USD`,
                },
                {
                  etiqueta: "Estado del IVA",
                  valor: ivaActivo ? `Activo (${PORCENTAJE_IVA}%)` : "Desactivado",
                },
              ],
            })
          }
          className="p-4 text-left transition hover:-translate-y-0.5 hover:border-[var(--primario)]/40 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primario)]/40"
        >
          <p className="text-[10px] font-semibold uppercase tracking-wide text-[var(--texto-suave)]">
            {ivaActivo ? `IVA (${PORCENTAJE_IVA}%)` : "IVA desactivado"}
          </p>
          <p className="mt-1 text-xl font-bold">
            {Number(resumenFiscal.ivaVes || 0).toLocaleString("es-VE", { maximumFractionDigits: 2 })} VES
          </p>
          <p className="text-[10px] text-[var(--texto-tenue)]">
            {ivaActivo
              ? `${Number(resumenFiscal.ivaUsd || 0).toLocaleString("es-VE", { maximumFractionDigits: 2 })} USD`
              : "El IVA está desactivado en Configuración"}
          </p>
          <p className="mt-1 text-[10px] text-[var(--primario)]">Ver detalle</p>
        </Tarjeta>
        <Tarjeta
          as="button"
          type="button"
          onClick={() =>
            setDetalleMetrica({
              titulo: "Total imponible",
              descripcion: "Total facturado en los comprobantes válidos del período.",
              resumen: [
                {
                  etiqueta: "Total en VES",
                  valor: `${Number(resumenFiscal.totalVes || 0).toLocaleString("es-VE", { maximumFractionDigits: 2 })} VES`,
                },
                {
                  etiqueta: "Total en USD ref.",
                  valor: `${Number(resumenFiscal.totalUsd || 0).toLocaleString("es-VE", { maximumFractionDigits: 2 })} USD`,
                },
                { etiqueta: "IGTF en VES", valor: `${Number(resumenFiscal.igtfVes || 0).toLocaleString("es-VE", { maximumFractionDigits: 2 })} VES` },
              ],
            })
          }
          className="p-4 text-left transition hover:-translate-y-0.5 hover:border-[var(--primario)]/40 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primario)]/40"
        >
          <p className="text-[10px] font-semibold uppercase tracking-wide text-[var(--texto-suave)]">
            Total imponible
          </p>
          <p className="mt-1 text-xl font-bold">
            {Number(resumenFiscal.totalVes || 0).toLocaleString("es-VE", { maximumFractionDigits: 2 })} VES
          </p>
          <p className="text-[10px] text-[var(--texto-tenue)]">
            {Number(resumenFiscal.totalUsd || 0).toLocaleString("es-VE", { maximumFractionDigits: 2 })} USD
          </p>
          <p className="mt-1 text-[10px] text-[var(--primario)]">Ver detalle</p>
        </Tarjeta>
      </div>

      <Tarjeta className="p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold">Base para declaración ISLR</h3>
            <p className="mt-1 text-[11px] text-[var(--texto-suave)]">
              El reporte PDF y Excel ya incluye período, comprobantes, IVA, compras y retenciones.
              Complete los datos pendientes antes de declarar.
            </p>
          </div>
          <Boton
            variante="secundario"
            onClick={() =>
              setDetalleMetrica({
                titulo: "Checklist para declaración ISLR",
                descripcion: "Datos que debes completar y soportes que debes conservar.",
                resumen: [
                  { etiqueta: "Período fiscal", valor: periodoTexto },
                  { etiqueta: "Comprobantes válidos", valor: String(resumenFiscal.totalComprobantes) },
                  { etiqueta: "Compras registradas", valor: `${Number(resumenCompras.totalVes || 0).toFixed(2)} VES` },
                ],
                detalles: [
                  { etiqueta: "Inventario inicial", valor: "Pendiente de completar" },
                  { etiqueta: "Inventario final", valor: "Pendiente de completar" },
                  { etiqueta: "Gastos deducibles", valor: "Pendiente de completar" },
                  { etiqueta: "Gastos no deducibles", valor: "Pendiente de separar" },
                  { etiqueta: "Retenciones ISLR / anticipos", valor: "Verificar comprobantes" },
                  { etiqueta: "Notas de débito/crédito y anuladas", valor: "Verificar en el período" },
                  { etiqueta: "Criterio de moneda", valor: "Reportar en VES; USD como referencia" },
                ],
              })
            }
          >
            Ver checklist
          </Boton>
        </div>
        <div className="mt-3 grid gap-2 text-[11px] text-[var(--texto-suave)] sm:grid-cols-2">
          <p className="rounded-lg bg-[var(--superficie-2)] p-2.5">
            Incluido: período, comprobantes, base imponible, IVA, IGTF, compras, retenciones y notas.
          </p>
          <p className="rounded-lg bg-[var(--superficie-2)] p-2.5">
            Pendiente: inventario inicial/final, gastos deducibles/no deducibles, retenciones y anticipos.
          </p>
        </div>
      </Tarjeta>

      <Tarjeta className="p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div>
            <h3 className="text-sm font-bold">Compras registradas</h3>
            <span className="text-[10px] font-semibold uppercase tracking-wide text-[var(--texto-suave)]">
              Total: {resumenCompras.totalUsd.toLocaleString("es-VE", { maximumFractionDigits: 2 })} USD · {comprasFiltradas.length} compra(s)
            </span>
          </div>
          <Boton variante="secundario" tamano="sm" onClick={() => setComprasAbiertas((actual) => !actual)}>
            {comprasAbiertas ? "Ocultar" : "Ver"}
          </Boton>
        </div>
        {comprasAbiertas ? (
          <>
            {comprasFiltradas.length === 0 ? (
              <EstadoVacio
                icono={FileText}
                titulo="Sin compras en este rango"
                descripcion="No se encontraron compras registradas para las fechas seleccionadas."
              />
            ) : (
              <div className="space-y-2">
                {comprasFiltradas.slice(0, 30).map((compra) => (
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
                        {Number(compra.totalUsd || 0).toLocaleString("es-VE", { maximumFractionDigits: 2 })} USD
                      </span>
                      <Boton variante="secundario" onClick={() => imprimirCompra(compra)}>
                        <Printer className="h-4 w-4" />
                        Imprimir
                      </Boton>
                      <Boton variante="peligro" onClick={() => eliminarCompraRegistrada(compra)}>
                        <Trash2 className="h-4 w-4" />
                      </Boton>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        ) : null}
      </Tarjeta>

      {documentosFiscales.length === 0 && recargasFiltradas.length === 0 && impresionesFiltradas.length === 0 && abonosFiltrados.length === 0 && deudasSaldadasFiltradas.length === 0 ? (
        <EstadoVacio
          icono={FileText}
          titulo="Sin registros fiscales en este rango"
          descripcion="No se encontraron comprobantes, ventas, recargas o impresiones para las fechas seleccionadas."
        />
      ) : (
        <Tarjeta className="p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <h3 className="text-sm font-bold">Listados detallados en el período</h3>
            <div className="inline-flex rounded-xl border border-[var(--borde)] bg-[var(--superficie-2)] p-0.5">
              {[
                { valor: "ventas", etiqueta: `Ventas (${documentosFiscales.length})` },
                { valor: "deudas", etiqueta: `Deudas/Abonos (${abonosFiltrados.length})` },
                { valor: "recargas", etiqueta: `Recargas (${recargasFiltradas.length})` },
                { valor: "impresiones", etiqueta: `Papelería (${impresionesFiltradas.length})` },
              ].map((t) => (
                <button
                  key={t.valor}
                  type="button"
                  onClick={() => setTabFiscal(t.valor)}
                  className={[
                    "rounded-lg px-3 py-1.5 text-xs font-semibold transition",
                    tabFiscal === t.valor
                      ? "bg-[var(--superficie)] text-[var(--texto)] shadow-sm"
                      : "text-[var(--texto-suave)] hover:text-[var(--texto)]",
                  ].join(" ")}
                >
                  {t.etiqueta}
                </button>
              ))}
            </div>
          </div>

          {tabFiscal === "ventas" ? (
            documentosFiscales.length === 0 ? (
              <EstadoVacio titulo="Sin ventas en este rango" descripcion="No se encontraron comprobantes o ventas." />
            ) : (
              <div className="space-y-2">
                {documentosFiscales.slice(0, 30).map((item) => {
                  const ventaAsociada = Array.isArray(item.items)
                    ? item
                    : item.ventaId
                      ? ventasPorId.get(item.ventaId)
                      : null;
                  const tieneDeuda = Boolean(item.deudaId || ventaAsociada?.deudaId);
                  return (
                    <div
                      key={item.id}
                      className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--borde)] pb-2 text-[11px] last:border-b-0 last:pb-0"
                    >
                      <div>
                        <p className="font-semibold">{item.numeroFactura || item.codigo || "Comprobante local"}</p>
                        <p className="text-[10px] text-[var(--texto-suave)]">{item.fecha}</p>
                      </div>
                      <div className="flex items-center gap-4">
                        <span className="uppercase text-[10px] font-semibold text-[var(--texto-suave)]">
                          {item.tipo || "venta"}
                        </span>
                        {item.estadoFiscal === "sin_comprobante" ? (
                          <span className="rounded-full bg-[var(--peligro-suave)] px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide text-[var(--peligro)]">
                            Sin comprobante
                          </span>
                        ) : null}
                        {tieneDeuda ? (
                          <span className="rounded-full bg-[var(--advertencia-suave)] px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide text-[var(--advertencia)]">
                            Deuda
                          </span>
                        ) : null}
                        <span className="font-semibold">
                          {Number(item.totalUsd || 0).toLocaleString("es-VE", { maximumFractionDigits: 2 })} USD
                        </span>
                        <div className="flex items-center gap-0.5">
                          <Boton
                            variante="fantasma"
                            tamano="icono"
                            title="Ver detalle de la factura"
                            onClick={() => abrirDetalleFactura(item)}
                          >
                            <Eye className="h-4 w-4" />
                          </Boton>
                          <Boton
                            variante="fantasma"
                            tamano="icono"
                            title="Ver ticket 58mm"
                            onClick={() => abrirTicketFactura(item)}
                          >
                            <ScrollText className="h-4 w-4" />
                          </Boton>
                          <Boton
                            variante="fantasma"
                            tamano="icono"
                            title="Gestionar factura"
                            onClick={() => abrirGestion(item)}
                          >
                            <Settings2 className="h-4 w-4" />
                          </Boton>
                          <Boton
                            variante="fantasma"
                            tamano="icono"
                            title="Cancelar ticket"
                            onClick={() => abrirAccionTicket(item, "cancelar")}
                          >
                            <Ban className="h-4 w-4" />
                          </Boton>
                          <Boton
                            variante="fantasma"
                            tamano="icono"
                            title="Eliminar ticket"
                            onClick={() => abrirAccionTicket(item, "eliminar")}
                          >
                            <Trash2 className="h-4 w-4 text-[var(--peligro)]" />
                          </Boton>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )
          ) : tabFiscal === "deudas" ? (
            <div className="space-y-3">
              <div className="rounded-xl border border-[var(--borde)] bg-[var(--superficie-2)] p-3 text-[11px] text-[var(--texto-suave)]">
                <span className="font-semibold text-[var(--texto)]">Deudas/Abonos:</span> recibos internos de cobro de deudas (fiado/Cashea). <span className="font-semibold">No son factura fiscal</span>; la factura fiscal es la venta original.
              </div>
              <div className="inline-flex rounded-xl border border-[var(--borde)] bg-[var(--superficie-2)] p-0.5">
                {[{v:"recibos",e:`Recibos por abono (${abonosFiltrados.length})`},{v:"saldadas",e:`Deudas saldadas (${deudasSaldadasFiltradas.length})`}].map(t=>(
                  <button key={t.v} type="button" onClick={()=>setSubTabDeudas(t.v)} className={["rounded-lg px-3 py-1.5 text-xs font-semibold transition", subTabDeudas===t.v?"bg-[var(--superficie)] text-[var(--texto)] shadow-sm":"text-[var(--texto-suave)] hover:text-[var(--texto)]"].join(" ")}>{t.e}</button>
                ))}
              </div>
              {subTabDeudas === "recibos" ? (
                abonosFiltrados.length === 0 ? (
                  <EstadoVacio titulo="Sin abonos en este rango" descripcion="Cuando cobres una deuda (total o parcial) aparecerá aquí un recibo por cada abono." />
                ) : (
                  <div className="space-y-2">
                    {abonosFiltrados.slice(0, 50).map((a) => (
                      <div key={a.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--borde)] pb-2 text-[11px] last:border-b-0 last:pb-0">
                        <div>
                          <p className="font-semibold">{a.cliente?.nombre || "Cliente"} · {a.deuda?.codigo || "Deuda"}</p>
                          <p className="text-[10px] text-[var(--texto-suave)]">{formatearFechaHora(a.fecha)} · {a.metodoPago || "—"} {a.nota ? `· ${a.nota}` : ""}</p>
                        </div>
                        <div className="flex items-center gap-3">
                          <Etiqueta variante={Number(a.deuda?.saldoUsd||0) <= 0.0001 ? "exito" : "advertencia"}>{Number(a.deuda?.saldoUsd||0) <= 0.0001 ? "Deuda saldada" : "Abono"}</Etiqueta>
                          <span className="font-semibold">{formatearUsd(a.montoUsd)} <span className="font-normal text-[var(--texto-suave)]">/ {formatearVes(a.montoVes)}</span></span>
                          <Boton variante="secundario" tamano="sm" onClick={() => setReciboDetalle({ abono: a, deuda: a.deuda, cliente: a.cliente })}>Ver/Recibo</Boton>
                        </div>
                      </div>
                    ))}
                  </div>
                )
              ) : (
                deudasSaldadasFiltradas.length === 0 ? (
                  <EstadoVacio titulo="Sin deudas saldadas en este rango" descripcion="Las deudas pagadas por completo aparecerán aquí." />
                ) : (
                  <div className="space-y-2">
                    {deudasSaldadasFiltradas.slice(0, 50).map((d) => (
                      <div key={d.id} className="rounded-xl border border-[var(--borde)] p-3 text-[11px]">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <p className="font-semibold">{d.cliente?.nombre || "Cliente"} · {d.codigo}</p>
                            <p className="text-[10px] text-[var(--texto-suave)]">Saldada: {formatearFechaHora(d.fechaUltimoAbono || d.actualizadoEn)} · {d.origen === "cashea" ? "Cashea" : "Fiado"}</p>
                          </div>
                          <div className="flex items-center gap-3">
                            <span className="font-semibold">{formatearUsd(d.capitalUsd)} <span className="font-normal text-[var(--texto-suave)]">/ {formatearVes(d.capitalVes)}</span></span>
                            <Etiqueta variante="exito">Saldada</Etiqueta>
                          </div>
                        </div>
                        {d.abonos?.length ? (
                          <div className="mt-2 space-y-1 border-t border-[var(--borde)] pt-2">
                            {d.abonos.map((a) => (
                              <div key={a.id} className="flex flex-wrap items-center justify-between gap-2">
                                <span className="text-[10px] text-[var(--texto-suave)]">{formatearFechaHora(a.fecha)} · {a.metodoPago || "—"}</span>
                                <div className="flex items-center gap-2">
                                  <span className="font-medium">{formatearUsd(a.montoUsd)}</span>
                                  <button type="button" className="rounded-lg border border-[var(--borde)] px-2 py-0.5 text-[10px] font-semibold hover:bg-[var(--superficie-2)]" onClick={() => setReciboDetalle({ abono: a, deuda: d, cliente: d.cliente })}>Recibo</button>
                                </div>
                              </div>
                            ))}
                          </div>
                        ) : null}
                      </div>
                    ))}
                  </div>
                )
              )}
            </div>
          ) : tabFiscal === "recargas" ? (
            recargasFiltradas.length === 0 ? (
              <EstadoVacio titulo="Sin recargas en este rango" descripcion="No se encontraron recargas registradas." />
            ) : (
              <div className="space-y-2">
                {recargasFiltradas.slice(0, 30).map((r) => (
                  <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--borde)] pb-2 text-[11px] last:border-b-0 last:pb-0">
                    <div>
                      <p className="font-semibold">{r.codigo} · {r.operadorNombre}</p>
                      <p className="text-[10px] text-[var(--texto-suave)]">{formatearFechaHora(r.fecha)} {r.telefono ? `· ${r.telefono}` : ""}</p>
                    </div>
                    <div className="flex items-center gap-3">
                      <Etiqueta variante={r.estado === "anulada" ? "peligro" : "exito"}>{r.estado}</Etiqueta>
                      <span className="font-semibold">{formatearVes(r.totalCobrado)}</span>
                    </div>
                  </div>
                ))}
              </div>
            )
          ) : (
            impresionesFiltradas.length === 0 ? (
              <EstadoVacio titulo="Sin impresiones/copias en este rango" descripcion="No se encontraron servicios de papelería registrados." />
            ) : (
              <div className="space-y-2">
                {impresionesFiltradas.slice(0, 30).map((i) => (
                  <div key={i.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--borde)] pb-2 text-[11px] last:border-b-0 last:pb-0">
                    <div>
                      <p className="font-semibold">{etiquetaTipoImpresion(i.tipo)} ({etiquetaModoImpresion(i.modo)}) - {i.cantidad} pág.</p>
                      <p className="text-[10px] text-[var(--texto-suave)]">{formatearFechaHora(i.fecha)} {i.notas ? `· ${i.notas}` : ""}</p>
                    </div>
                    <div className="flex items-center gap-3">
                      <Etiqueta variante={i.estado === "anulada" ? "peligro" : "exito"}>{etiquetaEstadoImpresion(i.estado)}</Etiqueta>
                      <span className="font-semibold">{formatearVes(i.totalVes)}</span>
                    </div>
                  </div>
                ))}
              </div>
            )
          )}
        </Tarjeta>
      )}

      <ModalDetalleMetrica
        abierto={Boolean(detalleMetrica)}
        onCerrar={() => setDetalleMetrica(null)}
        titulo={detalleMetrica?.titulo}
        descripcion={detalleMetrica?.descripcion}
        resumen={detalleMetrica?.resumen || []}
        detalles={detalleMetrica?.detalles || []}
      />
      <ModalFactura
        abierto={Boolean(facturaDetalle)}
        venta={facturaDetalle}
        perfil={perfil}
        onCerrar={() => setFacturaDetalle(null)}
      />
      <ModalTicket
        abierto={Boolean(ticketVenta)}
        venta={ticketVenta}
        perfil={perfil}
        onCerrar={() => setTicketVenta(null)}
      />
      <ModalGestionFactura
        abierto={Boolean(ventaGestion)}
        venta={ventaGestion}
        onCerrar={() => setVentaGestion(null)}
      />
      <ModalAccionTicket
        abierto={Boolean(accionTicket)}
        accion={accionTicket?.accion || "cancelar"}
        venta={accionTicket?.venta || null}
        onCerrar={() => setAccionTicket(null)}
      />
      <ModalReciboAbono
        abierto={Boolean(reciboDetalle)}
        onCerrar={() => setReciboDetalle(null)}
        abono={reciboDetalle?.abono}
        deuda={reciboDetalle?.deuda}
        cliente={reciboDetalle?.cliente}
        perfil={perfil}
      />
    </div>
  );
}
