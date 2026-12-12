import { normalizarTextoVoz, sinPlurin } from "./comandosVenta";

const SINONIMOS_GRUPO = {
  refresco: ["refresco", "bebida", "soda", "gaseosa"],
  bebida: ["bebida", "refresco", "soda", "gaseosa"],
  golosina: ["golosina", "chucheria", "dulce"],
  chucheria: ["chucheria", "golosina", "dulce"],
  alimento: ["alimento", "comida"],
  limpieza: ["limpieza", "aseo"],
};
import { claveFonetica, similitudTexto } from "./foneticaVoz";

const UMBRAL_CANDIDATO = 48;
const UMBRAL_CONFIANZA = 66;

function tokensDe(valor) {
  return normalizarTextoVoz(valor).split(" ").filter(Boolean);
}

function nombreCompleto({ producto, variante }) {
  const base = String(producto?.nombre || "").trim();
  const sufijo = String(variante?.nombre || "").trim();
  if (!sufijo) return base;
  if (base.toLowerCase().includes(sufijo.toLowerCase())) return base;
  return `${base} ${sufijo}`.trim();
}

function mejorCoincidenciaToken(token, tokensNombre) {
  const foneticaToken = claveFonetica(token);
  let mejor = 0;
  for (const tokenNombre of tokensNombre) {
    const similitud = similitudTexto(token, tokenNombre);
    const foneticaIgual =
      foneticaToken && foneticaToken === claveFonetica(tokenNombre) ? 1 : 0;
    const contiene =
      tokenNombre.includes(token) || token.includes(tokenNombre) ? 0.9 : 0;
    const valor = Math.max(similitud, foneticaIgual, contiene);
    if (valor > mejor) mejor = valor;
  }
  return mejor;
}

function puntuar({ producto, variante }, consulta) {
  const nombre = normalizarTextoVoz(nombreCompleto({ producto, variante }));
  const consultaNormalizada = normalizarTextoVoz(consulta);
  const tokensConsulta = tokensDe(consulta);
  const tokensNombre = tokensDe(nombre);
  if (!tokensConsulta.length || !tokensNombre.length) return 0;

  let sumaCoincidencias = 0;
  let coincidenciasFuertes = 0;
  for (const token of tokensConsulta) {
    const mejor = mejorCoincidenciaToken(token, tokensNombre);
    sumaCoincidencias += mejor;
    if (mejor >= 0.8) coincidenciasFuertes += 1;
  }
  const promedio = sumaCoincidencias / tokensConsulta.length;

  let puntuacion = promedio * 70;
  puntuacion += Math.min(20, coincidenciasFuertes * 10);

  if (nombre === consultaNormalizada) {
    puntuacion += 40;
  } else if (sinPlurin(nombre) === sinPlurin(consultaNormalizada)) {
    puntuacion += 30;
  }

  const claveNombre = claveFonetica(nombre);
  const claveConsulta = claveFonetica(consultaNormalizada);
  if (claveNombre && claveNombre === claveConsulta) {
    puntuacion += 25;
  }

  const sku = normalizarTextoVoz(
    variante?.sku || producto?.sku || producto?.codigoBarra || ""
  );
  if (
    sku &&
    (consultaNormalizada === sku ||
      consultaNormalizada.includes(sku) ||
      sku.includes(consultaNormalizada))
  ) {
    puntuacion += 60;
  }

  const categoria = normalizarTextoVoz(producto?.categoria || "");
  if (categoria && consultaNormalizada.includes(categoria)) {
    puntuacion += 10;
  }

  return puntuacion;
}

export function buscarCandidatosVoz({ texto, productos, limite = 6 }) {
  const consulta = String(texto || "");
  if (!normalizarTextoVoz(consulta)) return [];
  const activos = (productos || []).filter((producto) => producto.activo !== false);
  const candidatos = [];

  for (const producto of activos) {
    const registros = [{ producto, variante: null }];
    for (const variante of producto.variantes || []) {
      registros.push({ producto, variante });
    }
    for (const registro of registros) {
      const puntuacion = puntuar(registro, consulta);
      if (puntuacion >= UMBRAL_CANDIDATO) {
        candidatos.push({ ...registro, puntuacion });
      }
    }
  }

  candidatos.sort((a, b) => b.puntuacion - a.puntuacion);

  const vistos = new Set();
  const unicos = [];
  for (const candidato of candidatos) {
    const clave = `${candidato.producto.id}::${candidato.variante?.id || "base"}`;
    if (vistos.has(clave)) continue;
    vistos.add(clave);
    unicos.push(candidato);
    if (unicos.length >= limite) break;
  }
  return unicos;
}

export function buscarProductoVoz({ texto, productos }) {
  const candidatos = buscarCandidatosVoz({ texto, productos, limite: 4 });
  const mejor = candidatos[0] || null;

  if (!mejor) {
    return {
      producto: null,
      variante: null,
      error: "No encontré el producto en el inventario.",
      candidatos: [],
    };
  }

  const segundo = candidatos[1] || null;
  const confianzaSuficiente =
    mejor.puntuacion >= UMBRAL_CONFIANZA &&
    (!segundo || mejor.puntuacion - segundo.puntuacion >= 6);

  return {
    producto: mejor.producto,
    variante: mejor.variante,
    error: confianzaSuficiente ? null : "ambiguo",
    candidatos,
  };
}


function tokensGrupo(valor) {
  return normalizarTextoVoz(valor).split(" ").filter(Boolean);
}

function coincideTokenGrupo(token, tokensObjetivo) {
  const base = sinPlurin(token);
  for (const objetivo of tokensObjetivo) {
    const normalizado = sinPlurin(objetivo);
    if (!normalizado) continue;
    if (normalizado === base) return true;
    if (normalizado.includes(base) || base.includes(normalizado)) return true;
  }
  return false;
}

function sinonimosDe(token) {
  return SINONIMOS_GRUPO[sinPlurin(token)] || [];
}

export function buscarGrupoPrecio({ texto, productos, limite = 50 }) {
  const consulta = normalizarTextoVoz(texto);
  const tokensConsulta = consulta.split(" ").filter(Boolean);
  if (!tokensConsulta.length) {
    return { items: [], total: 0, esGrupo: false, tipo: "nombre", etiqueta: "", singular: "" };
  }

  const activos = (productos || []).filter((producto) => producto.activo !== false);
  const items = [];
  let esCategoria = false;

  for (const producto of activos) {
    const tokensNombre = tokensGrupo(producto.nombre);
    const tokensCategoria = tokensGrupo(producto.categoria);
    const objetivo = [...tokensNombre, ...tokensCategoria];

    const coincideTodo = tokensConsulta.every((token) => {
      if (coincideTokenGrupo(token, tokensNombre)) return true;
      if (coincideTokenGrupo(token, tokensCategoria)) {
        esCategoria = true;
        return true;
      }
      return sinonimosDe(token).some((sinonimo) =>
        coincideTokenGrupo(sinonimo, tokensCategoria)
      );
    });

    if (coincideTodo) {
      items.push({ producto, variante: null });
    }
  }

  const plural = tokensConsulta.some(
    (token) => token.length > 3 && /(s|es)$/.test(token)
  );
  const tipo = esCategoria ? "categoria" : plural ? "plural" : "nombre";
  const etiqueta = tokensConsulta[tokensConsulta.length - 1] || "productos";
  const singular = sinPlurin(etiqueta) || etiqueta;

  return {
    items: items.slice(0, limite),
    total: items.length,
    esGrupo: items.length > 1 && tipo !== "nombre",
    tipo,
    etiqueta,
    singular,
  };
}
