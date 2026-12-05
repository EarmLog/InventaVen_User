"use client";

import { useMemo } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { ArrowDownRight, ArrowUpRight, History, PackageCheck } from "lucide-react";
import { db } from "@/lib/db/baseDatos";
import Tarjeta from "@/components/ui/Tarjeta";
import Etiqueta from "@/components/ui/Etiqueta";
import {
  formatearFechaHora,
  formatearNumero,
  formatearPorcentaje,
  formatearVes,
} from "@/lib/utilidades/formato";

const ACCIONES_PRECIOS = ["actualizar_precios_tasa"];

function construirFilas(productos = []) {
  const filas = [];
  productos.forEach((producto) => {
    const diferenciaCompra = Number(producto.diferenciaCompraVes) || 0;
    const diferenciaVenta = Number(producto.diferenciaVentaVes) || 0;
    if (diferenciaCompra !== 0 || diferenciaVenta !== 0) {
      filas.push({
        clave: producto.productoId,
        nombre: producto.nombre,
        sku: producto.sku,
        esVariante: false,
        compraAnterior: producto.precioCompraVesAnterior,
        compraNueva: producto.precioCompraVesNuevo,
        diferenciaCompra,
        ventaAnterior: producto.precioVentaVesAnterior,
        ventaNueva: producto.precioVentaVesNuevo,
        diferenciaVenta,
        porcentajeVenta: producto.porcentajeVenta,
      });
    }
    (producto.variantes || []).forEach((variante) => {
      filas.push({
        clave: `${producto.productoId}-${variante.varianteId}`,
        nombre: `${producto.nombre} · ${variante.nombre}`,
        sku: producto.sku,
        esVariante: true,
        compraAnterior: null,
        compraNueva: null,
        diferenciaCompra: 0,
        ventaAnterior: variante.precioVentaVesAnterior,
        ventaNueva: variante.precioVentaVesNuevo,
        diferenciaVenta: Number(variante.diferenciaVentaVes) || 0,
        porcentajeVenta: variante.porcentajeVenta,
      });
    });
  });
  return filas;
}

function IconoVariacion({ diferencia }) {
  if (!diferencia) return <span className="text-[var(--texto-tenue)]">—</span>;
  const Icono = diferencia > 0 ? ArrowUpRight : ArrowDownRight;
  return (
    <span
      className={[
        "inline-flex items-center gap-1 font-semibold",
        diferencia > 0 ? "text-[var(--primario-fuerte)]" : "text-[var(--peligro)]",
      ].join(" ")}
    >
      <Icono className="h-3.5 w-3.5" />
      {diferencia > 0 ? "+" : ""}
      {formatearVes(diferencia)}
    </span>
  );
}

