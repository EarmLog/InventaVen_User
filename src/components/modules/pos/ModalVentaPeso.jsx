"use client";

import { useEffect, useState } from "react";
import Modal from "@/components/ui/Modal";
import Boton from "@/components/ui/Boton";
import Entrada from "@/components/ui/Entrada";
import Selector from "@/components/ui/Selector";
import Etiqueta from "@/components/ui/Etiqueta";
import { UNIDAD_PESO } from "@/lib/utilidades/constantes";
import {
  formatearPeso,
  formatearUsd,
  formatearVes,
  limpiarNumero,
  redondear,
} from "@/lib/utilidades/formato";
import { precioUnitarioVariante } from "@/lib/utilidades/precios";

export default function ModalVentaPeso({
  abierto,
  producto,
  variante = null,
  onCerrar,
  onAgregar,
}) {
  const [unidad, setUnidad] = useState("g");
  const [cantidadTexto, setCantidadTexto] = useState("1");
  const [moneda, setMoneda] = useState("VES");
  const [montoTexto, setMontoTexto] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!abierto) return;
    setUnidad("g");
    setCantidadTexto("1");
    setMoneda("VES");
    setMontoTexto("");
    setError("");
  }, [abierto]);

  if (!abierto || !producto) return null;

  const precios = precioUnitarioVariante(producto, variante || null);
  const esMonedaUsd = moneda === "USD";
  const precioPorKg = esMonedaUsd ? precios.usd : precios.ves;
  const stock = Number(variante ? variante.stock : producto.stock) || 0;
  const cantidad = limpiarNumero(cantidadTexto, 0);
  const kgPorCantidad =
    unidad === "g" ? redondear(cantidad / 1000, 3) : redondear(cantidad, 3);
  const kgDesdeCantidad = Number.isFinite(kgPorCantidad) && kgPorCantidad > 0 ? kgPorCantidad : 0;
  const monto = limpiarNumero(montoTexto, 0);
  const kgDesdeMonto =
    precioPorKg > 0 && monto > 0 ? redondear(monto / precioPorKg, 3) : 0;
  const pesoKg = kgDesdeCantidad > 0 ? kgDesdeCantidad : kgDesdeMonto;
  const total = redondear(pesoKg * precioPorKg);
  const valido =
    Number.isFinite(pesoKg) &&
    pesoKg > 0 &&
    pesoKg <= stock + 0.0001;

  function aplicarRapido(valor, unidadRapida) {
    setUnidad(unidadRapida);
    setCantidadTexto(String(valor));
    setError("");
  }

  function agregar() {
    if (!valido) {
      setError(
        pesoKg <= 0
          ? "Ingresa un peso mayor a cero."
          : `El peso excede el stock disponible (${formatearPeso(stock)}).`
      );
      return;
    }
    setError("");
    onAgregar(producto, variante || null, redondear(pesoKg, 3));
  }

  return (
    <Modal
      abierto={abierto}
      onCerrar={onCerrar}
      titulo="Venta por peso"
      descripcion={`${producto.nombre}${variante ? ` · ${variante.nombre}` : ""}`}
      ancho="md"
      pie={
        <>
          <Boton variante="secundario" onClick={onCerrar}>
            Cancelar
          </Boton>
          <Boton onClick={agregar} disabled={!valido}>
            Agregar al carrito
          </Boton>
        </>
      }
    >
      <div className="space-y-4">
        {error ? <Etiqueta variante="advertencia">{error}</Etiqueta> : null}
        <p className="text-xs text-[var(--texto-suave)]">
          Precio por {UNIDAD_PESO}: {esMonedaUsd ? formatearUsd(precioPorKg) : formatearVes(precioPorKg)}
          {" · Stock disponible: "}
          {formatearPeso(stock)}
        </p>
        <div className="space-y-1.5">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--texto-suave)]">
            Selecciona el peso
          </p>
          <div className="flex flex-wrap gap-2">
            <Boton
              variante={unidad === "g" ? "primario" : "secundario"}
              tamano="sm"
              onClick={() => setUnidad("g")}
            >
              gramos
            </Boton>
            <Boton
              variante={unidad === "kg" ? "primario" : "secundario"}
              tamano="sm"
              onClick={() => setUnidad("kg")}
            >
              kilogramos
            </Boton>
          </div>
          <Entrada
            type="number"
            min="0"
            step={unidad === "g" ? "1" : "0.001"}
            value={cantidadTexto}
            onChange={(evento) => setCantidadTexto(evento.target.value)}
            placeholder={unidad === "g" ? "Ej. 250" : "Ej. 0.5"}
          />
          <div className="flex flex-wrap gap-2">
            <Boton variante="secundario" tamano="sm" onClick={() => aplicarRapido(100, "g")}>
              100 g
            </Boton>
            <Boton variante="secundario" tamano="sm" onClick={() => aplicarRapido(250, "g")}>
              250 g
            </Boton>
            <Boton variante="secundario" tamano="sm" onClick={() => aplicarRapido(500, "g")}>
              500 g
            </Boton>
            <Boton variante="secundario" tamano="sm" onClick={() => aplicarRapido(1, "kg")}>
              1 kg
            </Boton>
          </div>
        </div>
        <div className="space-y-1.5">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--texto-suave)]">
            Opcional: ingresa un monto
          </p>
          <div className="flex gap-2">
            <Selector value={moneda} onChange={(evento) => setMoneda(evento.target.value)}>
              <option value="VES">Bs.</option>
              <option value="USD">USD</option>
            </Selector>
            <Entrada
              type="number"
              min="0"
              step="0.01"
              value={montoTexto}
              onChange={(evento) => setMontoTexto(evento.target.value)}
              placeholder="0.00"
            />
          </div>
          {kgDesdeMonto > 0 ? (
            <p className="text-[11px] text-[var(--texto-suave)]">
              El monto equivale a {formatearPeso(kgDesdeMonto)} de {UNIDAD_PESO}.
            </p>
          ) : null}
        </div>
        <div className="rounded-xl border border-[var(--borde)] bg-[var(--superficie-2)] px-3 py-2 text-xs">
          <div className="flex items-center justify-between">
            <span className="text-[var(--texto-suave)]">Peso seleccionado</span>
            <span className="font-semibold">
              {formatearPeso(pesoKg)}
            </span>
          </div>
          <div className="mt-1 flex items-center justify-between">
            <span className="text-[var(--texto-suave)]">Total estimado</span>
            <span className="font-semibold">
              {esMonedaUsd ? formatearUsd(total) : formatearVes(total)}
            </span>
          </div>
        </div>
      </div>
    </Modal>
  );
}
