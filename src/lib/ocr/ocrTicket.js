const CACHE_OCR = "ocr-recursos";
const RUTA_BASE = "/ocr";

const PSM_TICKET = "6";
const PSM_COLUMNA = "4";
const ANCHO_OBJETIVO = 2000;
const ESCALA_MIN = 0.5;
const ESCALA_MAX = 3;
const MIN_CARACTERES_REINTENTO = 24;
const UMBRAL_CONFIANZA_REINTENTO = 55;

export const RECURSOS_OCR = [
  {
    url: `${RUTA_BASE}/worker.min.js`,
    nombre: "Motor OCR",
    clave: "worker",
  },
  {
    url: `${RUTA_BASE}/tesseract-core-simd-lstm.wasm.js`,
    nombre: "Núcleo OCR",
    clave: "core",
  },
  {
    url: `${RUTA_BASE}/tesseract-core-simd-lstm.wasm`,
    nombre: "Binario OCR",
    clave: "wasm",
  },
  {
    url: `${RUTA_BASE}/lang/spa.traineddata.gz`,
    nombre: "Español OCR",
    clave: "spa",
  },
];

let promesaWorker = null;
let progresoActual = null;

export function ocrSoportado() {
  return (
    typeof window !== "undefined" &&
    typeof Worker !== "undefined" &&
    typeof WebAssembly !== "undefined" &&
    typeof caches !== "undefined"
  );
}

function notificarProgreso(info) {
  if (typeof progresoActual === "function") {
    progresoActual(info);
  }
}

async function crearWorkerOcr() {
  const { createWorker } = await import("tesseract.js");
  return createWorker("spa", 1, {
    workerPath: `${RUTA_BASE}/worker.min.js`,
    corePath: `${RUTA_BASE}/tesseract-core-simd-lstm.wasm.js`,
    langPath: `${RUTA_BASE}/lang`,
    gzip: true,
    cacheMethod: "none",
    workerBlobURL: false,
    logger: (mensaje) => {
      const estado = String(mensaje?.status || "");
      const progreso = Number(mensaje?.progress) || 0;
      if (estado.includes("recognizing")) {
        notificarProgreso({ progreso: 0.35 + progreso * 0.65, mensaje: "Leyendo la imagen..." });
      } else if (estado.includes("language")) {
        notificarProgreso({ progreso: 0.2, mensaje: "Cargando español..." });
      } else if (estado.includes("core") || estado.includes("initializ")) {
        notificarProgreso({ progreso: 0.1, mensaje: "Iniciando motor OCR..." });
      }
    },
  });
}

async function obtenerWorkerOcr() {
  if (!promesaWorker) {
    promesaWorker = crearWorkerOcr().catch((error) => {
      promesaWorker = null;
      throw error;
    });
  }
  return promesaWorker;
}

export async function liberarWorkerOcr() {
  const actual = promesaWorker;
  promesaWorker = null;
  if (!actual) return;
  try {
    const worker = await actual;
    if (worker && typeof worker.terminate === "function") {
      await worker.terminate();
    }
  } catch {
  }
}

export async function estadoRecursosOcr() {
  if (!ocrSoportado()) {
    return { soportado: false, descargado: false, archivos: 0, total: RECURSOS_OCR.length, bytes: 0 };
  }
  try {
    const cache = await caches.open(CACHE_OCR);
    let archivos = 0;
    let bytes = 0;
    for (const recurso of RECURSOS_OCR) {
      const respuesta = await cache.match(recurso.url);
      if (respuesta) {
        archivos += 1;
        const blob = await respuesta.blob();
        bytes += blob.size;
      }
    }
    return {
      soportado: true,
      descargado: archivos === RECURSOS_OCR.length,
      archivos,
      total: RECURSOS_OCR.length,
      bytes,
    };
  } catch {
    return { soportado: true, descargado: false, archivos: 0, total: RECURSOS_OCR.length, bytes: 0 };
  }
}

