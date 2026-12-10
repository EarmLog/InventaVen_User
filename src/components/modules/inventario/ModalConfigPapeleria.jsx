"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import Modal from "@/components/ui/Modal";
import Boton from "@/components/ui/Boton";
import Entrada from "@/components/ui/Entrada";
import { limpiarNumero } from "@/lib/utilidades/formato";
import { guardarConfigImpresiones, obtenerConfigImpresiones } from "@/lib/db/impresiones";

export default function ModalConfigPapeleria({ abierto, onCerrar }) {
  const [config, setConfig] = useState({
    precioBn: 0,
    precioColor: 0,
    precioCopiaBn: 0,
    precioCopiaColor: 0,
    costoHoja: 0,
    costoTintaBn: 0,
    costoTintaColor: 0,
    stockHojas: 0,
  });
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    if (!abierto) return;
    obtenerConfigImpresiones().then(setConfig).catch(() => {});
  }, [abierto]);

  function actualizar(campo, valor) {
    setConfig((prev) => ({ ...prev, [campo]: Math.max(0, limpiarNumero(valor, 0)) }));
  }

  async function guardar() {
    setGuardando(true);
    try {
      const guardada = await guardarConfigImpresiones(config);
      setConfig(guardada);
      toast.success("Configuración de papelería/impresiones guardada.");
      onCerrar?.();
    } catch (error) {
      toast.error(error?.message || "No se pudo guardar la configuración.");
    } finally {
      setGuardando(false);
    }
  }

  return (
    <Modal abierto={abierto} onCerrar={onCerrar} titulo="Papelería / Impresiones" descripcion="Configura stock de hojas, costos y precios. Se guarda localmente y se sincroniza con la nube." ancho="lg">
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-[11px] text-[var(--texto-suave)]">Stock de hojas disponible</label>
            <Entrada type="number" min="0" step="1" value={config.stockHojas} onChange={(e) => actualizar("stockHojas", e.target.value)} />
          </div>
          <div>
            <label className="mb-1 block text-[11px] text-[var(--texto-suave)]">Costo hoja (por página, Bs.)</label>
            <Entrada type="number" min="0" step="0.01" value={config.costoHoja} onChange={(e) => actualizar("costoHoja", e.target.value)} />
          </div>
          <div>
            <label className="mb-1 block text-[11px] text-[var(--texto-suave)]">Costo tinta B/N (por página, Bs.)</label>
            <Entrada type="number" min="0" step="0.01" value={config.costoTintaBn} onChange={(e) => actualizar("costoTintaBn", e.target.value)} />
          </div>
          <div>
            <label className="mb-1 block text-[11px] text-[var(--texto-suave)]">Costo tinta Color (por página, Bs.)</label>
            <Entrada type="number" min="0" step="0.01" value={config.costoTintaColor} onChange={(e) => actualizar("costoTintaColor", e.target.value)} />
          </div>
        </div>

        <div className="space-y-2">
          <p className="text-xs font-bold uppercase tracking-wide text-[var(--texto-suave)]">
            Precios de venta
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[11px] text-[var(--texto-suave)]">Precio impresión B/N (Bs., sin IVA)</label>
              <Entrada type="number" min="0" step="0.01" value={config.precioBn} onChange={(e) => actualizar("precioBn", e.target.value)} />
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-[var(--texto-suave)]">Precio impresión Color (Bs., sin IVA)</label>
              <Entrada type="number" min="0" step="0.01" value={config.precioColor} onChange={(e) => actualizar("precioColor", e.target.value)} />
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-[var(--texto-suave)]">Precio copia B/N (Bs., sin IVA)</label>
              <Entrada type="number" min="0" step="0.01" value={config.precioCopiaBn} onChange={(e) => actualizar("precioCopiaBn", e.target.value)} />
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-[var(--texto-suave)]">Precio copia Color (Bs., sin IVA)</label>
              <Entrada type="number" min="0" step="0.01" value={config.precioCopiaColor} onChange={(e) => actualizar("precioCopiaColor", e.target.value)} />
            </div>
          </div>
        </div>
        <p className="text-[11px] text-[var(--texto-suave)]">Hay cuatro precios fijos separados: impresión B/N, impresión color, copia B/N y copia color. El IVA del 16% se suma automáticamente al cobrar cuando el IVA global está activo.</p>
        <div className="flex justify-end gap-2">
          <Boton variante="secundario" onClick={onCerrar}>Cancelar</Boton>
          <Boton onClick={guardar} cargando={guardando}>Guardar configuración</Boton>
        </div>
      </div>
    </Modal>
  );
}
