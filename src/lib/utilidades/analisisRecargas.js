import { redondear, fechaParaInput } from "./formato";

export function recargaEnRango(recarga, desde, hasta) {
  if (!recarga?.fecha) return true;
  if (recarga.estado === "anulada") return false;
  const fechaStr = fechaParaInput(new Date(recarga.fecha));
  if (desde && fechaStr < desde) return false;
  if (hasta && fechaStr > hasta) return false;
  return true;
}

export function calcularTotalesRecargas(recargas = [], desde, hasta) {
  const filtradas = recargas.filter((r) => recargaEnRango(r, desde, hasta));
  const totales = {
    cantidad: filtradas.length,
    baseUsd: 0,
    baseVes: 0,
    comisionUsd: 0,
    comisionVes: 0,
    cargoPuntoUsd: 0,
    cargoPuntoVes: 0,
    totalUsd: 0,
    totalVes: 0,
    porOperador: {},
  };

  filtradas.forEach((recarga) => {
    const baseUsd = Number(recarga.montoBaseUsd || recarga.baseUsd || 0);
    const baseVes = Number(recarga.montoBaseVes || recarga.baseVes || 0);
    const comisionUsd = Number(recarga.comisionUsd || recarga.montoComisionUsd || 0);
    const comisionVes = Number(recarga.comisionVes || recarga.montoComisionVes || 0);
    const cargoPuntoUsd = Number(recarga.cargoPuntoUsd || 0);
    const cargoPuntoVes = Number(recarga.cargoPuntoVes || 0);
    const totalUsd = Number(recarga.totalUsd || recarga.totalCobradoUsd || (baseUsd + comisionUsd + cargoPuntoUsd));
    const totalVes = Number(recarga.totalVes || recarga.totalCobradoVes || (baseVes + comisionVes + cargoPuntoVes));

    totales.baseUsd += baseUsd;
    totales.baseVes += baseVes;
    totales.comisionUsd += comisionUsd;
    totales.comisionVes += comisionVes;
    totales.cargoPuntoUsd += cargoPuntoUsd;
    totales.cargoPuntoVes += cargoPuntoVes;
    totales.totalUsd += totalUsd;
    totales.totalVes += totalVes;

    const opNombre = recarga.operadorNombre || recarga.operador || "General";
    if (!totales.porOperador[opNombre]) {
      totales.porOperador[opNombre] = {
        nombre: opNombre,
        cantidad: 0,
        baseUsd: 0,
        baseVes: 0,
        comisionUsd: 0,
        comisionVes: 0,
        totalUsd: 0,
        totalVes: 0,
      };
    }
    totales.porOperador[opNombre].cantidad += 1;
    totales.porOperador[opNombre].baseUsd += baseUsd;
    totales.porOperador[opNombre].baseVes += baseVes;
    totales.porOperador[opNombre].comisionUsd += comisionUsd;
    totales.porOperador[opNombre].comisionVes += comisionVes;
    totales.porOperador[opNombre].totalUsd += totalUsd;
    totales.porOperador[opNombre].totalVes += totalVes;
  });

  return {
    ...totales,
    baseUsd: redondear(totales.baseUsd),
    baseVes: redondear(totales.baseVes),
    comisionUsd: redondear(totales.comisionUsd),
    comisionVes: redondear(totales.comisionVes),
    cargoPuntoUsd: redondear(totales.cargoPuntoUsd),
    cargoPuntoVes: redondear(totales.cargoPuntoVes),
    totalUsd: redondear(totales.totalUsd),
    totalVes: redondear(totales.totalVes),
    porOperador: Object.values(totales.porOperador).map((op) => ({
      ...op,
      baseUsd: redondear(op.baseUsd),
      baseVes: redondear(op.baseVes),
      comisionUsd: redondear(op.comisionUsd),
      comisionVes: redondear(op.comisionVes),
      totalUsd: redondear(op.totalUsd),
      totalVes: redondear(op.totalVes),
    })),
  };
}
