const CANTIDADES_TEXTO = {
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

const INTENCIONES_TEXTO = [
  "cobrar",
  "cobro",
  "vender",
  "venta",
  "agregar",
  "sumar",
  "comprar",
  "compra",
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
  return INTENCIONES_TEXTO.some((palabra) => texto.includes(palabra));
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
  const patronIntencion = new RegExp(`\\b(${INTENCIONES_TEXTO.join("|")})\\b`, "g");
  const salida = texto
    .replace(patronCantidad, " ")
    .replace(patronIntencion, " ")
    .replace(/[^\w\s]/g, " ");
  return salida.replace(/\s+/g, " ").trim();
}
