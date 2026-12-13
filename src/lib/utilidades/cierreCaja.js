import { CLAVES_AJUSTES, PORCENTAJE_IVA } from "./constantes";
import { redondear } from "./formato";
import { etiquetaMetodoPago, pagosDeVenta } from "./ventas";

export function fechaLocalISO(fecha = new Date()) {
  const anio = fecha.getFullYear();
  const mes = String(fecha.getMonth() + 1).padStart(2, "0");
  const dia = String(fecha.getDate()).padStart(2, "0");
  return `${anio}-${mes}-${dia}`;
}

export function estaEnRango(fecha, desde, hasta) {
  const dia = String(fecha || "").slice(0, 10);
  if (!dia) return false;
  if (desde && dia < desde) return false;
  if (hasta && dia > hasta) return false;
  return true;
}

function valorBooleano(valor, defecto = false) {
  if (valor === undefined || valor === null || valor === "") return defecto;
  return valor === true || valor === "true";
}

function valorNumero(valor, defecto = 0) {
  const numero = Number(valor);
  return Number.isFinite(numero) ? numero : defecto;
}

function valorBase(valor, defecto) {
  return ["iva_neto", "ventas", "ganancia"].includes(valor) ? valor : defecto;
}

export function normalizarReservasFiscales(ajustes = {}) {
  return {
    iva: {
      activa: valorBooleano(ajustes[CLAVES_AJUSTES.RESERVA_IVA_ACTIVA], false),
      porcentaje: Math.min(
        100,
        Math.max(0, valorNumero(ajustes[CLAVES_AJUSTES.RESERVA_IVA_PORCENTAJE], 100))
      ),
      base: valorBase(ajustes[CLAVES_AJUSTES.RESERVA_IVA_BASE], "iva_neto"),
    },
    islr: {
      activa: valorBooleano(ajustes[CLAVES_AJUSTES.RESERVA_ISLR_ACTIVA], false),
      porcentaje: Math.min(
        100,
        Math.max(0, valorNumero(ajustes[CLAVES_AJUSTES.RESERVA_ISLR_PORCENTAJE], 0))
      ),
      base: valorBase(ajustes[CLAVES_AJUSTES.RESERVA_ISLR_BASE], "ganancia"),
    },
    municipal: {
      activa: valorBooleano(
        ajustes[CLAVES_AJUSTES.RESERVA_MUNICIPAL_ACTIVA],
        false
      ),
      porcentaje: Math.min(
        100,
        Math.max(
          0,
          valorNumero(ajustes[CLAVES_AJUSTES.RESERVA_MUNICIPAL_PORCENTAJE], 0)
        )
      ),
      base: valorBase(ajustes[CLAVES_AJUSTES.RESERVA_MUNICIPAL_BASE], "ventas"),
    },
  };
}

