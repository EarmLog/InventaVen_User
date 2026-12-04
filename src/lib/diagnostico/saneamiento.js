export const CATEGORIAS_DIAGNOSTICO = [
  { valor: "escaner", etiqueta: "Escáner de códigos" },
  { valor: "inventario", etiqueta: "Inventario" },
  { valor: "ventas", etiqueta: "Ventas y cobros" },
  { valor: "sincronizacion", etiqueta: "Sincronización o nube" },
  { valor: "rendimiento", etiqueta: "Lentitud o pantalla en blanco" },
  { valor: "otro", etiqueta: "Otro problema" },
];

const CATEGORIAS_VALIDAS = new Set(CATEGORIAS_DIAGNOSTICO.map((item) => item.valor));

const CLAVES_SENSIBLES =
  /^(authorization|token|access_token|refresh_token|id_token|apikey|api_key|service_role|secret|password|passwd|contrasena|contraseña|clave|cookie|sesion|session)$/i;
const CLAVES_PROHIBIDAS = new Set(["__proto__", "prototype", "constructor"]);

const PATRONES_SENSIBLES = [
  [/Bearer\s+[A-Za-z0-9._~+/=-]+/gi, "Bearer [redactado]"],
  [
    /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g,
    "[token]",
  ],
  [/\bsb_[A-Za-z0-9_-]{8,}\b/gi, "[llave]"],
  [/\b(?:sk|pk|rk)_(?:live|test)_[A-Za-z0-9]+/gi, "[llave]"],
  [/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, "[correo]"],
  [/\b(?:\+?58[\s-]?)?0?4\d{2}[\s-]?\d{3}[\s-]?\d{4}\b/g, "[telefono]"],
  [/\b[VEJPGC]-?\d{6,9}-?\d\b/gi, "[documento]"],
  [/\b[A-Za-z0-9+/=_-]{80,}\b/g, "[cadena-larga]"],
];

const LIMITE_TEXTO = 2000;
const MAX_PROFUNDIDAD = 5;
const MAX_CLAVES = 40;
const MAX_ARRAY = 60;

export function sanearTexto(valor, limite = LIMITE_TEXTO) {
  let texto = String(valor ?? "");
  for (const [patron, reemplazo] of PATRONES_SENSIBLES) {
    texto = texto.replace(patron, reemplazo);
  }
  texto = texto.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "");
  if (texto.length > limite) {
    texto = `${texto.slice(0, limite)}…`;
  }
  return texto;
}

export function sanearValor(valor, profundidad = 0, vistos = new WeakSet()) {
  if (valor === null || valor === undefined) return null;
  if (typeof valor === "string") return sanearTexto(valor);
  if (typeof valor === "number" || typeof valor === "boolean") return valor;
  if (typeof valor === "bigint") return String(valor);
  if (typeof valor === "function") return "[funcion]";
  if (valor instanceof Date) return valor.toISOString();
  if (valor instanceof Error) {
    return {
      nombre: sanearTexto(valor.name, 120),
      mensaje: sanearTexto(valor.message, 500),
      pila: sanearTexto(valor.stack, 1200),
    };
  }

  if (profundidad >= MAX_PROFUNDIDAD) return "[objeto-profundo]";
  if (typeof valor === "object") {
    if (vistos.has(valor)) return "[referencia-circular]";
    vistos.add(valor);
  }

  if (Array.isArray(valor)) {
    return valor.slice(0, MAX_ARRAY).map((item) =>
      sanearValor(item, profundidad + 1, vistos)
    );
  }

  if (typeof valor === "object") {
    const resultado = {};
    const entradas = Object.entries(valor).slice(0, MAX_CLAVES);
    for (const [clave, contenido] of entradas) {
      const claveSegura = sanearTexto(clave, 80);
      if (CLAVES_PROHIBIDAS.has(claveSegura)) continue;
      if (CLAVES_SENSIBLES.test(claveSegura)) {
        resultado[claveSegura] = "[redactado]";
      } else {
        resultado[claveSegura] = sanearValor(contenido, profundidad + 1, vistos);
      }
    }
    return resultado;
  }

  return sanearTexto(valor);
}

export function sanearCategoria(valor) {
  const categoria = String(valor || "").trim().toLowerCase();
  return CATEGORIAS_VALIDAS.has(categoria) ? categoria : "otro";
}

export function sanearEventos(eventos) {
  if (!Array.isArray(eventos)) return [];
  return eventos.slice(-80).map((evento) =>
    sanearValor({
      id: evento?.id,
      creadoEn: evento?.creadoEn,
      nivel: evento?.nivel === "error" ? "error" : evento?.nivel === "advertencia" ? "advertencia" : "info",
      origen: evento?.origen,
      mensaje: evento?.mensaje,
      detalle: evento?.detalle,
    })
  );
}

export function sanearEntorno(entorno) {
  const valor = sanearValor(entorno);
  return valor && typeof valor === "object" && !Array.isArray(valor) ? valor : {};
}
