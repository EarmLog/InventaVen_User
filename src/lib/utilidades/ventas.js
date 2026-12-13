import { TIPOS_ERROR_VENTA, TIPOS_PAGO } from "./constantes";
import { formatearUsd, formatearVes, redondear } from "./formato";
import { calcularIvaLinea, resumirIvaLineas } from "./iva";

export function etiquetaMetodoPago(valor) {
  return (
    TIPOS_PAGO.find((tipo) => tipo.valor === valor)?.etiqueta ||
    valor ||
    "Efectivo"
  );
}

// Devuelve el desglose de pagos de una venta. Las ventas históricas (sin
// campo `pagos`) se resuelven como un único tramo para no romper reportes.
export function pagosDeVenta(venta) {
  if (!venta) return [];
  const pagos = Array.isArray(venta.pagos) ? venta.pagos : [];
  const normalizados = pagos
    .map((pago) => {
      const metodo = TIPOS_PAGO.some(
        (tipo) => tipo.valor === pago?.metodo && tipo.valor !== "mixto"
      )
        ? pago.metodo
        : "efectivo";
      const cargoPuntoVes = Number(pago?.cargoPuntoVes) || 0;
      const cargoPuntoUsd = Number(pago?.cargoPuntoUsd) || 0;
      const montoVes = Number(pago?.montoVes) || 0;
      const montoUsd = Number(pago?.montoUsd) || 0;
      return {
        metodo,
        moneda: pago?.moneda === "USD" ? "USD" : "VES",
        monto: Number(pago?.monto) || 0,
        montoVes,
        montoUsd,
        cargoPuntoPct: Number(pago?.cargoPuntoPct) || 0,
        cargoPuntoVes,
        cargoPuntoUsd,
        totalCobradoVes: redondear(
          Number(pago?.totalCobradoVes) || montoVes + cargoPuntoVes
        ),
        totalCobradoUsd: redondear(
          Number(pago?.totalCobradoUsd) || montoUsd + cargoPuntoUsd
        ),
      };
    })
    .filter((pago) => pago.montoVes > 0 || pago.montoUsd > 0);
  if (normalizados.length) return normalizados;

  const cargoPuntoVes = Number(venta.cargoPuntoVes) || 0;
  const cargoPuntoUsd = Number(venta.cargoPuntoUsd) || 0;
  const totalCobradoVes =
    Number(venta.totalCobradoVes) || (Number(venta.totalVes) || 0) + cargoPuntoVes;
  const totalCobradoUsd =
    Number(venta.totalCobradoUsd) || (Number(venta.totalUsd) || 0) + cargoPuntoUsd;
  const montoVes = redondear(totalCobradoVes - cargoPuntoVes);
  const montoUsd = redondear(totalCobradoUsd - cargoPuntoUsd);
  if (totalCobradoVes <= 0 && totalCobradoUsd <= 0) return [];
  const metodo =
    venta.esCredito || venta.tipoPago === "deuda"
      ? "deuda"
      : TIPOS_PAGO.some((tipo) => tipo.valor === venta.tipoPago)
        ? venta.tipoPago
        : "efectivo";
  return [
    {
      metodo,
      moneda: "VES",
      monto: montoVes,
      montoVes,
      montoUsd,
      cargoPuntoPct: Number(venta.cargoPuntoPct) || 0,
      cargoPuntoVes,
      cargoPuntoUsd,
      totalCobradoVes,
      totalCobradoUsd,
    },
  ];
}

export function desglosePagosTexto(venta, { incluirCargo = false } = {}) {
  const pagos = pagosDeVenta(venta);
  if (!pagos.length) return "";
  return pagos
    .map((pago) => {
      if (pago.moneda === "USD") {
        const monto = incluirCargo
          ? pago.montoUsd + pago.cargoPuntoUsd
          : pago.montoUsd;
        return `${etiquetaMetodoPago(pago.metodo)} ${formatearUsd(monto)}`;
      }
      const monto = incluirCargo
        ? pago.montoVes + pago.cargoPuntoVes
        : pago.montoVes;
      return `${etiquetaMetodoPago(pago.metodo)} ${formatearVes(monto)}`;
    })
    .join(" + ");
}


export function esVentaEnAnalisis(venta) {
  return (
    Boolean(venta) &&
    venta.estado !== "reportada" &&
    venta.estado !== "cancelada" &&
    venta.estado !== "eliminada"
  );
}

export function esVentaReportada(venta) {
  return venta?.estado === "reportada";
}

export function etiquetaTipoError(valor) {
  return (
    TIPOS_ERROR_VENTA.find((tipo) => tipo.valor === valor)?.etiqueta ||
    "Error sin clasificar"
  );
}

export function etiquetaEstadoVenta(estado) {
  if (estado === "reportada") return "Reportada";
  if (estado === "cancelada") return "Cancelada";
  return "Completada";
}

