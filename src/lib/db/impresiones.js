import { db } from "./baseDatos";
import { CLAVES_AJUSTES } from "@/lib/utilidades/constantes";
import { CLAVES_IMPRESIONES, calcularImpresion, normalizarConfigImpresiones } from "@/lib/utilidades/impresiones";
import { generarId, limpiarNumero, limpiarTexto, redondear } from "@/lib/utilidades/formato";
import { guardarAjuste, guardarAjustes, obtenerAjustes } from "./repositorios";

function validarBaseDatos() {
  if (!db) throw new Error("La base de datos no está disponible.");
  return db;
}

export async function obtenerConfigImpresiones() {
  const ajustes = await obtenerAjustes([
    CLAVES_IMPRESIONES.PRECIO_BN,
    CLAVES_IMPRESIONES.PRECIO_COLOR,
    CLAVES_IMPRESIONES.PRECIO_COPIA_BN,
    CLAVES_IMPRESIONES.PRECIO_COPIA_COLOR,
    CLAVES_IMPRESIONES.COSTO_HOJA,
    CLAVES_IMPRESIONES.COSTO_TINTA_BN,
    CLAVES_IMPRESIONES.COSTO_TINTA_COLOR,
    CLAVES_IMPRESIONES.STOCK_HOJAS,
  ]);
  return normalizarConfigImpresiones(ajustes);
}

export async function guardarConfigImpresiones(config = {}) {
  validarBaseDatos();
  const limpia = normalizarConfigImpresiones({
    [CLAVES_IMPRESIONES.PRECIO_BN]: config.precioBn,
    [CLAVES_IMPRESIONES.PRECIO_COLOR]: config.precioColor,
    [CLAVES_IMPRESIONES.PRECIO_COPIA_BN]: config.precioCopiaBn,
    [CLAVES_IMPRESIONES.PRECIO_COPIA_COLOR]: config.precioCopiaColor,
    [CLAVES_IMPRESIONES.COSTO_HOJA]: config.costoHoja,
    [CLAVES_IMPRESIONES.COSTO_TINTA_BN]: config.costoTintaBn,
    [CLAVES_IMPRESIONES.COSTO_TINTA_COLOR]: config.costoTintaColor,
    [CLAVES_IMPRESIONES.STOCK_HOJAS]: config.stockHojas,
  });
  await guardarAjustes({
    [CLAVES_IMPRESIONES.PRECIO_BN]: limpia.precioBn,
    [CLAVES_IMPRESIONES.PRECIO_COLOR]: limpia.precioColor,
    [CLAVES_IMPRESIONES.PRECIO_COPIA_BN]: limpia.precioCopiaBn,
    [CLAVES_IMPRESIONES.PRECIO_COPIA_COLOR]: limpia.precioCopiaColor,
    [CLAVES_IMPRESIONES.COSTO_HOJA]: limpia.costoHoja,
    [CLAVES_IMPRESIONES.COSTO_TINTA_BN]: limpia.costoTintaBn,
    [CLAVES_IMPRESIONES.COSTO_TINTA_COLOR]: limpia.costoTintaColor,
    [CLAVES_IMPRESIONES.STOCK_HOJAS]: limpia.stockHojas,
  });
  return limpia;
}

export async function listarImpresiones() {
  if (!db) return [];
  return db.impresiones.orderBy("fecha").reverse().toArray();
}

export async function registrarImpresion({
  tipo = "impresion",
  modo = "bn",
  cantidad = 1,
  tasaUsd = 0,
  notas = "",
  usuarioId = null,
  usuarioNombre = "",
}) {
  validarBaseDatos();
  const config = await obtenerConfigImpresiones();
  const ajusteIva = await db.ajustes.get(CLAVES_AJUSTES.IVA_ACTIVO);
  const ivaActivo = ajusteIva?.valor === true;
  const calculo = calcularImpresion({
    tipo,
    modo,
    cantidad,
    config,
    tasaUsd,
    ivaActivo,
  });
  if (calculo.cantidad <= 0) throw new Error("La cantidad debe ser mayor que cero.");
  if (calculo.baseVes <= 0) throw new Error("Configura el precio por página antes de registrar.");

  const ahora = new Date().toISOString();
  const registro = {
    id: generarId(),
    tipo: tipo === "copia" ? "copia" : "impresion",
    modo: modo === "color" ? "color" : "bn",
    cantidad: calculo.cantidad,
    precioUnitarioVes: calculo.precioUnitarioVes,
    baseVes: calculo.baseVes,
    baseUsd: calculo.baseUsd,
    ivaVes: calculo.ivaVes,
    ivaUsd: calculo.ivaUsd,
    porcentajeIva: calculo.porcentajeIva,
    totalVes: calculo.totalVes,
    totalUsd: calculo.totalUsd,
    costoHojaVes: calculo.costoHojaVes,
    costoTintaVes: calculo.costoTintaVes,
    costoTotalVes: calculo.costoTotalVes,
    costoTotalUsd: calculo.costoTotalUsd,
    gananciaVes: calculo.gananciaVes,
    gananciaUsd: calculo.gananciaUsd,
    margen: calculo.margen,
    tasaUsd: Number(tasaUsd) || 0,
    notas: limpiarTexto(notas, 200),
    estado: "completada",
    usuarioId,
    usuarioNombre: limpiarTexto(usuarioNombre, 120),
    fecha: ahora,
    creadoEn: ahora,
  };

  await db.transaction("rw", db.impresiones, db.ajustes, async () => {
    await db.impresiones.put(registro);
    const stockActual = Math.max(0, limpiarNumero(config.stockHojas, 0));
    const nuevoStock = Math.max(0, redondear(stockActual - calculo.cantidad));
    await db.ajustes.put({ clave: CLAVES_IMPRESIONES.STOCK_HOJAS, valor: nuevoStock });
  });

  return registro;
}

export async function anularImpresion(
  id,
  { motivo = "", usuarioId = null, usuarioNombre = "" } = {}
) {
  validarBaseDatos();
  const motivoLimpio = limpiarTexto(motivo, 300);
  if (!motivoLimpio) throw new Error("Indica el motivo de la anulación.");
  return db.transaction("rw", db.impresiones, db.ajustes, async () => {
    const item = await db.impresiones.get(id);
    if (!item) throw new Error("El registro de impresión no existe.");
    if (item.estado === "anulada") {
      throw new Error("Esta impresión ya fue anulada.");
    }
    const ahora = new Date().toISOString();
    const actualizada = {
      ...item,
      estado: "anulada",
      motivoAnulacion: motivoLimpio,
      anuladaEn: ahora,
      anuladaPor: usuarioId,
      anuladaPorNombre: limpiarTexto(usuarioNombre, 120),
      actualizadoEn: ahora,
    };
    await db.impresiones.put(actualizada);

    const ajusteStock = await db.ajustes.get(CLAVES_IMPRESIONES.STOCK_HOJAS);
    const stockActual = Math.max(0, limpiarNumero(ajusteStock?.valor, 0));
    const nuevoStock = redondear(stockActual + Number(item.cantidad || 0));
    await db.ajustes.put({ clave: CLAVES_IMPRESIONES.STOCK_HOJAS, valor: nuevoStock });

    return actualizada;
  });
}
