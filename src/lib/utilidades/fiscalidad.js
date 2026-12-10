import { PORCENTAJE_IVA, PORCENTAJE_IGTF } from "./constantes.js";
import { redondear } from "./formato.js";

export const TIPOS_COMPROBANTE_FISCAL = [
  { valor: "venta", etiqueta: "Venta" },
  { valor: "nota_credito", etiqueta: "Nota de crédito" },
  { valor: "nota_debito", etiqueta: "Nota de débito" },
  { valor: "retencion", etiqueta: "Retención" },
  { valor: "exencion", etiqueta: "Exención" },
];

export function esComprobanteFiscal(venta) {
  return Boolean(venta) && venta.estado === "completada";
}

export function esPagoEnDivisas(venta) {
  const tipoPago = String(venta?.tipoPago || "").toLowerCase();
  const metodosLocales = [
    "efectivo",
    "tarjeta",
    "biopago",
    "pagomovil",
    "pse",
    "spei",
    "transferencia",
  ];
  if (metodosLocales.includes(tipoPago)) return false;
  if (["usd", "dolar", "dolares", "usd"].includes(tipoPago)) return true;
  return Number(venta?.baseImponibleUsd || 0) > 0;
}

export function calcularIgTf({ baseUsd, baseVes, totalUsd, totalVes, aplicar = true }) {
  const base = aplicar ? Number(baseUsd) || 0 : 0;
  const igtfUsd = redondear((base * (Number(PORCENTAJE_IGTF) / 100)) || 0);
  const igtfVes = redondear((Number(baseVes) || 0) * (Number(PORCENTAJE_IGTF) / 100) || 0);
  const totalConIgtfUsd = redondear((Number(totalUsd) || 0) + igtfUsd);
  const totalConIgtfVes = redondear((Number(totalVes) || 0) + igtfVes);
  return { aplicar, igtfUsd, igtfVes, totalConIgtfUsd, totalConIgtfVes };
}

export function construirComprobanteFiscal(venta, tipo = "venta") {
  const tipoValido =
    TIPOS_COMPROBANTE_FISCAL.some((registro) => registro.valor === tipo) ? tipo : "venta";
  const esExencion = tipoValido === "exencion";
  const esRetencion = tipoValido === "retencion";
  const baseUsd = esExencion || esRetencion ? 0 : Number(venta?.baseUsd) || 0;
  const baseVes = esExencion || esRetencion ? 0 : Number(venta?.baseVes) || 0;
  const ivaUsd = esExencion ? 0 : Number(venta?.ivaUsd) || 0;
  const ivaVes = esExencion ? 0 : Number(venta?.ivaVes) || 0;
  const totalUsd = esExencion || esRetencion ? 0 : Number(venta?.totalUsd) || 0;
  const totalVes = esExencion || esRetencion ? 0 : Number(venta?.totalVes) || 0;

  const igtf = calcularIgTf({
    baseUsd: esRetencion || esExencion ? 0 : baseUsd,
    baseVes: esRetencion || esExencion ? 0 : baseVes,
    totalUsd,
    totalVes,
    aplicar: !esRetencion && !esExencion && esPagoEnDivisas(venta),
  });

  const totalFinalUsd = esRetencion || esExencion ? 0 : igtf.totalConIgtfUsd;
  const totalFinalVes = esRetencion || esExencion ? 0 : igtf.totalConIgtfVes;
  const retencionesUsd = esRetencion ? redondear(Number(venta?.retencionUsd) || 0) : 0;
  const retencionesVes = esRetencion ? redondear(Number(venta?.retencionVes) || 0) : 0;

  return {
    ventaId: venta?.id || null,
    numeroFactura: venta?.numeroFactura || null,
    tipo: tipoValido,
    fecha: venta?.fecha || null,
    baseImponibleUsd: esRetencion || esExencion ? 0 : baseUsd,
    baseImponibleVes: esRetencion || esExencion ? 0 : baseVes,
    baseGravadaUsd:
      esRetencion || esExencion
        ? 0
        : Number(venta?.baseGravadaUsd) ||
          (Number(venta?.ivaUsd) > 0 ? baseUsd : 0),
    baseGravadaVes:
      esRetencion || esExencion
        ? 0
        : Number(venta?.baseGravadaVes) ||
          (Number(venta?.ivaVes) > 0 ? baseVes : 0),
    baseExentaUsd:
      esRetencion || esExencion
        ? 0
        : Number(venta?.baseExentaUsd) ||
          (Number(venta?.ivaUsd) > 0 ? 0 : baseUsd),
    baseExentaVes:
      esRetencion || esExencion
        ? 0
        : Number(venta?.baseExentaVes) ||
          (Number(venta?.ivaVes) > 0 ? 0 : baseVes),
    ivaUsd: redondear(esExencion ? 0 : ivaUsd),
    ivaVes: redondear(esExencion ? 0 : ivaVes),
    igtfUsd: redondear(igtf.aplicar ? igtf.igtfUsd : 0),
    igtfVes: redondear(igtf.aplicar ? igtf.igtfVes : 0),
    cargoPuntoPct: Number(venta?.cargoPuntoPct) || 0,
    cargoPuntoUsd: redondear(Number(venta?.cargoPuntoUsd) || 0),
    cargoPuntoVes: redondear(Number(venta?.cargoPuntoVes) || 0),
    totalUsd: redondear(totalFinalUsd),
    totalVes: redondear(totalFinalVes),
    totalCobradoUsd: redondear(Number(venta?.totalCobradoUsd) || totalFinalUsd),
    totalCobradoVes: redondear(Number(venta?.totalCobradoVes) || totalFinalVes),
    retencionesUsd,
    retencionesVes,
    totalRetenidoUsd: redondear(retencionesUsd),
    totalRetenidoVes: redondear(retencionesVes),
    estado: "emitido",
    nivel: "A",
    tasaBcv: Number(venta?.tasaUsd) || 0,
    porcentajeIva: esExencion ? 0 : Number(venta?.porcentajeIva || PORCENTAJE_IVA),
    creadoEn: new Date().toISOString(),
    actualizadoEn: new Date().toISOString(),
  };
}

