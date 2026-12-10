import { calcularDescuentoOferta, precioUnitarioVariante } from "@/lib/utilidades/precios";
import { redondear } from "@/lib/utilidades/formato";
import { productoAplicaIva } from "@/lib/utilidades/iva";

export function calcularResumenVenta({
  producto,
  variante,
  cantidad,
  ivaActivo,
  porcentajeIva,
}) {
  const cantidadNumero = Number(cantidad) || 1;
  const precios = precioUnitarioVariante(producto, variante);
  const descuentoPorcentaje = producto?.ofertaActiva
    ? calcularDescuentoOferta(
        cantidadNumero,
        producto.ofertaCantidad,
        producto.ofertaDescuento
      )
    : 0;
  const subtotalVes = redondear(precios.ves * cantidadNumero);
  const subtotalUsd = redondear(precios.usd * cantidadNumero);
  const descuentoVes = redondear((subtotalVes * descuentoPorcentaje) / 100);
  const descuentoUsd = redondear((subtotalUsd * descuentoPorcentaje) / 100);
  const baseVes = redondear(subtotalVes - descuentoVes);
  const baseUsd = redondear(subtotalUsd - descuentoUsd);
  const aplicaIvaAplicable = Boolean(ivaActivo) && productoAplicaIva(producto);
  const porcentajeIvaAplicado = aplicaIvaAplicable
    ? Number(porcentajeIva) || 0
    : 0;
  const ivaVes = redondear((baseVes * porcentajeIvaAplicado) / 100);
  const ivaUsd = redondear((baseUsd * porcentajeIvaAplicado) / 100);
  const totalVes = redondear(baseVes + ivaVes);
  const totalUsd = redondear(baseUsd + ivaUsd);
  const stock = Number(variante ? variante.stock : producto?.stock) || 0;

  return {
    cantidad: cantidadNumero,
    precioUnitarioVes: precios.ves,
    precioUnitarioUsd: precios.usd,
    subtotalVes,
    subtotalUsd,
    descuentoVes,
    descuentoUsd,
    baseVes,
    baseUsd,
    ivaVes,
    ivaUsd,
    totalVes,
    totalUsd,
    stock,
  };
}
