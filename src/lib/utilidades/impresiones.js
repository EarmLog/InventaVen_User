import { limpiarNumero, redondear } from "./formato";
import { PORCENTAJE_IVA } from "./constantes";
import { calcularIvaLinea } from "./iva";

export const CLAVES_IMPRESIONES = {
  PRECIO_BN: "impresionPrecioBn",
  PRECIO_COLOR: "impresionPrecioColor",
  PRECIO_COPIA_BN: "impresionPrecioCopiaBn",
  PRECIO_COPIA_COLOR: "impresionPrecioCopiaColor",
  COSTO_HOJA: "impresionCostoHoja",
  COSTO_TINTA_BN: "impresionCostoTintaBn",
  COSTO_TINTA_COLOR: "impresionCostoTintaColor",
  STOCK_HOJAS: "impresionStockHojas",
};

export const CONFIG_IMPRESIONES_DEFECTO = {
  precioBn: 0,
  precioColor: 0,
  precioCopiaBn: 0,
  precioCopiaColor: 0,
  costoHoja: 0,
  costoTintaBn: 0,
  costoTintaColor: 0,
  stockHojas: 0,
};

export function normalizarConfigImpresiones(ajustes = {}) {
  const precioBn = Math.max(
    0,
    limpiarNumero(ajustes[CLAVES_IMPRESIONES.PRECIO_BN], 0)
  );
  const precioColor = Math.max(
    0,
    limpiarNumero(ajustes[CLAVES_IMPRESIONES.PRECIO_COLOR], 0)
  );
  return {
    precioBn,
    precioColor,
    precioCopiaBn: Math.max(
      0,
      limpiarNumero(ajustes[CLAVES_IMPRESIONES.PRECIO_COPIA_BN], precioBn)
    ),
    precioCopiaColor: Math.max(
      0,
      limpiarNumero(ajustes[CLAVES_IMPRESIONES.PRECIO_COPIA_COLOR], precioColor)
    ),
    costoHoja: Math.max(0, limpiarNumero(ajustes[CLAVES_IMPRESIONES.COSTO_HOJA], 0)),
    costoTintaBn: Math.max(0, limpiarNumero(ajustes[CLAVES_IMPRESIONES.COSTO_TINTA_BN], 0)),
    costoTintaColor: Math.max(0, limpiarNumero(ajustes[CLAVES_IMPRESIONES.COSTO_TINTA_COLOR], 0)),
    stockHojas: Math.max(0, limpiarNumero(ajustes[CLAVES_IMPRESIONES.STOCK_HOJAS], 0)),
  };
}

export function calcularImpresion({
  tipo = "impresion",
  modo = "bn",
  cantidad = 1,
  config = CONFIG_IMPRESIONES_DEFECTO,
  tasaUsd = 0,
  ivaActivo = false,
}) {
  const cantidadLimpia = Math.max(0, Math.floor(limpiarNumero(cantidad, 0)));
  const esCopia = tipo === "copia";
  const esColor = modo === "color";
  const precioUnitario = esCopia
    ? esColor
      ? limpiarNumero(config.precioCopiaColor, 0)
      : limpiarNumero(config.precioCopiaBn, 0)
    : esColor
      ? limpiarNumero(config.precioColor, 0)
      : limpiarNumero(config.precioBn, 0);
  const costoHoja = limpiarNumero(config.costoHoja, 0);
  const costoTinta = esColor
    ? limpiarNumero(config.costoTintaColor, 0)
    : limpiarNumero(config.costoTintaBn, 0);
  const baseVes = redondear(precioUnitario * cantidadLimpia);
  const iva = calcularIvaLinea({
    baseVes,
    aplicaIva: Boolean(ivaActivo),
    porcentajeIva: PORCENTAJE_IVA,
  });
  const totalVes = redondear(baseVes + iva.ivaVes);
  const costoTotalVes = redondear((costoHoja + costoTinta) * cantidadLimpia);
  const gananciaVes = redondear(baseVes - costoTotalVes);
  const tasa = Number(tasaUsd) || 0;
  const baseUsd = tasa > 0 ? redondear(baseVes / tasa) : 0;
  const ivaUsd = tasa > 0 ? redondear(iva.ivaVes / tasa) : 0;
  const totalUsd = tasa > 0 ? redondear(totalVes / tasa) : 0;
  const costoTotalUsd = tasa > 0 ? redondear(costoTotalVes / tasa) : 0;
  const gananciaUsd = tasa > 0 ? redondear(gananciaVes / tasa) : 0;
  return {
    cantidad: cantidadLimpia,
    precioUnitarioVes: redondear(precioUnitario),
    baseVes,
    ivaVes: iva.ivaVes,
    ivaUsd,
    totalVes,
    baseUsd,
    totalUsd,
    costoHojaVes: redondear(costoHoja),
    costoTintaVes: redondear(costoTinta),
    costoTotalVes,
    costoTotalUsd,
    gananciaVes,
    gananciaUsd,
    margen: baseVes > 0 ? redondear((gananciaVes / baseVes) * 100, 1) : 0,
    porcentajeIva: iva.porcentajeIva,
  };
}
