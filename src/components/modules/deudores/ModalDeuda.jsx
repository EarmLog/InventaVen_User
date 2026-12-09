"use client";

import { useEffect, useMemo, useState } from "react";
import { HandCoins, UserRound, Users } from "lucide-react";
import { toast } from "sonner";
import Modal from "@/components/ui/Modal";
import Boton from "@/components/ui/Boton";
import Campo from "@/components/ui/Campo";
import Entrada from "@/components/ui/Entrada";
import Selector from "@/components/ui/Selector";
import Alerta from "@/components/ui/Alerta";
import { registrarDeudaManual } from "@/lib/db/repositorios";
import { ORIGENES_DEUDA } from "@/lib/utilidades/constantes";
import { useTasa } from "@/context/TasaContext";
import {
  fechaParaInput,
  formatearUsd,
  formatearVes,
  redondear,
} from "@/lib/utilidades/formato";

const FORMULARIO_INICIAL = {
  modoCliente: "existente",
  clienteId: "",
  nombre: "",
  documento: "",
  telefono: "",
  monto: "",
  moneda: "VES",
  origen: "fiado",
  fecha: fechaParaInput(new Date()),
  nota: "",
};

export default function ModalDeuda({ abierto, clientes = [], onCerrar, onGuardado }) {
  const { tasa } = useTasa();
  const [formulario, setFormulario] = useState(FORMULARIO_INICIAL);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!abierto) return;
    setFormulario({ ...FORMULARIO_INICIAL, fecha: fechaParaInput(new Date()) });
    setError("");
  }, [abierto]);

  const tasaNumero = Number(tasa) || 0;

  const montos = useMemo(() => {
    const monto = Number(formulario.monto) || 0;
    if (monto <= 0) return null;
    if (formulario.moneda === "USD") {
      return {
        usd: redondear(monto, 4),
        ves: redondear(monto * tasaNumero),
      };
    }
    return {
      usd: tasaNumero > 0 ? redondear(monto / tasaNumero, 4) : 0,
      ves: redondear(monto),
    };
  }, [formulario.monto, formulario.moneda, tasaNumero]);

  function actualizar(campo, valor) {
    setFormulario((actual) => ({ ...actual, [campo]: valor }));
  }

  async function guardar() {
    setError("");
    const montoNumero = Number(formulario.monto) || 0;
    if (montoNumero <= 0) {
      setError("El monto de la deuda debe ser mayor a cero.");
      return;
    }
    if (tasaNumero <= 0) {
      setError("Necesitas una tasa válida para registrar la deuda.");
      return;
    }
    if (formulario.modoCliente === "existente" && !formulario.clienteId) {
      setError("Selecciona un cliente para la deuda.");
      return;
    }
    if (formulario.modoCliente === "nuevo" && !formulario.nombre.trim()) {
      setError("El nombre del cliente es obligatorio.");
      return;
    }

    setGuardando(true);
    try {
      const deuda = await registrarDeudaManual({
        clienteId:
          formulario.modoCliente === "existente" ? formulario.clienteId : null,
        clienteNuevo:
          formulario.modoCliente === "nuevo"
            ? {
                nombre: formulario.nombre,
                documento: formulario.documento,
                telefono: formulario.telefono,
              }
            : null,
        monto: montoNumero,
        moneda: formulario.moneda,
        origen: formulario.origen,
        fecha: formulario.fecha,
        nota: formulario.nota,
        tasaUsd: tasaNumero,
      });
      toast.success(`Deuda ${deuda.codigo} registrada correctamente.`);
      onGuardado?.();
      onCerrar?.();
    } catch (err) {
      setError(err.message || "No se pudo registrar la deuda.");
    } finally {
      setGuardando(false);
    }
  }

  return (
    <Modal
      abierto={abierto}
      onCerrar={onCerrar}
      titulo="Registrar deuda manual"
      descripcion="Crea una deuda sin pasar por el punto de venta."
      ancho="lg"
      bloqueado={guardando}
      pie={
        <>
          <Boton variante="secundario" onClick={onCerrar} disabled={guardando}>
            Cancelar
          </Boton>
          <Boton onClick={guardar} cargando={guardando}>
            <HandCoins className="h-4 w-4" />
            Registrar deuda
          </Boton>
        </>
      }
    >
      <div className="space-y-4">
        {error ? <Alerta tipo="error">{error}</Alerta> : null}

        <div className="rounded-2xl border border-[var(--borde)] p-3">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => actualizar("modoCliente", "existente")}
              className={[
                "flex flex-1 items-center justify-center gap-2 rounded-xl px-3 py-2 text-xs font-bold transition",
                formulario.modoCliente === "existente"
                  ? "bg-[var(--primario)] text-white"
                  : "bg-[var(--superficie-2)] text-[var(--texto-suave)] hover:text-[var(--texto)]",
              ].join(" ")}
            >
              <Users className="h-4 w-4" />
              Cliente existente
            </button>
            <button
              type="button"
              onClick={() => actualizar("modoCliente", "nuevo")}
              className={[
                "flex flex-1 items-center justify-center gap-2 rounded-xl px-3 py-2 text-xs font-bold transition",
                formulario.modoCliente === "nuevo"
                  ? "bg-[var(--primario)] text-white"
                  : "bg-[var(--superficie-2)] text-[var(--texto-suave)] hover:text-[var(--texto)]",
              ].join(" ")}
            >
              <UserRound className="h-4 w-4" />
              Cliente nuevo
            </button>
          </div>

          <div className="mt-3">
            {formulario.modoCliente === "existente" ? (
              <Campo etiqueta="Cliente" requerido>
                <Selector
                  value={formulario.clienteId}
                  onChange={(evento) => actualizar("clienteId", evento.target.value)}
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
                    value={formulario.nombre}
                    onChange={(evento) => actualizar("nombre", evento.target.value)}
                    placeholder="Nombre del cliente"
                    maxLength={160}
                  />
                </Campo>
                <Campo etiqueta="Cédula / RIF">
                  <Entrada
                    value={formulario.documento}
                    onChange={(evento) => actualizar("documento", evento.target.value)}
                    placeholder="V-12345678"
                    maxLength={40}
                  />
                </Campo>
                <Campo etiqueta="Teléfono" className="sm:col-span-2">
                  <Entrada
                    value={formulario.telefono}
                    onChange={(evento) => actualizar("telefono", evento.target.value)}
                    placeholder="0414-1234567"
                    maxLength={40}
                  />
                </Campo>
              </div>
            )}
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <Campo etiqueta="Monto" requerido>
            <Entrada
              type="number"
              min="0"
              step="0.01"
              value={formulario.monto}
              onChange={(evento) => actualizar("monto", evento.target.value)}
              placeholder="0,00"
            />
          </Campo>
          <Campo etiqueta="Moneda">
            <Selector
              value={formulario.moneda}
              onChange={(evento) => actualizar("moneda", evento.target.value)}
            >
              <option value="VES">Bolívares (VES)</option>
              <option value="USD">Dólares (USD)</option>
            </Selector>
          </Campo>
          <Campo etiqueta="Origen">
            <Selector
              value={formulario.origen}
              onChange={(evento) => actualizar("origen", evento.target.value)}
            >
              {ORIGENES_DEUDA.map((registro) => (
                <option key={registro.valor} value={registro.valor}>
                  {registro.etiqueta}
                </option>
              ))}
            </Selector>
          </Campo>
          <Campo etiqueta="Fecha">
            <Entrada
              type="date"
              value={formulario.fecha}
              onChange={(evento) => actualizar("fecha", evento.target.value)}
            />
          </Campo>
        </div>

        <Campo etiqueta="Nota">
          <textarea
            className="campo min-h-20 resize-y"
            value={formulario.nota}
            onChange={(evento) => actualizar("nota", evento.target.value)}
            placeholder="Motivo o referencia de la deuda..."
            maxLength={500}
          />
        </Campo>

        {montos ? (
          <div className="rounded-xl border border-[var(--primario)]/30 bg-[var(--primario-suave)] p-3 text-xs">
            <p className="font-semibold text-[var(--primario-fuerte)]">
              Equivalencia: {formatearUsd(montos.usd)} · {formatearVes(montos.ves)}
            </p>
            <p className="mt-1 text-[var(--primario-fuerte)]/80">
              Tasa aplicada: {formatearVes(tasaNumero)}
            </p>
          </div>
        ) : null}
      </div>
    </Modal>
  );
}
