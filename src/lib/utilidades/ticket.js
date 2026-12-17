import { normalizarCodigo } from "./codigos";
import {
  normalizarParaComparacion,
  parsearLineasTexto,
  parsearLineasEstructuradas,
  normalizarUnidad,
  esUnidadPaquete,
} from "./ticketColumnas";
import { redondear } from "./formato";
import { precioUnitarioVariante } from "./precios";

const UMBRAL_MATCH = 45;
const MARGEN_AMBIGUEDAD = 12;

function tokens(valor) {
  return normalizarParaComparacion(valor).split(" ").filter((t) => t.length > 1);
}

function distanciaLevenshtein(a, b) {
  if (a === b) return 0;
  if (a.length === 0) return b.length;
  if (b.length === 0) return a.length;
  const matriz = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(a.length).fill(0)]);
  for (let j = 0; j < b.length; j += 1) matriz[0][j + 1] = j + 1;
  for (let i = 1; i <= a.length; i += 1) {
    for (let j = 1; j <= b.length; j += 1) {
      const costo = a[i - 1] === b[j - 1] ? 0 : 1;
      matriz[i][j] = Math.min(
        matriz[i - 1][j] + 1,
        matriz[i][j - 1] + 1,
        matriz[i - 1][j - 1] + costo
      );
    }
  }
  return matriz[a.length][b.length];
}

function similitud(a, b) {
  if (a === b) return 1;
  if (!a || !b) return 0;
  if (a.length === 1 || b.length === 1) {
    return a === b ? 1 : 0.5;
  }
  return 1 - distanciaLevenshtein(a, b) / Math.max(a.length, b.length);
}

function puntuarCoincidencia(producto, variante, consulta) {
  const nombreProducto = normalizarParaComparacion(producto?.nombre || "");
  const nombreVariante = normalizarParaComparacion(variante?.nombre || "");
  const sku = normalizarCodigo(variante?.sku || producto?.sku || "");
  const codigo = normalizarCodigo(producto?.codigoBarra || "");
  const consultaNorm = normalizarParaComparacion(consulta);
  const consultaCodigo = normalizarCodigo(consulta);
  if (!consultaNorm) return 0;
  let puntaje = 0;
  if (sku && consultaCodigo && (sku === consultaCodigo || consultaCodigo.includes(sku))) puntaje += 200;
  if (codigo && consultaCodigo && (codigo === consultaCodigo || consultaCodigo.includes(codigo))) puntaje += 200;

  const objetivo = nombreVariante ? `${nombreProducto} ${nombreVariante}` : nombreProducto;
  if (!objetivo) return puntaje;
  if (objetivo === consultaNorm) puntaje += 120;
  else if (objetivo.includes(consultaNorm) || consultaNorm.includes(objetivo)) puntaje += 55;

  const tokensConsulta = tokens(consultaNorm);
  const tokensObjetivo = tokens(objetivo);
  if (tokensConsulta.length && tokensObjetivo.length) {
    let suma = 0;
    let exactos = 0;
    for (const token of tokensConsulta) {
      let mejor = 0;
      for (const objetivoToken of tokensObjetivo) {
        const valor = token === objetivoToken ? 1 : similitud(token, objetivoToken);
        if (valor > mejor) mejor = valor;
      }
      if (mejor >= 0.999) exactos += 1;
      suma += mejor;
    }
    puntaje += (suma / tokensConsulta.length) * 80;
    if (exactos === tokensConsulta.length) puntaje += 15;
  }
  return Math.round(puntaje * 100) / 100;
}

function buscarCoincidencia(fila, productos) {
  const consulta = fila?.descripcion;
  let mejor = null;
  let segundo = null;
  for (const producto of productos || []) {
    if (!producto || producto.activo === false) continue;
    const variantes = (producto.variantes || []).filter((v) => v.activo !== false);
    if (variantes.length > 0) {
      for (const variante of variantes) {
        const puntaje = puntuarCoincidencia(producto, variante, consulta);
        if (!mejor || puntaje > mejor.puntaje) {
          segundo = mejor;
          mejor = { producto, variante, puntaje };
        } else if (!segundo || puntaje > segundo.puntaje) {
          segundo = { producto, variante, puntaje };
        }
      }
    } else {
      const puntaje = puntuarCoincidencia(producto, null, consulta);
      if (!mejor || puntaje > mejor.puntaje) {
        segundo = mejor;
        mejor = { producto, variante: null, puntaje };
      } else if (!segundo || puntaje > segundo.puntaje) {
        segundo = { producto, variante: null, puntaje };
      }
    }
  }
  let ambiguo = false;
  if (mejor && mejor.puntaje >= UMBRAL_MATCH) {
    const margen = mejor && segundo ? mejor.puntaje - segundo.puntaje : Infinity;
    ambiguo = margen < MARGEN_AMBIGUEDAD && mejor.puntaje < 150;
  }
  return { mejor, segundo, ambiguo };
}

function obtenerStock(producto, variante) {
  const fuente = variante ? variante.stock : producto?.stock;
  const numero = Number(fuente);
  return Number.isFinite(numero) ? Math.max(0, numero) : 0;
}

function convertirCantidad(producto, unidad, cantidad) {
  if (unidad && esUnidadPaquete(normalizarUnidad(unidad)) && producto?.tipoEmpaque === "unidad") {
    const unidadesPorEmpaque = Math.max(1, Number(producto.unidadesPorBulto) || 1);
    if (unidadesPorEmpaque > 1) {
      return { cantidadUnidades: cantidad * unidadesPorEmpaque, aplicado: true, unidadesPorEmpaque };
    }
  }
  return { cantidadUnidades: cantidad, aplicado: false, unidadesPorEmpaque: 1 };
}

