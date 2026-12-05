import { db } from "./baseDatos";
import { CLAVES_AJUSTES, SECUENCIAS } from "@/lib/utilidades/constantes";
import { generarId, limpiarNumero, limpiarTexto, redondear } from "@/lib/utilidades/formato";
import { numeracionCorrelativa } from "@/lib/utilidades/sku";
import {
  calcularTotalesRecarga,
  METODOS_PAGO_RECARGA,
} from "@/lib/utilidades/recargas";
import { guardarAjuste, obtenerAjustes } from "./repositorios";

function validarBaseDatos() {
  if (!db) throw new Error("La base de datos no está disponible.");
  return db;
}

async function siguienteSecuenciaEnTransaccion(nombre, longitud) {
  const actual = await db.secuencias.get(nombre);
  const siguiente = Number(actual?.valor || 0) + 1;
  await db.secuencias.put({ nombre, valor: siguiente });
  return { valor: siguiente, codigo: numeracionCorrelativa(siguiente, longitud) };
}

export async function listarOperadoresRecarga() {
  if (!db) return [];
  const operadores = await db.operadoresRecarga.toArray();
  return operadores.sort((a, b) => Number(a.orden || 0) - Number(b.orden || 0));
}

export async function listarMontosRecarga() {
  if (!db) return [];
  const montos = await db.montosRecarga.toArray();
  return montos.sort((a, b) => Number(a.orden || 0) - Number(b.orden || 0));
}

export async function listarRecargas() {
  if (!db) return [];
  return db.recargas.orderBy("fecha").reverse().toArray();
}

export async function guardarOperadorRecarga({ id, nombre, activo = true, orden = 0 }) {
  validarBaseDatos();
  const nombreLimpio = limpiarTexto(nombre, 60);
  if (!nombreLimpio) throw new Error("El nombre del operador es obligatorio.");
  const ahora = new Date().toISOString();
  const operadorId = id || generarId();
  await db.operadoresRecarga.put({
    id: operadorId,
    nombre: nombreLimpio,
    activo: Boolean(activo),
    orden: Math.max(0, Number(orden) || 0),
    creadoEn: ahora,
    actualizadoEn: ahora,
  });
  return operadorId;
}

export async function guardarMontoRecarga({ id, operadorId, monto, activo = true, orden = 0 }) {
  validarBaseDatos();
  const valor = Math.max(0, limpiarNumero(monto, 0));
  if (!operadorId) throw new Error("Selecciona un operador válido.");
  if (!valor) throw new Error("El monto de recarga debe ser mayor que cero.");
  await db.montosRecarga.put({
    id: id || generarId(),
    operadorId,
    monto: valor,
    activo: Boolean(activo),
    orden: Math.max(0, Number(orden) || 0),
    actualizadoEn: new Date().toISOString(),
  });
}

export async function guardarComisionRecargasPct(porcentaje) {
  validarBaseDatos();
  const valor = Math.min(100, Math.max(0, limpiarNumero(porcentaje, 0)));
  await guardarAjuste(CLAVES_AJUSTES.COMISION_RECARGAS_PCT, valor);
  return valor;
}

export async function registrarRecarga({
  operadorId,
  montoBase,
  telefono = "",
  metodoPago = "efectivo",
  referencia = "",
  notas = "",
  comisionPct,
  tasaUsd = 0,
  usuarioId = null,
  usuarioNombre = "",
}) {
  validarBaseDatos();
  const operador = await db.operadoresRecarga.get(operadorId);
  if (!operador || operador.activo === false) {
    throw new Error("El operador seleccionado no está disponible.");
  }
  const metodoValido = METODOS_PAGO_RECARGA.some(
    (metodo) => metodo.valor === metodoPago
  )
    ? metodoPago
    : "efectivo";
  const ajustes = await obtenerAjustes();
  const comision = comisionPct === undefined || comisionPct === ""
    ? Math.min(100, Math.max(0, Number(ajustes?.[CLAVES_AJUSTES.COMISION_RECARGAS_PCT] ?? 20)))
    : Math.min(100, Math.max(0, limpiarNumero(comisionPct, 0)));
  const cargoPunto = Math.min(
    100,
    Math.max(0, Number(ajustes?.[CLAVES_AJUSTES.CARGO_PUNTO_PCT]) || 0)
  );
  const totales = calcularTotalesRecarga({
    montoBase,
    comisionPct: comision,
    cargoPuntoPct: cargoPunto,
    metodoPago: metodoValido,
  });

  const recarga = await db.transaction(
    "rw",
    db.secuencias,
    db.recargas,
    async () => {
      const ahora = new Date().toISOString();
      const secuencia = await siguienteSecuenciaEnTransaccion(
        SECUENCIAS.RECARGAS,
        6
      );
      const registro = {
        id: generarId(),
        codigo: `REC-${secuencia.codigo}`,
        fecha: ahora,
        operadorId: operador.id,
        operadorNombre: operador.nombre,
        telefono: limpiarTexto(telefono, 30),
        montoBase: totales.montoBase,
        comisionPct: totales.comisionPct,
        comisionMonto: totales.comisionMonto,
        cargoPuntoPct: totales.cargoPuntoPct,
        cargoPuntoMonto: totales.cargoPuntoMonto,
        totalCobrado: totales.totalCobrado,
        ganancia: totales.ganancia,
        metodoPago: metodoValido,
        referencia: limpiarTexto(referencia, 80),
        notas: limpiarTexto(notas, 300),
        estado: "completada",
        tasaUsd: Math.max(0, Number(tasaUsd) || 0),
        usuarioId,
        usuarioNombre: limpiarTexto(usuarioNombre, 120),
        creadoEn: ahora,
        actualizadoEn: ahora,
      };
      await db.recargas.add(registro);
      return registro;
    }
  );
  await guardarAjuste(CLAVES_AJUSTES.COMISION_RECARGAS_PCT, comision);
  return recarga;
}

export async function anularRecarga(
  id,
  { motivo = "", usuarioId = null, usuarioNombre = "" } = {}
) {
  validarBaseDatos();
  const motivoLimpio = limpiarTexto(motivo, 300);
  if (!motivoLimpio) throw new Error("Indica el motivo de la anulación.");
  return db.transaction("rw", db.recargas, async () => {
    const recarga = await db.recargas.get(id);
    if (!recarga) throw new Error("La recarga no existe.");
    if (recarga.estado === "anulada") {
      throw new Error("Esta recarga ya fue anulada.");
    }
    const ahora = new Date().toISOString();
    const actualizada = {
      ...recarga,
      estado: "anulada",
      motivoAnulacion: motivoLimpio,
      anuladaEn: ahora,
      anuladaPor: usuarioId,
      anuladaPorNombre: limpiarTexto(usuarioNombre, 120),
      actualizadoEn: ahora,
    };
    await db.recargas.put(actualizada);
    return actualizada;
  });
}