async function cargarImagen(archivo) {
  if (typeof createImageBitmap === "function") {
    try {
      const mapa = await createImageBitmap(archivo);
      return {
        imagen: mapa,
        ancho: mapa.width,
        alto: mapa.height,
        liberar: () => {
          if (typeof mapa.close === "function") mapa.close();
        },
      };
    } catch {
    }
  }
  const url = URL.createObjectURL(archivo);
  try {
    const imagen = await new Promise((resolver, rechazar) => {
      const elemento = new Image();
      elemento.onload = () => resolver(elemento);
      elemento.onerror = () => rechazar(new Error("No se pudo abrir la imagen."));
      elemento.src = url;
    });
    return {
      imagen,
      ancho: imagen.naturalWidth,
      alto: imagen.naturalHeight,
      liberar: () => URL.revokeObjectURL(url),
    };
  } catch (error) {
    URL.revokeObjectURL(url);
    throw error;
  }
}

function aplicarGrisYContraste(contexto, ancho, alto) {
  const datos = contexto.getImageData(0, 0, ancho, alto);
  const pixeles = datos.data;
  const total = ancho * alto;
  const grises = new Uint8ClampedArray(total);
  let minimo = 255;
  let maximo = 0;
  for (let i = 0, posicion = 0; i < pixeles.length; i += 4, posicion += 1) {
    const gris = Math.round(
      pixeles[i] * 0.299 + pixeles[i + 1] * 0.587 + pixeles[i + 2] * 0.114
    );
    grises[posicion] = gris;
    if (gris < minimo) minimo = gris;
    if (gris > maximo) maximo = gris;
  }
  const rango = Math.max(1, maximo - minimo);
  for (let i = 0, posicion = 0; i < pixeles.length; i += 4, posicion += 1) {
    let valor = ((grises[posicion] - minimo) / rango) * 255;
    valor = (valor - 128) * 1.2 + 128;
    valor = Math.max(0, Math.min(255, valor));
    pixeles[i] = valor;
    pixeles[i + 1] = valor;
    pixeles[i + 2] = valor;
    pixeles[i + 3] = 255;
  }
  contexto.putImageData(datos, 0, 0);
}

export async function prepararImagenParaOcr(archivo, opciones = {}) {
  const rotar = Number(opciones?.rotar) || 0;
  if (typeof document === "undefined") {
    return { blob: archivo, ancho: 0, alto: 0 };
  }
  if (!archivo) {
    throw new Error("Selecciona primero una foto del ticket.");
  }
  const recurso = await cargarImagen(archivo);
  try {
    if (!recurso.ancho || !recurso.alto) {
      return { blob: archivo, ancho: 0, alto: 0 };
    }
    const escala = Math.min(
      ESCALA_MAX,
      Math.max(ESCALA_MIN, ANCHO_OBJETIVO / recurso.ancho)
    );
    const anchoDibujo = Math.max(1, Math.round(recurso.ancho * escala));
    const altoDibujo = Math.max(1, Math.round(recurso.alto * escala));
    const grados = ((rotar % 360) + 360) % 360;
    const intercambia = grados === 90 || grados === 270;
    const lienzo = document.createElement("canvas");
    lienzo.width = intercambia ? altoDibujo : anchoDibujo;
    lienzo.height = intercambia ? anchoDibujo : altoDibujo;
    const contexto = lienzo.getContext("2d", { willReadFrequently: true });
    if (!contexto) {
      return { blob: archivo, ancho: 0, alto: 0 };
    }
    contexto.fillStyle = "#ffffff";
    contexto.fillRect(0, 0, lienzo.width, lienzo.height);
    contexto.save();
    contexto.translate(lienzo.width / 2, lienzo.height / 2);
    contexto.rotate((grados * Math.PI) / 180);
    contexto.drawImage(recurso.imagen, -anchoDibujo / 2, -altoDibujo / 2, anchoDibujo, altoDibujo);
    contexto.restore();
    aplicarGrisYContraste(contexto, lienzo.width, lienzo.height);
    const blob = await new Promise((resolver) => {
      lienzo.toBlob((salida) => resolver(salida), "image/png", 0.95);
    });
    return {
      blob: blob || archivo,
      ancho: lienzo.width,
      alto: lienzo.height,
    };
  } finally {
    recurso.liberar();
  }
}