function resolverPreciosTicket(fila, preciosSistema, cantidadUnidades) {
  const precios = (fila?.precios || []).map(Number).filter((n) => Number.isFinite(n) && n > 0);
  if (!precios.length) return null;
  const sistema = {
    VES: Number(preciosSistema?.ves) || 0,
    USD: Number(preciosSistema?.usd) || 0,
  };
  const monedas = fila?.moneda ? [fila.moneda] : ["VES", "USD"];
  let mejor = null;
  for (const moneda of monedas) {
    const esperadoUnit = sistema[moneda];
    if (!esperadoUnit || esperadoUnit <= 0) continue;
    let precioTicket = null;
    let totalTicket = null;
    if (precios.length >= 2) {
      precioTicket = precios[precios.length - 2];
      totalTicket = precios[precios.length - 1];
    } else if (precios.length === 1) {
      const unico = precios[0];
      if (cantidadUnidades <= 1) {
        precioTicket = unico;
        totalTicket = unico;
      } else {
        const esperadoTotal = esperadoUnit * cantidadUnidades;
        const difUnit = Math.abs(unico - esperadoUnit) / (esperadoUnit || 1);
        const difTotal = Math.abs(unico - esperadoTotal) / (esperadoTotal || 1);
        if (difTotal < difUnit) {
          precioTicket = unico / cantidadUnidades;
          totalTicket = unico;
        } else {
          precioTicket = unico;
          totalTicket = unico * cantidadUnidades;
        }
      }
    }
    if (precioTicket == null) continue;
    const diferenciaPct = ((precioTicket - esperadoUnit) / esperadoUnit) * 100;
    const candidato = {
      moneda,
      precioTicket,
      totalTicket,
      esperadoUnit,
      diferenciaPct: redondear(diferenciaPct, 2),
    };
    if (!mejor || Math.abs(candidato.diferenciaPct) < Math.abs(mejor.diferenciaPct)) mejor = candidato;
  }
  return mejor;
}

export function evaluarFilaConProducto(fila, producto, variante, opciones = {}) {
  const cantidadBase = Math.max(1, Math.floor(Number(fila?.cantidad) || 1));
  const conversion = convertirCantidad(producto, fila?.unidad, cantidadBase);
  const cantidadUnidades =
    Number.isFinite(Number(fila?.cantidadUnidades)) && Number(fila.cantidadUnidades) > 0
      ? Number(fila.cantidadUnidades)
      : conversion.cantidadUnidades;
  const stock = obtenerStock(producto, variante);
  const sinStock = stock < cantidadUnidades - 0.0001;
  const preciosSistema = precioUnitarioVariante(producto, variante);
  const comparacion = resolverPreciosTicket(fila, preciosSistema, cantidadUnidades);
  const tolerancia = Number(opciones?.toleranciaPrecio ?? 5);
  let precioDistinto = false;
  if (comparacion) {
    precioDistinto = Math.abs(comparacion.diferenciaPct) > tolerancia;
  }
  const ambiguo = Boolean(opciones?.ambiguo);
  let estado = "encontrado";
  if (ambiguo) estado = "ambiguo";
  else if (sinStock) estado = "sin_stock";
  else if (precioDistinto) estado = "precio_distinto";
  return {
    ...fila,
    cantidadUnidades,
    unidad: fila?.unidad || null,
    empaque: conversion.aplicado ? { unidadesPorEmpaque: conversion.unidadesPorEmpaque } : null,
    producto,
    variante,
    stock,
    preciosSistema,
    comparacion,
    sinStock,
    precioDistinto,
    estado,
    seleccionado: !sinStock && !ambiguo,
  };
}

export function analizarTicketEstructurado(filas, productos = [], opciones = {}) {
  const resultados = [];
  for (const fila of filas || []) {
    if (!fila?.descripcion) continue;
    const { mejor, segundo, ambiguo } = buscarCoincidencia(fila, productos);
    if (!mejor || mejor.puntaje < UMBRAL_MATCH) {
      const cantidadUnidades =
        Number.isFinite(Number(fila?.cantidadUnidades)) && Number(fila.cantidadUnidades) > 0
          ? Number(fila.cantidadUnidades)
          : Number(fila?.cantidad) || 1;
      resultados.push({
        ...fila,
        producto: null,
        variante: null,
        puntaje: mejor?.puntaje || 0,
        estado: "no_encontrado",
        seleccionado: false,
        stock: null,
        sinStock: false,
        precioDistinto: false,
        cantidadUnidades,
        comparacion: null,
      });
      continue;
    }
    const opcionesEvaluacion = { ...opciones, ambiguo };
    resultados.push(evaluarFilaConProducto(fila, mejor.producto, mejor.variante, opcionesEvaluacion));
  }
  return resultados;
}

export function analizarTextoTicket(texto, productos = [], opciones = {}) {
  const filas = parsearLineasTexto(texto);
  return analizarTicketEstructurado(filas, productos, opciones);
}

export function analizarTicketOcr(lineasOcr, productos = [], opciones = {}) {
  const filas = parsearLineasEstructuradas(lineasOcr);
  return analizarTicketEstructurado(filas, productos, opciones);
}