export default function ActualizacionPrecios() {
  const evento = useLiveQuery(
    async () => {
      if (!db) return null;
      const registros = await db.auditorias
        .where("accion")
        .anyOf(ACCIONES_PRECIOS)
        .toArray();
      return (
        registros.sort((a, b) =>
          String(b.fecha || "").localeCompare(String(a.fecha || ""))
        )[0] || null
      );
    },
    [],
    null
  );

  const datos = evento?.datos;
  const filas = useMemo(() => construirFilas(datos?.productos), [datos]);

  if (!evento || !datos || !filas.length) return null;

  const productosAfectados = Array.isArray(datos.productos) ? datos.productos.length : 0;
  const variacionVenta = filas.reduce(
    (total, fila) => total + Number(fila.diferenciaVenta || 0),
    0
  );
  const tasaAnterior = Number(datos.tasaAnterior) || 0;
  const tasaNueva = Number(datos.tasaNueva) || 0;

  return (
    <Tarjeta className="min-w-0 p-4 sm:p-5">
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--primario-suave)] text-[var(--primario-fuerte)]">
            <PackageCheck className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-sm font-bold">Última actualización de precios</h2>
            <p className="mt-0.5 text-[11px] text-[var(--texto-suave)]">
              {formatearFechaHora(evento.fecha)} · {productosAfectados} producto
              {productosAfectados === 1 ? "" : "s"} con cambios.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Etiqueta variante="info">
            <History className="h-3 w-3" />
            {datos.origen || "Automática"}
          </Etiqueta>
          {tasaNueva > 0 ? (
            <Etiqueta variante="exito">
              {tasaAnterior > 0 && tasaAnterior !== tasaNueva
                ? `${formatearVes(tasaAnterior)} → ${formatearVes(tasaNueva)}`
                : formatearVes(tasaNueva)}
            </Etiqueta>
          ) : null}
        </div>
      </div>

      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl bg-[var(--superficie-2)] p-3">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-[var(--texto-suave)]">
            Productos afectados
          </p>
          <p className="mt-1 text-lg font-bold">{formatearNumero(productosAfectados)}</p>
          <p className="text-[10px] text-[var(--texto-tenue)]">
            {filas.length} precio{filas.length === 1 ? "" : "s"} ajustado
            {filas.length === 1 ? "" : "s"}
          </p>
        </div>
        <div className="rounded-xl bg-[var(--superficie-2)] p-3">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-[var(--texto-suave)]">
            Variación en venta
          </p>
          <div className="mt-1 text-lg font-bold">
            <IconoVariacion diferencia={variacionVenta} />
          </div>
          <p className="text-[10px] text-[var(--texto-tenue)]">
            Suma de los aumentos sobre todos los precios de venta.
          </p>
        </div>
        <div className="rounded-xl bg-[var(--superficie-2)] p-3">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-[var(--texto-suave)]">
            Tasa aplicada
          </p>
          <p className="mt-1 text-lg font-bold">{formatearVes(tasaNueva)}</p>
          <p className="text-[10px] text-[var(--texto-tenue)]">
            Tasa anterior: {tasaAnterior > 0 ? formatearVes(tasaAnterior) : "—"}
          </p>
        </div>
      </div>

      <div className="max-h-[360px] overflow-auto rounded-xl border border-[var(--borde)]">
        <table className="w-full min-w-[680px] text-left text-xs">
          <thead className="sticky top-0 z-10 bg-[var(--superficie-2)] text-[10px] uppercase tracking-wide text-[var(--texto-suave)]">
            <tr>
              <th className="px-3 py-2 font-semibold">Producto</th>
              <th className="px-3 py-2 text-right font-semibold">Venta antes</th>
              <th className="px-3 py-2 text-right font-semibold">Venta ahora</th>
              <th className="px-3 py-2 text-right font-semibold">Aumento</th>
              <th className="px-3 py-2 text-right font-semibold">Variación</th>
            </tr>
          </thead>
          <tbody>
            {filas.map((fila) => (
              <tr
                key={fila.clave}
                className="border-t border-[var(--borde)]/70 last:border-b-0"
              >
                <td className="max-w-[280px] px-3 py-2">
                  <p className="truncate font-semibold">
                    {fila.esVariante ? "↳ " : ""}
                    {fila.nombre}
                  </p>
                  <p className="truncate text-[10px] text-[var(--texto-tenue)]">
                    {fila.sku || "Sin SKU"}
                    {fila.esVariante ? " · Variante" : ""}
                  </p>
                  {fila.diferenciaCompra !== 0 ? (
                    <p className="truncate text-[10px] text-[var(--texto-suave)]">
                      Costo: {formatearVes(fila.compraAnterior)} →{" "}
                      {formatearVes(fila.compraNueva)}
                    </p>
                  ) : null}
                </td>
                <td className="whitespace-nowrap px-3 py-2 text-right text-[var(--texto-suave)]">
                  {formatearVes(fila.ventaAnterior)}
                </td>
                <td className="whitespace-nowrap px-3 py-2 text-right font-semibold">
                  {formatearVes(fila.ventaNueva)}
                </td>
                <td className="whitespace-nowrap px-3 py-2 text-right">
                  <IconoVariacion diferencia={fila.diferenciaVenta} />
                </td>
                <td
                  className={[
                    "whitespace-nowrap px-3 py-2 text-right font-semibold",
                    fila.diferenciaVenta > 0
                      ? "text-[var(--primario-fuerte)]"
                      : fila.diferenciaVenta < 0
                        ? "text-[var(--peligro)]"
                        : "text-[var(--texto-tenue)]",
                  ].join(" ")}
                >
                  {fila.diferenciaVenta && fila.porcentajeVenta != null
                    ? `${fila.diferenciaVenta > 0 ? "+" : ""}${formatearPorcentaje(
                        fila.porcentajeVenta
                      )}`
                    : "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Tarjeta>
  );
}
