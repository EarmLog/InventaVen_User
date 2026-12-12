"use client";

import { useEffect, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { PackagePlus } from "lucide-react";
import { toast } from "sonner";
import Modal from "@/components/ui/Modal";
import Boton from "@/components/ui/Boton";
import Campo from "@/components/ui/Campo";
import Entrada from "@/components/ui/Entrada";
import Selector from "@/components/ui/Selector";
import Interruptor from "@/components/ui/Interruptor";
import Alerta from "@/components/ui/Alerta";
import { db } from "@/lib/db/baseDatos";
import { renovarStock } from "@/lib/db/repositorios";
import { CLAVES_AJUSTES, PORCENTAJE_IVA } from "@/lib/utilidades/constantes";
import { calcularPrecioDual, etiquetaEmpaque, esVentaPorPeso } from "@/lib/utilidades/precios";
import {
  formatearUsd,
  formatearVes,
  formatearNumero,
  formatearPeso,
  limpiarNumero,
  redondear,
} from "@/lib/utilidades/formato";

export default function ModalRenovar({ abierto, producto, tasa, onCerrar, onGuardado, destinoInicial = "activo" }) {
  const [varianteId, setVarianteId] = useState("");
  const [cantidad, setCantidad] = useState("1");
  const [destino, setDestino] = useState(destinoInicial);
  const [moneda, setMoneda] = useState("VES");
  const [costoValor, setCostoValor] = useState("");
  const [aplicarIvaCompra, setAplicarIvaCompra] = useState(true);
  const [porcentajeIvaCompra, setPorcentajeIvaCompra] = useState(String(PORCENTAJE_IVA));
  const [costoIncluyeIva, setCostoIncluyeIva] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");
  const ajusteIva = useLiveQuery(
    () => (db ? db.ajustes.get(CLAVES_AJUSTES.IVA_ACTIVO) : null),
    [],
    null
  );
  const ivaActivo = ajusteIva ? ajusteIva.valor === true : false;

  const tasaUsada = Number(tasa) || Number(producto?.tasaUsd) || 0;

  useEffect(() => {
    if (!abierto || !producto) return;
    setVarianteId(producto.variantes?.length ? producto.variantes[0].id : "");
    setCantidad("1");
    setDestino(destinoInicial === "almacen" ? "almacen" : "activo");
    setMoneda("VES");
    setCostoValor("");
    setAplicarIvaCompra(true);
    setPorcentajeIvaCompra(String(PORCENTAJE_IVA));
    setCostoIncluyeIva(false);
    setError("");
  }, [abierto, producto, destinoInicial]);

  if (!producto) return null;

  const porPeso = esVentaPorPeso(producto);
  const formatoCantidad = porPeso ? formatearPeso : formatearNumero;
  const haciaAlmacen = destino === "almacen";
  const costo = calcularPrecioDual(costoValor, moneda, tasaUsada);
  const tasaCompraAplicada = ivaActivo && aplicarIvaCompra
    ? Math.min(100, Math.max(0, Number(porcentajeIvaCompra) || 0))
    : 0;
  const costoBaseUsd =
    costoIncluyeIva && tasaCompraAplicada > 0
      ? costo.usd / (1 + tasaCompraAplicada / 100)
      : costo.usd;
  const costoBaseVes =
    costoIncluyeIva && tasaCompraAplicada > 0
      ? costo.ves / (1 + tasaCompraAplicada / 100)
      : costo.ves;
  const ivaUnidadVes = redondear((costoBaseVes * tasaCompraAplicada) / 100);
  const ivaUnidadUsd = redondear((costoBaseUsd * tasaCompraAplicada) / 100, 4);
  const totalUnidadVes = redondear(costoBaseVes + ivaUnidadVes);
  const totalUnidadUsd = redondear(costoBaseUsd + ivaUnidadUsd, 4);
  const varianteSeleccionada = (producto.variantes || []).find(
    (variante) => variante.id === varianteId
  );
  const stockActual = varianteSeleccionada
    ? Number(haciaAlmacen ? varianteSeleccionada.stockAlmacen : varianteSeleccionada.stock) || 0
    : Number(haciaAlmacen ? producto.stockAlmacen : producto.stock) || 0;
  const nuevoStock = redondear(stockActual + limpiarNumero(cantidad, 0), 3);

  async function guardar() {
    setError("");
    if (limpiarNumero(cantidad, 0) <= 0) {
      setError("La cantidad a renovar debe ser mayor a cero.");
      return;
    }
    if (producto.variantes?.length && !varianteId) {
      setError("Selecciona la variante que deseas renovar.");
      return;
    }
    if (costoValor && costo.ves <= 0) {
      setError("El nuevo costo en bolívares no es válido.");
      return;
    }
    setGuardando(true);
    try {
      await renovarStock({
        productoId: producto.id,
        varianteId: varianteId || null,
        cantidad: limpiarNumero(cantidad, 0),
        precioCompraUsd: costoValor ? costo.usd : null,
        precioCompraVes: costoValor ? costo.ves : null,
        tasaUsd: tasaUsada,
        destino,
        aplicarIvaCompra,
        porcentajeIvaCompra: tasaCompraAplicada,
        costoIncluyeIva,
      });
      toast.success("Stock renovado correctamente.");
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
      titulo="Renovar stock"
      descripcion={`${producto.nombre} · ${producto.sku}`}
      ancho="md"
      bloqueado={guardando}
      pie={
        <>
          <Boton variante="secundario" onClick={onCerrar} disabled={guardando}>
            Cancelar
          </Boton>
          <Boton onClick={guardar} cargando={guardando}>
            <PackagePlus className="h-4 w-4" />
            Renovar stock
          </Boton>
        </>
      }
    >
      <div className="space-y-4">
        {error ? <Alerta tipo="error">{error}</Alerta> : null}

        <Campo etiqueta="Registrar la renovación en" requerido>
          <Selector
            value={destino}
            onChange={(evento) => setDestino(evento.target.value)}
          >
            <option value="activo">Activo (disponible para vender)</option>
            <option value="almacen">Almacén (reserva)</option>
          </Selector>
        </Campo>

        <div className="grid grid-cols-3 gap-2 rounded-xl border border-[var(--borde)] bg-[var(--superficie-2)] p-3 text-center">
          <div>
            <p className="text-[10px] uppercase tracking-wide text-[var(--texto-suave)]">
              {haciaAlmacen ? "En almacén" : "Stock activo"}
            </p>
            <p className="text-lg font-bold">{formatoCantidad(stockActual)}</p>
          </div>
          <div>
            <p className="text-[10px] uppercase tracking-wide text-[var(--texto-suave)]">
              Agregar
            </p>
            <p className="text-lg font-bold text-[var(--primario)]">
              +{formatoCantidad(cantidad)}
            </p>
          </div>
          <div>
            <p className="text-[10px] uppercase tracking-wide text-[var(--texto-suave)]">
              Nuevo stock
            </p>
            <p className="text-lg font-bold">{formatoCantidad(nuevoStock)}</p>
          </div>
        </div>

        {producto.variantes?.length ? (
          <Campo etiqueta="Variante a renovar" requerido>
            <Selector
              value={varianteId}
              onChange={(evento) => setVarianteId(evento.target.value)}
            >
              {producto.variantes.map((variante) => (
                <option key={variante.id} value={variante.id}>
                  {variante.nombre} · {variante.sku} (stock{" "}
                  {formatoCantidad(haciaAlmacen ? Number(variante.stockAlmacen) || 0 : variante.stock)})
                </option>
              ))}
            </Selector>
          </Campo>
        ) : (
          <p className="rounded-xl bg-[var(--superficie-2)] px-3 py-2 text-xs text-[var(--texto-suave)]">
            Empaque: {etiquetaEmpaque(producto)}.
          </p>
        )}

        <Campo
          etiqueta={`Cantidad de ${porPeso ? "kilogramos" : producto.tipoEmpaque === "bulto" ? "bultos" : producto.tipoEmpaque === "empaque" ? "unidades (se suman al stock)" : "unidades"}`}
          requerido
        >
          <Entrada
            type="number"
            min="0.001"
            step={porPeso ? "0.001" : "1"}
            value={cantidad}
            onChange={(evento) => setCantidad(evento.target.value)}
            autoFocus
          />
        </Campo>

        <div className="rounded-2xl border border-[var(--borde)] p-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold uppercase tracking-wide text-[var(--texto-suave)]">
              Actualizar costo de compra (opcional)
            </p>
            <Selector
              className="w-auto py-1 text-xs"
              value={moneda}
              onChange={(evento) => setMoneda(evento.target.value)}
            >
              <option value="VES">VES</option>
              <option value="USD">USD</option>
            </Selector>
          </div>
          <div className="mt-3">
            <Entrada
              type="number"
              min="0"
              step="0.01"
              value={costoValor}
              onChange={(evento) => setCostoValor(evento.target.value)}
              placeholder={`Costo actual: ${formatearVes(producto.precioCompraVes)}${porPeso ? " / kg" : ""}`}
            />
          </div>
          {costoValor ? (
            <div className="mt-2 space-y-1 text-[11px] text-[var(--texto-suave)]">
              <p>
                Costo base {porPeso ? "por kg" : "unitario"}: {formatearVes(costoBaseVes)} ·{" "}
                {formatearUsd(costoBaseUsd)}
              </p>
              {tasaCompraAplicada > 0 ? (
                <>
                  <p>
                    IVA {tasaCompraAplicada}%: {formatearVes(ivaUnidadVes)} ·{" "}
                    {formatearUsd(ivaUnidadUsd)}
                  </p>
                  <p className="font-semibold text-[var(--texto)]">
                    Total {porPeso ? "por kg" : "unitario"} con IVA: {formatearVes(totalUnidadVes)} ·{" "}
                    {formatearUsd(totalUnidadUsd)}
                  </p>
                  <p className="font-semibold text-[var(--texto)]">
                    Total de la compra: {formatearVes(redondear(totalUnidadVes * limpiarNumero(cantidad, 0)))} ·{" "}
                    {formatearUsd(redondear(totalUnidadUsd * limpiarNumero(cantidad, 0)))}
                  </p>
                </>
              ) : null}
            </div>
          ) : null}

          {ivaActivo ? (
            <div className="mt-4 space-y-3 border-t border-[var(--borde)] pt-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <Campo etiqueta="IVA de esta compra (%)">
                  <Entrada
                    type="number"
                    min="0"
                    max="100"
                    step="0.01"
                    value={porcentajeIvaCompra}
                    onChange={(evento) => setPorcentajeIvaCompra(evento.target.value)}
                  />
                </Campo>
                <div className="flex items-end pb-1">
                  <Interruptor
                    activo={aplicarIvaCompra}
                    onCambio={setAplicarIvaCompra}
                    etiqueta="Aplicar IVA a la compra"
                    descripcion={`Se usará ${tasaCompraAplicada}% para calcular el IVA y registrar la compra.`}
                  />
                </div>
              </div>
              <Interruptor
                activo={costoIncluyeIva}
                onCambio={setCostoIncluyeIva}
                etiqueta="El costo ingresado ya incluye IVA"
                descripcion="Se descontará el IVA para guardar el costo base del producto y no duplicarlo al vender."
              />
            </div>
          ) : (
            <p className="mt-3 text-[11px] text-[var(--texto-tenue)]">
              El IVA global está desactivado, por lo que esta compra se registrará sin IVA.
            </p>
          )}
        </div>

        <Alerta tipo="info">
          La fecha de renovación se actualizará automáticamente y quedará registrada
          en el producto.
        </Alerta>
      </div>
    </Modal>
  );
}
