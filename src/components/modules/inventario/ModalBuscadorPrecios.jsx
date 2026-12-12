"use client";

import { useMemo, useState } from "react";
import { Boxes, Search, Tag } from "lucide-react";
import Modal from "@/components/ui/Modal";
import Entrada from "@/components/ui/Entrada";
import Etiqueta from "@/components/ui/Etiqueta";
import Selector from "@/components/ui/Selector";
import EstadoVacio from "@/components/ui/EstadoVacio";
import { PORCENTAJE_IVA } from "@/lib/utilidades/constantes";
import { calcularIvaLinea } from "@/lib/utilidades/iva";
import {
  esVentaPorPeso,
  precioUnitarioVariante,
} from "@/lib/utilidades/precios";
import {
  formatearNumero,
  formatearPeso,
  formatearUsd,
  formatearVes,
  redondear,
} from "@/lib/utilidades/formato";
import { productoCoincideBusqueda } from "@/lib/utilidades/codigos";

export default function ModalBuscadorPrecios({
  abierto,
  productos = [],
  ivaActivo = false,
  onCerrar,
}) {
  const [busqueda, setBusqueda] = useState("");
  const [categoria, setCategoria] = useState("todas");

  const activos = useMemo(
    () => productos.filter((producto) => producto?.activo !== false),
    [productos]
  );

  const categorias = useMemo(
    () =>
      [...new Set(activos.map((producto) => producto.categoria).filter(Boolean))].sort(),
    [activos]
  );

  const filas = useMemo(() => {
    const termino = busqueda.trim();
    const resultado = [];
    for (const producto of activos) {
      if (categoria !== "todas" && producto.categoria !== categoria) continue;
      if (!productoCoincideBusqueda(producto, termino)) continue;
      const variantes = Array.isArray(producto.variantes) && producto.variantes.length
        ? producto.variantes
        : [null];
      for (const variante of variantes) {
        const precios = precioUnitarioVariante(producto, variante);
        const aplicaIva = ivaActivo && producto.aplicaIva !== false;
        const iva = calcularIvaLinea({
          baseUsd: precios.usd,
          baseVes: precios.ves,
          aplicaIva,
          porcentajeIva: PORCENTAJE_IVA,
        });
        const stock = Number(variante ? variante.stock : producto.stock) || 0;
        resultado.push({
          clave: `${producto.id}::${variante?.id || "base"}`,
          nombre: producto.nombre,
          variante: variante?.nombre || null,
          sku: variante?.sku || producto.sku,
          categoria: producto.categoria || "Sin categoría",
          stock,
          ventaPorPeso: esVentaPorPeso(producto),
          precios,
          aplicaIva,
          iva,
          totalUsd: redondear(precios.usd + iva.ivaUsd),
          totalVes: redondear(precios.ves + iva.ivaVes),
        });
      }
    }
    return resultado.sort((a, b) =>
      `${a.nombre} ${a.variante || ""}`.localeCompare(
        `${b.nombre} ${b.variante || ""}`,
        "es"
      )
    );
  }, [activos, busqueda, categoria, ivaActivo]);

  return (
    <Modal
      abierto={abierto}
      onCerrar={onCerrar}
      titulo="Buscador de precios"
      descripcion="Consulta el precio de venta al cliente, incluido el IVA cuando corresponde."
      ancho="2xl"
    >
      <div className="space-y-4">
        <div className="grid gap-2 sm:grid-cols-[1.6fr_1fr]">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--texto-tenue)]" />
            <Entrada
              value={busqueda}
              onChange={(evento) => setBusqueda(evento.target.value)}
              placeholder="Buscar por nombre, SKU o código..."
              className="py-3 pl-9 text-base"
              autoFocus
            />
          </div>
          <Selector
            value={categoria}
            onChange={(evento) => setCategoria(evento.target.value)}
          >
            <option value="todas">Todas las categorías</option>
            {categorias.map((registro) => (
              <option key={registro} value={registro}>
                {registro}
              </option>
            ))}
          </Selector>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[11px] text-[var(--texto-suave)]">
          <Etiqueta variante="neutra">
            <Tag className="mr-1 h-3 w-3" />
            {formatearNumero(filas.length)} precio{filas.length === 1 ? "" : "s"}
          </Etiqueta>
          <Etiqueta variante={ivaActivo ? "exito" : "neutra"}>
            {ivaActivo ? `IVA ${PORCENTAJE_IVA}% activo` : "IVA desactivado"}
          </Etiqueta>
          <span>Los productos agotados también se muestran.</span>
        </div>

        {filas.length === 0 ? (
          <EstadoVacio
            icono={Boxes}
            titulo="Sin resultados"
            descripcion="Prueba con otro nombre, SKU, código o categoría."
          />
        ) : (
          <div className="grid gap-2 xl:grid-cols-2">
            {filas.map((fila) => (
              <div
                key={fila.clave}
                className="rounded-2xl border border-[var(--borde)] bg-[var(--superficie)] p-4"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate text-sm font-bold">{fila.nombre}</p>
                      {fila.variante ? (
                        <Etiqueta variante="info">{fila.variante}</Etiqueta>
                      ) : null}
                      {fila.stock <= 0 ? (
                        <Etiqueta variante="peligro">Agotado</Etiqueta>
                      ) : (
                        <Etiqueta variante="neutra">
                          {fila.ventaPorPeso ? formatearPeso(fila.stock) : formatearNumero(fila.stock)} disp.
                        </Etiqueta>
                      )}
                    </div>
                    <p className="mt-0.5 font-mono text-[10px] text-[var(--texto-tenue)]">
                      {fila.sku} · {fila.categoria}
                    </p>
                  </div>

                  <div className="shrink-0 text-left sm:text-right">
                    <p className="text-4xl font-extrabold leading-none tracking-tight sm:text-5xl">
                      {formatearVes(fila.aplicaIva ? fila.totalVes : fila.precios.ves)}
                      {fila.ventaPorPeso ? <span className="text-lg font-semibold"> / kg</span> : null}
                    </p>
                    <p className="mt-1 text-sm font-semibold text-[var(--texto-suave)]">
                      {formatearUsd(fila.aplicaIva ? fila.totalUsd : fila.precios.usd)}
                      {fila.ventaPorPeso ? " / kg" : ""}
                    </p>
                    {fila.aplicaIva ? (
                      <p className="mt-0.5 text-[10px] font-semibold text-[var(--primario)]">
                        Con IVA ({PORCENTAJE_IVA}%) · Base{" "}
                        {formatearVes(fila.precios.ves)} + IVA{" "}
                        {formatearVes(fila.iva.ivaVes)}
                      </p>
                    ) : (
                      <p className="mt-0.5 text-[10px] text-[var(--texto-tenue)]">
                        {ivaActivo
                          ? "Producto exento de IVA"
                          : "Precio base sin IVA"}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </Modal>
  );
}
