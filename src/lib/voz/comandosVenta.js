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
  "sale",
  "salen",
  "esta",
  "estan",
  "cotiza",
  "cotizacion",
  "cotizame",
  "cobran",
];

const PALABRAS_PEDIDO = [
  "dame",
  "damelo",
  "pasame",
  "traeme",
  "quiero",
  "necesito",
  "llevo",
  "llevame",
  "me das",
  "me llevo",
];

const PALABRAS_PAGO = [
  "efectivo",
  "contado",
  "billete",
  "billetes",
  "cash",
  "divisa",
  "divisas",
  "bolivar",
  "bolivares",
  "punto",
  "tarjeta",
  "debito",
  "credito",
  "pos",
  "terminal",
  "biopago",
  "bio",
  "huella",
  "biometrico",
  "pagomovil",
  "pago",
  "movil",
  "transferencia",
  "transferir",
  "transfer",
];

const FILLER_PRODUCTO = [
  "de",
  "del",
  "la",
  "el",
  "los",
  "las",
  "lo",
  "un",
  "una",
  "unos",
  "unas",
  "mi",
  "mis",
  "para",
  "por",
  "en",
  "con",
  "favor",
  "dame",
  "damelo",
  "pasame",
  "traeme",
  "quiero",
  "necesito",
  "llevo",
  "llevame",
  "me",
  "das",
  "que",
  "tiene",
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
  return /\b(cobr\w*|vend\w*|agrega\w*|agregar|suma\w*|compr\w*|factur\w*|lleva\w*)\b/.test(
    texto
  );
}

export function esIntencionPago(valor) {
  const texto = normalizar(valor);
  if (!texto) return false;
  return /\b(pago|paga|pagar|pagare|abono|abona|abonar)\b/.test(texto);
}

export function esPedidoSinAccion(valor) {
  const texto = normalizar(valor);
  if (!texto) return false;
  return PALABRAS_PEDIDO.some((palabra) =>
    new RegExp(`\\b${palabra}\\b`).test(texto)
  );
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
  if (
    /\b(no|cancelar|cancela|deshacer|deshace|olvidalo|espera|mal|negativo|equivocado)\b/.test(
      texto
    )
  ) {
    return "cancelar";
  }
  if (/\b(repite|repetir|repetelo|otra vez|que dijiste)\b/.test(texto)) {
    return "repetir";
  }
  if (/\b(ayuda|instrucciones|como funciona|que puedo decir|comandos)\b/.test(texto)) {
    return "ayuda";
  }
  if (esConsultaPrecio(texto)) return "precio";
  if (esIntencionPago(texto)) return "pago";
  if (esIntencionVentaCobro(texto)) return "venta";
  if (
    /\b(si|confirmo|confirmar|dale|ok|okay|correcto|listo|exacto|bien|claro|afirmativo|adelante|de una|de acuerdo)\b/.test(
      texto
    )
  ) {
    return "confirmar";
  }
  if (esPedidoSinAccion(texto)) return "producto";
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


function quitarMontoDeComando(valor) {
  return String(valor ?? "").replace(
    /\b(?:con|paga con|pagan con|recibe|recibo|entrega|entrego|abona con)\b\s+(?=(?:[\d.,]+|(?:un|uno|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce|trece|catorce|quince|dieciseis|diecisiete|dieciocho|diecinueve|veinte|treinta|cuarenta|cincuenta|sesenta|setenta|ochenta|noventa|cien|ciento|doscientos|trescientos|cuatrocientos|quinientos|seiscientos|setecientos|ochocientos|novecientos|mil|millon|millones)\b)).*$/i,
    " "
  );
}

export function extraerCantidadDeComando(valor) {
  const texto = normalizar(quitarMontoDeComando(valor));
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
      if (/(cobr|vend|agreg|sum|compr|factur|lleva)/.test(palabra)) {
        return false;
      }
      if (/^\d+$/.test(palabra)) return false;
      if (["mil", "millon", "millones"].includes(palabra)) return false;
      if (PALABRAS_PAGO.includes(palabra)) return false;
      return !FILLER_PRODUCTO.includes(palabra);
    });
  return salida.join(" ").trim();
}

