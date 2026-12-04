export function normalizarCodigo(valor) {
  return String(valor ?? "").trim().toLowerCase();
}

export function codigoDe(registro) {
  return String(registro?.codigoBarra ?? registro?.codigoBarras ?? "").trim();
}

export function coincideConTexto(registro, termino, campos = []) {
  const buscado = normalizarCodigo(termino);
  if (!buscado) return true;
  return campos.some((campo) =>
    normalizarCodigo(registro?.[campo]).includes(buscado)
  );
}

export function coincideConProducto(producto, codigo) {
  const buscado = normalizarCodigo(codigo);
  if (!buscado) return false;
  if (normalizarCodigo(producto?.sku) === buscado) return true;
  if (normalizarCodigo(codigoDe(producto)) === buscado) return true;
  return false;
}

export function coincideConVariante(variante, codigo) {
  const buscado = normalizarCodigo(codigo);
  if (!buscado) return false;
  if (normalizarCodigo(variante?.sku) === buscado) return true;
  if (normalizarCodigo(codigoDe(variante)) === buscado) return true;
  return false;
}

export function productoCoincideBusqueda(producto, termino) {
  const buscado = normalizarCodigo(termino);
  if (!buscado) return true;
  if (
    coincideConTexto(producto, buscado, [
      "nombre",
      "sku",
      "categoria",
      "descripcion",
    ])
  ) {
    return true;
  }
  if (normalizarCodigo(codigoDe(producto)).includes(buscado)) return true;
  return (producto?.variantes || []).some((variante) =>
    varianteCoincideBusqueda(variante, buscado)
  );
}

export function varianteCoincideBusqueda(variante, termino) {
  const buscado = normalizarCodigo(termino);
  if (!buscado) return true;
  if (coincideConTexto(variante, buscado, ["nombre", "sku"])) return true;
  return normalizarCodigo(codigoDe(variante)).includes(buscado);
}

export function buscarPorCodigo(productos, codigo) {
  const buscado = normalizarCodigo(codigo);
  if (!buscado) return null;
  for (const producto of productos || []) {
    if (coincideConProducto(producto, buscado)) {
      return { producto, variante: null };
    }
    const variante = (producto.variantes || []).find((registro) =>
      coincideConVariante(registro, buscado)
    );
    if (variante) {
      return { producto, variante };
    }
  }
  return null;
}
