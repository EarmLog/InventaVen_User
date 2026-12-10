"use client";

import { useEffect, useState } from "react";
import { Ban, Trash2, TriangleAlert } from "lucide-react";
import { toast } from "sonner";
import Modal from "@/components/ui/Modal";
import Boton from "@/components/ui/Boton";
import Campo from "@/components/ui/Campo";
import Alerta from "@/components/ui/Alerta";
import {
  cancelarVentaTicket,
  eliminarVentaTicket,
} from "@/lib/db/repositorios";
import { formatearUsd, formatearVes } from "@/lib/utilidades/formato";

const CONFIGURACION = {
  cancelar: {
    titulo: "Cancelar ticket",
    descripcion:
      "El ticket quedará anulado para auditoría. Se repone el stock y la factura deja de contar en análisis y cierre de caja.",
    etiquetaBoton: "Cancelar ticket",
    variante: "peligroSuave",
    Icono: Ban,
    nota:
      "Si la venta tiene una deuda asociada sin abonos, la deuda también será cancelada.",
  },
  eliminar: {
    titulo: "Eliminar ticket",
    descripcion:
      "La venta y su factura se borrarán definitivamente. Se repone el stock y el comprobante deja de contar en análisis y cierre de caja.",
    etiquetaBoton: "Eliminar definitivamente",
    variante: "peligro",
    Icono: Trash2,
    nota:
      "Esta acción no se puede deshacer. Si la deuda asociada tiene abonos, la operación será bloqueada.",
  },
};

export default function ModalAccionTicket({
  abierto,
  accion = "cancelar",
  venta = null,
  onCerrar,
  onCompletada,
}) {
  const [motivo, setMotivo] = useState("");
  const [procesando, setProcesando] = useState(false);
  const [error, setError] = useState("");
  const configuracion = CONFIGURACION[accion] || CONFIGURACION.cancelar;
  const { Icono } = configuracion;
  const esEliminacion = accion === "eliminar";

  useEffect(() => {
    if (!abierto) return;
    setMotivo("");
    setError("");
  }, [abierto, accion]);

  async function confirmar() {
    if (!venta) {
      setError("No se encontró la venta a gestionar.");
      return;
    }
    setError("");
    setProcesando(true);
    try {
      const resultado = esEliminacion
        ? await eliminarVentaTicket(venta.id, { motivo })
        : await cancelarVentaTicket(venta.id, { motivo });
      toast.success(
        esEliminacion ? "Ticket eliminado correctamente." : "Ticket cancelado correctamente."
      );
      onCompletada?.(resultado);
      onCerrar?.();
    } catch (err) {
      setError(err.message || "No se pudo completar la operación.");
    } finally {
      setProcesando(false);
    }
  }

  return (
    <Modal
      abierto={abierto}
      onCerrar={onCerrar}
      titulo={configuracion.titulo}
      descripcion={
        venta
          ? `${venta.numeroFactura || venta.codigo || venta.id.slice(0, 8)} · ${formatearUsd(venta.totalUsd)} · ${formatearVes(venta.totalVes)}`
          : undefined
      }
      ancho="sm"
      bloqueado={procesando}
      pie={
        <>
          <Boton variante="secundario" onClick={onCerrar} disabled={procesando}>
            Volver
          </Boton>
          <Boton
            variante={configuracion.variante}
            onClick={confirmar}
            cargando={procesando}
            disabled={!venta}
          >
            <Icono className="h-4 w-4" />
            {configuracion.etiquetaBoton}
          </Boton>
        </>
      }
    >
      <div className="space-y-4">
        {error ? <Alerta tipo="error">{error}</Alerta> : null}

        <div className="flex items-start gap-3 rounded-xl border border-[var(--peligro)]/25 bg-[var(--peligro-suave)] p-3 text-[var(--peligro)]">
          <TriangleAlert className="mt-0.5 h-5 w-5 shrink-0" />
          <p className="text-xs leading-relaxed">{configuracion.descripcion}</p>
        </div>

        <div className="rounded-xl border border-[var(--borde)] bg-[var(--superficie-2)] p-3 text-xs">
          <p className="font-semibold">
            {venta?.clienteNombre || "Consumidor final"}
            {venta?.clienteDocumento ? ` · ${venta.clienteDocumento}` : ""}
          </p>
          <p className="mt-1 text-[var(--texto-suave)]">
            {(venta?.items || []).length} producto(s) ·{" "}
            {venta?.deudaId ? "Con deuda asociada" : "Sin deuda asociada"}
          </p>
        </div>

        <Campo etiqueta="Motivo (opcional)">
          <textarea
            className="campo min-h-20 resize-y"
            value={motivo}
            onChange={(evento) => setMotivo(evento.target.value)}
            placeholder="Describe el motivo de la operación..."
            maxLength={500}
          />
        </Campo>

        <Alerta tipo="advertencia">{configuracion.nota}</Alerta>
      </div>
    </Modal>
  );
}
