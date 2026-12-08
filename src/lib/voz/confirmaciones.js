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
