import { VERSION_APP } from "@/lib/version";

export const CLAVE_CACHE_APP = "inventaven-cache-app";
export const EVENTO_CACHE_APP = "inventaven-cache-app";

export const RUTAS_CACHE_APP = [
  { ruta: "/panel", nombre: "Panel general" },
  { ruta: "/panel/inventario", nombre: "Inventario" },
  { ruta: "/panel/pos", nombre: "Punto de venta" },
  {
    ruta: "/panel/deudas-pendientes",
    nombre: "Deudas y pendientes",
  },
  {
    ruta: "/panel/deudas-pendientes?pestana=pendientes",
    nombre: "Pendientes por cobrar",
  },
  { ruta: "/panel/analisis", nombre: "Análisis" },
  { ruta: "/panel/fiscal", nombre: "Facturación/Cierre de Caja" },
  { ruta: "/panel/auditoria", nombre: "Auditoría" },
  { ruta: "/panel/tienda", nombre: "Tienda online" },
  { ruta: "/panel/configuracion", nombre: "Configuración" },
  { ruta: "/offline", nombre: "Pantalla sin conexión" },
];

function esNavegador() {
  return typeof window !== "undefined";
}

function mensajeError(error) {
  return error instanceof Error ? error.message : String(error || "Error desconocido");
}

function normalizarRuta(valor) {
  const url = new URL(valor, window.location.origin);
  url.hash = "";
  return url.href;
}

function candidatosRuta(valor) {
  const url = new URL(valor, window.location.origin);
  url.hash = "";
  const candidatos = [{ url: url.href, ignoreSearch: !url.search }];

  if (!url.search && !url.pathname.endsWith("/")) {
    const conBarra = new URL(url.href);
    conBarra.pathname = `${conBarra.pathname}/`;
    candidatos.push({ url: conBarra.href, ignoreSearch: true });
  }

  const unicas = new Map();
  for (const candidato of candidatos) {
    unicas.set(`${candidato.url}|${String(candidato.ignoreSearch)}`, candidato);
  }

  return [...unicas.values()];
}

async function buscarEnCaches(valor) {
  if (typeof caches === "undefined") {
    return { guardada: false, cache: null };
  }

  const nombres = await caches.keys();
  for (const nombre of nombres) {
    try {
      const cache = await caches.open(nombre);
      for (const candidato of candidatosRuta(valor)) {
        const respuesta = await cache.match(candidato.url, {
          ignoreSearch: candidato.ignoreSearch,
        });
        if (respuesta) {
          return { guardada: true, cache: nombre };
        }
      }
    } catch {
      // Un cache dañado no debe impedir que se revisen los demás.
    }
  }

  return { guardada: false, cache: null };
}

function guardarResultado(resultado) {
  if (!esNavegador()) return;
  try {
    window.localStorage.setItem(CLAVE_CACHE_APP, JSON.stringify(resultado));
  } catch {
    // El diagnóstico funciona aunque el navegador no permita guardar el resultado.
  }
}

function notificarResultado(resultado) {
  if (!esNavegador()) return;
  try {
    window.dispatchEvent(
      new CustomEvent(EVENTO_CACHE_APP, { detail: resultado })
    );
  } catch {
    // Navegadores antiguos pueden no soportar CustomEvent con detalle.
  }
}

export function leerEstadoCacheApp() {
  if (!esNavegador()) return null;
  try {
    const datos = JSON.parse(
      window.localStorage.getItem(CLAVE_CACHE_APP) || "null"
    );
    if (!datos || typeof datos !== "object") return null;
    return datos;
  } catch {
    return null;
  }
}

export function describirEstadoCache(resultado) {
  if (!resultado) {
    return {
      texto: "Revisando caché",
      variante: "neutra",
      detalle: "Todavía no se ha verificado el almacenamiento offline.",
    };
  }

  if (!resultado.disponible) {
    return {
      texto: "Offline no disponible",
      variante: "advertencia",
      detalle: "Este navegador o entorno no permite el modo sin conexión.",
    };
  }

  if (resultado.completo) {
    return {
      texto: "Offline listo",
      variante: "exito",
      detalle: "Las pantallas principales están guardadas en este dispositivo.",
    };
  }

  if (resultado.rutasGuardadas > 0) {
    return {
      texto: "Offline parcial",
      variante: "advertencia",
      detalle: `Faltan ${resultado.rutasFaltantes} rutas por guardar.`,
    };
  }

  return {
    texto: "Offline sin preparar",
    variante: "peligro",
    detalle: "Abre Configuración y prepara el modo sin conexión.",
  };
}