// Calcula el cierre desde el flujo realmente cobrado: ventas de contado más
// abonos recibidos en el período. Las ventas a crédito sin abonos no inflan
// la caja disponible.
export function calcularCierreCaja({
  ventas = [],
  compras = [],
  abonos = [],
  ajustes = {},
  desde = "",
  hasta = "",
} = {}) {
  const ventasPeriodo = (Array.isArray(ventas) ? ventas : []).filter(
    (venta) =>
      venta?.estado === "completada" &&
      estaEnRango(venta.fecha, desde, hasta)
  );
  const comprasPeriodo = (Array.isArray(compras) ? compras : []).filter(
    (compra) =>
      compra?.estado !== "cancelada" && estaEnRango(compra.fecha, desde, hasta)
  );
  const abonosPeriodo = (Array.isArray(abonos) ? abonos : []).filter((abono) =>
    estaEnRango(abono.fecha, desde, hasta)
  );

  let cobradoVes = 0;
  let cobradoUsd = 0;
  let ivaDebitoVes = 0;
  let ivaDebitoUsd = 0;
  let gananciaVes = 0;
  let gananciaUsd = 0;
  let facturadoVes = 0;
  let facturadoUsd = 0;
  const metodosMap = new Map();

  function acumularMetodo(metodo, montoVes, montoUsd) {
    const clave = metodo || "efectivo";
    const actual = metodosMap.get(clave) || {
      metodo: clave,
      etiqueta: etiquetaMetodoPago(clave),
      cobradoVes: 0,
      cobradoUsd: 0,
      cantidad: 0,
    };
    actual.cobradoVes += Number(montoVes) || 0;
    actual.cobradoUsd += Number(montoUsd) || 0;
    actual.cantidad += 1;
    metodosMap.set(clave, actual);
  }

  for (const venta of ventasPeriodo) {
    facturadoVes += Number(venta.totalVes) || 0;
    facturadoUsd += Number(venta.totalUsd) || 0;
    ivaDebitoVes += Number(venta.ivaVes) || 0;
    ivaDebitoUsd += Number(venta.ivaUsd) || 0;
    gananciaVes +=
      Number(venta.gananciaNetaVes) ||
      (Number(venta.gananciaUsd) || 0) * (Number(venta.tasaUsd) || 0);
    gananciaUsd +=
      Number(venta.gananciaNetaUsd) || Number(venta.gananciaUsd) || 0;

    const esCredito = Boolean(venta.esCredito || venta.deudaId);
    if (!esCredito) {
      cobradoVes += Number(venta.totalCobradoVes ?? venta.totalVes) || 0;
      cobradoUsd += Number(venta.totalCobradoUsd ?? venta.totalUsd) || 0;
      for (const pago of pagosDeVenta(venta)) {
        acumularMetodo(pago.metodo, pago.totalCobradoVes, pago.totalCobradoUsd);
      }
    }
  }

  for (const abono of abonosPeriodo) {
    cobradoVes += Number(abono.montoVes) || 0;
    cobradoUsd += Number(abono.montoUsd) || 0;
    acumularMetodo(abono.metodoPago, abono.montoVes, abono.montoUsd);
  }

  let ivaCreditoVes = 0;
  let ivaCreditoUsd = 0;
  let comprasVes = 0;
  let comprasUsd = 0;
  for (const compra of comprasPeriodo) {
    ivaCreditoVes += Number(compra.ivaVes) || 0;
    ivaCreditoUsd += Number(compra.ivaUsd) || 0;
    comprasVes += Number(compra.totalVes) || 0;
    comprasUsd += Number(compra.totalUsd) || 0;
  }

  const ivaNetoVes = redondear(Math.max(0, ivaDebitoVes - ivaCreditoVes));
  const ivaNetoUsd = redondear(Math.max(0, ivaDebitoUsd - ivaCreditoUsd));
  const reservasConfig = normalizarReservasFiscales(ajustes);
  const bases = {
    iva_neto: { ves: ivaNetoVes, usd: ivaNetoUsd },
    ventas: { ves: cobradoVes, usd: cobradoUsd },
    ganancia: { ves: gananciaVes, usd: gananciaUsd },
  };

  const reservasDetalle = Object.entries(reservasConfig).map(
    ([clave, configuracion]) => {
      const base = bases[configuracion.base] || bases.ventas;
      const montoVes = configuracion.activa
        ? redondear((base.ves * configuracion.porcentaje) / 100)
        : 0;
      const montoUsd = configuracion.activa
        ? redondear((base.usd * configuracion.porcentaje) / 100)
        : 0;
      return {
        clave,
        ...configuracion,
        baseVes: redondear(base.ves),
        baseUsd: redondear(base.usd),
        montoVes,
        montoUsd,
      };
    }
  );

  const reservasVes = redondear(
    reservasDetalle.reduce((total, reserva) => total + reserva.montoVes, 0)
  );
  const reservasUsd = redondear(
    reservasDetalle.reduce((total, reserva) => total + reserva.montoUsd, 0)
  );

  const porMetodo = [...metodosMap.values()]
    .map((registro) => ({
      ...registro,
      cobradoVes: redondear(registro.cobradoVes),
      cobradoUsd: redondear(registro.cobradoUsd),
    }))
    .filter((registro) => registro.cobradoVes > 0 || registro.cobradoUsd > 0);

  return {
    desde,
    hasta,
    ventasPeriodo,
    comprasPeriodo,
    abonosPeriodo,
    totalVentas: ventasPeriodo.length,
    totalCompras: comprasPeriodo.length,
    facturadoVes: redondear(facturadoVes),
    facturadoUsd: redondear(facturadoUsd),
    cobradoVes: redondear(cobradoVes),
    cobradoUsd: redondear(cobradoUsd),
    ivaDebitoVes: redondear(ivaDebitoVes),
    ivaDebitoUsd: redondear(ivaDebitoUsd),
    ivaCreditoVes: redondear(ivaCreditoVes),
    ivaCreditoUsd: redondear(ivaCreditoUsd),
    ivaNetoVes,
    ivaNetoUsd,
    comprasVes: redondear(comprasVes),
    comprasUsd: redondear(comprasUsd),
    gananciaVes: redondear(gananciaVes),
    gananciaUsd: redondear(gananciaUsd),
    reservas: reservasDetalle,
    reservasVes,
    reservasUsd,
    porMetodo,
    disponibleVes: redondear(cobradoVes - reservasVes),
    disponibleUsd: redondear(cobradoUsd - reservasUsd),
    porcentajeIva: PORCENTAJE_IVA,
  };
}
