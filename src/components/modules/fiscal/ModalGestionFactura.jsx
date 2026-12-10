"use client";

import { useEffect, useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import {
  Banknote,
  ClipboardList,
  Undo2,
  UserRound,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import Modal from "@/components/ui/Modal";
import Boton from "@/components/ui/Boton";
import Campo from "@/components/ui/Campo";
import Entrada from "@/components/ui/Entrada";
import Selector from "@/components/ui/Selector";
import Alerta from "@/components/ui/Alerta";
import {
  convertirVentaEnDeuda,
  listarClientes,
  marcarVentaPendiente,
  registrarDevolucionVenta,
} from "@/lib/db/repositorios";
import { ORIGENES_DEUDA, TIPOS_ERROR_VENTA } from "@/lib/utilidades/constantes";
import { calcularImporteDevolucion } from "@/lib/utilidades/ventas";
import { formatearUsd, formatearVes } from "@/lib/utilidades/formato";

const MODOS = [
  { valor: "devolucion", etiqueta: "Devolución", Icono: Undo2 },
  { valor: "pendiente", etiqueta: "Pendiente", Icono: ClipboardList },
  { valor: "deuda", etiqueta: "Deuda", Icono: Banknote },
];

export default function ModalGestionFactura({
  abierto,
  venta = null,
  onCerrar,
  onActualizada,
}) {
  const clientes = useLiveQuery(() => listarClientes(), [], []) || [];
  const [modo, setModo] = useState("devolucion");
  const [cantidades, setCantidades] = useState([]);
  const [motivoDevolucion, setMotivoDevolucion] = useState("");
  const [tipoPendiente, setTipoPendiente] = useState("otro");
  const [notaPendiente, setNotaPendiente] = useState("");
  const [modoCliente, setModoCliente] = useState("existente");
  const [clienteId, setClienteId] = useState("");
  const [nombreCliente, setNombreCliente] = useState("");
  const [documentoCliente, setDocumentoCliente] = useState("");
  const [telefonoCliente, setTelefonoCliente] = useState("");
  const [origenDeuda, setOrigenDeuda] = useState("fiado");
  const [notaDeuda, setNotaDeuda] = useState("");
  const [procesando, setProcesando] = useState(false);
  const [error, setError] = useState("");

  const itemsVenta = useMemo(
    () => (Array.isArray(venta?.items) ? venta.items : []),
    [venta]
  );
  const ventaTieneDeuda = Boolean(venta?.deudaId);
  const importe = useMemo(
    () =>
      calcularImporteDevolucion(
        venta,
        cantidades.map((valor) => Number(valor) || 0)
      ),
    [venta, cantidades]
  );

  useEffect(() => {
    if (!abierto) return;
    setModo("devolucion");
    setCantidades(itemsVenta.map(() => ""));
    setMotivoDevolucion("");
    setTipoPendiente("otro");
    setNotaPendiente("");
    setModoCliente(venta?.clienteId ? "existente" : "nuevo");
    setClienteId(venta?.clienteId || "");
    setNombreCliente(venta?.clienteNombre || "");
    setDocumentoCliente(venta?.clienteDocumento || "");
    setTelefonoCliente("");
    setOrigenDeuda("fiado");
    setNotaDeuda("");
    setError("");
  }, [abierto, venta, itemsVenta]);

  function actualizarCantidad(indice, valor) {
    const disponible = Number(itemsVenta[indice]?.cantidad) || 0;
    const numero = Math.min(Math.max(0, Number(valor) || 0), disponible);
    setCantidades((actual) => {
      const copia = [...actual];
      copia[indice] = valor === "" ? "" : String(numero);
      return copia;
    });
  }

  function devolverTodo(indice) {
    const disponible = Number(itemsVenta[indice]?.cantidad) || 0;
    setCantidades((actual) => {
      const copia = [...actual];
      copia[indice] = String(disponible);
      return copia;
    });
  }

  async function guardar() {
    if (!venta) {
      setError("No se encontró la venta a gestionar.");
      return;
    }
    setError("");

    if (modo === "devolucion") {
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
      setProcesando(true);
      try {
        const resultado = await registrarDevolucionVenta({
          ventaId: venta.id,
          items,
          motivo: motivoDevolucion,
        });
        toast.success(
          `Devolución registrada: ${formatearUsd(resultado.devolucion.totalUsd)} · ${formatearVes(resultado.devolucion.totalVes)}`
        );
        onActualizada?.(resultado.venta);
        onCerrar?.();
      } catch (err) {
        setError(err.message || "No se pudo registrar la devolución.");
      } finally {
        setProcesando(false);
      }
      return;
    }

    if (modo === "pendiente") {
      if (ventaTieneDeuda) {
        setError("Esta venta ya tiene una deuda asociada.");
        return;
      }
      setProcesando(true);
      try {
        const actualizada = await marcarVentaPendiente(venta.id, {
          tipo: tipoPendiente,
          nota: notaPendiente,
        });
        toast.success("La venta fue enviada a pendientes.");
        onActualizada?.(actualizada);
        onCerrar?.();
      } catch (err) {
        setError(err.message || "No se pudo marcar la venta como pendiente.");
      } finally {
        setProcesando(false);
      }
      return;
    }

    if (modo === "deuda") {
      if (ventaTieneDeuda) {
        setError("Esta venta ya tiene una deuda asociada.");
        return;
      }
      if (modoCliente === "existente" && !clienteId) {
        setError("Selecciona un cliente para la deuda.");
        return;
      }
      if (modoCliente === "nuevo" && !nombreCliente.trim()) {
        setError("El nombre del cliente es obligatorio.");
        return;
      }
      setProcesando(true);
      try {
        const resultado = await convertirVentaEnDeuda(venta.id, {
          clienteId: modoCliente === "existente" ? clienteId : null,
          clienteNuevo:
            modoCliente === "nuevo"
              ? {
                  nombre: nombreCliente,
                  documento: documentoCliente,
                  telefono: telefonoCliente,
                }
              : null,
          origen: origenDeuda,
          nota: notaDeuda,
        });
        toast.success(`Deuda ${resultado.deuda.codigo} registrada correctamente.`);
        onActualizada?.(resultado.venta);
        onCerrar?.();
      } catch (err) {
        setError(err.message || "No se pudo convertir la venta en deuda.");
      } finally {
        setProcesando(false);
      }
    }
  }

  const textoBoton =
    modo === "devolucion"
      ? "Registrar devolución"
      : modo === "pendiente"
        ? "Enviar a pendientes"
        : "Registrar deuda";

  return (
    <Modal
      abierto={abierto}
      onCerrar={onCerrar}
      titulo="Gestionar factura"
      descripcion={
        venta
          ? `${venta.numeroFactura || venta.codigo || venta.id.slice(0, 8)} · ${formatearVes(venta.totalVes)}`
          : "Selecciona un comprobante con venta asociada."
      }
      ancho="lg"
      bloqueado={procesando}
      pie={
        <>
          <Boton variante="secundario" onClick={onCerrar} disabled={procesando}>
            Cancelar
          </Boton>
          <Boton
            onClick={guardar}
            cargando={procesando}
            disabled={
              !venta ||
              (modo === "devolucion" && importe.cantidadTotal <= 0) ||
              ((modo === "pendiente" || modo === "deuda") && ventaTieneDeuda)
            }
          >
            {modo === "devolucion" ? (
              <Undo2 className="h-4 w-4" />
            ) : modo === "pendiente" ? (
              <ClipboardList className="h-4 w-4" />
            ) : (
              <Banknote className="h-4 w-4" />
            )}
            {textoBoton}
          </Boton>
        </>
      }
    >
      <div className="space-y-4">
        {error ? <Alerta tipo="error">{error}</Alerta> : null}

        <div className="flex gap-2 overflow-x-auto rounded-2xl border border-[var(--borde)] bg-[var(--superficie-2)] p-1">
          {MODOS.map(({ valor, etiqueta, Icono }) => (
            <button
              key={valor}
              type="button"
              onClick={() => {
                setModo(valor);
                setError("");
              }}
              className={[
                "flex flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-xl px-3 py-2 text-xs font-bold transition",
                modo === valor
                  ? "bg-[var(--superficie)] text-[var(--texto)] shadow-sm"
                  : "text-[var(--texto-suave)] hover:text-[var(--texto)]",
              ].join(" ")}
            >
              <Icono className="h-4 w-4" />
              {etiqueta}
            </button>
          ))}
        </div>

        {modo === "devolucion" ? (
          <>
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
                      className="flex flex-wrap items-end justify-between gap-3 rounded-xl border border-[var(--borde)] p-3"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold">
                          {item.nombre}
                          {item.variante ? ` · ${item.variante}` : ""}
                        </p>
                        <p className="mt-0.5 text-[11px] text-[var(--texto-suave)]">
                          Vendidas: {disponible} · Precio:{" "}
                          {formatearUsd(item.precioUnitarioUsd)}
                          {item.sku ? ` · ${item.sku}` : ""}
                        </p>
                      </div>
                      <div className="flex items-end gap-2">
                        <div className="w-24">
                          <Campo etiqueta="Cantidad">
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
                        <Boton
                          variante="secundario"
                          tamano="sm"
                          onClick={() => devolverTodo(indice)}
                        >
                          Devolver todo
                        </Boton>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <Campo etiqueta="Motivo o nota de la devolución">
              <textarea
                className="campo min-h-20 resize-y"
                value={motivoDevolucion}
                onChange={(evento) => setMotivoDevolucion(evento.target.value)}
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
                Base: {formatearUsd(importe.baseUsd)} · IVA:{" "}
                {formatearUsd(importe.ivaUsd)} · Unidades: {importe.cantidadTotal}
              </p>
              <p className="mt-1 text-[var(--primario-fuerte)]/80">
                El stock se repone y, si la venta es a crédito, la deuda se ajusta
                automáticamente.
              </p>
            </div>
          </>
        ) : null}

        {modo === "pendiente" ? (
          <>
            {ventaTieneDeuda ? (
              <Alerta tipo="advertencia">
                Esta venta ya tiene una deuda asociada. Gestiona la deuda desde
                Deudores.
              </Alerta>
            ) : null}
            <Campo etiqueta="Motivo">
              <Selector
                value={tipoPendiente}
                onChange={(evento) => setTipoPendiente(evento.target.value)}
              >
                {TIPOS_ERROR_VENTA.map((tipo) => (
                  <option key={tipo.valor} value={tipo.valor}>
                    {tipo.etiqueta}
                  </option>
                ))}
              </Selector>
            </Campo>
            <Campo etiqueta="Nota o detalle">
              <textarea
                className="campo min-h-20 resize-y"
                value={notaPendiente}
                onChange={(evento) => setNotaPendiente(evento.target.value)}
                placeholder="Describe qué ocurrió o qué falta por confirmar..."
                maxLength={500}
              />
            </Campo>
            <Alerta tipo="advertencia" titulo="Sin reponer stock">
              La venta saldrá de análisis y cierre de caja, pero el stock no se
              devuelve. Podrás restablecerla o resolverla desde Ventas pendientes.
            </Alerta>
          </>
        ) : null}

        {modo === "deuda" ? (
          <>
            {ventaTieneDeuda ? (
              <Alerta tipo="advertencia">
                Esta venta ya tiene una deuda asociada. Gestiona la deuda desde
                Deudores.
              </Alerta>
            ) : null}
            <div className="rounded-2xl border border-[var(--borde)] p-3">
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setModoCliente("existente")}
                  className={[
                    "flex flex-1 items-center justify-center gap-2 rounded-xl px-3 py-2 text-xs font-bold transition",
                    modoCliente === "existente"
                      ? "bg-[var(--primario)] text-white"
                      : "bg-[var(--superficie-2)] text-[var(--texto-suave)] hover:text-[var(--texto)]",
                  ].join(" ")}
                >
                  <Users className="h-4 w-4" />
                  Cliente existente
                </button>
                <button
                  type="button"
                  onClick={() => setModoCliente("nuevo")}
                  className={[
                    "flex flex-1 items-center justify-center gap-2 rounded-xl px-3 py-2 text-xs font-bold transition",
                    modoCliente === "nuevo"
                      ? "bg-[var(--primario)] text-white"
                      : "bg-[var(--superficie-2)] text-[var(--texto-suave)] hover:text-[var(--texto)]",
                  ].join(" ")}
                >
                  <UserRound className="h-4 w-4" />
                  Cliente nuevo
                </button>
              </div>

              <div className="mt-3">
                {modoCliente === "existente" ? (
                  <Campo etiqueta="Cliente" requerido>
                    <Selector
                      value={clienteId}
                      onChange={(evento) => setClienteId(evento.target.value)}
                    >
                      <option value="">Selecciona un cliente…</option>
                      {clientes.map((cliente) => (
                        <option key={cliente.id} value={cliente.id}>
                          {cliente.nombre}
                          {cliente.documento ? ` · ${cliente.documento}` : ""}
                        </option>
                      ))}
                    </Selector>
                  </Campo>
                ) : (
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Campo etiqueta="Nombre o razón social" requerido>
                      <Entrada
                        value={nombreCliente}
                        onChange={(evento) => setNombreCliente(evento.target.value)}
                        placeholder="Nombre del cliente"
                        maxLength={160}
                      />
                    </Campo>
                    <Campo etiqueta="Cédula / RIF">
                      <Entrada
                        value={documentoCliente}
                        onChange={(evento) =>
                          setDocumentoCliente(evento.target.value)
                        }
                        placeholder="V-12345678"
                        maxLength={40}
                      />
                    </Campo>
                    <Campo etiqueta="Teléfono" className="sm:col-span-2">
                      <Entrada
                        value={telefonoCliente}
                        onChange={(evento) =>
                          setTelefonoCliente(evento.target.value)
                        }
                        placeholder="0414-1234567"
                        maxLength={40}
                      />
                    </Campo>
                  </div>
                )}
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <Campo etiqueta="Origen">
                <Selector
                  value={origenDeuda}
                  onChange={(evento) => setOrigenDeuda(evento.target.value)}
                >
                  {ORIGENES_DEUDA.map((registro) => (
                    <option key={registro.valor} value={registro.valor}>
                      {registro.etiqueta}
                    </option>
                  ))}
                </Selector>
              </Campo>
              <div className="rounded-xl border border-[var(--borde)] bg-[var(--superficie-2)] p-3 text-xs">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-[var(--texto-suave)]">
                  Monto de la deuda
                </p>
                <p className="mt-1 font-semibold">
                  {formatearUsd(venta?.totalUsd)} · {formatearVes(venta?.totalVes)}
                </p>
              </div>
            </div>

            <Campo etiqueta="Nota">
              <textarea
                className="campo min-h-20 resize-y"
                value={notaDeuda}
                onChange={(evento) => setNotaDeuda(evento.target.value)}
                placeholder="Motivo o referencia de la deuda..."
                maxLength={500}
              />
            </Campo>
            <Alerta tipo="advertencia" titulo="Sin reponer stock">
              La venta seguirá contando en análisis y cierre de caja, y el saldo quedará
              registrado como deuda del cliente.
            </Alerta>
          </>
        ) : null}
      </div>
    </Modal>
  );
}
