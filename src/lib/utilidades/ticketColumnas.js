const UNIDADES_PAQUETE = new Set([
  "und",
  "un",
  "unid",
  "unidad",
  "unidades",
  "pza",
  "pzas",
  "pieza",
  "piezas",
  "caja",
  "cajas",
  "cj",
  "paq",
  "paquete",
  "paquetes",
  "pack",
  "docena",
  "docenas",
  "bolsa",
  "bolsas",
  "botella",
  "botellas",
  "lata",
  "latas",
  "sobre",
  "sobres",
]);

const INICIO_IGNORADO = /^(total|subtotal|suma|iva|igtf|exento|descuento|dscto|pago|pagado|efectivo|punto|debito|credito|transferencia|cambio|vuelto|recibido|fecha|hora|factura|rif|cedula|ci|telefono|telf|direccion|cliente|vendedor|cajero|gracias|ticket|serial|control|monto|base|impuesto|propina|art[ií]culos?|c[oó]digo|descripci[oó]n|cantidad|cant|precio|importe|unidad|sub-total|nro|n[°º]|mesa|nombre|ruc)\b/i;

const CLAVES_IGNORADAS = [
  "codigo",
  "descripcion",
  "cantidad",
  "precio",
  "importe",
  "total",
  "monto",
  "articulo",
  "unidad",
];

export function normalizarParaComparacion(valor) {
  return String(valor ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function esLineaIgnorada(texto) {
  const norma = normalizarParaComparacion(texto);
  if (!norma) return true;
  if (INICIO_IGNORADO.test(norma)) return true;
  const palabras = norma.split(" ");
  let coincidencias = 0;
  for (const clave of CLAVES_IGNORADAS) {
    if (palabras.includes(clave)) coincidencias += 1;
  }
  if (coincidencias >= 2) return true;
  const letras = (norma.match(/[a-z]/g) || []).length;
  if (letras < 2) return true;
  return false;
}

export function normalizarUnidad(token) {
  return String(token || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z]/g, "");
}

export function esUnidadPaquete(unidad) {
  return UNIDADES_PAQUETE.has(unidad);
}

function analizarNumeroToken(token) {
  const limpio = String(token || "")
    .replace(/(\$|bs\.?|ves|usd|us\$|ref|bolivares?)/gi, " ")
    .replace(/[^\d.,]/g, "");
  if (!limpio || !/\d/.test(limpio) || !/^[\d.,]+$/.test(limpio)) return null;
  let normalizado = limpio;
  let decimales = 0;
  const indiceUltimoPunto = limpio.lastIndexOf(".");
  const indiceUltimaComa = limpio.lastIndexOf(",");
  if (indiceUltimoPunto >= 0 && indiceUltimaComa >= 0) {
    if (indiceUltimaComa > indiceUltimoPunto) {
      decimales = limpio.length - indiceUltimaComa - 1;
      normalizado = limpio.replace(/\./g, "").replace(",", ".");
    } else {
      decimales = limpio.length - indiceUltimoPunto - 1;
      normalizado = limpio.replace(/,/g, "");
    }
  } else if (indiceUltimoPunto >= 0 || indiceUltimaComa >= 0) {
    const separador = indiceUltimoPunto >= 0 ? "." : ",";
    const partes = limpio.split(separador);
    const detras = partes[partes.length - 1].length;
    if (detras > 0 && detras <= 2) {
      normalizado = `${partes[0]}.${partes[1]}`;
      decimales = detras;
    } else {
      normalizado = partes.join("");
    }
  }
  const numero = Number(normalizado);
  if (!Number.isFinite(numero)) return null;
  return { valor: numero, decimales };
}

function extraerCantidadYNombre(linea) {
  const limpia = String(linea || "").trim();
  if (!limpia) return null;
  let cantidad = 1;
  let nombre = limpia;
  const porX = limpia.match(/^(\d{1,4})\s*[xX]\s+(.+)$/);
  if (porX) {
    cantidad = Number(porX[1]) || 1;
    nombre = porX[2];
  } else {
    const xFinal = limpia.match(/^(.+?)\s+[xX]\s*(\d{1,4})$/);
    if (xFinal) {
      nombre = xFinal[1];
      cantidad = Number(xFinal[2]) || 1;
    } else {
      const numeroInicio = limpia.match(/^(\d{1,4})\s+(.+)$/);
      if (numeroInicio) {
        cantidad = Number(numeroInicio[1]) || 1;
        nombre = numeroInicio[2];
      } else {
        const numeroFinal = limpia.match(/^(.+?)\s+(\d{1,4})$/);
        if (numeroFinal) {
          nombre = numeroFinal[1];
          cantidad = Number(numeroFinal[2]) || 1;
        }
      }
    }
  }
  nombre = nombre
    .replace(/\b(bs\.?|usd|\$|ref)\s*\d+([.,]\d+)?\b/gi, " ")
    .replace(/\d+([.,]\d{2})\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!normalizarParaComparacion(nombre)) return null;
  return { cantidad: Math.max(1, cantidad), nombre };
}

function detectarMoneda(texto) {
  if (/(?:\$|usd|us\$)/i.test(texto)) return "USD";
  if (/(^|\s)(bs\.?|ves|bolivares?|ref)(\s|$)/i.test(texto)) return "VES";
  return null;
}

function extraerPrecios(texto) {
  const precios = [];
  const patron = /\d+[.,]\d{2}/g;
  let coincidencia;
  while ((coincidencia = patron.exec(texto)) !== null) {
    const info = analizarNumeroToken(coincidencia[0]);
    if (info) precios.push(info.valor);
  }
  return precios;
}

export function parsearLineaBase(texto, confianza = 0) {
  const original = String(texto || "").replace(/\s+/g, " ").trim();
  if (!original) return null;
  if (esLineaIgnorada(original)) return null;
  const extra = extraerCantidadYNombre(original);
  if (!extra) return null;
  let unidad = null;
  for (const token of original.split(" ").filter(Boolean)) {
    const candidato = normalizarUnidad(token);
    if (esUnidadPaquete(candidato)) {
      unidad = candidato;
      break;
    }
  }
  return {
    linea: original,
    descripcion: extra.nombre,
    cantidad: extra.cantidad,
    unidad,
    precios: extraerPrecios(original),
    moneda: detectarMoneda(original),
    confianza,
  };
}

export function parsearLineasTexto(texto) {
  const lineas = String(texto || "").split(/\r?\n/).map((linea) => linea.trim()).filter(Boolean);
  const filas = [];
  for (const linea of lineas) {
    const fila = parsearLineaBase(linea, 0);
    if (fila) filas.push(fila);
  }
  return filas;
}

export function parsearLineasEstructuradas(lineas) {
  const filas = [];
  for (const linea of lineas || []) {
    const texto = String(linea?.texto || "").replace(/\s+/g, " ").trim();
    if (!texto) continue;
    const fila = parsearLineaBase(texto, Number(linea?.confianza) || 0);
    if (fila) filas.push(fila);
  }
  return filas;
}
