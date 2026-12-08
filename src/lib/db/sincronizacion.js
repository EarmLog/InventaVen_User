import { asegurarDatosIniciales, db } from "./baseDatos";
import { contarDatosNegocio, fusionarDatos } from "./fusionDatos";
import { generarRespaldoZip, leerDatosLocales } from "./respaldo";
import {
  descargarRespaldoNube,
  limpiarCopiasSincronizacion,
  listarRespaldosNube,
  nombreCopiaNube,
  registrarCopiaNubeExitosa,
  registrarErrorCopiaNube,
  subirRespaldoNube,
} from "./respaldoNube";
import { cargarDatosDesdeZip } from "./respaldo";
import { guardarAjustes } from "./repositorios";
import {
  CLAVES_AJUSTES,
  CLAVES_AJUSTES_SOLO_LOCALES,
} from "@/lib/utilidades/constantes";

const BLOQUEO_SINCRO = "inventaven-sincronizacion-en-curso";
const BLOQUEO_COPIA = "inventaven-copia-nube-en-curso";
const DURACION_BLOQUEO_MS = 15 * 60 * 1000;

function bloqueoActivo(clave) {
  if (typeof window === "undefined") return false;
  try {
    const valor = Number(window.localStorage.getItem(clave) || 0);
    return valor > 0 && Date.now() - valor < DURACION_BLOQUEO_MS;
  } catch {
    return false;
  }
}

function activarBloqueo(clave) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(clave, String(Date.now()));
  } catch {
    // La sincronización sigue funcionando aunque el navegador bloquee localStorage.
  }
}

function liberarBloqueo(clave) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(clave);
  } catch {
    // Sin acción.
  }
}

function notificarSincronizacion() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event("inventaven-sincronizacion"));
}

async function aplicarDatosLocales(datos) {
  const tablas = [
    [db.productos, datos.productos],
    [db.ventas, datos.ventas],
    [db.movimientos, datos.movimientos],
    [db.facturasFiscales, datos.facturasFiscales],
    [db.auditorias, datos.auditorias],
    [db.operacionesEspeciales, datos.operacionesEspeciales],
    [db.proveedores, datos.proveedores],
    [db.compras, datos.compras],
    [db.cajas, datos.cajas],
    [db.clientes, datos.clientes],
    [db.deudas, datos.deudas],
    [db.abonos, datos.abonos],
    [db.imagenesProducto, datos.imagenesProducto],
    [db.operadoresRecarga, datos.operadoresRecarga],
    [db.montosRecarga, datos.montosRecarga],
    [db.recargas, datos.recargas],
    [db.impresiones, datos.impresiones],
  ];

  await db.transaction(
    "rw",
    db.productos,
    db.ventas,
    db.ajustes,
    db.secuencias,
    db.movimientos,
    db.facturasFiscales,
    db.auditorias,
    db.operacionesEspeciales,
    db.proveedores,
    db.compras,
    db.cajas,
    db.clientes,
    db.deudas,
    db.abonos,
    db.imagenesProducto,
    db.operadoresRecarga,
    db.montosRecarga,
    db.recargas,
    db.impresiones,
    async () => {
      for (const [tabla, registros] of tablas) {
        await tabla.clear();
        if (registros?.length) await tabla.bulkPut(registros);
      }

      const ajustes = Object.entries(datos.ajustes || {}).map(([clave, valor]) => ({
        clave,
        valor,
        ...(datos.ajustesMeta?.[clave]
          ? { actualizadoEn: datos.ajustesMeta[clave] }
          : {}),
      }));
      await db.ajustes.clear();
      if (ajustes.length) await db.ajustes.bulkPut(ajustes);

      await db.secuencias.clear();
      if (datos.secuencias?.length) await db.secuencias.bulkPut(datos.secuencias);
    }
  );
}

function resumirParaGuardar(resultado) {
  return {
    fecha: resultado.fecha,
    copia: resultado.copia || null,
    copiaOrigen: resultado.copiaOrigen || null,
    modo: resultado.modo,
    cambiosLocales: resultado.cambiosLocales,
    cambiosRemotos: resultado.cambiosRemotos,
    stockAjustado: resultado.stockAjustado,
    totales: resultado.totales,
  };
}

