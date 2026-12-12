"use client";

import { useEffect, useState } from "react";
import { ArrowLeftRight } from "lucide-react";
import { toast } from "sonner";
import Modal from "@/components/ui/Modal";
import Boton from "@/components/ui/Boton";
import Campo from "@/components/ui/Campo";
import Entrada from "@/components/ui/Entrada";
import Selector from "@/components/ui/Selector";
import Alerta from "@/components/ui/Alerta";
import { trasladarStock } from "@/lib/db/repositorios";
import { esVentaPorPeso } from "@/lib/utilidades/precios";
import { UNIDAD_PESO } from "@/lib/utilidades/constantes";
import {
  formatearNumero,
  formatearPeso,
  limpiarNumero,
} from "@/lib/utilidades/formato";

export default function ModalTraslado({
  abierto,
  producto,
  desdeInicial = "almacen",
  direccionFija = false,
  onCerrar,
  onGuardado,
}) {
  const [varianteId, setVarianteId] = useState("");
  const [cantidad, setCantidad] = useState("1");
  const [desde, setDesde] = useState(desdeInicial);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");

  const hacia = desde === "almacen" ? "activo" : "almacen";

  useEffect(() => {
    if (!abierto || !producto) return;
    setVarianteId(producto.variantes?.length ? producto.variantes[0].id : "");
    setCantidad("1");
    setDesde(desdeInicial);
    setError("");
  }, [abierto, producto, desdeInicial]);

  if (!producto) return null;

  const porPeso = esVentaPorPeso(producto);
  const formatoCantidad = porPeso ? formatearPeso : formatearNumero;
  const varianteSeleccionada = (producto.variantes || []).find(
    (variante) => variante.id === varianteId
  );
  const campoDesde = desde === "almacen" ? "stockAlmacen" : "stock";
  const campoHacia = hacia === "almacen" ? "stockAlmacen" : "stock";
  const disponible = varianteSeleccionada
    ? Number(varianteSeleccionada[campoDesde]) || 0
    : Number(producto[campoDesde]) || 0;
  const enDestino = varianteSeleccionada
    ? Number(varianteSeleccionada[campoHacia]) || 0
    : Number(producto[campoHacia]) || 0;
  const cantidadNumero = limpiarNumero(cantidad, 0);

  async function guardar() {
    setError("");
    if (cantidadNumero <= 0) {
      setError("La cantidad a trasladar debe ser mayor a cero.");
      return;
    }
    if (producto.variantes?.length && !varianteId) {
      setError("Selecciona la variante que deseas trasladar.");
      return;
    }
    if (cantidadNumero > disponible) {
      setError(
        `Solo hay ${formatoCantidad(disponible)} disponibles en ${
          desde === "almacen" ? "el almacén" : "el activo"
        }.`
      );
      return;
    }
    setGuardando(true);
    try {
      await trasladarStock({
        productoId: producto.id,
        varianteId: varianteId || null,
        cantidad: cantidadNumero,
        desde,
        hacia,
      });
      toast.success(
        `Traslado aplicado: ${formatoCantidad(cantidadNumero)} de ${
          desde === "almacen" ? "almacén" : "activo"
        } a ${hacia === "almacen" ? "almacén" : "activo"}.`
      );
      onGuardado?.();
      onCerrar?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setGuardando(false);
    }
  }

  return (
    <Modal
      abierto={abierto}
      onCerrar={onCerrar}
      titulo="Trasladar stock"
      descripcion={`${producto.nombre} · ${producto.sku}`}
      ancho="md"
      bloqueado={guardando}
      pie={
        <>
          <Boton variante="secundario" onClick={onCerrar} disabled={guardando}>
            Cancelar
          </Boton>
          <Boton onClick={guardar} cargando={guardando}>
            <ArrowLeftRight className="h-4 w-4" />
            Trasladar
          </Boton>
        </>
      }
    >
      <div className="space-y-4">
        {error ? <Alerta tipo="error">{error}</Alerta> : null}

        {direccionFija ? (
          <Alerta tipo="info">
            Se moverán unidades de {desde === "almacen" ? "almacén" : "activo"} a{" "}
            {hacia === "almacen" ? "almacén" : "activo"}.
          </Alerta>
        ) : (
          <Campo etiqueta="Dirección del traslado" requerido>
            <Selector value={desde} onChange={(evento) => setDesde(evento.target.value)}>
              <option value="almacen">Almacén → Activo (para vender)</option>
              <option value="activo">Activo → Almacén (reservar)</option>
            </Selector>
          </Campo>
        )}

        <div className="grid grid-cols-2 gap-2 rounded-xl border border-[var(--borde)] bg-[var(--superficie-2)] p-3 text-center">
          <div>
            <p className="text-[10px] uppercase tracking-wide text-[var(--texto-suave)]">
              Disponible en {desde === "almacen" ? "almacén" : "activo"}
            </p>
            <p className="text-lg font-bold">{formatoCantidad(disponible)}</p>
          </div>
          <div>
            <p className="text-[10px] uppercase tracking-wide text-[var(--texto-suave)]">
              Actual en {hacia === "almacen" ? "almacén" : "activo"}
            </p>
            <p className="text-lg font-bold">{formatoCantidad(enDestino)}</p>
          </div>
        </div>

        {producto.variantes?.length ? (
          <Campo etiqueta="Variante a trasladar" requerido>
            <Selector
              value={varianteId}
              onChange={(evento) => setVarianteId(evento.target.value)}
            >
              {producto.variantes.map((variante) => (
                <option key={variante.id} value={variante.id}>
                  {variante.nombre} · {variante.sku}
                </option>
              ))}
            </Selector>
          </Campo>
        ) : null}

        <Campo etiqueta={`Cantidad a trasladar (${porPeso ? UNIDAD_PESO : "unidades"})`} requerido>
          <Entrada
            type="number"
            min="0.001"
            step={porPeso ? "0.001" : "1"}
            value={cantidad}
            onChange={(evento) => setCantidad(evento.target.value)}
            autoFocus
          />
        </Campo>

        <p className="rounded-xl bg-[var(--superficie-2)] px-3 py-2 text-[11px] text-[var(--texto-suave)]">
          Al mover el stock queda registrado en el historial y se sincroniza con tus
          otros equipos.
        </p>
      </div>
    </Modal>
  );
}
