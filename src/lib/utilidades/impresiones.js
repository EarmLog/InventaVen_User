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

export function etiquetaTipoImpresion(tipo) {
  return tipo === "copia" ? "Copia" : "Impresión";
}

export function etiquetaModoImpresion(modo) {
  return modo === "color" ? "Color" : "Blanco y negro";
}

export function etiquetaEstadoImpresion(estado) {
  return estado === "anulada" ? "Anulada" : "Completada";
}

export function resumirImpresiones(registros = []) {
  return registros.reduce(
    (resumen, item) => {
      if (item.estado === "anulada") {
        resumen.anuladas += 1;
        resumen.montoAnulado += Number(item.totalVes) || 0;
        return resumen;
      }
      resumen.cantidad += 1;
      resumen.paginas += Number(item.cantidad) || 0;
      resumen.baseVes += Number(item.baseVes) || 0;
      resumen.baseUsd += Number(item.baseUsd) || 0;
      resumen.ivaVes += Number(item.ivaVes) || 0;
      resumen.ivaUsd += Number(item.ivaUsd) || 0;
      resumen.totalVes += Number(item.totalVes) || 0;
      resumen.totalUsd += Number(item.totalUsd) || 0;
      resumen.costoVes += Number(item.costoTotalVes) || 0;
      resumen.costoUsd += Number(item.costoTotalUsd) || 0;
      resumen.gananciaVes += Number(item.gananciaVes) || 0;
      resumen.gananciaUsd += Number(item.gananciaUsd) || 0;
      if (item.tipo === "copia") {
        resumen.copiasPaginas += Number(item.cantidad) || 0;
      } else {
        resumen.impresionesPaginas += Number(item.cantidad) || 0;
      }
      if (item.modo === "color") {
        resumen.colorPaginas += Number(item.cantidad) || 0;
      } else {
        resumen.bnPaginas += Number(item.cantidad) || 0;
      }
      return resumen;
    },
    {
      cantidad: 0,
      anuladas: 0,
      paginas: 0,
      montoAnulado: 0,
      baseVes: 0,
      baseUsd: 0,
      ivaVes: 0,
      ivaUsd: 0,
      totalVes: 0,
      totalUsd: 0,
      costoVes: 0,
      costoUsd: 0,
      gananciaVes: 0,
      gananciaUsd: 0,
      copiasPaginas: 0,
      impresionesPaginas: 0,
      bnPaginas: 0,
      colorPaginas: 0,
    }
  );
}
