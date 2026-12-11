// Frases cortas usadas por el asistente de voz del POS.
// Se mantienen puras (sin imports) para poder probarlas fácilmente.

export function describirProducto(producto, variante) {
  const nombre = String(producto?.nombre || "").trim();
  const sufijo = variante ? String(variante.nombre || "").trim() : "";
  if (!sufijo) return nombre;
  if (nombre.toLowerCase().includes(sufijo.toLowerCase())) return nombre;
  return `${nombre} ${sufijo}`.trim();
}

export function textoUnidades(cantidad) {
  const numero = Number(cantidad) || 1;
  return `${numero} ${numero === 1 ? "unidad" : "unidades"}`;
}

export function textoConfirmacionPrecio(producto, variante) {
  return `¿Precio de ${describirProducto(producto, variante)}?`;
}

export function textoConfirmacionVenta({ producto, variante, cantidad, totalTexto }) {
  const base = `¿Cobrar ${textoUnidades(cantidad)} de ${describirProducto(
    producto,
    variante
  )}`;
  const total = String(totalTexto || "").trim();
  return total ? `${base} por ${total}?` : `${base}?`;
}

const ETIQUETAS_PAGO = {
  efectivo: "efectivo",
  tarjeta: "punto de venta",
  biopago: "biopago",
  pagomovil: "pago móvil",
};

export function etiquetaMetodoPago(metodo) {
  return ETIQUETAS_PAGO[metodo] || "efectivo";
}

export function textoPreguntaMetodoPago() {
  return "¿Cómo va a pagar el cliente? Puede decir: efectivo, punto, biopago o pago móvil.";
}

export function textoPreguntaMonto(totalTexto) {
  const total = String(totalTexto || "").trim();
  return total
    ? `¿Con cuánto paga el cliente? El total es ${total}.`
    : "¿Con cuánto paga el cliente?";
}

export function textoResumenPago({ metodo, totalTexto, recibidoTexto, cambioTexto }) {
  const etiqueta = etiquetaMetodoPago(metodo);
  const total = String(totalTexto || "").trim();
  if (metodo === "efectivo" && recibidoTexto) {
    const cambio = String(cambioTexto || "").trim();
    return `Pago en efectivo. Recibe ${recibidoTexto}, total ${total}, cambio ${cambio}. ¿Confirmo?`;
  }
  return `Pago con ${etiqueta}. Total ${total}. ¿Confirmo?`;
}

export function textoResultadoVenta({
  numeroFactura,
  metodo,
  totalTexto,
  cambioTexto,
}) {
  const factura = numeroFactura ? `Factura ${numeroFactura} registrada` : "Venta registrada";
  const etiqueta = etiquetaMetodoPago(metodo);
  const total = String(totalTexto || "").trim();
  const cambio = String(cambioTexto || "").trim();
  const base = `${factura} con ${etiqueta}. Total ${total}.`;
  return cambio && cambio !== "0" ? `${base} Cambio ${cambio}.` : base;
}
