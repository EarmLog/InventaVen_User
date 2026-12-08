const CANTIDADES_TEXTO = {
  un: 1,
  uno: 1,
  una: 1,
  dos: 2,
  tres: 3,
  cuatro: 4,
  cinco: 5,
  seis: 6,
  siete: 7,
  ocho: 8,
  nueve: 9,
  diez: 10,
  once: 11,
  doce: 12,
  trece: 13,
  catorce: 14,
  quince: 15,
  dieciseis: 16,
  diecisiete: 17,
  dieciocho: 18,
  diecinueve: 19,
  veinte: 20,
  veintiuno: 21,
  veintidos: 22,
  veintitres: 23,
  veinticuatro: 24,
  veinticinco: 25,
  veintiseis: 26,
  veintisiete: 27,
  veintiocho: 28,
  veintinueve: 29,
  treinta: 30,
};

const PALABRAS_PRECIO = [
  "precio",
  "precios",
  "cuanto",
  "cuanta",
  "cuesta",
  "cuestan",
  "vale",
  "valen",
  "cotiza",
  "cotizacion",
  "cotizame",
];

function normalizar(valor) {
  return String(valor ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function normalizarTextoVoz(valor) {
  return normalizar(valor);
}

export function sinPlurin(valor) {
  const texto = normalizar(valor);
  if (texto.endsWith("es")) return texto.slice(0, -2);
  if (texto.endsWith("s")) return texto.slice(0, -1);
  return texto;
}

export function tokens(valor) {
  return normalizar(valor).split(" ").filter(Boolean);
}

export function esIntencionVentaCobro(valor) {
  const texto = normalizar(valor);
  if (!texto) return false;
  return /(cobr|vend|agreg|sum|compr)/.test(texto);
}

export function esConsultaPrecio(valor) {
  const texto = normalizar(valor);
  if (!texto) return false;
  return PALABRAS_PRECIO.some((palabra) =>
    new RegExp(`\\b${palabra}\\b`).test(texto)
  );
}

export function detectarIntencionVoz(valor) {
  const texto = normalizar(valor);
  if (!texto) return "desconocida";
  if (/\b(no|cancelar|cancela|deshacer|deshace|olvidalo|espera)\b/.test(texto)) {
    return "cancelar";
  }
  if (/\b(repite|repetir|repetelo|otra vez|que dijiste)\b/.test(texto)) {
    return "repetir";
  }
  if (/\b(ayuda|instrucciones|como funciona|que puedo decir|comandos)\b/.test(texto)) {
    return "ayuda";
  }
  if (esConsultaPrecio(texto)) return "precio";
  if (esIntencionVentaCobro(texto)) return "venta";
  if (/\b(si|confirmo|confirmar|dale|ok|okay|correcto|listo|exacto)\b/.test(texto)) {
    return "confirmar";
  }
  return "desconocida";
}

export function extraerIndiceOpcion(valor, total = 0) {
  const ORDINALES = {
    primera: 1,
    primero: 1,
    segunda: 2,
    segundo: 2,
    tercera: 3,
    tercero: 3,
    cuarta: 4,
    cuarto: 4,
    quinta: 5,
    quinto: 5,
  };
  const texto = normalizar(valor);
  if (!texto) return null;
  const numero = texto.match(/\d+/);
  if (numero) {
    const indice = Number(numero[0]);
    if (indice >= 1 && (!total || indice <= total)) return indice;
  }
  const palabras = texto.split(" ");
  for (const palabra of palabras) {
    const ordinal = ORDINALES[palabra];
    if (ordinal && (!total || ordinal <= total)) return ordinal;
    const cantidad = CANTIDADES_TEXTO[sinPlurin(palabra)] || CANTIDADES_TEXTO[palabra];
    if (cantidad) {
      if (!total || cantidad <= total) return cantidad;
    }
  }
  return null;
}

export function extraerCantidadDeComando(valor) {
  const texto = normalizar(valor);
  const numeros = texto.match(/\d+(?:[.,]\d+)?/g) || [];
  if (numeros.length) {
    const numero = Number(numeros[numeros.length - 1].replace(",", "."));
    if (Number.isFinite(numero) && numero > 0) return Math.floor(numero);
  }
  const palabras = texto.split(" ");
  for (const palabra of palabras) {
    const base = sinPlurin(palabra);
    const cantidad = CANTIDADES_TEXTO[base] || CANTIDADES_TEXTO[palabra];
    if (cantidad) return cantidad;
  }
  return 1;
}

export function extraerTextoDeProducto(valor) {
  const texto = normalizar(valor);
  const patronCantidad = new RegExp(`\\b(${Object.keys(CANTIDADES_TEXTO).join("|")})\\b`, "g");
  const patronPrecio = new RegExp(`\\b(${PALABRAS_PRECIO.join("|")})\\b`, "g");
  const salida = texto
    .replace(patronCantidad, " ")
    .replace(patronPrecio, " ")
    .replace(/[^\w\s]/g, " ")
    .split(" ")
    .filter((palabra) => {
      if (!palabra) return false;
      if (/(cobr|vend|agreg|sum|compr)/.test(palabra)) return false;
      return !["de", "del", "la", "el", "los", "las", "lo", "mi", "mis", "para", "por"].includes(
        palabra
      );
    });
  return salida.join(" ").trim();
}