export async function sincronizarConSupabase({ onProgreso } = {}) {
  if (typeof window === "undefined") {
    throw new Error("La sincronización solo está disponible en el navegador.");
  }
  if (!db) throw new Error("La base de datos local no está disponible.");
  if (navigator.onLine === false) {
    throw new Error("Sin conexión. Vuelve a internet para sincronizar con Supabase.");
  }
  if (bloqueoActivo(BLOQUEO_COPIA)) {
    throw new Error("Hay una copia en curso. Espera unos segundos e intenta de nuevo.");
  }
  if (bloqueoActivo(BLOQUEO_SINCRO)) {
    throw new Error("Ya hay una sincronización en curso.");
  }

  activarBloqueo(BLOQUEO_SINCRO);
  try {
    onProgreso?.("Buscando la última copia en Supabase...");
    const copias = await listarRespaldosNube();
    const copiaSincronizada = copias.find((copia) => copia.tipo === "sync");
    const ultima = copiaSincronizada || copias[0] || null;

    onProgreso?.("Leyendo los datos locales...");
    const local = await leerDatosLocales();
    const localVacio = contarDatosNegocio(local) === 0;

    if (!ultima && localVacio) {
      return {
        sinDatos: true,
        mensaje: "No hay datos locales ni copias en Supabase para sincronizar.",
        fecha: new Date().toISOString(),
        modo: "sin_datos",
        cambiosLocales: 0,
        cambiosRemotos: 0,
        stockAjustado: 0,
        totales: {},
      };
    }

    let remoto = {};
    if (ultima) {
      onProgreso?.("Descargando la copia más reciente...");
      const blob = await descargarRespaldoNube(ultima.nombre);
      remoto = await cargarDatosDesdeZip(blob);
    }

    onProgreso?.("Comparando fechas y fusionando los datos...");
    const { datos, resumen } = fusionarDatos({
      local,
      remoto,
      localVacio,
      clavesSoloLocales: CLAVES_AJUSTES_SOLO_LOCALES,
      ahora: new Date().toISOString(),
    });

    onProgreso?.("Guardando la fusión en la base local...");
    // Evita que la propia fusión dispare otra sincronización en bucle.
    const supresionPrevia = window.__INVENTAVEN_SUPRIMIR_CAMBIOS__;
    window.__INVENTAVEN_SUPRIMIR_CAMBIOS__ = true;
    try {
      await aplicarDatosLocales(datos);
    } finally {
      window.__INVENTAVEN_SUPRIMIR_CAMBIOS__ = supresionPrevia;
    }
    await asegurarDatosIniciales().catch(() => null);
    window.dispatchEvent(new Event("inventaven-ajustes"));

    const debeSubir = !ultima || resumen.cambiosLocales > 0;
    let copiaSubida = null;
    let errorSubida = null;

    if (debeSubir) {
      onProgreso?.("Actualizando Supabase con los datos fusionados...");
      try {
        const { blob } = await generarRespaldoZip(datos);
        const nombre = nombreCopiaNube(new Date(), "sync");
        const subida = await subirRespaldoNube({ blob, nombre });
        copiaSubida = subida.nombre;
        await registrarCopiaNubeExitosa(subida);
        await limpiarCopiasSincronizacion(12).catch(() => null);
      } catch (error) {
        errorSubida = error?.message || "No se pudo actualizar la copia en Supabase.";
        await registrarErrorCopiaNube(error).catch(() => null);
      }
    } else if (ultima) {
      await guardarAjustes({
        [CLAVES_AJUSTES.COPIA_NUBE_ULTIMA]: ultima.nombre,
        [CLAVES_AJUSTES.COPIA_NUBE_ULTIMA_FECHA]: new Date().toISOString(),
        [CLAVES_AJUSTES.COPIA_NUBE_ULTIMO_ERROR]: "",
      });
    }

    const fecha = new Date().toISOString();
    const resultado = {
      ...resumen,
      fecha,
      copia: copiaSubida,
      copiaOrigen: ultima?.nombre || null,
      subida: Boolean(copiaSubida),
      errorSubida,
    };

    await guardarAjustes({
      [CLAVES_AJUSTES.ULTIMA_SINCRO_FECHA]: fecha,
      [CLAVES_AJUSTES.ULTIMA_SINCRO_COPIA]: copiaSubida || ultima?.nombre || "",
      [CLAVES_AJUSTES.ULTIMA_SINCRO_RESUMEN]: resumirParaGuardar(resultado),
      [CLAVES_AJUSTES.SINCRONIZACION_EN_CURSO]: false,
    });
    notificarSincronizacion();
    return resultado;
  } catch (error) {
    await registrarErrorCopiaNube(error).catch(() => null);
    await guardarAjustes({
      [CLAVES_AJUSTES.SINCRONIZACION_EN_CURSO]: false,
    }).catch(() => null);
    throw error;
  } finally {
    liberarBloqueo(BLOQUEO_SINCRO);
    notificarSincronizacion();
  }
}

export function haySincronizacionEnCurso() {
  return bloqueoActivo(BLOQUEO_SINCRO);
}
