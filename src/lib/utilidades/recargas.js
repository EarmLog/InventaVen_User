import { TIPOS_PAGO } from "@/lib/utilidades/constantes";
import { redondear } from "@/lib/utilidades/formato";

export const MONTOS_BASE_RECARGA = [500, 1000, 1500, 2000];

export const OPERADORES_RECARGA_INICIALES = [
  { id: "rec-digitel", nombre: "Digitel", activo: true, orden: 1 },
  { id: "rec-movistar", nombre: "Movistar", activo: true, orden: 2 },
  { id: "rec-movilnet", nombre: "Movilnet", activo: true, orden: 3 },
  { id: "rec-simpletv", nombre: "Simple TV", activo: true, orden: 4 },
];

export const MONTOS_RECARGA_INICIALES = {
  "rec-digitel": [...MONTOS_BASE_RECARGA],
  "rec-movistar": [...MONTOS_BASE_RECARGA],
  "rec-movilnet": [...MONTOS_BASE_RECARGA],
  "rec-simpletv": [...MONTOS_BASE_RECARGA],
};

export const METODOS_PAGO_RECARGA = TIPOS_PAGO.filter(
  (tipo) => tipo.valor !== "deuda"
);

export const MONTES_ACCESO_RAPIDO_RECARGA = [...MONTOS_BASE_RECARGA];

export function esMetodoConCargoPunto(metodoPago) {
  return metodoPago === "tarjeta" || metodoPago === "biopago";
}

export function calcularTotalesRecarga({
  montoBase = 0,
  comisionPct = 0,
  cargoPuntoPct = 0,
  metodoPago = "efectivo",
}) {
  const base = Math.max(0, Number(montoBase) || 0);
  const comision = Math.min(100, Math.max(0, Number(comisionPct) || 0));
  const cargoPunto = Math.min(100, Math.max(0, Number(cargoPuntoPct) || 0));
  const comisionMonto = redondear((base * comision) / 100);
  const cargoPuntoMonto = esMetodoConCargoPunto(metodoPago)
    ? redondear((base * cargoPunto) / 100)
    : 0;
  const totalCobrado = redondear(base + comisionMonto + cargoPuntoMonto);

  return {
    montoBase: base,
    comisionPct: comision,
    cargoPuntoPct: cargoPunto,
    comisionMonto,
    cargoPuntoMonto,
    totalCobrado,
    ganancia: redondear(comisionMonto - cargoPuntoMonto),
  };
}

export function resumirRecargas(recargas = []) {
  return recargas.reduce(
    (resumen, recarga) => {
      if (recarga.estado === "anulada") {
        resumen.anuladas += 1;
        resumen.montoAnulado += Number(recarga.montoBase) || 0;
        return resumen;
      }
      resumen.cantidad += 1;
      resumen.montoBase += Number(recarga.montoBase) || 0;
      resumen.comision += Number(recarga.comisionMonto) || 0;
      resumen.cargoPunto += Number(recarga.cargoPuntoMonto) || 0;
      resumen.totalCobrado += Number(recarga.totalCobrado) || 0;
      resumen.ganancia += Number(recarga.ganancia) || 0;
      return resumen;
    },
    {
      cantidad: 0,
      anuladas: 0,
      montoBase: 0,
      montoAnulado: 0,
      comision: 0,
      cargoPunto: 0,
      totalCobrado: 0,
      ganancia: 0,
    }
  );
}

export function etiquetaMetodoPagoRecarga(valor) {
  return (
    METODOS_PAGO_RECARGA.find((metodo) => metodo.valor === valor)?.etiqueta ||
    valor
  );
}

export function etiquetaEstadoRecarga(estado) {
  return estado === "anulada" ? "Anulada" : "Completada";
}
