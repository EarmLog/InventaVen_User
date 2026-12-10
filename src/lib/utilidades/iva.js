import { PORCENTAJE_IVA } from "./constantes";
import { redondear } from "./formato";

export function productoAplicaIva(producto) {
  return producto?.aplicaIva !== false;
}

export function normalizarAplicaIva(valor) {
  return valor !== false;
}

export function porcentajeIvaVenta({ ivaActivo = false, porcentajeIva = PORCENTAJE_IVA } = {}) {
  if (!ivaActivo) return 0;
  return Math.min(100, Math.max(0, Number(porcentajeIva) || 0));
}

export function calcularIvaLinea({
  baseUsd = 0,
  baseVes = 0,
  aplicaIva = true,
  porcentajeIva = PORCENTAJE_IVA,
} = {}) {
  if (!aplicaIva) {
    return { ivaUsd: 0, ivaVes: 0, porcentajeIva: 0 };
  }
  const porcentaje = Math.min(100, Math.max(0, Number(porcentajeIva) || 0));
  return {
    ivaUsd: redondear(((Number(baseUsd) || 0) * porcentaje) / 100),
    ivaVes: redondear(((Number(baseVes) || 0) * porcentaje) / 100),
    porcentajeIva: porcentaje,
  };
}

// Resume base gravada, base exenta e IVA. Las ventas antiguas sin bandera por
// línea conservan el comportamiento global que tenían al momento de guardarse.
export function resumirIvaLineas(items = [], venta = {}) {
  let baseGravadaUsd = 0;
  let baseGravadaVes = 0;
  let baseExentaUsd = 0;
  let baseExentaVes = 0;
  let ivaUsd = 0;
  let ivaVes = 0;

  for (const item of Array.isArray(items) ? items : []) {
    const baseLineaUsd = Number(item?.totalLineaUsd) || 0;
    const baseLineaVes = Number(item?.totalLineaVes) || 0;
    const tieneBandera = typeof item?.aplicaIva === "boolean";
    const aplica = tieneBandera
      ? item.aplicaIva
      : Number(venta?.porcentajeIva) > 0;
    if (!aplica) {
      baseExentaUsd += baseLineaUsd;
      baseExentaVes += baseLineaVes;
      continue;
    }
    const porcentaje = Number(
      item?.porcentajeIva ?? venta?.porcentajeIva ?? PORCENTAJE_IVA
    );
    const calculo = calcularIvaLinea({
      baseUsd: baseLineaUsd,
      baseVes: baseLineaVes,
      aplicaIva: true,
      porcentajeIva: porcentaje,
    });
    baseGravadaUsd += baseLineaUsd;
    baseGravadaVes += baseLineaVes;
    ivaUsd += calculo.ivaUsd;
    ivaVes += calculo.ivaVes;
  }

  return {
    baseGravadaUsd: redondear(baseGravadaUsd),
    baseGravadaVes: redondear(baseGravadaVes),
    baseExentaUsd: redondear(baseExentaUsd),
    baseExentaVes: redondear(baseExentaVes),
    ivaUsd: redondear(ivaUsd),
    ivaVes: redondear(ivaVes),
  };
}