export function detectarMetodoPago(valor) {
  const texto = normalizar(valor);
  if (!texto) return null;
  if (/\b(biopago|bio pago|huella|biometrico|dactilar)\b/.test(texto)) {
    return "biopago";
  }
  if (
    /\b(pago movil|pagomovil|pago por movil|transferencia|transferir|transfer)\b/.test(
      texto
    )
  ) {
    return "pagomovil";
  }
  if (
    /\b(punto|punto de venta|tarjeta|debito|credito|pos|terminal|pasarela)\b/.test(
      texto
    )
  ) {
    return "tarjeta";
  }
  if (/\b(efectivo|contado|billete|billetes|cash|divisa|bolivares)\b/.test(texto)) {
    return "efectivo";
  }
  return null;
}

const UNIDADES_NUMERO = {
  cero: 0,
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
};

const ESPECIALES_NUMERO = {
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
};

const DECENAS_NUMERO = {
  treinta: 30,
  cuarenta: 40,
  cincuenta: 50,
  sesenta: 60,
  setenta: 70,
  ochenta: 80,
  noventa: 90,
};

const CENTENAS_NUMERO = {
  cien: 100,
  ciento: 100,
  doscientos: 200,
  trescientos: 300,
  cuatrocientos: 400,
  quinientos: 500,
  seiscientos: 600,
  setecientos: 700,
  ochocientos: 800,
  novecientos: 900,
};

function valorPalabraNumero(palabra) {
  if (palabra in UNIDADES_NUMERO) return UNIDADES_NUMERO[palabra];
  if (palabra in ESPECIALES_NUMERO) return ESPECIALES_NUMERO[palabra];
  if (palabra in DECENAS_NUMERO) return DECENAS_NUMERO[palabra];
  if (palabra in CENTENAS_NUMERO) return CENTENAS_NUMERO[palabra];
  return null;
}

export function extraerMonto(valor) {
  const crudo = String(valor ?? "");
  const coincidencias = crudo.match(/\d[\d.,]*/g);
  if (coincidencias && coincidencias.length) {
    const ultimo = coincidencias[coincidencias.length - 1].replace(/[.,]+$/, "");
    let numero;
    if (/^\d{1,3}(\.\d{3})+$/.test(ultimo)) {
      numero = Number(ultimo.replace(/\./g, ""));
    } else if (/^\d{1,3}(,\d{3})+$/.test(ultimo)) {
      numero = Number(ultimo.replace(/,/g, ""));
    } else {
      numero = Number(ultimo.replace(/[.,]/g, ""));
    }
    if (Number.isFinite(numero) && numero > 0) return Math.round(numero);
  }

  const texto = normalizar(valor);
  if (!texto) return null;
  const palabras = texto.split(" ").filter(Boolean);
  let total = 0;
  let actual = 0;
  let reconocido = false;
  for (const palabra of palabras) {
    if (palabra === "mil") {
      actual = (actual || 1) * 1000;
      total += actual;
      actual = 0;
      reconocido = true;
      continue;
    }
    if (palabra === "millon" || palabra === "millones") {
      actual = (actual || 1) * 1000000;
      total += actual;
      actual = 0;
      reconocido = true;
      continue;
    }
    const numeroPalabra = valorPalabraNumero(palabra);
    if (numeroPalabra !== null) {
      actual += numeroPalabra;
      reconocido = true;
    }
  }
  const resultado = total + actual;
  return reconocido && resultado > 0 ? resultado : null;
}

export function extraerMontoRecibido(valor) {
  const texto = normalizar(valor);
  if (!texto) return null;
  const coincidencia = texto.match(
    /\b(?:con|paga con|pagan con|recibe|recibo|entrega|entrego|abona con)\b(.+)$/
  );
  if (!coincidencia) return null;
  return extraerMonto(coincidencia[1]);
}