export function resumirFacturacion(ventas = []) {
  const completadas = ventas.filter((venta) => esComprobanteFiscal(venta));
  const baseUsd = redondear(completadas.reduce((t, v) => t + Number(v.baseUsd) || 0, 0));
  const baseVes = redondear(completadas.reduce((t, v) => t + Number(v.baseVes) || 0, 0));
  const ivaUsd = redondear(completadas.reduce((t, v) => t + Number(v.ivaUsd) || 0, 0));
  const ivaVes = redondear(completadas.reduce((t, v) => t + Number(v.ivaVes) || 0, 0));
  const igtfUsd = redondear(completadas.reduce((t, v) => t + Number(v.igtfUsd) || 0, 0));
  const igtfVes = redondear(completadas.reduce((t, v) => t + Number(v.igtfVes) || 0, 0));
  const totalUsd = redondear(completadas.reduce((t, v) => t + Number(v.totalUsd) || 0, 0));
  const totalVes = redondear(completadas.reduce((t, v) => t + Number(v.totalVes) || 0, 0));
  const retencionesUsd = redondear(
    completadas.reduce((t, v) => t + Number(v.retencionesUsd) || 0, 0)
  );
  const retencionesVes = redondear(
    completadas.reduce((t, v) => t + Number(v.retencionesVes) || 0, 0)
  );
  const cargoPuntoUsd = redondear(
    completadas.reduce((t, v) => t + Number(v.cargoPuntoUsd) || 0, 0)
  );
  const cargoPuntoVes = redondear(
    completadas.reduce((t, v) => t + Number(v.cargoPuntoVes) || 0, 0)
  );

  return {
    totalComprobantes: completadas.length,
    baseImponibleUsd: baseUsd,
    baseImponibleVes: baseVes,
    baseGravadaUsd: redondear(
      completadas.reduce(
        (t, v) =>
          t +
          (Number(v.baseGravadaUsd) ||
            (Number(v.ivaUsd) > 0 ? Number(v.baseUsd) || 0 : 0)),
        0
      )
    ),
    baseGravadaVes: redondear(
      completadas.reduce(
        (t, v) =>
          t +
          (Number(v.baseGravadaVes) ||
            (Number(v.ivaVes) > 0 ? Number(v.baseVes) || 0 : 0)),
        0
      )
    ),
    baseExentaUsd: redondear(
      completadas.reduce(
        (t, v) =>
          t +
          (Number(v.baseExentaUsd) ||
            (Number(v.ivaUsd) > 0 ? 0 : Number(v.baseUsd) || 0)),
        0
      )
    ),
    baseExentaVes: redondear(
      completadas.reduce(
        (t, v) =>
          t +
          (Number(v.baseExentaVes) ||
            (Number(v.ivaVes) > 0 ? 0 : Number(v.baseVes) || 0)),
        0
      )
    ),
    ivaUsd,
    ivaVes,
    igtfUsd,
    igtfVes,
    totalUsd,
    totalVes,
    retencionesUsd,
    retencionesVes,
    totalRetenidoUsd: retencionesUsd,
    totalRetenidoVes: retencionesVes,
    cargoPuntoUsd,
    cargoPuntoVes,
    tipoIva: PORCENTAJE_IVA,
    tipoIgtf: PORCENTAJE_IGTF,
  };
}

