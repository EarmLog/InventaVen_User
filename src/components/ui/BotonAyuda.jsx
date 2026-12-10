"use client";

import { useState } from "react";
import { Info } from "lucide-react";
import Modal from "@/components/ui/Modal";
import { obtenerAyuda } from "@/lib/utilidades/ayudasConfiguracion";

export default function BotonAyuda({ clave, clase = "" }) {
  const ayuda = obtenerAyuda(clave);
  const [abierto, setAbierto] = useState(false);

  if (!ayuda) return null;

  return (
    <>
      <button
        type="button"
        aria-label={`Ayuda: ${ayuda.titulo}`}
        className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[var(--texto-tenue)] transition hover:bg-[var(--superficie-3)] hover:text-[var(--primario)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primario)]/40 ${clase}`}
        onMouseDown={(evento) => {
          evento.preventDefault();
          evento.stopPropagation();
        }}
        onClick={(evento) => {
          evento.preventDefault();
          evento.stopPropagation();
          setAbierto(true);
        }}
      >
        <Info className="h-3.5 w-3.5" />
      </button>
      <Modal
        abierto={abierto}
        onCerrar={() => setAbierto(false)}
        titulo={`Ayuda: ${ayuda.titulo}`}
        descripcion={ayuda.resumen}
        ancho="md"
      >
        <div className="space-y-3">
          {ayuda.detalles?.map((detalle, indice) => (
            <p key={indice} className="text-sm text-[var(--texto)]">
              {detalle}
            </p>
          ))}
          {ayuda.ejemplo ? (
            <div className="rounded-xl border border-[var(--borde)] bg-[var(--superficie-2)] p-3">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-[var(--texto-suave)]">
                Ejemplo
              </p>
              <p className="mt-1 text-sm text-[var(--texto)]">{ayuda.ejemplo}</p>
            </div>
          ) : null}
        </div>
      </Modal>
    </>
  );
}
