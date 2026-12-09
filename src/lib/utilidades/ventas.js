import { TIPOS_ERROR_VENTA } from "./constantes";
import { redondear } from "./formato";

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
  const ivaUsd = redondear((baseUsd * porcentajeIva) / 100);
  const ivaVes = redondear((baseVes * porcentajeIva) / 100);
  const totalUsd = redondear(baseUsd + ivaUsd);
  const totalVes = redondear(baseVes + ivaVes);
  const costoTotalUsd = redondear(
    lineas.reduce((total, item) => total + (Number(item.costoTotalUsd) || 0), 0)
  );
  const gananciaUsd = redondear(baseUsd - costoTotalUsd);

  const esCredito = Boolean(venta?.esCredito);
  const tipoPago = venta?.tipoPago;
  const aplicaCargoPunto =
    !esCredito && (tipoPago === "tarjeta" || tipoPago === "biopago");
  const cargoPuntoPct = aplicaCargoPunto ? Number(venta?.cargoPuntoPct) || 0 : 0;
  const cargoPuntoVes = redondear((totalVes * cargoPuntoPct) / 100);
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
  const porcentajeIva = Number(venta?.porcentajeIva) || 0;
  let baseUsd = 0;
  let baseVes = 0;
  let cantidadTotal = 0;

  items.forEach((item, indice) => {
    const disponible = Number(item?.cantidad) || 0;
    const cantidad = Math.min(
      Math.max(0, Number(cantidades[indice]) || 0),
      disponible
    );
    if (cantidad <= 0) return;
    const descuento = Number(item?.descuentoPorcentaje) || 0;
    baseUsd +=
      (Number(item?.precioUnitarioUsd) || 0) * cantidad * (1 - descuento / 100);
    baseVes +=
      (Number(item?.precioUnitarioVes) || 0) * cantidad * (1 - descuento / 100);
    cantidadTotal += cantidad;
  });

  const baseUsdRedondeada = redondear(baseUsd);
  const baseVesRedondeada = redondear(baseVes);
  const ivaUsd = redondear((baseUsdRedondeada * porcentajeIva) / 100);
  const ivaVes = redondear((baseVesRedondeada * porcentajeIva) / 100);

  return {
    baseUsd: baseUsdRedondeada,
    baseVes: baseVesRedondeada,
    ivaUsd,
    ivaVes,
    totalUsd: redondear(baseUsdRedondeada + ivaUsd),
    totalVes: redondear(baseVesRedondeada + ivaVes),
    cantidadTotal: redondear(cantidadTotal, 3),
  };
}