export async function auditarCacheApp({ rutas = RUTAS_CACHE_APP } = {}) {
  const resultado = {
    version: VERSION_APP,
    fecha: new Date().toISOString(),
    disponible: false,
    registrado: false,
    controlador: false,
    actualizacionPendiente: false,
    alcance: "",
    urlServiceWorker: "",
    persistido: null,
    usoBytes: 0,
    cuotaBytes: 0,
    caches: [],
    rutas: [],
    rutasGuardadas: 0,
    rutasTotales: rutas.length,
    rutasFaltantes: rutas.length,
    completo: false,
    errores: [],
  };

  if (!esNavegador()) {
    resultado.errores.push("La auditoría solo puede ejecutarse en el navegador.");
    return resultado;
  }

  resultado.disponible =
    "serviceWorker" in navigator && typeof caches !== "undefined";

  try {
    if ("serviceWorker" in navigator) {
      const registro = await navigator.serviceWorker.getRegistration();
      resultado.registrado = Boolean(registro);
      resultado.controlador = Boolean(navigator.serviceWorker.controller);
      resultado.actualizacionPendiente = Boolean(registro?.waiting);
      resultado.alcance = registro?.scope || "";
      resultado.urlServiceWorker =
        registro?.active?.scriptURL || registro?.waiting?.scriptURL || "";
    }
  } catch (error) {
    resultado.errores.push(`Service Worker: ${mensajeError(error)}`);
  }

  try {
    if (navigator.storage?.persisted) {
      resultado.persistido = await navigator.storage.persisted();
    }
  } catch (error) {
    resultado.errores.push(`Persistencia: ${mensajeError(error)}`);
  }

  try {
    if (navigator.storage?.estimate) {
      const estimacion = await navigator.storage.estimate();
      resultado.usoBytes = Number(estimacion?.usage) || 0;
      resultado.cuotaBytes = Number(estimacion?.quota) || 0;
    }
  } catch (error) {
    resultado.errores.push(`Almacenamiento: ${mensajeError(error)}`);
  }

  try {
    if (typeof caches !== "undefined") {
      resultado.caches = await caches.keys();
    }
  } catch (error) {
    resultado.errores.push(`Caché del navegador: ${mensajeError(error)}`);
  }

  const revisiones = await Promise.all(
    rutas.map(async (elemento) => {
      const ruta = typeof elemento === "string" ? elemento : elemento.ruta;
      const nombre =
        typeof elemento === "string" ? elemento : elemento.nombre || elemento.ruta;

      try {
        const encontrada = await buscarEnCaches(ruta);
        return {
          ruta,
          nombre,
          url: normalizarRuta(ruta),
          guardada: encontrada.guardada,
          cache: encontrada.cache,
        };
      } catch (error) {
        return {
          ruta,
          nombre,
          url: normalizarRuta(ruta),
          guardada: false,
          cache: null,
          error: mensajeError(error),
        };
      }
    })
  );

  resultado.rutas = revisiones;
  resultado.rutasGuardadas = revisiones.filter((ruta) => ruta.guardada).length;
  resultado.rutasFaltantes =
    resultado.rutasTotales - resultado.rutasGuardadas;
  resultado.completo =
    resultado.disponible &&
    resultado.controlador &&
    resultado.rutasFaltantes === 0;

  guardarResultado(resultado);
  notificarResultado(resultado);
  return resultado;
}

async function calentarRuta(ruta) {
  try {
    const respuesta = await fetch(ruta, {
      cache: "reload",
      credentials: "same-origin",
    });
    const urlPedida = new URL(ruta, window.location.origin);
    const urlFinal = new URL(respuesta.url || ruta, window.location.origin);
    const mismaRuta =
      urlFinal.pathname.replace(/\/$/, "") ===
      urlPedida.pathname.replace(/\/$/, "");

    if (!respuesta.ok) {
      return {
        ruta,
        ok: false,
        motivo: `HTTP ${respuesta.status}`,
      };
    }

    if (!mismaRuta) {
      return {
        ruta,
        ok: false,
        motivo: `Redirigió a ${urlFinal.pathname}`,
      };
    }

    await respuesta.arrayBuffer().catch(() => null);
    return { ruta, ok: true, motivo: "" };
  } catch (error) {
    return { ruta, ok: false, motivo: mensajeError(error) };
  }
}

export async function esperarControladorServiceWorker(limiteMs = 5000) {
  if (!esNavegador() || !("serviceWorker" in navigator)) return false;
  if (navigator.serviceWorker.controller) return true;

  return new Promise((resolver) => {
    let terminado = false;
    const finalizar = (valor) => {
      if (terminado) return;
      terminado = true;
      navigator.serviceWorker.removeEventListener(
        "controllerchange",
        alCambiarControl
      );
      clearTimeout(temporizador);
      resolver(valor);
    };
    const alCambiarControl = () =>
      finalizar(Boolean(navigator.serviceWorker.controller));
    const temporizador = setTimeout(
      () => finalizar(Boolean(navigator.serviceWorker.controller)),
      limiteMs
    );
    navigator.serviceWorker.addEventListener(
      "controllerchange",
      alCambiarControl
    );
  });
}

export async function calentarRutasSinConexion(rutas = RUTAS_CACHE_APP) {
  const lista = rutas.map((elemento) =>
    typeof elemento === "string" ? { ruta: elemento } : elemento
  );
  const resultados = await Promise.all(
    lista.map((elemento) => calentarRuta(elemento.ruta))
  );
  return {
    resultados,
    guardadas: resultados.filter((resultado) => resultado.ok).length,
    fallidas: resultados.filter((resultado) => !resultado.ok),
  };
}
