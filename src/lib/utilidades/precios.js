import { redondear, formatearNumero, formatearPeso } from "./formato";
import { UNIDAD_PESO } from "./constantes";

const DECIMALES_USD = 4;

export function calcularPrecioDual(valor, moneda, tasaUsd) {
  const numero = Number(valor) || 0;
  const tasa = Number(tasaUsd) || 0;
  if (!tasa) {
    return {
      usd: moneda === "USD" ? redondear(numero, DECIMALES_USD) : 0,
      ves: moneda === "VES" ? redondear(numero) : 0,
    };
  }
  if (moneda === "USD") {
    return {
      usd: redondear(numero, DECIMALES_USD),
      ves: redondear(numero * tasa),
    };
  }
  return {
    usd: redondear(numero / tasa, DECIMALES_USD),
    ves: redondear(numero),
  };
}

export function calcularGanancia(
  precioCompraUsd,
  precioVentaUsd,
  tasaUsd = 0,
  precioCompraVes = null,
  precioVentaVes = null
) {
  const compraUsd = Number(precioCompraUsd) || 0;
  const ventaUsd = Number(precioVentaUsd) || 0;
  const tasa = Number(tasaUsd) || 0;
  const tieneCompraVes =
    precioCompraVes !== null &&
    precioCompraVes !== undefined &&
    precioCompraVes !== "";
  const tieneVentaVes =
    precioVentaVes !== null &&
    precioVentaVes !== undefined &&
    precioVentaVes !== "";
  const compraVesGuardada = Number(precioCompraVes);
  const ventaVesGuardada = Number(precioVentaVes);
  const compraVes =
    tieneCompraVes && Number.isFinite(compraVesGuardada)
      ? compraVesGuardada
      : compraUsd * tasa;
  const ventaVes =
    tieneVentaVes && Number.isFinite(ventaVesGuardada)
      ? ventaVesGuardada
      : ventaUsd * tasa;
  const gananciaVes = redondear(ventaVes - compraVes);
  const gananciaUsd =
    tasa > 0
      ? redondear(gananciaVes / tasa, DECIMALES_USD)
      : redondear(ventaUsd - compraUsd, DECIMALES_USD);
  const margen = ventaVes > 0
    ? redondear((gananciaVes / ventaVes) * 100)
    : ventaUsd > 0
      ? redondear((gananciaUsd / ventaUsd) * 100)
      : 0;
  return {
    gananciaUsd,
    gananciaVes,
    margenPorcentaje: margen,
  };
}

export function calcularDescuentoOferta(cantidad, ofertaCantidad, ofertaDescuento) {
  const cantidadNumero = Number(cantidad) || 0;
  const cantidadMinima = Number(ofertaCantidad) || 0;
  const descuento = Number(ofertaDescuento) || 0;
  if (cantidadMinima > 0 && cantidadNumero >= cantidadMinima && descuento > 0) {
    return Math.min(descuento, 100);
  }
  return 0;
}

export function precioConDescuento(precio, descuentoPorcentaje) {
  const descuento = Number(descuentoPorcentaje) || 0;
  return redondear((Number(precio) || 0) * (1 - descuento / 100));
}

export function esVentaPorPeso(entidad) {
  return Boolean(entidad?.ventaPorPeso);
}

export function etiquetaEmpaque(producto) {
  if (esVentaPorPeso(producto)) {
    return `Por ${UNIDAD_PESO}`;
  }
  if (producto?.tipoEmpaque === "bulto") {
    const unidades = Number(producto.unidadesPorBulto) || 1;
    return `Bulto x${unidades}`;
  }
  return "Unidad";
}

export function formatearCantidadVenta(item) {
  return esVentaPorPeso(item)
    ? formatearPeso(item?.cantidad)
    : formatearNumero(item?.cantidad);
}

export function sufijoPrecioVenta(entidad) {
  return esVentaPorPeso(entidad) ? `/${UNIDAD_PESO}` : "";
}

export function precioUnitarioVariante(producto, variante) {
  const ventaUsd = Number(variante?.precioVentaUsd) || Number(producto?.precioVentaUsd) || 0;
  const ventaVes =
    Number(variante?.precioVentaVes) || Number(producto?.precioVentaVes) || 0;
  return { usd: redondear(ventaUsd), ves: redondear(ventaVes) };
}
