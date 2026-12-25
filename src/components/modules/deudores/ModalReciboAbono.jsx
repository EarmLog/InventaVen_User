"use client";

import { Printer } from "lucide-react";
import { toast } from "sonner";
import Modal from "@/components/ui/Modal";
import Boton from "@/components/ui/Boton";
import Etiqueta from "@/components/ui/Etiqueta";
import { formatearFechaHora, formatearUsd, formatearVes, redondear } from "@/lib/utilidades/formato";
import { etiquetaMetodoPago } from "@/lib/utilidades/ventas";
import { imprimirReciboAbono } from "@/lib/utilidades/impresora";

export default function ModalReciboAbono({ abierto, onCerrar, abono, deuda, cliente, perfil }) {
  if (!abono) return null;
  const capitalUsd = Number(deuda?.capitalUsd) || 0;
  const capitalVes = Number(deuda?.capitalVes) || 0;
  const saldoUsd = Number(deuda?.saldoUsd) || 0;
  const saldoVes = Number(deuda?.saldoVes) || 0;
  const abonadoUsd = Math.max(0, redondear(capitalUsd - saldoUsd, 4));
  const abonadoVes = Math.max(0, redondear(capitalVes - saldoVes));
  const saldada = saldoUsd <= 0.0001 && saldoVes <= 0.01;

  async function imprimir() {
    try {
      await imprimirReciboAbono({ abono, deuda, cliente, perfil });
    } catch (error) {
      toast.error(error.message || "No se pudo imprimir el recibo.");
    }
  }

  return (
    <Modal abierto={abierto} onCerrar={onCerrar} titulo="Recibo de pago de deuda" descripcion="Comprobante interno de abono (no sustituye la factura fiscal de venta)." ancho="md"
      pie={<>
        <Boton variante="secundario" onClick={onCerrar}>Cerrar</Boton>
        <Boton onClick={imprimir}><Printer className="h-4 w-4" />Imprimir recibo</Boton>
      </>}>
      <div className="space-y-3 text-sm">
        <div className="flex flex-wrap items-center gap-2">
          <Etiqueta variante={saldada ? "exito" : "advertencia"}>{saldada ? "Deuda saldada" : "Abono registrado"}</Etiqueta>
          <span className="text-xs text-[var(--texto-suave)]">{formatearFechaHora(abono.fecha || abono.creadoEn)}</span>
        </div>
        <div className="rounded-2xl border border-[var(--borde)] bg-[var(--superficie-2)] p-3">
          <p><span className="text-[var(--texto-suave)]">Cliente:</span> <span className="font-semibold">{cliente?.nombre || "Cliente"}</span></p>
          <p><span className="text-[var(--texto-suave)]">Deuda:</span> <span className="font-semibold">{deuda?.codigo || "—"}</span> <span className="text-xs text-[var(--texto-suave)]">({deuda?.origen === "cashea" ? "Cashea" : "Fiado"})</span></p>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-xl border border-[var(--borde)] p-3"><p className="text-[10px] uppercase text-[var(--texto-suave)]">Este abono</p><p className="font-bold text-[var(--primario-fuerte)]">{formatearUsd(abono.montoUsd)}</p><p className="text-xs text-[var(--texto-suave)]">{formatearVes(abono.montoVes)}</p></div>
          <div className="rounded-xl border border-[var(--borde)] p-3"><p className="text-[10px] uppercase text-[var(--texto-suave)]">Método</p><p className="font-semibold">{etiquetaMetodoPago(abono.metodoPago)}</p></div>
          <div className="rounded-xl border border-[var(--borde)] p-3"><p className="text-[10px] uppercase text-[var(--texto-suave)]">Capital</p><p className="font-semibold">{formatearUsd(capitalUsd)}</p><p className="text-xs text-[var(--texto-suave)]">{formatearVes(capitalVes)}</p></div>
          <div className="rounded-xl border border-[var(--borde)] p-3"><p className="text-[10px] uppercase text-[var(--texto-suave)]">Abonado acumulado</p><p className="font-semibold">{formatearUsd(abonadoUsd)}</p><p className="text-xs text-[var(--texto-suave)]">{formatearVes(abonadoVes)}</p></div>
        </div>
        <div className="rounded-xl border border-[var(--borde)] bg-[var(--superficie-2)] p-3">
          <p className="text-[10px] uppercase text-[var(--texto-suave)]">Saldo restante</p>
          <p className="text-lg font-bold">{formatearUsd(saldoUsd)} <span className="text-sm font-normal text-[var(--texto-suave)]">/ {formatearVes(saldoVes)}</span></p>
        </div>
        {abono.nota ? <p className="text-xs text-[var(--texto-suave)]"><span className="font-semibold">Nota:</span> {abono.nota}</p> : null}
      </div>
    </Modal>
  );
}
