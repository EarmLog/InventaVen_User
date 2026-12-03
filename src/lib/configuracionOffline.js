import { CLAVES_CONFIGURACION_NUBE } from "@/lib/utilidades/constantes";

const PREFIJO_COLA = "inventaven-cola-configuracion";
const VERSION_COLA = 1;

function claveAlmacenamiento(usuarioId) {
  return `${PREFIJO_COLA}:${usuarioId}`;
}

export function filtrarConfiguracionSincronizable(cambios) {
  const resultado = {};
  for (const clave of CLAVES_CONFIGURACION_NUBE) {
    if (Object.prototype.hasOwnProperty.call(cambios || {}, clave)) {
      resultado[clave] = cambios[clave];
    }
  }
  return resultado;
}

export function leerColaConfiguracion(usuarioId) {
  if (!usuarioId || typeof window === "undefined") return {};
  try {
    const contenido = window.localStorage.getItem(claveAlmacenamiento(usuarioId));
    if (!contenido) return {};
    const datos = JSON.parse(contenido);
    if (datos?.version !== VERSION_COLA || typeof datos.cambios !== "object") {
      return {};
    }
    return filtrarConfiguracionSincronizable(datos.cambios);
  } catch {
    return {};
  }
}

export function guardarColaConfiguracion(usuarioId, cambios) {
  if (!usuarioId || typeof window === "undefined") return {};
  const filtrados = filtrarConfiguracionSincronizable(cambios);
  try {
    if (!Object.keys(filtrados).length) {
      window.localStorage.removeItem(claveAlmacenamiento(usuarioId));
      return {};
    }
    window.localStorage.setItem(
      claveAlmacenamiento(usuarioId),
      JSON.stringify({
        version: VERSION_COLA,
        cambios: filtrados,
        guardadoEn: new Date().toISOString(),
      })
    );
  } catch {
    return filtrados;
  }
  return filtrados;
}

export function eliminarCambiosColaConfiguracion(usuarioId, enviados) {
  if (!usuarioId) return {};
  const actuales = leerColaConfiguracion(usuarioId);
  for (const [clave, valor] of Object.entries(enviados || {})) {
    if (Object.is(actuales[clave], valor)) {
      delete actuales[clave];
    }
  }
  return guardarColaConfiguracion(usuarioId, actuales);
}

export function limpiarColaConfiguracion(usuarioId) {
  if (!usuarioId || typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(claveAlmacenamiento(usuarioId));
  } catch {
  }
}
