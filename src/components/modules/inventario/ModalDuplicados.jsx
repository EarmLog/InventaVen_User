"use client";

import { useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { Files, Trash2 } from "lucide-react";
import { toast } from "sonner";
import Modal from "@/components/ui/Modal";
import Boton from "@/components/ui/Boton";
import Etiqueta from "@/components/ui/Etiqueta";
import { db } from "@/lib/db/baseDatos";
import { eliminarProducto } from "@/lib/db/repositorios";
import { formatearNumero, formatearVes } from "@/lib/utilidades/formato";

function normalizarNombre(valor) {
  return String(valor || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export default function ModalDuplicados({ abierto, onCerrar }) {
  const productosRaw =
    useLiveQuery(() => (db ? db.productos.toArray() : []), [], []);
  const productos = Array.isArray(productosRaw) ? productosRaw : [];
  const [conservar, setConservar] = useState({});
  const [eliminando, setEliminando] = useState("");

  const grupos = useMemo(() => {
    const mapa = new Map();
    for (const producto of productos) {
      const clave = normalizarNombre(producto.nombre);
      if (!clave) continue;
      if (!mapa.has(clave)) mapa.set(clave, []);
      mapa.get(clave).push(producto);
    }
    return [...mapa.entries()]
      .filter(([, lista]) => lista.length > 1)
      .map(([clave, lista]) => ({
        clave,
        nombre: lista[0].nombre,
        productos: lista.sort(
          (a, b) =>
            new Date(b.creadoEn || b.actualizadoEn || 0) -
            new Date(a.creadoEn || a.actualizadoEn || 0)
        ),
      }));
  }, [productos]);

  async function eliminarDuplicados(grupo) {
    const conservarId = conservar[grupo.clave] || grupo.productos[0].id;
    const aEliminar = grupo.productos.filter((producto) => producto.id !== conservarId);
    if (aEliminar.length === 0) return;
    setEliminando(grupo.clave);
    try {
      for (const producto of aEliminar) {
        await eliminarProducto(producto.id);
      }
      toast.success(
        `${aEliminar.length} duplicado${aEliminar.length === 1 ? "" : "s"} de "${grupo.nombre}" eliminado${aEliminar.length === 1 ? "" : "s"}.`
      );
    } catch (error) {
      toast.error(error?.message || "No se pudieron eliminar los duplicados.");
    } finally {
      setEliminando("");
    }
  }

  return (
    <Modal
      abierto={abierto}
      onCerrar={onCerrar}
      titulo="Revisar duplicados"
      descripcion="Productos con el mismo nombre. Elige cuál conservar; los demás se eliminarán."
      ancho="lg"
    >
      {grupos.length === 0 ? (
        <div className="rounded-2xl border border-[var(--borde)] bg-[var(--superficie-2)] p-6 text-center">
          <Files className="mx-auto h-8 w-8 text-[var(--texto-suave)]" />
          <p className="mt-2 text-sm font-semibold">No hay duplicados por nombre.</p>
          <p className="mt-1 text-xs text-[var(--texto-suave)]">
            Si ves registros repetidos con nombres distintos, edítalos manualmente.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {grupos.map((grupo) => {
            const conservarId = conservar[grupo.clave] || grupo.productos[0].id;
            return (
              <div
                key={grupo.clave}
                className="rounded-2xl border border-[var(--borde)] p-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-bold">{grupo.nombre}</p>
                  <Etiqueta variante="advertencia">
                    {grupo.productos.length} registros
                  </Etiqueta>
                </div>
                <div className="mt-2 space-y-1.5">
                  {grupo.productos.map((producto) => {
                    const activo = producto.id === conservarId;
                    return (
                      <label
                        key={producto.id}
                        className={[
                          "flex cursor-pointer items-center gap-2 rounded-xl border px-2.5 py-2 text-xs transition",
                          activo
                            ? "border-[var(--primario)] bg-[var(--primario-suave)]"
                            : "border-[var(--borde)] hover:bg-[var(--superficie-2)]",
                        ].join(" ")}
                      >
                        <input
                          type="radio"
                          name={`conservar-${grupo.clave}`}
                          checked={activo}
                          onChange={() =>
                            setConservar((anterior) => ({
                              ...anterior,
                              [grupo.clave]: producto.id,
                            }))
                          }
                        />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-semibold">
                            {producto.sku || "Sin SKU"}
                          </span>
                          <span className="block text-[10px] text-[var(--texto-suave)]">
                            Activo: {formatearNumero(producto.stock)} · Almacén:{" "}
                            {formatearNumero(producto.stockAlmacen)} ·{" "}
                            {formatearVes(producto.precioVentaVes)}
                          </span>
                        </span>
                        {activo ? <Etiqueta variante="exito">Conservar</Etiqueta> : null}
                      </label>
                    );
                  })}
                </div>
                <div className="mt-2 flex justify-end">
                  <Boton
                    variante="peligroSuave"
                    tamano="sm"
                    cargando={eliminando === grupo.clave}
                    onClick={() => eliminarDuplicados(grupo)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Eliminar {grupo.productos.length - 1} duplicado
                    {grupo.productos.length - 1 === 1 ? "" : "s"}
                  </Boton>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </Modal>
  );
}
