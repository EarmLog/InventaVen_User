import { formatearPeso, formatearUsd, formatearVes, redondear } from "./formato";
import { db } from "@/lib/db/baseDatos";
import { CLAVES_AJUSTES } from "@/lib/utilidades/constantes";
import { etiquetaMetodoPago, pagosDeVenta } from "./ventas";

export function construirTicketTermicoHTML(venta, negocio = {}, { autoImprimir = true } = {}) {
  const baseGravadaVes =
    venta.baseGravadaVes ??
    (Number(venta.ivaVes) > 0 ? Number(venta.baseVes) || 0 : 0);
  const baseExentaVes =
    venta.baseExentaVes ??
    (Number(venta.ivaVes) > 0 ? 0 : Number(venta.baseVes) || 0);
  const lineasPago = pagosDeVenta(venta)
    .map(
      (pago) =>
        `<div class="flex"><span>PAGO ${etiquetaMetodoPago(pago.metodo)}:</span><span class="text-right">${formatearVes(pago.totalCobradoVes)}</span></div>`
    )
    .join("");
  const cambioVes = Number(venta.vueltoVes) || 0;
  const html = `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8">
  <title>Ticket ${venta.numeroFactura || venta.codigo}</title>
  <style>
    @page {
      size: 58mm auto;
      margin: 0;
    }
    * {
      box-sizing: border-box;
    }
    body {
      font-family: 'Courier New', Courier, monospace;
      font-size: 11px;
      line-height: 1.2;
      width: 58mm;
      margin: 0;
      padding: 4mm;
      color: #000;
      background: #fff;
    }
    .text-center { text-align: center; }
    .text-right { text-align: right; }
    .font-bold { font-weight: bold; }
    .uppercase { text-transform: uppercase; }
    .border-t { border-top: 1px dashed #000; margin-top: 6px; padding-top: 6px; }
    .flex { display: flex; justify-content: space-between; }
    table { width: 100%; border-collapse: collapse; margin-top: 4px; }
    th, td { font-size: 10px; text-align: left; padding: 2px 0; }
    th { border-bottom: 1px dashed #000; }
  </style>
</head>
<body>
  <div class="text-center">
    <div>${negocio.rif || ""}</div>
    <div class="font-bold" style="font-size: 13px;">${negocio.nombreNegocio || negocio.nombre || "InventaVen POS"}</div>
    <div>${negocio.descripcion || ""} ${negocio.codigoZonaPostal || negocio.codigo_postal || ""}</div>
  </div>
  <br>
  <div>
    <div><strong>RAZON SOCIAL:</strong> ${venta.clienteNombre || "CLIENTE GENERICO"}</div>
    <div><strong>CI/RIF:</strong> ${venta.clienteRif || "NO CI NO RIF"}</div>
    <div><strong>CAJA/CAJERA:</strong> ${negocio.caja || "POS"}</div>
    <div><strong>NO.:</strong> ${venta.numeroFactura || venta.codigo}</div>
    <div>
      <span><strong>FECHA:</strong> ${new Date(venta.fecha).toLocaleDateString()}</span>
      <span><strong>HORA:</strong> ${new Date(venta.fecha).toLocaleTimeString()}</span>
    </div>
  </div>
  <div>--------------------------</div>

  <div>
    ${(venta.items || []).map((item) => `
      <div>
        <div>
        <div><span>${item.ventaPorPeso ? formatearPeso(item.cantidad) : `${item.cantidad}x`} Bs ${formatearVes(item.precioUnitarioVes)}${item.ventaPorPeso ? "/kg" : ""}</span></div>
        <div class="flex">
          <span>${item.nombre}</span>
          <span class="text-right">${formatearVes(item.totalLineaVes)}</span>
        </div>
      </div>
    `).join("")}
  </div>
  <div>--------------------------</div>

  <div>
    <div class="flex" style="margin-top: 4px;">
      <span>EXENTO (E):</span>
      <span class="text-right">${formatearVes(baseExentaVes)}</span>
    </div>
    <div class="flex" style="margin-top: 2px;">
      <span>BI G (${venta.porcentajeIva || 16},00%):</span>
      <span class="text-right">${formatearVes(baseGravadaVes)}</span>
    </div>
    <div class="flex" style="margin-top: 2px;">
      <span>IVA G (${venta.porcentajeIva || 16},00):</span>
      <span class="text-right">${formatearVes(venta.ivaVes)}</span>
    </div>
    ${Number(venta.cargoPuntoVes) > 0 ? `<div class="flex" style="margin-top: 2px;">
      <span>CARGO PUNTO (${venta.cargoPuntoPct}%):</span>
      <span class="text-right">${formatearVes(venta.cargoPuntoVes)}</span>
    </div>` : ""}
    <div class="flex font-bold" style="margin-top: 4px;">
      <span>TOTAL:</span>
      <span class="text-right">${formatearVes(venta.totalCobradoVes ?? venta.totalVes)}</span>
    </div>
    ${lineasPago}
    <div class="flex">
      <span>CAMBIO:</span>
      <span class="text-right">${formatearVes(cambioVes)}</span>
    </div>
    <div class="flex">
      <span>CANTIDAD:</span>
      <span class="text-right">${(venta.items || []).reduce((t, i) => t + Number(i.cantidad) || 0, 0)}</span>
    </div>
  </div>

  <div class="text-center" style="margin-top: 10px; font-size: 10px;">
    <div>--------------------------</div>
    <div>¡Gracias por su compra!</div>
    <div>InventaVen · Sistema POS Offline</div>
  </div>

  ${autoImprimir
    ? `<script>
    window.onload = function() {
      window.print();
      window.setTimeout(() => window.close(), 500);
    };
  </script>`
    : ""}
</body>
</html>`;

  return html;
}