// Recalcula los totales de una venta a partir de sus líneas ya ajustadas.
export function recalcularTotalesVenta(items, venta) {
  const lineas = Array.isArray(items) ? items : [];
  const subtotalUsd = redondear(
    lineas.reduce((total, item) => total + (Number(item.subtotalUsd) || 0), 0)
  );
  const subtotalVes = redondear(
    lineas.reduce((total, item) => total + (Number(item.subtotalVes) || 0), 0)
  );
  const descuentoUsd = redondear(
    lineas.reduce(
      (total, item) =>
        total +
        (Number(item.subtotalUsd) || 0) -
        (Number(item.totalLineaUsd) || 0),
      0
    )
  );
  const descuentoVes = redondear(
    lineas.reduce(
      (total, item) =>
        total +
        (Number(item.subtotalVes) || 0) -
        (Number(item.totalLineaVes) || 0),
      0
    )
  );
  const baseUsd = redondear(
    lineas.reduce((total, item) => total + (Number(item.totalLineaUsd) || 0), 0)
  );
  const baseVes = redondear(
    lineas.reduce((total, item) => total + (Number(item.totalLineaVes) || 0), 0)
  );
  const porcentajeIva = Number(venta?.porcentajeIva) || 0;
  const resumenIva = resumirIvaLineas(lineas, venta);
  const ivaUsd = resumenIva.ivaUsd;
  const ivaVes = resumenIva.ivaVes;
  const totalUsd = redondear(baseUsd + ivaUsd);
  const totalVes = redondear(baseVes + ivaVes);
  const costoTotalUsd = redondear(
    lineas.reduce((total, item) => total + (Number(item.costoTotalUsd) || 0), 0)
  );
  const gananciaUsd = redondear(baseUsd - costoTotalUsd);

  const esCredito = Boolean(venta?.esCredito);
  const tipoPago = venta?.tipoPago;
  const tieneDesglose =
    Array.isArray(venta?.pagos) && venta.pagos.length > 0;
  const totalVesAnterior = Number(venta?.totalVes) || 0;
  const cargoPuntoVesAnterior = Number(venta?.cargoPuntoVes) || 0;
  const aplicaCargoPunto =
    !esCredito && (tipoPago === "tarjeta" || tipoPago === "biopago");
  const cargoPuntoPct =
    aplicaCargoPunto || tieneDesglose ? Number(venta?.cargoPuntoPct) || 0 : 0;
  const cargoPuntoVes = tieneDesglose
    ? totalVesAnterior > 0
      ? redondear((cargoPuntoVesAnterior * totalVes) / totalVesAnterior)
      : 0
    : aplicaCargoPunto
      ? redondear((totalVes * cargoPuntoPct) / 100)
      : 0;
  const tasaUsd = Number(venta?.tasaUsd) || 0;
  const cargoPuntoUsd =
    tasaUsd > 0 ? redondear(cargoPuntoVes / tasaUsd) : 0;
  const totalCobradoUsd = redondear(totalUsd + cargoPuntoUsd);
  const totalCobradoVes = redondear(totalVes + cargoPuntoVes);
  const gananciaNetaUsd = redondear(gananciaUsd - cargoPuntoUsd);
  const gananciaNetaVes = redondear(gananciaNetaUsd * tasaUsd);

  return {
    subtotalUsd,
    subtotalVes,
    descuentoUsd,
    descuentoVes,
    baseUsd,
    baseVes,
    baseGravadaUsd: resumenIva.baseGravadaUsd,
    baseGravadaVes: resumenIva.baseGravadaVes,
    baseExentaUsd: resumenIva.baseExentaUsd,
    baseExentaVes: resumenIva.baseExentaVes,
    ivaUsd,
    ivaVes,
    totalUsd,
    totalVes,
    costoTotalUsd,
    gananciaUsd,
    cargoPuntoPct,
    cargoPuntoUsd,
    cargoPuntoVes,
    totalCobradoUsd,
    totalCobradoVes,
    gananciaNetaUsd,
    gananciaNetaVes,
  };
}

// Calcula el importe (base + IVA) de las cantidades a devolver.
export function calcularImporteDevolucion(venta, cantidades = []) {
  const items = Array.isArray(venta?.items) ? venta.items : [];
  const porcentajeVenta = Number(venta?.porcentajeIva) || 0;
  const lineas = [];
  let cantidadTotal = 0;

  items.forEach((item, indice) => {
    const disponible = Number(item?.cantidad) || 0;
    const cantidad = Math.min(
      Math.max(0, Number(cantidades[indice]) || 0),
      disponible
    );
    if (cantidad <= 0) return;
    const descuento = Number(item?.descuentoPorcentaje) || 0;
    const baseLineaUsd = redondear(
      (Number(item?.precioUnitarioUsd) || 0) * cantidad * (1 - descuento / 100)
    );
    const baseLineaVes = redondear(
      (Number(item?.precioUnitarioVes) || 0) * cantidad * (1 - descuento / 100)
    );
    const aplicaIva =
      typeof item?.aplicaIva === "boolean"
        ? item.aplicaIva
        : porcentajeVenta > 0;
    const porcentajeIva = Number(item?.porcentajeIva ?? porcentajeVenta) || 0;
    const ivaLinea = calcularIvaLinea({
      baseUsd: baseLineaUsd,
      baseVes: baseLineaVes,
      aplicaIva,
      porcentajeIva,
    });
    lineas.push({
      totalLineaUsd: baseLineaUsd,
      totalLineaVes: baseLineaVes,
      aplicaIva,
      porcentajeIva: ivaLinea.porcentajeIva,
    });
    cantidadTotal += cantidad;
  });

  const baseUsd = redondear(
    lineas.reduce((total, linea) => total + linea.totalLineaUsd, 0)
  );
  const baseVes = redondear(
    lineas.reduce((total, linea) => total + linea.totalLineaVes, 0)
  );
  const resumenIva = resumirIvaLineas(lineas, venta);

  return {
    baseUsd,
    baseVes,
    baseGravadaUsd: resumenIva.baseGravadaUsd,
    baseGravadaVes: resumenIva.baseGravadaVes,
    baseExentaUsd: resumenIva.baseExentaUsd,
    baseExentaVes: resumenIva.baseExentaVes,
    ivaUsd: resumenIva.ivaUsd,
    ivaVes: resumenIva.ivaVes,
    totalUsd: redondear(baseUsd + resumenIva.ivaUsd),
    totalVes: redondear(baseVes + resumenIva.ivaVes),
    cantidadTotal: redondear(cantidadTotal, 3),
  };
}

