"use client";

import { ArrowRight, Printer, ReceiptText, ScrollText, Cpu } from "lucide-react";
import Modal from "@/components/ui/Modal";
import Boton from "@/components/ui/Boton";
import {
  etiquetaMetodoPago,
  pagosDeVenta,
} from "@/lib/utilidades/ventas";
import { imprimirTicketTermico } from "@/lib/utilidades/impresora";
import { emitirComprobanteFiscal } from "@/lib/utilidades/impresoraFiscal";
import {
  formatearFechaHora,
  formatearNumero,
  formatearPeso,
  formatearPorcentaje,
  formatearUsd,
  formatearVes,
} from "@/lib/utilidades/formato";
import { sufijoPrecioVenta } from "@/lib/utilidades/precios";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "@/lib/db/baseDatos";
import { CLAVES_AJUSTES } from "@/lib/utilidades/constantes";

export default function ModalFactura({ abierto, venta, perfil, onCerrar }) {
  const ajusteMostrarUsd = useLiveQuery(
    () => (db ? db.ajustes.get(CLAVES_AJUSTES.MOSTRAR_USD_TICKET) : null),
    [],
    null
  );
  const mostrarUsdTicket = Boolean(ajusteMostrarUsd?.valor);
  if (!venta) return null;
  const metodo = etiquetaMetodoPago(venta.tipoPago);
  const pagos = pagosDeVenta(venta);
  const pagoConEfectivo = pagos.some((pago) => pago.metodo === "efectivo");

  return (
    <Modal
      abierto={abierto}
      onCerrar={onCerrar}
      titulo={`Factura ${venta.numeroFactura}`}
      descripcion="Venta registrada correctamente. Puedes imprimir ticket térmico o factura."
      ancho="lg"
      pie={
        <>
          <Boton variante="secundario" onClick={() => imprimirTicketTermico(venta, perfil)}>
            <ScrollText className="h-4 w-4" />
            Ticket Térmico (58mm)
          </Boton>
          <Boton
            variante="secundario"
            onClick={() =>
              emitirComprobanteFiscal({
                venta,
                perfil,
                tipoImpresora: "the_factory",
                datosMaquina: { registro: "MAQ-0001" },
              })
            }
          >
            <Cpu className="h-4 w-4" />
            Emisor Fiscal (Driver)
          </Boton>
          <Boton variante="secundario" onClick={() => imprimirTicketTermico(venta, perfil)}>
            <Printer className="h-4 w-4" />
            Imprimir factura
          </Boton>
          <Boton
            variante="primario"
            className="animate-pulse motion-reduce:animate-none"
            onClick={onCerrar}
          >
            Continuar
            <ArrowRight className="h-4 w-4" />
          </Boton>
        </>
      }
    >
      <div className="zona-impresion rounded-xl border border-[var(--borde)] bg-white p-5 text-slate-900">
        <div className="flex flex-col gap-3 border-b border-slate-200 pb-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <p className="text-lg font-bold tracking-tight">
              {perfil?.nombreNegocio || "InventaVen"}
            </p>
            <p className="text-[11px] text-slate-500">
              {perfil?.telefono ? `${perfil.telefono} · ` : ""}
              {perfil?.correo || ""}
            </p>
            <p className="mt-1 text-[11px] text-slate-500">
              Comprobante de venta generado con InventaVen
            </p>
          </div>
          <div className="text-left sm:text-right">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              Factura
            </p>
            <p className="font-mono text-sm font-bold">{venta.numeroFactura}</p>
            <p className="mt-1 text-[10px] text-slate-500">{formatearFechaHora(venta.fecha)}</p>
          </div>
        </div>

        <div className="grid gap-2 border-b border-slate-200 py-3 text-[11px] sm:grid-cols-3">
          <div>
            <p className="text-slate-500">Cliente</p>
            <p className="font-semibold">{venta.clienteNombre || "Consumidor final"}</p>
          </div>
          <div>
            <p className="text-slate-500">Documento</p>
            <p className="font-semibold">{venta.clienteDocumento || "—"}</p>
          </div>
          <div>
            <p className="text-slate-500">Método de pago</p>
            <p className="font-semibold">{metodo}</p>
          </div>
        </div>

        <table className="mt-3 w-full text-left text-[11px]">
          <thead>
            <tr className="border-b border-slate-200 text-[10px] uppercase tracking-wide text-slate-500">
              <th className="py-2">Producto</th>
              <th className="py-2 text-center">Cant.</th>
              <th className="py-2 text-right">Precio</th>
              <th className="py-2 text-right">Total</th>
            </tr>
          </thead>
          <tbody>
            {(venta.items || []).map((item, indice) => (
              <tr key={`${item.sku}-${indice}`} className="border-b border-slate-100">
                <td className="py-2 pr-2">
                  <p className="font-semibold">{item.nombre}</p>
                  <p className="text-[10px] text-slate-500">
                    {item.variante ? `${item.variante} · ` : ""}
                    {item.sku}
                    {item.descuentoPorcentaje > 0
                      ? ` · oferta -${formatearPorcentaje(item.descuentoPorcentaje)}`
                      : ""}
                  </p>
                </td>
                <td className="py-2 text-center">
                  {item.ventaPorPeso ? formatearPeso(item.cantidad) : formatearNumero(item.cantidad)}
                </td>
                <td className="py-2 text-right">
                  {formatearVes(item.precioUnitarioVes)}
                  {item.ventaPorPeso ? sufijoPrecioVenta(item) : null}
                </td>
                <td className="py-2 text-right font-semibold">
                  {formatearVes(item.totalLineaVes)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="mt-3 ml-auto w-full max-w-xs space-y-1 text-[11px]">
          <div className="flex justify-between text-slate-500">
            <span>Subtotal</span>
            <span>{formatearVes(venta.subtotalVes)}</span>
          </div>
          {venta.descuentoVes > 0 ? (
            <div className="flex justify-between text-slate-500">
              <span>Descuento por ofertas</span>
              <span>-{formatearVes(venta.descuentoVes)}</span>
            </div>
          ) : null}
          {Number(venta.baseExentaVes) > 0 ? (
            <div className="flex justify-between text-slate-500">
              <span>Base exenta</span>
              <span>{formatearVes(venta.baseExentaVes)}</span>
            </div>
          ) : null}
          {venta.ivaVes > 0 ? (
            <div className="flex justify-between text-slate-500">
              <span>IVA ({venta.porcentajeIva}%)</span>
              <span>{formatearVes(venta.ivaVes)}</span>
            </div>
          ) : null}
          {Number(venta.cargoPuntoVes) > 0 ? (
            <div className="flex justify-between text-slate-500">
              <span>Cargo por punto ({venta.cargoPuntoPct}%)</span>
              <span>{formatearVes(venta.cargoPuntoVes)}</span>
            </div>
          ) : null}
          <div className="flex items-end justify-between border-t border-slate-200 pt-2">
            <span className="font-semibold uppercase tracking-wide text-slate-500">Total</span>
            <div className="text-right">
              <p className="text-lg font-bold">
                {formatearVes(venta.totalCobradoVes ?? venta.totalVes)}
              </p>
              {mostrarUsdTicket ? (
                <p className="text-[10px] text-slate-500">
                  Ref. {formatearUsd(venta.totalCobradoUsd ?? venta.totalUsd)}
                </p>
              ) : null}
            </div>
          </div>
          {pagos.length > 0 ? (
            <div className="mt-2 space-y-0.5 border-t border-slate-200 pt-2 text-slate-500">
              <p className="text-[10px] font-semibold uppercase tracking-wide">
                Desglose de pagos
              </p>
              {pagos.map((pago, indice) => (
                <div
                  key={`${pago.metodo}-${indice}`}
                  className="flex justify-between"
                >
                  <span>
                    {etiquetaMetodoPago(pago.metodo)}
                    {pago.cargoPuntoVes > 0
                      ? ` · cargo punto ${formatearVes(pago.cargoPuntoVes)}`
                      : ""}
                  </span>
                  <span className="font-semibold">
                    {pago.moneda === "USD"
                      ? (mostrarUsdTicket ? formatearUsd(pago.totalCobradoUsd) : formatearVes(pago.totalCobradoVes))
                      : formatearVes(pago.totalCobradoVes)}
                  </span>
                </div>
              ))}
            </div>
          ) : null}
          {pagoConEfectivo ? (
            <>
              <div className="flex justify-between text-slate-500">
                <span>Recibido</span>
                <span>{formatearVes(venta.montoRecibidoVes)}</span>
              </div>
              <div className="flex justify-between text-slate-500">
                <span>Vuelto</span>
                <span>{formatearVes(venta.vueltoVes)}</span>
              </div>
            </>
          ) : null}
          {venta.tasaUsd > 0 ? (
            <div className="flex justify-between text-[10px] text-slate-400">
              <span>Tasa aplicada</span>
              <span>{formatearVes(venta.tasaUsd)}</span>
            </div>
          ) : null}
        </div>

        {venta.notas ? (
          <p className="mt-3 border-t border-slate-200 pt-3 text-[10px] text-slate-500">
            Notas: {venta.notas}
          </p>
        ) : null}

        <div className="mt-4 flex items-center justify-center gap-1.5 rounded-lg bg-slate-50 py-2 text-[10px] text-slate-500">
          <ReceiptText className="h-3.5 w-3.5" />
          Gracias por su compra · {venta.codigo}
        </div>
      </div>
    </Modal>
  );
}