export function resumirCompras(compras = []) {
  const registradas = compras.filter((compra) => compra && compra.estado !== "cancelada");
  const baseUsd = redondear(registradas.reduce((t, c) => t + Number(c.baseImponibleUsd) || 0, 0));
  const baseVes = redondear(registradas.reduce((t, c) => t + Number(c.baseImponibleVes) || 0, 0));
  const ivaUsd = redondear(registradas.reduce((t, c) => t + Number(c.ivaUsd) || 0, 0));
  const ivaVes = redondear(registradas.reduce((t, c) => t + Number(c.ivaVes) || 0, 0));
  const igtfUsd = redondear(registradas.reduce((t, c) => t + Number(c.igtfUsd) || 0, 0));
  const igtfVes = redondear(registradas.reduce((t, c) => t + Number(c.igtfVes) || 0, 0));
  const totalUsd = redondear(registradas.reduce((t, c) => t + Number(c.totalUsd) || 0, 0));
  const totalVes = redondear(registradas.reduce((t, c) => t + Number(c.totalVes) || 0, 0));
  const retencionesUsd = redondear(
    registradas.reduce((t, c) => t + Number(c.retencionesUsd) || 0, 0)
  );
  const retencionesVes = redondear(
    registradas.reduce((t, c) => t + Number(c.retencionesVes) || 0, 0)
  );

  return {
    totalComprobantes: registradas.length,
    baseImponibleUsd: baseUsd,
    baseImponibleVes: baseVes,
    ivaUsd,
    ivaVes,
    igtfUsd,
    igtfVes,
    totalUsd,
    totalVes,
    retencionesUsd,
    retencionesVes,
    totalRetenidoUsd: retencionesUsd,
    totalRetenidoVes: retencionesVes,
    tipo: "compras",
  };
}

export function resumirComprobantesFiscales(facturas = []) {
  const validas = facturas.filter((factura) => factura && factura.estado !== "anulada");
  const anuladas = facturas.filter((factura) => factura && factura.estado === "anulada");
  const suma = (campo) =>
    redondear(validas.reduce((total, factura) => total + (Number(factura[campo]) || 0), 0));
  const porTipo = facturas.reduce((acumulado, factura) => {
    const tipo = factura?.tipo || "venta";
    acumulado[tipo] = (acumulado[tipo] || 0) + 1;
    return acumulado;
  }, {});

  return {
    totalComprobantes: validas.length,
    totalDocumentos: facturas.length,
    anuladas: anuladas.length,
    porTipo,
    baseImponibleUsd: suma("baseImponibleUsd"),
    baseImponibleVes: suma("baseImponibleVes"),
    ivaUsd: suma("ivaUsd"),
    ivaVes: suma("ivaVes"),
    igtfUsd: suma("igtfUsd"),
    igtfVes: suma("igtfVes"),
    totalUsd: suma("totalUsd"),
    totalVes: suma("totalVes"),
    retencionesUsd: suma("retencionesUsd"),
    retencionesVes: suma("retencionesVes"),
    totalRetenidoUsd: suma("retencionesUsd"),
    totalRetenidoVes: suma("retencionesVes"),
    cargoPuntoUsd: suma("cargoPuntoUsd"),
    cargoPuntoVes: suma("cargoPuntoVes"),
    tipoIva: PORCENTAJE_IVA,
    tipoIgtf: PORCENTAJE_IGTF,
  };
}
