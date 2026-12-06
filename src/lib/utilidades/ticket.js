import { normalizarCodigo } from "./codigos";

function normalizarTexto(valor) {
  return String(valor ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function tokens(valor) {
  return normalizarTexto(valor).split(" ").filter((t) => t.length > 1);
}

function extraerCantidadYNombre(linea) {
  const limpia = String(linea || "").trim();
  if (!limpia) return null;

  // patrones: "2x arroz", "arroz x2", "arroz 2", "2 arroz"
  let cantidad = 1;
  let nombre = limpia;

  const porX = limpia.match(/^(\d{1,3})\s*[xX]\s+(.+)$/);
  if (porX) {
    cantidad = Number(porX[1]) || 1;
    nombre = porX[2];
  } else {
    const xFinal = limpia.match(/^(.+?)\s+[xX]\s*(\d{1,3})$/);
    if (xFinal) {
      nombre = xFinal[1];
      cantidad = Number(xFinal[2]) || 1;
    } else {
      const numeroInicio = limpia.match(/^(\d{1,3})\s+(.+)$/);
      if (numeroInicio && !/^\d{4,}$/.test(numeroInicio[1])) {
        cantidad = Number(numeroInicio[1]) || 1;
        nombre = numeroInicio[2];
      } else {
        const numeroFinal = limpia.match(/^(.+?)\s+(\d{1,3})$/);
        if (numeroFinal) {
          nombre = numeroFinal[1];
          cantidad = Number(numeroFinal[2]) || 1;
        }
      }
    }
  }

  // quitar precios comunes al final (ej: 12,50 / 12.50 / Bs 12)
  nombre = nombre
    .replace(/\b(bs\.?|usd|\$|ref)\s*\d+([.,]\d+)?\b/gi, " ")
    .replace(/\b\d+([.,]\d{2})\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (!normalizarTexto(nombre)) return null;
  return { cantidad: Math.max(1, cantidad), nombre };
}

function puntuarCoincidencia(producto, variante, consulta) {
  const nombreProducto = normalizarTexto(producto?.nombre || "");
  const nombreVariante = normalizarTexto(variante?.nombre || "");
  const sku = normalizarCodigo(variante?.sku || producto?.sku || "");
  const codigo = normalizarCodigo(producto?.codigoBarra || "");
  const consultaNorm = normalizarTexto(consulta);
  const consultaCodigo = normalizarCodigo(consulta);

  if (!consultaNorm) return 0;
  let puntaje = 0;

  if (sku && consultaCodigo && (sku === consultaCodigo || consultaCodigo.includes(sku))) puntaje += 120;
  if (codigo && consultaCodigo && (codigo === consultaCodigo || consultaCodigo.includes(codigo))) puntaje += 120;

  const objetivo = nombreVariante ? `${nombreProducto} ${nombreVariante}` : nombreProducto;
  if (!objetivo) return puntaje;
  if (objetivo === consultaNorm) puntaje += 100;
  if (objetivo.includes(consultaNorm) || consultaNorm.includes(objetivo)) puntaje += 60;

  const tokensConsulta = tokens(consultaNorm);
  const tokensObjetivo = tokens(objetivo);
  if (tokensConsulta.length) {
    let aciertos = 0;
    tokensConsulta.forEach((t) => {
      if (tokensObjetivo.some((o) => o === t || o.startsWith(t) || t.startsWith(o))) aciertos += 1;
    });
    puntaje += (aciertos / tokensConsulta.length) * 50;
  }
  return puntaje;
}

export function analizarTextoTicket(texto, productos = []) {
  const lineas = String(texto || "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const resultados = [];
  for (const linea of lineas) {
    // ignorar líneas típicas de totales/encabezados
    const norma = normalizarTexto(linea);
    if (!norma) continue;
    if (/^(total|subtotal|iva|pago|cambio|fecha|hora|factura|rif|direccion|telefono|gracias|ticket)/.test(norma)) continue;

    const extra = extraerCantidadYNombre(linea);
    if (!extra) continue;

    let mejor = null;
    for (const producto of productos || []) {
      if (producto?.activo === false) continue;
      const variantes = Array.isArray(producto.variantes) ? producto.variantes : [];
      if (variantes.length > 0) {
        for (const variante of variantes) {
          const puntaje = puntuarCoincidencia(producto, variante, extra.nombre);
          if (!mejor || puntaje > mejor.puntaje) {
            mejor = { producto, variante, puntaje };
          }
        }
      } else {
        const puntaje = puntuarCoincidencia(producto, null, extra.nombre);
        if (!mejor || puntaje > mejor.puntaje) {
          mejor = { producto, variante: null, puntaje };
        }
      }
    }

    const umbral = 35;
    if (mejor && mejor.puntaje >= umbral) {
      const stock = mejor.variante ? Number(mejor.variante.stock || 0) : null;
      resultados.push({
        linea,
        nombreDetectado: extra.nombre,
        cantidad: extra.cantidad,
        producto: mejor.producto,
        variante: mejor.variante,
        puntaje: mejor.puntaje,
        estado: stock !== null && stock < extra.cantidad ? "sin_stock" : "encontrado",
        seleccionado: !(stock !== null && stock < extra.cantidad),
      });
    } else {
      resultados.push({
        linea,
        nombreDetectado: extra.nombre,
        cantidad: extra.cantidad,
        producto: null,
        variante: null,
        puntaje: mejor?.puntaje || 0,
        estado: "no_encontrado",
        seleccionado: false,
      });
    }
  }
  return resultados;
}
