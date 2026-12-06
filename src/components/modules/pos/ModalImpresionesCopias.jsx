"use client";

import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import Modal from "@/components/ui/Modal";
import Boton from "@/components/ui/Boton";
import Entrada from "@/components/ui/Entrada";
import Selector from "@/components/ui/Selector";
import { useTasa } from "@/context/TasaContext";
import { useSesion } from "@/context/SesionContext";
import { formatearUsd, formatearVes } from "@/lib/utilidades/formato";
import { calcularImpresion } from "@/lib/utilidades/impresiones";
import { obtenerConfigImpresiones, registrarImpresion } from "@/lib/db/impresiones";

const MODOS = [
  { valor: "bn", etiqueta: "Blanco y negro" },
  { valor: "color", etiqueta: "Color" },
];

export default function ModalImpresionesCopias({
  abierto,
  onCerrar,
  tipo = "impresion",
  onRegistrada,
}) {
  const { tasa } = useTasa();
  const { perfil } = useSesion();
  const [config, setConfig] = useState(null);
  const [modo, setModo] = useState("bn");
  const [cantidad, setCantidad] = useState("1");
  const [notas, setNotas] = useState("");
  const [registrando, setRegistrando] = useState(false);

  const esCopia = tipo === "copia";
  const titulo = esCopia ? "Cobrar copias" : "Cobrar impresiones";

  useEffect(() => {
    if (!abierto) return;
    obtenerConfigImpresiones().then(setConfig).catch(() => {});
    setCantidad("1");
    setNotas("");
  }, [abierto]);

  const calculo = useMemo(
    () => calcularImpresion({ modo, cantidad, config: config || {}, tasaUsd: Number(tasa) || 0 }),
    [modo, cantidad, config, tasa]
  );

  async function registrar() {
    setRegistrando(true);
    try {
      const registro = await registrarImpresion({
        tipo,
        modo,
        cantidad,
        tasaUsd: Number(tasa) || 0,
        notas,
        usuarioId: perfil?.id || null,
        usuarioNombre: perfil?.nombre || perfil?.email || "",
      });
      toast.success(`${esCopia ? "Copia" : "Impresión"} registrada.`);
      setCantidad("1");
      setNotas("");
      onRegistrada?.(registro);
      onCerrar?.();
    } catch (error) {
      toast.error(error?.message || "No se pudo registrar.");
    } finally {
      setRegistrando(false);
    }
  }

  return (
    <Modal abierto={abierto} onCerrar={onCerrar} titulo={titulo} descripcion="Indica el tipo y la cantidad. El precio se toma de la configuración de inventario." ancho="md">
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-semibold text-[var(--texto-suave)]">Tipo</label>
            <Selector value={modo} onChange={(e) => setModo(e.target.value)}>
              {MODOS.map((opcion) => (
                <option key={opcion.valor} value={opcion.valor}>{opcion.etiqueta}</option>
              ))}
            </Selector>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[var(--texto-suave)]">Cantidad de páginas</label>
            <Entrada type="number" min="1" step="1" value={cantidad} onChange={(e) => setCantidad(e.target.value)} placeholder="Ej: 1" />
          </div>
        </div>

        <div className="rounded-2xl border border-[var(--borde)] bg-[var(--superficie-2)] p-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-[var(--texto-suave)]">Total a cobrar</p>
              <p className="mt-1 text-2xl font-bold text-[var(--texto)]">{formatearVes(calculo.totalVes)}</p>
              <p className="text-xs text-[var(--texto-suave)]">{formatearUsd(calculo.totalUsd)}</p>
            </div>
            <div className="text-right text-xs text-[var(--texto-suave)]">
              <p>Precio unit.: {formatearVes(calculo.precioUnitarioVes)}</p>
              <p>Hojas disponibles: {Math.max(0, Number(config?.stockHojas || 0))}</p>
            </div>
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-[var(--texto-suave)]">Nota (opcional)</label>
          <Entrada value={notas} onChange={(e) => setNotas(e.target.value)} placeholder="Ej: copia de cédula" />
        </div>

        <div className="flex justify-end gap-2">
          <Boton variante="secundario" onClick={onCerrar}>Cancelar</Boton>
          <Boton onClick={registrar} cargando={registrando} disabled={calculo.cantidad <= 0 || calculo.totalVes <= 0}>
            Cobrar {formatearVes(calculo.totalVes)}
          </Boton>
        </div>
      </div>
    </Modal>
  );
}
