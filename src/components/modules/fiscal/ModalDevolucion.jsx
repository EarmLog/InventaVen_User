"use client";

import { useEffect, useMemo, useState } from "react";
import { Undo2 } from "lucide-react";
import { toast } from "sonner";
import Modal from "@/components/ui/Modal";
import Boton from "@/components/ui/Boton";
import Campo from "@/components/ui/Campo";
import Alerta from "@/components/ui/Alerta";
import { registrarDevolucionVenta } from "@/lib/db/repositorios";
import { calcularImporteDevolucion } from "@/lib/utilidades/ventas";
import { formatearUsd, formatearVes } from "@/lib/utilidades/formato";

export default function ModalDevolucion({
  abierto,
  venta = null,
  onCerrar,
  onDevuelto,
}) {
  const [cantidades, setCantidades] = useState([]);
  const [motivo, setMotivo] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");

  const itemsVenta = useMemo(
    () => (Array.isArray(venta?.items) ? venta.items : []),
    [venta]
  );

  useEffect(() => {
    if (!abierto) return;
    setCantidades(itemsVenta.map(() => ""));
    setMotivo("");
    setError("");
  }, [abierto, itemsVenta]);

  const importe = useMemo(
    () =>
      calcularImporteDevolucion(
        venta,
        cantidades.map((valor) => Number(valor) || 0)
      ),
    [venta, cantidades]
  );

  function actualizarCantidad(indice, valor) {
    const item = itemsVenta[indice];
    const maximo = Number(item?.cantidad) || 0;
    const numero = Math.min(Math.max(0, Number(valor) || 0), maximo);
    setCantidades((actual) => {
      const copia = [...actual];
      copia[indice] = valor === "" ? "" : String(numero);
      return copia;
    });
  }

  async function guardar() {
    setError("");
    if (!venta) {
      setError("No se encontró la venta a devolver.");
      return;
    }
    const items = itemsVenta
      .map((item, indice) => ({
        productoId: item.productoId,
        varianteId: item.varianteId || null,
        cantidad: Number(cantidades[indice]) || 0,
      }))
      .filter((item) => item.cantidad > 0);

    if (!items.length) {
      setError("Indica al menos un producto y una cantidad a devolver.");
      return;
    }

    setGuardando(true);
    try {
      const resultado = await registrarDevolucionVenta({
        ventaId: venta.id,
        items,
        motivo,
      });
      toast.success(
        `Devolución registrada: ${formatearUsd(resultado.devolucion.totalUsd)} · ${formatearVes(resultado.devolucion.totalVes)}`
      );
      onDevuelto?.(resultado.venta);
      onCerrar?.();
    } catch (err) {
      setError(err.message || "No se pudo registrar la devolución.");
    } finally {
      setGuardando(false);
    }
  }

  return (
    <Modal
      abierto={abierto}
      onCerrar={onCerrar}
      titulo="Registrar devolución"
      descripcion={
        venta
          ? `Venta ${venta.codigo || venta.id.slice(0, 8)} · ${itemsVenta.length} producto(s)`
          : "Selecciona un comprobante con venta asociada."
      }
      ancho="lg"
      bloqueado={guardando}
      pie={
        <>
          <Boton variante="secundario" onClick={onCerrar} disabled={guardando}>
            Cancelar
          </Boton>
          <Boton
            onClick={guardar}
            cargando={guardando}
            disabled={!venta || importe.cantidadTotal <= 0}
          >
            <Undo2 className="h-4 w-4" />
            Registrar devolución
          </Boton>
        </>
      }
    >
      <div className="space-y-4">
        {error ? <Alerta tipo="error">{error}</Alerta> : null}

        {itemsVenta.length === 0 ? (
          <Alerta tipo="advertencia">
            Esta venta no tiene productos disponibles para devolver.
          </Alerta>
        ) : (
          <div className="space-y-2">
            {itemsVenta.map((item, indice) => {
              const disponible = Number(item.cantidad) || 0;
              return (
                <div
                  key={`${item.productoId}-${item.varianteId || "base"}-${indice}`}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--borde)] p-3"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">
                      {item.nombre}
                      {item.variante ? ` · ${item.variante}` : ""}
                    </p>
                    <p className="mt-0.5 text-[11px] text-[var(--texto-suave)]">
                      Vendidas: {disponible} · Precio: {formatearUsd(item.precioUnitarioUsd)}
                      {item.sku ? ` · ${item.sku}` : ""}
                    </p>
                  </div>
                  <div className="w-28">
                    <Campo etiqueta="Devolver">
                      <input
                        type="number"
                        min="0"
                        max={disponible}
                        step="1"
                        value={cantidades[indice] ?? ""}
                        onChange={(evento) =>
                          actualizarCantidad(indice, evento.target.value)
                        }
                        className="campo w-full text-center"
                        placeholder="0"
                      />
                    </Campo>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <Campo etiqueta="Motivo o nota">
          <textarea
            className="campo min-h-20 resize-y"
            value={motivo}
            onChange={(evento) => setMotivo(evento.target.value)}
            placeholder="Motivo de la devolución..."
            maxLength={500}
          />
        </Campo>

        <div className="rounded-xl border border-[var(--primario)]/30 bg-[var(--primario-suave)] p-3 text-xs">
          <p className="font-semibold text-[var(--primario-fuerte)]">
            Total a devolver: {formatearUsd(importe.totalUsd)} ·{" "}
            {formatearVes(importe.totalVes)}
          </p>
          <p className="mt-1 text-[var(--primario-fuerte)]/80">
            Base: {formatearUsd(importe.baseUsd)} · IVA: {formatearUsd(importe.ivaUsd)} ·
            Unidades: {importe.cantidadTotal}
          </p>
          <p className="mt-1 text-[var(--primario-fuerte)]/80">
            El stock se repone y, si la venta es a crédito, la deuda se ajusta
            automáticamente.
          </p>
        </div>
      </div>
    </Modal>
  );
}
