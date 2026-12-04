import { db } from "@/lib/db/baseDatos";
import { obtenerEncabezadosAutenticados } from "@/lib/api/auth";
import { generarId } from "@/lib/utilidades/formato";
import {
  obtenerEntornoDiagnostico,
  obtenerEventosDiagnostico,
} from "./registro";
import {
  sanearCategoria,
  sanearEntorno,
  sanearEventos,
  sanearTexto,
} from "./saneamiento";

const MAX_REPORTES_PENDIENTES = 20;
let sincronizacionActiva = null;

function baseDisponible() {
  return db && db.isOpen?.();
}

export function crearReporteDiagnostico({
  categoria = "otro",
  descripcion = "",
  eventos = null,
  entorno = null,
} = {}) {
  return {
    id: `R-${generarId()}`,
    creadoEn: new Date().toISOString(),
    categoria: sanearCategoria(categoria),
    descripcion: sanearTexto(descripcion, 1800),
    eventos: sanearEventos(eventos || obtenerEventosDiagnostico()),
    entorno: sanearEntorno(entorno || obtenerEntornoDiagnostico()),
    estado: "pendiente",
    intentos: 0,
    ultimoError: "",
  };
}

export async function listarReportesPendientes() {
  if (!baseDisponible()) return [];
  try {
    return await db.diagnosticos.orderBy("creadoEn").reverse().toArray();
  } catch {
    return [];
  }
}

export async function contarReportesPendientes() {
  if (!baseDisponible()) return 0;
  try {
    return await db.diagnosticos.count();
  } catch {
    return 0;
  }
}

export async function guardarReportePendiente(reporte) {
  if (!baseDisponible() || !reporte?.id) return false;
  try {
    const pendientes = await listarReportesPendientes();
    if (pendientes.length >= MAX_REPORTES_PENDIENTES) {
      const sobrantes = pendientes
        .slice(MAX_REPORTES_PENDIENTES - 1)
        .map((item) => item.id);
      if (sobrantes.length) await db.diagnosticos.bulkDelete(sobrantes);
    }
    await db.diagnosticos.put({
      ...reporte,
      estado: "pendiente",
      intentos: Number(reporte.intentos || 0),
    });
    return true;
  } catch {
    return false;
  }
}

export async function eliminarReportePendiente(id) {
  if (!baseDisponible() || !id) return;
  try {
    await db.diagnosticos.delete(id);
  } catch {
    // Si el reporte ya no existe, no hay nada más que hacer.
  }
}

export async function descartarReportesPendientes() {
  if (!baseDisponible()) return;
  try {
    await db.diagnosticos.clear();
  } catch {
    // Sin acción.
  }
}

function mensajeDeError(datos, respuesta) {
  return (
    datos?.error ||
    (respuesta.status === 401
      ? "Inicia sesión nuevamente para enviar el diagnóstico."
      : "No se pudo enviar el diagnóstico.")
  );
}

export async function enviarReporteDiagnostico(reporte) {
  const encabezados = await obtenerEncabezadosAutenticados();
  let respuesta;
  try {
    respuesta = await fetch("/api/diagnostico", {
      method: "POST",
      headers: encabezados,
      cache: "no-store",
      body: JSON.stringify({
        categoria: reporte?.categoria,
        descripcion: reporte?.descripcion,
        eventos: reporte?.eventos,
        entorno: reporte?.entorno,
      }),
    });
  } catch {
    const error = new Error(
      "No hay conexión para enviar el diagnóstico. Se reintentará automáticamente."
    );
    error.esRed = true;
    throw error;
  }

  const datos = await respuesta.json().catch(() => ({}));
  if (!respuesta.ok) {
    const error = new Error(mensajeDeError(datos, respuesta));
    error.estadoHttp = respuesta.status;
    throw error;
  }
  return datos;
}

export async function registrarYEnviarReporte(datos) {
  const reporte = crearReporteDiagnostico(datos);
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    await guardarReportePendiente(reporte);
    return { estado: "pendiente", reporte };
  }

  try {
    const resultado = await enviarReporteDiagnostico(reporte);
    return { estado: "enviado", reporte, resultado };
  } catch (error) {
    const sePuedeReintentar =
      error?.esRed || Number(error?.estadoHttp || 0) >= 500;
    if (sePuedeReintentar) {
      await guardarReportePendiente({
        ...reporte,
        ultimoError: sanearTexto(error.message, 400),
      });
      return { estado: "pendiente", reporte, error };
    }
    throw error;
  }
}

async function sincronizar() {
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    return { enviados: 0, pendientes: await contarReportesPendientes() };
  }

  const pendientes = await listarReportesPendientes();
  let enviados = 0;
  let ultimoError = null;

  for (const reporte of pendientes) {
    try {
      await enviarReporteDiagnostico(reporte);
      await eliminarReportePendiente(reporte.id);
      enviados += 1;
    } catch (error) {
      ultimoError = error;
      if (baseDisponible()) {
        await db.diagnosticos
          .update(reporte.id, {
            intentos: Number(reporte.intentos || 0) + 1,
            ultimoError: sanearTexto(error.message, 400),
          })
          .catch(() => null);
      }
      if (
        error?.estadoHttp === 401 ||
        error?.estadoHttp === 429 ||
        error?.estadoHttp === 413
      ) {
        break;
      }
    }
  }

  return {
    enviados,
    pendientes: await contarReportesPendientes(),
    error: ultimoError,
  };
}

export function sincronizarReportesPendientes() {
  if (!sincronizacionActiva) {
    sincronizacionActiva = sincronizar().finally(() => {
      sincronizacionActiva = null;
    });
  }
  return sincronizacionActiva;
}