export async function imprimirTicketTermico(venta, negocio = {}) {
  const ventanaImpresion = window.open("", "_blank", "width=300,height=600");
  if (!ventanaImpresion) {
    throw new Error("Permite las ventanas emergentes (pop-ups) para imprimir el ticket.");
  }
  const html = construirTicketTermicoHTML(venta, negocio, { autoImprimir: true });
  ventanaImpresion.document.open();
  ventanaImpresion.document.write(html);
  ventanaImpresion.document.close();
}

function escaparHtml(valor) {
  return String(valor ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

async function leerMostrarUsdTicket() {
  try {
    if (!db) return false;
    const ajuste = await db.ajustes.get(CLAVES_AJUSTES.MOSTRAR_USD_TICKET);
    return Boolean(ajuste?.valor);
  } catch {
    return false;
  }
}

export async function imprimirComprobanteCompra(compra, negocio = {}) {
  const ventanaImpresion = window.open("", "_blank", "width=340,height=650");
  if (!ventanaImpresion) {
    throw new Error("Permite las ventanas emergentes (pop-ups) para imprimir el comprobante.");
  }

  const mostrarUsd = await leerMostrarUsdTicket();

  const items = Array.isArray(compra.items) && compra.items.length > 0
    ? compra.items
    : [
        {
          nombre: compra.productoNombre || compra.concepto || "Compra registrada",
          cantidad: Number(compra.cantidad) || 1,
          precioUnitarioUsd: Number(compra.precioCompraUsd) || 0,
          precioUnitarioVes: Number(compra.precioCompraVes) || 0,
          totalUsd: Number(compra.totalUsd) || 0,
          totalVes: Number(compra.totalVes) || 0,
        },
      ];

  const filas = items
    .map((item) => {
      const cantidad = Number(item.cantidad) || 1;
      const totalUsd = Number(item.totalUsd ?? item.totalLineaUsd) || 0;
      const totalVes = Number(item.totalVes ?? item.totalLineaVes) || 0;
      const unitarioUsd =
        Number(item.precioUnitarioUsd ?? item.precioCompraUsd) ||
        (cantidad > 0 ? totalUsd / cantidad : 0);
      const unitarioVes =
        Number(item.precioUnitarioVes ?? item.precioCompraVes) ||
        (cantidad > 0 ? totalVes / cantidad : 0);
      if (!mostrarUsd) {
        return `
          <tr>
            <td>${escaparHtml(item.nombre || item.productoNombre || "Compra")}</td>
            <td class="text-right">${escaparHtml(cantidad)}</td>
            <td class="text-right">${formatearVes(totalVes)}</td>
          </tr>
        `;
      }
      return `
        <tr>
          <td>${escaparHtml(item.nombre || item.productoNombre || "Compra")}</td>
          <td class="text-right">${escaparHtml(cantidad)}</td>
          <td class="text-right">${formatearUsd(unitarioUsd)}</td>
          <td class="text-right">${formatearUsd(totalUsd)}</td>
        </tr>
        <tr class="detalle-ves">
          <td colspan="3"></td>
          <td class="text-right">${formatearVes(totalVes)}</td>
        </tr>
      `;
    })
    .join("");

  const numero =
    compra.numeroFactura || compra.numeroControl || compra.codigo || compra.id || "—";
  const totalUsd = Number(compra.totalUsd) || 0;
  const totalVes = Number(compra.totalVes) || 0;
  const baseUsd = Number(compra.baseImponibleUsd) || 0;
  const baseVes = Number(compra.baseImponibleVes) || 0;
  const ivaUsd = Number(compra.ivaUsd) || 0;
  const ivaVes = Number(compra.ivaVes) || 0;
  const igtfUsd = Number(compra.igtfUsd) || 0;
  const igtfVes = Number(compra.igtfVes) || 0;
  const fecha = compra.fecha ? new Date(compra.fecha) : new Date();

  const encabezadoTabla = mostrarUsd
    ? `<thead>
    <tr>
      <th>Producto</th>
      <th class="text-right">Cant.</th>
      <th class="text-right">P. USD</th>
      <th class="text-right">Total</th>
    </tr>
  </thead>`
    : `<thead>
    <tr>
      <th>Producto</th>
      <th class="text-right">Cant.</th>
      <th class="text-right">Total</th>
    </tr>
  </thead>`;

  const bloqueResumen = mostrarUsd
    ? `<div class="separador">
    <div class="flex"><span>BASE IMPONIBLE:</span><span>${formatearUsd(baseUsd)}</span></div>
    <div class="flex"><span>IVA:</span><span>${formatearUsd(ivaUsd)}</span></div>
    <div class="flex"><span>IGTF:</span><span>${formatearUsd(igtfUsd)}</span></div>
    <div class="flex font-bold"><span>TOTAL USD:</span><span>${formatearUsd(totalUsd)}</span></div>
    <div class="flex"><span>TOTAL Bs:</span><span>${formatearVes(totalVes)}</span></div>
    <div class="flex" style="color: #444;">
      <span>Base / IVA / IGTF Bs:</span>
      <span>${formatearVes(baseVes)} / ${formatearVes(ivaVes)} / ${formatearVes(igtfVes)}</span>
    </div>
  </div>`
    : `<div class="separador">
    <div class="flex"><span>BASE IMPONIBLE:</span><span>${formatearVes(baseVes)}</span></div>
    <div class="flex"><span>IVA:</span><span>${formatearVes(ivaVes)}</span></div>
    <div class="flex"><span>IGTF:</span><span>${formatearVes(igtfVes)}</span></div>
    <div class="flex"><span>TOTAL Bs:</span><span>${formatearVes(totalVes)}</span></div>
    <div class="flex" style="color: #444;">
      <span>Base / IVA / IGTF Bs:</span>
      <span>${formatearVes(baseVes)} / ${formatearVes(ivaVes)} / ${formatearVes(igtfVes)}</span>
    </div>
  </div>`;

  const html = `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8">
  <title>Compra ${escaparHtml(numero)}</title>
  <style>
    @page { size: 80mm auto; margin: 0; }
    * { box-sizing: border-box; }
    body {
      width: 80mm;
      margin: 0;
      padding: 5mm;
      color: #000;
      background: #fff;
      font-family: "Courier New", Courier, monospace;
      font-size: 11px;
      line-height: 1.25;
    }
    .text-center { text-align: center; }
    .text-right { text-align: right; }
    .font-bold { font-weight: bold; }
    .uppercase { text-transform: uppercase; }
    .separador { border-top: 1px dashed #000; margin: 6px 0; padding-top: 6px; }
    .flex { display: flex; justify-content: space-between; gap: 8px; }
    table { width: 100%; border-collapse: collapse; margin-top: 4px; }
    th, td { font-size: 10px; padding: 2px 0; vertical-align: top; }
    th { border-bottom: 1px dashed #000; text-align: left; }
    .detalle-ves td { color: #444; padding-top: 0; }
  </style>
</head>
<body>
  <div class="text-center">
    <div>${escaparHtml(negocio.rif || "")}</div>
    <div class="font-bold" style="font-size: 13px;">${escaparHtml(negocio.nombre || negocio.nombreNegocio || "InventaVen")}</div>
    <div>${escaparHtml(negocio.descripcion || "")} ${escaparHtml(negocio.codigoZonaPostal || "")}</div>
  </div>
  <div class="separador text-center font-bold uppercase">Comprobante de compra</div>
  <div class="flex"><span>NO.:</span><span>${escaparHtml(numero)}</span></div>
  <div class="flex"><span>TIPO:</span><span>${escaparHtml(compra.tipo || "compra")}</span></div>
  <div class="flex"><span>ESTADO:</span><span>${escaparHtml(compra.estado || "registrada")}</span></div>
  <div class="flex">
    <span>FECHA:</span>
    <span>${fecha.toLocaleDateString("es-VE")} ${fecha.toLocaleTimeString("es-VE")}</span>
  </div>
  <div class="separador">
    <div class="flex"><span>PROVEEDOR:</span><span>${escaparHtml(compra.proveedorNombre || compra.razonSocialProveedor || "No indicado")}</span></div>
    <div class="flex"><span>RIF:</span><span>${escaparHtml(compra.proveedorRif || compra.rifProveedor || "—")}</span></div>
    <div class="flex"><span>CAJA:</span><span>${escaparHtml(negocio.caja || "POS")}</span></div>
  </div>
  <table>
    ${encabezadoTabla}
    <tbody>${filas}</tbody>
  </table>
  ${bloqueResumen}
  <div class="text-center" style="margin-top: 10px; font-size: 10px;">
    <div>--------------------------</div>
    <div>Documento interno de compra</div>
    <div>InventaVen · Sistema POS Offline</div>
  </div>
  <script>
    window.onload = function() {
      window.print();
      window.setTimeout(() => window.close(), 500);
    };
  </script>
</body>
</html>`;

  ventanaImpresion.document.open();
  ventanaImpresion.document.write(html);
  ventanaImpresion.document.close();
}
function formatearFechaHoraImpresion(valor) {
  if (!valor) return "—";
  const fecha = new Date(valor);
  if (Number.isNaN(fecha.getTime())) return String(valor);
  return fecha.toLocaleString("es-VE");
}

export function construirReciboAbonoHTML({ abono, deuda, cliente, negocio = {}, perfil = {} } = {}, { autoImprimir = true } = {}) {
  const negocioInfo = {
    nombreNegocio: negocio.nombreNegocio || negocio.nombre || perfil?.nombreNegocio || "InventaVen POS",
    rif: negocio.rif || perfil?.rif || "",
    descripcion: negocio.descripcion || perfil?.descripcion || "",
    codigoZonaPostal: negocio.codigoZonaPostal || negocio.codigo_postal || perfil?.codigoZonaPostal || "",
    caja: negocio.caja || perfil?.caja || "POS",
  };
  const nombreCliente = cliente?.nombre || deuda?.clienteNombre || "Cliente";
  const documentoCliente = cliente?.documento || cliente?.rif || cliente?.cedula || deuda?.clienteDocumento || "—";
  const codigoDeuda = deuda?.codigo || "—";
  const origen = deuda?.origen === "cashea" ? "Cashea" : "Fiado";
  const capitalUsd = Number(deuda?.capitalUsd) || 0;
  const capitalVes = Number(deuda?.capitalVes) || 0;
  const saldoUsd = Number(deuda?.saldoUsd) || 0;
  const saldoVes = Number(deuda?.saldoVes) || 0;
  const abonadoUsd = Math.max(0, redondear(capitalUsd - saldoUsd, 4));
  const abonadoVes = Math.max(0, redondear(capitalVes - saldoVes));
  const montoAbonoUsd = Number(abono?.montoUsd) || 0;
  const montoAbonoVes = Number(abono?.montoVes) || 0;
  const metodo = etiquetaMetodoPago(abono?.metodoPago || "efectivo");
  const fecha = formatearFechaHoraImpresion(abono?.fecha || abono?.creadoEn);
  const numeroRecibo = `REC-${String(abono?.id || "").slice(-8).toUpperCase() || "00000000"}`;
  const estado = saldoUsd <= 0.0001 && saldoVes <= 0.01 ? "DEUDA SALDADA" : "ABONO REGISTRADO";
  const nota = abono?.nota ? String(abono.nota) : "";

  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8">
  <title>Recibo ${numeroRecibo}</title>
  <style>
    @page { size: 58mm auto; margin: 0; }
    * { box-sizing: border-box; }
    body { font-family: 'Courier New', Courier, monospace; font-size: 11px; line-height: 1.25; width: 58mm; margin: 0; padding: 4mm; color: #000; background: #fff; }
    .text-center { text-align: center; }
    .text-right { text-align: right; }
    .font-bold { font-weight: bold; }
    .border-t { border-top: 1px dashed #000; margin-top: 6px; padding-top: 6px; }
    .flex { display: flex; justify-content: space-between; gap: 6px; }
    .mt { margin-top: 4px; }
    .small { font-size: 10px; }
  </style>
</head>
<body>
  <div class="text-center">
    <div>${negocioInfo.rif || ""}</div>
    <div class="font-bold" style="font-size: 13px;">${negocioInfo.nombreNegocio || "InventaVen POS"}</div>
    <div class="small">${negocioInfo.descripcion || ""} ${negocioInfo.codigoZonaPostal || ""}</div>
  </div>
  <div class="border-t text-center font-bold">RECIBO DE PAGO DE DEUDA</div>
  <div class="text-center small">${estado}</div>
  <div class="border-t">
    <div><strong>RECIBO:</strong> ${numeroRecibo}</div>
    <div><strong>FECHA:</strong> ${fecha}</div>
    <div><strong>CAJA:</strong> ${negocioInfo.caja || "POS"}</div>
  </div>
  <div class="border-t">
    <div><strong>CLIENTE:</strong> ${nombreCliente}</div>
    <div><strong>CI/RIF:</strong> ${documentoCliente}</div>
    <div><strong>DEUDA:</strong> ${codigoDeuda}</div>
    <div><strong>ORIGEN:</strong> ${origen}</div>
  </div>
  <div class="border-t">
    <div class="flex"><span>CAPITAL USD:</span><span class="text-right">${formatearUsd(capitalUsd)}</span></div>
    <div class="flex"><span>CAPITAL Bs:</span><span class="text-right">${formatearVes(capitalVes)}</span></div>
  </div>
  <div class="border-t">
    <div class="flex font-bold"><span>ESTE ABONO USD:</span><span class="text-right">${formatearUsd(montoAbonoUsd)}</span></div>
    <div class="flex font-bold"><span>ESTE ABONO Bs:</span><span class="text-right">${formatearVes(montoAbonoVes)}</span></div>
    <div class="flex mt"><span>MÉTODO:</span><span class="text-right">${metodo}</span></div>
  </div>
  <div class="border-t">
    <div class="flex"><span>ABONADO USD:</span><span class="text-right">${formatearUsd(abonadoUsd)}</span></div>
    <div class="flex"><span>ABONADO Bs:</span><span class="text-right">${formatearVes(abonadoVes)}</span></div>
    <div class="flex font-bold mt"><span>SALDO USD:</span><span class="text-right">${formatearUsd(saldoUsd)}</span></div>
    <div class="flex font-bold"><span>SALDO Bs:</span><span class="text-right">${formatearVes(saldoVes)}</span></div>
  </div>
  ${nota ? `<div class="border-t"><div><strong>NOTA:</strong> ${nota}</div></div>` : ""}
  <div class="border-t text-center small">
    <div>Comprobante interno de pago de deuda.</div>
    <div>No sustituye la factura fiscal de venta.</div>
  </div>
  <script>
    window.onload = function() {
      ${autoImprimir ? "window.print();" : ""}
      window.onafterprint = function() { window.close(); };
    }
  </script>
</body>
</html>`;
}

export async function imprimirReciboAbono({ abono, deuda, cliente, perfil } = {}, { autoImprimir = true } = {}) {
  if (!abono) throw new Error("No hay abono para imprimir.");
  const negocio = {
    nombreNegocio: perfil?.nombreNegocio || "InventaVen POS",
    rif: perfil?.rif || "",
    descripcion: perfil?.descripcion || "",
    codigoZonaPostal: perfil?.codigoZonaPostal || "",
    caja: perfil?.caja || "POS",
  };
  const html = construirReciboAbonoHTML({ abono, deuda, cliente, negocio, perfil }, { autoImprimir });
  const ventana = window.open("", "_blank", "width=320,height=640");
  if (!ventana) throw new Error("No se pudo abrir la ventana de impresión. Revisa el bloqueo de ventanas emergentes.");
  ventana.document.write(html);
  ventana.document.close();
}
