const CACHE_OCR = "ocr-recursos";
const RUTA_BASE = "/ocr";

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

export function ocrSoportado() {
  return (
    typeof window !== "undefined" &&
    typeof Worker !== "undefined" &&
    typeof WebAssembly !== "undefined" &&
    typeof caches !== "undefined"
  );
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

export async function estadoRecursosOcr() {
  if (!ocrSoportado()) {
    return { soportado: false, descargado: false, archivos: 0, bytes: 0 };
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
    return { soportado: true, descargado: false, archivos: 0, bytes: 0 };
  }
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
  if (!ocrSoportado()) return false;
  return caches.delete(CACHE_OCR);
}

export async function leerTicketConOcr(archivo, onProgreso) {
  if (!ocrSoportado()) {
    throw new Error(
      "Este navegador no permite leer tickets con OCR. Usa Chrome o Edge."
    );
  }
  if (!archivo) {
    throw new Error("Selecciona primero una foto del ticket.");
  }

  onProgreso?.({ progreso: 0.02, mensaje: "Preparando OCR..." });
  const { createWorker } = await import("tesseract.js");

  let worker = null;
  try {
    worker = await createWorker("spa", 1, {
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
          onProgreso?.({
            progreso: 0.35 + progreso * 0.65,
            mensaje: "Leyendo la imagen...",
          });
        } else if (estado.includes("language")) {
          onProgreso?.({ progreso: 0.2, mensaje: "Cargando español..." });
        } else if (estado.includes("core") || estado.includes("initializ")) {
          onProgreso?.({ progreso: 0.1, mensaje: "Iniciando motor OCR..." });
        }
      },
    });
    onProgreso?.({ progreso: 0.35, mensaje: "Reconociendo texto..." });
    const resultado = await worker.recognize(archivo);
    onProgreso?.({ progreso: 1, mensaje: "Texto reconocido." });
    return String(resultado?.data?.text || "").trim();
  } catch (error) {
    const mensaje = String(error?.message || error || "");
    if (mensaje.includes("WebAssembly") || mensaje.includes("TesseractCore")) {
      throw new Error(
        "Este dispositivo no pudo iniciar el OCR. Puedes escribir el ticket a mano o usar el teléfono como escáner."
      );
    }
    throw new Error("No se pudo leer la foto del ticket. Intenta con otra imagen.");
  } finally {
    if (worker) {
      try {
        await worker.terminate();
      } catch {
        // El worker pudo terminar antes de tiempo.
      }
    }
  }
}