async function leerRespuestaConProgreso(respuesta, onProgreso) {
  const total = Number(respuesta.headers.get("content-length")) || 0;
  if (!respuesta.body || !total || typeof respuesta.body.getReader !== "function") {
    const blob = await respuesta.blob();
    onProgreso?.({ cargado: blob.size, total: blob.size || 0 });
    return new Response(blob, {
      status: respuesta.status,
      statusText: respuesta.statusText,
      headers: respuesta.headers,
    });
  }
  const lector = respuesta.body.getReader();
  const partes = [];
  let cargado = 0;
  while (true) {
    const { done, value } = await lector.read();
    if (done) break;
    partes.push(value);
    cargado += value.length;
    onProgreso?.({ cargado, total });
  }
  const blob = new Blob(partes);
  return new Response(blob, {
    status: respuesta.status,
    statusText: respuesta.statusText,
    headers: respuesta.headers,
  });
}

export async function descargarRecursosOcr(onProgreso) {
  if (!ocrSoportado()) {
    return {
      ok: false,
      motivo:
        "Este navegador no permite guardar el OCR. Usa Chrome, Edge o un navegador Chromium actualizado.",
    };
  }
  const cache = await caches.open(CACHE_OCR);
  let bytesTotales = 0;
  for (let indice = 0; indice < RECURSOS_OCR.length; indice += 1) {
    const recurso = RECURSOS_OCR[indice];
    const existente = await cache.match(recurso.url);
    if (existente) {
      const blob = await existente.blob();
      bytesTotales += blob.size;
      onProgreso?.({
        progreso: (indice + 1) / RECURSOS_OCR.length,
        cargado: bytesTotales,
        total: 0,
        mensaje: `Listo: ${recurso.nombre}`,
      });
      continue;
    }
    const respuesta = await fetch(recurso.url, { cache: "reload" });
    if (!respuesta.ok) {
      throw new Error(`No se pudo descargar ${recurso.nombre}.`);
    }
    const copia = respuesta.clone();
    const respuestaProgreso = await leerRespuestaConProgreso(copia, (info) => {
      const fraccion = info.total ? info.cargado / info.total : 0;
      onProgreso?.({
        progreso: (indice + fraccion) / RECURSOS_OCR.length,
        cargado: bytesTotales + info.cargado,
        total: 0,
        mensaje: `Descargando ${recurso.nombre}`,
      });
    });
    await cache.put(recurso.url, respuestaProgreso);
    const blob = await respuesta.blob();
    bytesTotales += blob.size;
    onProgreso?.({
      progreso: (indice + 1) / RECURSOS_OCR.length,
      cargado: bytesTotales,
      total: 0,
      mensaje: `Listo: ${recurso.nombre}`,
    });
  }
  return { ok: true, bytes: bytesTotales };
}

export async function borrarRecursosOcr() {
  await liberarWorkerOcr();
  return caches.delete(CACHE_OCR);
}

function extraerPalabrasDeLinea(linea) {
  const palabras = [];
  for (const palabra of linea?.words || []) {
    palabras.push({
      texto: String(palabra?.text || "").trim(),
      confianza: Number(palabra?.confidence) || 0,
      x0: Number(palabra?.bbox?.x0) || 0,
      y0: Number(palabra?.bbox?.y0) || 0,
      x1: Number(palabra?.bbox?.x1) || 0,
      y1: Number(palabra?.bbox?.y1) || 0,
    });
  }
  return palabras;
}

function extraerLineasDesdeBloques(bloques) {
  const lineas = [];
  for (const bloque of bloques || []) {
    for (const parrafo of bloque?.paragraphs || []) {
      for (const linea of parrafo?.lines || []) {
        const texto = String(linea?.text || "").replace(/\s+/g, " ").trim();
        if (!texto) continue;
        lineas.push({
          texto,
          confianza: Number(linea?.confidence) || 0,
          x0: Number(linea?.bbox?.x0) || 0,
          y0: Number(linea?.bbox?.y0) || 0,
          x1: Number(linea?.bbox?.x1) || 0,
          y1: Number(linea?.bbox?.y1) || 0,
          palabras: extraerPalabrasDeLinea(linea),
        });
      }
    }
  }
  return lineas;
}

