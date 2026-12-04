import { NOMBRE_APP } from "@/lib/utilidades/constantes";
import { generarId } from "@/lib/utilidades/formato";
import { sanearTexto, sanearValor } from "./saneamiento";

const CLAVE_EVENTOS = "inventaven-diagnostico-eventos";
const EVENTO_ACTUALIZACION = "inventaven-diagnostico";
const MAX_EVENTOS = 200;
const VERSION_APP = process.env.NEXT_PUBLIC_APP_VERSION || "0.1.0";

let memoriaEventos = [];
let restaurarCaptura = null;

function puedeUsarNavegador() {
  return typeof window !== "undefined";
}

function leerEventosGuardados() {
  if (!puedeUsarNavegador()) return memoriaEventos;
  try {
    const datos = JSON.parse(window.localStorage.getItem(CLAVE_EVENTOS) || "[]");
    if (!Array.isArray(datos)) return memoriaEventos;
    memoriaEventos = datos;
    return datos;
  } catch {
    return memoriaEventos;
  }
}

function guardarEventos(eventos) {
  memoriaEventos = eventos;
  if (!puedeUsarNavegador()) return;
  try {
    window.localStorage.setItem(CLAVE_EVENTOS, JSON.stringify(eventos));
  } catch {
    // Si el navegador no permite localStorage, mantenemos el buffer en memoria.
  }
}

function avisarCambio() {
  if (!puedeUsarNavegador()) return;
  window.dispatchEvent(new Event(EVENTO_ACTUALIZACION));
}

export function registrarEventoDiagnostico({
  nivel = "info",
  origen = "app",
  mensaje = "",
  detalle = null,
} = {}) {
  try {
    const nivelSeguro = ["error", "advertencia", "info"].includes(nivel)
      ? nivel
      : "info";
    const origenSeguro = sanearTexto(origen || "app", 80);
    const mensajeSeguro = sanearTexto(mensaje || "Evento sin descripción", 600);
    const eventos = leerEventosGuardados();
    const ultimo = eventos[eventos.length - 1];
    if (
      ultimo &&
      ultimo.nivel === nivelSeguro &&
      ultimo.origen === origenSeguro &&
      ultimo.mensaje === mensajeSeguro &&
      Date.now() - new Date(ultimo.creadoEn).getTime() < 1500
    ) {
      return ultimo;
    }

    const evento = {
      id: `D-${generarId()}`,
      creadoEn: new Date().toISOString(),
      nivel: nivelSeguro,
      origen: origenSeguro,
      mensaje: mensajeSeguro,
      detalle: detalle == null ? null : sanearValor(detalle),
    };
    const siguientes = [...eventos, evento].slice(-MAX_EVENTOS);
    guardarEventos(siguientes);
    avisarCambio();
    return evento;
  } catch {
    return null;
  }
}

export function obtenerEventosDiagnostico() {
  return [...leerEventosGuardados()];
}

export function limpiarEventosDiagnostico() {
  guardarEventos([]);
  avisarCambio();
}

export function obtenerEntornoDiagnostico() {
  if (!puedeUsarNavegador()) {
    return { app: NOMBRE_APP, version: VERSION_APP };
  }
  const navegador = window.navigator || {};
  return {
    app: NOMBRE_APP,
    version: VERSION_APP,
    ruta: window.location.pathname,
    userAgent: sanearTexto(navegador.userAgent || "", 300),
    idioma: sanearTexto(navegador.language || "", 20),
    plataforma: sanearTexto(navegador.platform || "", 80),
    online: navegador.onLine !== false,
    contextoSeguro: Boolean(window.isSecureContext),
    serviceWorker: Boolean(navegador.serviceWorker?.controller),
    visibilidad: document.visibilityState,
    ancho: window.innerWidth,
    alto: window.innerHeight,
    registradoEn: new Date().toISOString(),
  };
}

function textoDeArgumento(valor) {
  if (valor instanceof Error) return `${valor.name}: ${valor.message}`;
  if (typeof valor === "string") return valor;
  try {
    return JSON.stringify(sanearValor(valor));
  } catch {
    return String(valor);
  }
}

export function instalarCapturaDiagnostico() {
  if (!puedeUsarNavegador() || restaurarCaptura) {
    return restaurarCaptura || (() => {});
  }

  const errorOriginal = console.error;
  const advertenciaOriginal = console.warn;

  console.error = function errorCapturado(...argumentos) {
    try {
      registrarEventoDiagnostico({
        nivel: "error",
        origen: "consola",
        mensaje: textoDeArgumento(argumentos[0]),
        detalle: {
          argumentos: argumentos.slice(1).map((valor) => sanearValor(valor)),
        },
      });
    } catch {
      // Nunca interrumpir el error original por culpa del diagnóstico.
    }
    return errorOriginal.apply(console, argumentos);
  };

  console.warn = function advertenciaCapturada(...argumentos) {
    try {
      registrarEventoDiagnostico({
        nivel: "advertencia",
        origen: "consola",
        mensaje: textoDeArgumento(argumentos[0]),
        detalle: {
          argumentos: argumentos.slice(1).map((valor) => sanearValor(valor)),
        },
      });
    } catch {
      // Nunca interrumpir la advertencia original por culpa del diagnóstico.
    }
    return advertenciaOriginal.apply(console, argumentos);
  };

  const alFallarVentana = (evento) => {
    const archivo = String(evento.filename || "");
    if (archivo && !archivo.startsWith(window.location.origin)) return;
    registrarEventoDiagnostico({
      nivel: "error",
      origen: "navegador",
      mensaje: evento.error?.message || evento.message || "Error no controlado",
      detalle: {
        archivo: sanearTexto(archivo, 300),
        linea: evento.lineno,
        columna: evento.colno,
        pila: sanearTexto(evento.error?.stack || "", 1500),
      },
    });
  };

  const alRechazarPromesa = (evento) => {
    const motivo = evento.reason;
    registrarEventoDiagnostico({
      nivel: "error",
      origen: "promesa",
      mensaje:
        motivo instanceof Error
          ? motivo.message
          : textoDeArgumento(motivo) || "Promesa rechazada sin detalle",
      detalle:
        motivo instanceof Error
          ? {
              nombre: motivo.name,
              pila: sanearTexto(motivo.stack || "", 1500),
            }
          : { motivo: sanearValor(motivo) },
    });
  };

  window.addEventListener("error", alFallarVentana);
  window.addEventListener("unhandledrejection", alRechazarPromesa);

  restaurarCaptura = () => {
    console.error = errorOriginal;
    console.warn = advertenciaOriginal;
    window.removeEventListener("error", alFallarVentana);
    window.removeEventListener("unhandledrejection", alRechazarPromesa);
    restaurarCaptura = null;
  };

  return restaurarCaptura;
}
