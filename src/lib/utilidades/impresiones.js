import { limpiarNumero, redondear } from "./formato";

export const CLAVES_IMPRESIONES = {
  PRECIO_BN: "impresionPrecioBn",
  PRECIO_COLOR: "impresionPrecioColor",
  COSTO_HOJA: "impresionCostoHoja",
  COSTO_TINTA_BN: "impresionCostoTintaBn",
  COSTO_TINTA_COLOR: "impresionCostoTintaColor",
  STOCK_HOJAS: "impresionStockHojas",
};

export const CONFIG_IMPRESIONES_DEFECTO = {
  precioBn: 0,
  precioColor: 0,
  costoHoja: 0,
  costoTintaBn: 0,
  costoTintaColor: 0,
  stockHojas: 0,
};

export function normalizarConfigImpresiones(ajustes = {}) {
  return {
    precioBn: Math.max(0, limpiarNumero(ajustes[CLAVES_IMPRESIONES.PRECIO_BN], 0)),
    precioColor: Math.max(0, limpiarNumero(ajustes[CLAVES_IMPRESIONES.PRECIO_COLOR], 0)),
    costoHoja: Math.max(0, limpiarNumero(ajustes[CLAVES_IMPRESIONES.COSTO_HOJA], 0)),
    costoTintaBn: Math.max(0, limpiarNumero(ajustes[CLAVES_IMPRESIONES.COSTO_TINTA_BN], 0)),
    costoTintaColor: Math.max(0, limpiarNumero(ajustes[CLAVES_IMPRESIONES.COSTO_TINTA_COLOR], 0)),
    stockHojas: Math.max(0, limpiarNumero(ajustes[CLAVES_IMPRESIONES.STOCK_HOJAS], 0)),
  };
}

export function calcularImpresion({ modo = "bn", cantidad = 1, config = CONFIG_IMPRESIONES_DEFECTO, tasaUsd = 0 }) {
  const cantidadLimpia = Math.max(0, Math.floor(limpiarNumero(cantidad, 0)));
  const precioUnitario = modo === "color" ? limpiarNumero(config.precioColor, 0) : limpiarNumero(config.precioBn, 0);
  const costoHoja = limpiarNumero(config.costoHoja, 0);
  const costoTinta = modo === "color" ? limpiarNumero(config.costoTintaColor, 0) : limpiarNumero(config.costoTintaBn, 0);
  const totalVes = redondear(precioUnitario * cantidadLimpia);
  const costoTotalVes = redondear((costoHoja + costoTinta) * cantidadLimpia);
  const gananciaVes = redondear(totalVes - costoTotalVes);
  const tasa = Number(tasaUsd) || 0;
  const totalUsd = tasa > 0 ? redondear(totalVes / tasa) : 0;
  const costoTotalUsd = tasa > 0 ? redondear(costoTotalVes / tasa) : 0;
  const gananciaUsd = tasa > 0 ? redondear(gananciaVes / tasa) : 0;
  return {
    cantidad: cantidadLimpia,
    precioUnitarioVes: redondear(precioUnitario),
    totalVes,
    totalUsd,
    costoHojaVes: redondear(costoHoja),
    costoTintaVes: redondear(costoTinta),
    costoTotalVes,
    costoTotalUsd,
    gananciaVes,
    gananciaUsd,
    margen: totalVes > 0 ? redondear((gananciaVes / totalVes) * 100, 1) : 0,
  };
}
