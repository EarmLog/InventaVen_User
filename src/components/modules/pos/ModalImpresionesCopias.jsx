"use client";

import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import Modal from "@/components/ui/Modal";
import Boton from "@/components/ui/Boton";
import Entrada from "@/components/ui/Entrada";
import Selector from "@/components/ui/Selector";
import { useTasa } from "@/context/TasaContext";
import { useSesion } from "@/context/SesionContext";
import { formatearUsd, formatearVes, limpiarNumero, redondear } from "@/lib/utilidades/formato";
import { calcularImpresion } from "@/lib/utilidades/impresiones";
import {
  guardarConfigImpresiones,
  obtenerConfigImpresiones,
  registrarImpresion,
} from "@/lib/db/impresiones";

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
  const [config, setConfig] = useState({
    precioBn: 0,
    precioColor: 0,
    costoHoja: 0,
    costoTintaBn: 0,
    costoTintaColor: 0,
    stockHojas: 0,
  });
  const [modo, setModo] = useState("bn");
  const [cantidad, setCantidad] = useState("1");
  const [notas, setNotas] = useState("");
  const [guardandoConfig, setGuardandoConfig] = useState(false);
  const [registrando, setRegistrando] = useState(false);

  const esCopia = tipo === "copia";
  const titulo = esCopia ? "Copias / Papelería" : "Impresiones";
  const descripcion = esCopia
    ? "Registra copias, configura precios y controla costos de hojas/tinta."
    : "Registra impresiones, configura precios y controla costos de hojas/tinta.";

  useEffect(() => {
    if (!abierto) return;
    obtenerConfigImpresiones()
      .then((data) => setConfig(data))
      .catch(() => {});
  }, [abierto]);

  const calculo = useMemo(
    () =>
      calcularImpresion({
        modo,
        cantidad,
        config,
        tasaUsd: Number(tasa) || 0,
      }),
    [modo, cantidad, config, tasa]
  );

  function actualizarConfig(campo, valor) {
    setConfig((prev) => ({ ...prev, [campo]: Math.max(0, limpiarNumero(valor, 0)) }));
  }

  async function guardarConfig() {
    setGuardandoConfig(true);
    try {
      const guardada = await guardarConfigImpresiones(config);
      setConfig(guardada);
      toast.success("Configuración de impresiones guardada.");
    } catch (error) {
      toast.error(error?.message || "No se pudo guardar la configuración.");
    } finally {
      setGuardandoConfig(false);
    }
  }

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
      const nuevaConfig = await obtenerConfigImpresiones();
      setConfig(nuevaConfig);
      onRegistrada?.(registro);
    } catch (error) {
      toast.error(error?.message || "No se pudo registrar.");
    } finally {
      setRegistrando(false);
    }
  }

  return (
    <Modal abierto={abierto} onCerrar={onCerrar} titulo={titulo} descripcion={descripcion} ancho="lg">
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
            <Entrada
              type="number"
              min="1"
              step="1"
              value={cantidad}
              onChange={(e) => setCantidad(e.target.value)}
              placeholder="Ej: 1"
            />
          </div>
        </div>

        <div className="rounded-2xl border border-[var(--borde)] bg-[var(--superficie-2)] p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-[var(--texto-suave)]">Precios y costos (Bs.)</p>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[11px] text-[var(--texto-suave)]">Precio por página B/N</label>
              <Entrada type="number" min="0" step="0.01" value={config.precioBn} onChange={(e) => actualizarConfig("precioBn", e.target.value)} />
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-[var(--texto-suave)]">Precio por página Color</label>
              <Entrada type="number" min="0" step="0.01" value={config.precioColor} onChange={(e) => actualizarConfig("precioColor", e.target.value)} />
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-[var(--texto-suave)]">Costo hoja (por página)</label>
              <Entrada type="number" min="0" step="0.01" value={config.costoHoja} onChange={(e) => actualizarConfig("costoHoja", e.target.value)} />
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-[var(--texto-suave)]">Costo tinta B/N (por página)</label>
              <Entrada type="number" min="0" step="0.01" value={config.costoTintaBn} onChange={(e) => actualizarConfig("costoTintaBn", e.target.value)} />
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-[var(--texto-suave)]">Costo tinta Color (por página)</label>
              <Entrada type="number" min="0" step="0.01" value={config.costoTintaColor} onChange={(e) => actualizarConfig("costoTintaColor", e.target.value)} />
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-[var(--texto-suave)]">Stock de hojas disponible</label>
              <Entrada type="number" min="0" step="1" value={config.stockHojas} onChange={(e) => actualizarConfig("stockHojas", e.target.value)} />
            </div>
          </div>
          <div className="mt-3 flex justify-end">
            <Boton variante="secundario" onClick={guardarConfig} cargando={guardandoConfig}>
              Guardar configuración
            </Boton>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-[var(--borde)] bg-[var(--superficie)] p-3">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-[var(--texto-suave)]">Total a cobrar</p>
            <p className="mt-1 text-lg font-bold">{formatearVes(calculo.totalVes)}</p>
            <p className="text-[10px] text-[var(--texto-tenue)]">{formatearUsd(calculo.totalUsd)}</p>
          </div>
          <div className="rounded-xl border border-[var(--borde)] bg-[var(--superficie)] p-3">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-[var(--texto-suave)]">Costo estimado</p>
            <p className="mt-1 text-lg font-bold">{formatearVes(calculo.costoTotalVes)}</p>
            <p className="text-[10px] text-[var(--texto-tenue)]">Hojas + tinta</p>
          </div>
          <div className="rounded-xl border border-[var(--borde)] bg-[var(--superficie)] p-3">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-[var(--texto-suave)]">Ganancia estimada</p>
            <p className={`mt-1 text-lg font-bold ${calculo.gananciaVes < 0 ? "text-[var(--peligro)]" : "text-[var(--primario)]"}`}>
              {formatearVes(calculo.gananciaVes)}
            </p>
            <p className="text-[10px] text-[var(--texto-tenue)]">Margen {redondear(calculo.margen, 1)}%</p>
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-[var(--texto-suave)]">Nota (opcional)</label>
          <Entrada value={notas} onChange={(e) => setNotas(e.target.value)} placeholder="Ej: copia de cédula" />
        </div>

        <div className="flex justify-end gap-2">
          <Boton variante="secundario" onClick={onCerrar}>Cancelar</Boton>
          <Boton onClick={registrar} cargando={registrando} disabled={calculo.cantidad <= 0 || calculo.totalVes <= 0}>
            Registrar {esCopia ? "copia" : "impresión"}
          </Boton>
        </div>
      </div>
    </Modal>
  );
}