function calcularConfianza(datos, lineas) {
  if (Number.isFinite(Number(datos?.confidence)) && Number(datos.confidence) > 0) {
    return Number(datos.confidence);
  }
  if (lineas.length) {
    return lineas.reduce((suma, linea) => suma + (Number(linea.confianza) || 0), 0) / lineas.length;
  }
  return 0;
}

async function reconocirConPsm(motor, imagen, psm) {
  await motor.setParameters({
    tessedit_pageseg_mode: psm,
    preserve_interword_spaces: "1",
    user_defined_dpi: "300",
  });
  const resultado = await motor.recognize(imagen, {}, { text: true, blocks: true });
  const datos = resultado?.data || {};
  const lineas = extraerLineasDesdeBloques(datos.blocks);
  return {
    texto: String(datos.text || "").trim(),
    lineas,
    confianza: calcularConfianza(datos, lineas),
  };
}

function debeReintentar(resultado) {
  const caracteres = String(resultado?.texto || "").replace(/\s/g, "").length;
  const confianza = Number(resultado?.confianza) || 0;
  return caracteres < MIN_CARACTERES_REINTENTO || confianza < UMBRAL_CONFIANZA_REINTENTO;
}

function puntuarResultado(resultado) {
  const caracteres = String(resultado?.texto || "").replace(/\s/g, "").length;
  const confianza = Number(resultado?.confianza) || 0;
  return caracteres * (0.5 + confianza / 100);
}

function manejarErrorOcr(error) {
  const mensaje = String(error?.message || error || "");
  if (mensaje.includes("WebAssembly") || mensaje.includes("TesseractCore")) {
    throw new Error(
      "Este dispositivo no pudo iniciar el OCR. Puedes escribir el ticket a mano o usar el teléfono como escáner."
    );
  }
  throw new Error("No se pudo leer la foto del ticket. Intenta con otra imagen.");
}

export async function leerTicketConOcrDetallado(archivo, opciones = {}) {
  const { rotar = 0, onProgreso } = opciones || {};
  if (!ocrSoportado()) {
    throw new Error("Este navegador no permite leer tickets con OCR. Usa Chrome o Edge.");
  }
  if (!archivo) {
    throw new Error("Selecciona primero una foto del ticket.");
  }
  progresoActual = onProgreso || null;
  onProgreso?.({ progreso: 0.02, mensaje: "Preparando OCR..." });
  try {
    const preparada = await prepararImagenParaOcr(archivo, { rotar });
    onProgreso?.({ progreso: 0.1, mensaje: "Iniciando motor OCR..." });
    const motor = await obtenerWorkerOcr();
    onProgreso?.({ progreso: 0.35, mensaje: "Reconociendo texto..." });
    let mejor = await reconocirConPsm(motor, preparada.blob, PSM_TICKET);
    if (debeReintentar(mejor)) {
      onProgreso?.({ progreso: 0.6, mensaje: "Reintentando lectura..." });
      const alternativa = await reconocirConPsm(motor, preparada.blob, PSM_COLUMNA);
      if (puntuarResultado(alternativa) > puntuarResultado(mejor)) {
        mejor = alternativa;
      }
    }
    onProgreso?.({ progreso: 1, mensaje: "Texto reconocido." });
    return {
      ...mejor,
      ancho: preparada.ancho,
      alto: preparada.alto,
      rotada: rotar,
    };
  } catch (error) {
    manejarErrorOcr(error);
  } finally {
    progresoActual = null;
  }
}

export async function leerTicketConOcr(archivo, onProgreso) {
  const resultado = await leerTicketConOcrDetallado(archivo, { onProgreso });
  return resultado.texto;
}
