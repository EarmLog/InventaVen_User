"use client";

import { Printer, ScrollText } from "lucide-react";
import Modal from "@/components/ui/Modal";
import Boton from "@/components/ui/Boton";
import {
  construirTicketTermicoHTML,
  imprimirTicketTermico,
} from "@/lib/utilidades/impresora";

export default function ModalTicket({ abierto, venta, perfil, onCerrar }) {
  if (!venta) return null;
  const html = construirTicketTermicoHTML(venta, perfil || {}, {
    autoImprimir: false,
  });

  return (
    <Modal
      abierto={abierto}
      onCerrar={onCerrar}
      titulo="Vista previa del ticket"
      descripcion={`Formato térmico 58mm · ${venta.numeroFactura || venta.codigo || "Ticket"}`}
      ancho="md"
      pie={
        <>
          <Boton variante="secundario" onClick={onCerrar}>
            Cerrar
          </Boton>
          <Boton onClick={() => imprimirTicketTermico(venta, perfil || {})}>
            <Printer className="h-4 w-4" />
            Imprimir ticket
          </Boton>
        </>
      }
    >
      <div className="flex flex-col items-center gap-2 rounded-xl bg-slate-100 p-3">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">
          <ScrollText className="h-3.5 w-3.5" />
          Ticket 58mm
        </div>
        <iframe
          title="Vista previa del ticket"
          srcDoc={html}
          sandbox=""
          className="h-[520px] w-full max-w-[300px] rounded-lg border border-slate-300 bg-white shadow-sm"
        />
      </div>
    </Modal>
  );
}
