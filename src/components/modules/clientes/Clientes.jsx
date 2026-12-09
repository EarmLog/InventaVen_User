"use client";

import { useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { Pencil, Plus, Search, Users, Wallet } from "lucide-react";
import Boton from "@/components/ui/Boton";
import Entrada from "@/components/ui/Entrada";
import EstadoVacio from "@/components/ui/EstadoVacio";
import Etiqueta from "@/components/ui/Etiqueta";
import Tarjeta from "@/components/ui/Tarjeta";
import { obtenerResumenDeudores } from "@/lib/db/repositorios";
import { formatearFecha, formatearUsd, formatearVes } from "@/lib/utilidades/formato";
import ModalCliente from "@/components/modules/deudores/ModalCliente";

export default function Clientes() {
  const clientes = useLiveQuery(() => obtenerResumenDeudores(), [], []) || [];
  const [busqueda, setBusqueda] = useState("");
  const [modalAbierto, setModalAbierto] = useState(false);
  const [clienteEditando, setClienteEditando] = useState(null);

  const filtrados = useMemo(() => {
    const texto = busqueda.trim().toLowerCase();
    if (!texto) return clientes;
    return clientes.filter((cliente) =>
      [cliente.nombre, cliente.documento, cliente.telefono, cliente.direccion].some(
        (valor) => String(valor || "").toLowerCase().includes(texto)
      )
    );
  }, [clientes, busqueda]);

  const conDeuda = clientes.filter((cliente) => cliente.deudasActivas > 0).length;

  function abrirCliente(cliente = null) {
    setClienteEditando(cliente);
    setModalAbierto(true);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-sm font-bold">Clientes registrados</h2>
          <p className="mt-1 text-[11px] text-[var(--texto-suave)]">
            {clientes.length} cliente(s) · {conDeuda} con deuda activa
          </p>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--texto-tenue)]" />
            <Entrada
              value={busqueda}
              onChange={(evento) => setBusqueda(evento.target.value)}
              placeholder="Buscar cliente..."
              className="pl-9 sm:w-64"
            />
          </div>
          <Boton onClick={() => abrirCliente(null)}>
            <Plus className="h-4 w-4" />
            Nuevo cliente
          </Boton>
        </div>
      </div>

      {filtrados.length === 0 ? (
        <Tarjeta className="p-4">
          <EstadoVacio
            icono={Users}
            titulo={busqueda ? "Sin coincidencias" : "Sin clientes registrados"}
            descripcion={
              busqueda
                ? "Prueba con otro nombre, documento o teléfono."
                : "Registra tu primer cliente para asociar deudas y ventas a crédito."
            }
          />
        </Tarjeta>
      ) : (
        <>
          <Tarjeta className="hidden overflow-hidden md:block">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[var(--superficie-2)] text-[10px] uppercase tracking-wide text-[var(--texto-suave)]">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Cliente</th>
                    <th className="px-4 py-3 font-semibold">Contacto</th>
                    <th className="px-4 py-3 font-semibold">Deudas</th>
                    <th className="px-4 py-3 font-semibold text-right">Saldo</th>
                    <th className="px-4 py-3 font-semibold">Última actividad</th>
                    <th className="px-4 py-3 font-semibold text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {filtrados.map((cliente) => (
                    <tr
                      key={cliente.id}
                      className="border-t border-[var(--borde)] transition hover:bg-[var(--superficie-2)]/60"
                    >
                      <td className="px-4 py-3">
                        <p className="font-semibold">{cliente.nombre}</p>
                        <p className="text-[10px] text-[var(--texto-suave)]">
                          {cliente.documento || "Sin documento"}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-[var(--texto-suave)]">
                        {cliente.telefono || "—"}
                      </td>
                      <td className="px-4 py-3">
                        {cliente.deudasActivas > 0 ? (
                          <Etiqueta variante={cliente.vencida ? "peligro" : "advertencia"}>
                            {cliente.deudasActivas} activa(s)
                          </Etiqueta>
                        ) : (
                          <Etiqueta variante="exito">Al día</Etiqueta>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <p className="font-semibold">{formatearUsd(cliente.saldoUsd)}</p>
                        <p className="text-[10px] text-[var(--texto-suave)]">
                          {formatearVes(cliente.saldoVes)}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-[var(--texto-suave)]">
                        {cliente.ultimaActividad
                          ? formatearFecha(cliente.ultimaActividad)
                          : "—"}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Boton
                          variante="fantasma"
                          tamano="icono"
                          title="Editar cliente"
                          onClick={() => abrirCliente(cliente)}
                        >
                          <Pencil className="h-4 w-4" />
                        </Boton>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Tarjeta>

          <div className="space-y-2 md:hidden">
            {filtrados.map((cliente) => (
              <Tarjeta key={cliente.id} className="p-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">{cliente.nombre}</p>
                    <p className="text-[11px] text-[var(--texto-suave)]">
                      {cliente.documento || "Sin documento"}
                      {cliente.telefono ? ` · ${cliente.telefono}` : ""}
                    </p>
                  </div>
                  <Boton
                    variante="fantasma"
                    tamano="icono"
                    title="Editar cliente"
                    onClick={() => abrirCliente(cliente)}
                  >
                    <Pencil className="h-4 w-4" />
                  </Boton>
                </div>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <div className="flex items-center gap-1.5 text-[var(--texto-suave)]">
                    <Wallet className="h-3.5 w-3.5" />
                    {cliente.telefono || "Sin teléfono"}
                  </div>
                  {cliente.deudasActivas > 0 ? (
                    <Etiqueta variante={cliente.vencida ? "peligro" : "advertencia"}>
                      {cliente.deudasActivas} deuda(s)
                    </Etiqueta>
                  ) : (
                    <Etiqueta variante="exito">Al día</Etiqueta>
                  )}
                </div>
                <div className="mt-2 rounded-lg bg-[var(--superficie-2)] p-2 text-[11px]">
                  <div className="flex justify-between">
                    <span className="text-[var(--texto-suave)]">Saldo</span>
                    <span className="font-semibold">
                      {formatearUsd(cliente.saldoUsd)} · {formatearVes(cliente.saldoVes)}
                    </span>
                  </div>
                </div>
              </Tarjeta>
            ))}
          </div>
        </>
      )}

      <ModalCliente
        abierto={modalAbierto}
        cliente={clienteEditando}
        onCerrar={() => setModalAbierto(false)}
        onGuardado={() => setModalAbierto(false)}
      />
    </div>
  );
}
