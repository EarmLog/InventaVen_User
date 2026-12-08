import { normalizarTextoVoz, sinPlurin } from "./comandosVenta";

function tokensDe(valor) {
  return normalizarTextoVoz(valor).split(" ").filter(Boolean);
}

function puntuar({ producto, variante }, consulta) {
  const nombre = normalizarTextoVoz(variante?.nombre || producto?.nombre);
  const sku = normalizarTextoVoz(variante?.sku || producto?.sku || producto?.codigoBarra || "");
  const categoria = normalizarTextoVoz(producto?.categoria || "");
  const consultaNormalizada = normalizarTextoVoz(consulta);
  const tokensConsulta = tokensDe(consulta);
  const tokensNombre = tokensDe(nombre);
  let puntuacion = 0;

  if (nombre === consultaNormalizada) {
    puntuacion += 100;
  } else if (sinPlurin(nombre) === sinPlurin(consultaNormalizada)) {
    puntuacion += 90;
  }

  if (sku && (consultaNormalizada === sku || consultaNormalizada.includes(sku) || sku.includes(consultaNormalizada))) {
    puntuacion += 80;
  }

  if (categoria && consultaNormalizada.includes(categoria)) {
    puntuacion += 20;
  }

  const tokensCoinciden = tokensConsulta.every(
    (token) =>
      tokensNombre.some(
        (tokenNombre) =>
          token === tokenNombre || token.includes(tokenNombre) || tokenNombre.includes(token)
      )
  );
  if (tokensCoinciden) puntuacion += 60;

  const tokenCoincide = (token, texto) => {
    const primer = token;
    const segundo = sinPlurin(texto);
    return primer === segundo || texto.includes(primer) || primer.includes(segundo);
  };
  const tokensCoincidenParcialmente = tokensConsulta.every(
    (token) => tokensNombre.some((tokenNombre) => tokenCoincide(token, tokenNombre))
  );
  if (tokensCoincidenParcialmente) puntuacion += 40;

  return puntuacion;
}

export function buscarCandidatosVoz({ texto, productos, limite = 6 }) {
  const consulta = String(texto || "");
  const activos = (productos || []).filter((producto) => producto.activo !== false);
  const candidatos = [];

  for (const producto of activos) {
    const registros = [{ producto, variante: null }];
    for (const variante of producto.variantes || []) {
      registros.push({ producto, variante });
    }
    for (const registro of registros) {
      const puntuacion = puntuar(registro, consulta);
      if (puntuacion > 0) candidatos.push({ ...registro, puntuacion });
    }
  }

  candidatos.sort((a, b) => b.puntuacion - a.puntuacion);

  const vistos = new Set();
  const unicos = [];
  for (const candidato of candidatos) {
    if (vistos.has(candidato.producto.id)) continue;
    vistos.add(candidato.producto.id);
    unicos.push(candidato);
    if (unicos.length >= limite) break;
  }
  return unicos;
}

export function buscarProductoVoz({ texto, productos }) {
  const candidatos = buscarCandidatosVoz({ texto, productos, limite: 3 });
  const mejor = candidatos[0] || null;

  if (!mejor) {
    return {
      producto: null,
      variante: null,
      error: "No encontré el producto en el inventario.",
      candidatos: [],
    };
  }

  const error =
    mejor.producto?.variantes?.length && !mejor.variante
      ? "Producto ambiguo: selecciona la variante."
      : null;

  return {
    producto: mejor.producto,
    variante: mejor.variante,
    error,
    candidatos,
  };
}
