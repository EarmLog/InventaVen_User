"use client";

import Modal from "@/components/ui/Modal";

function Fila({ etiqueta, valor }) {
  return (
    <div className="flex items-start justify-between gap-3 border-b border-[var(--borde)] py-2 text-sm last:border-b-0">
      <span className="text-[var(--texto-suave)]">{etiqueta}</span>
      <span className="text-right font-semibold text-[var(--texto)]">{valor}</span>
    </div>
  );
}

export default function ModalDetalleMetrica({
  abierto,
  onCerrar,
  titulo,
  descripcion,
  resumen = [],
  detalles = [],
  children,
  pie = null,
}) {
  return (
    <Modal
      abierto={abierto}
      onCerrar={onCerrar}
      titulo={titulo}
      descripcion={descripcion}
      ancho="lg"
      pie={pie}
    >
      <div className="space-y-4">
        {resumen.length > 0 ? (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {resumen.map((item) => (
              <div
                key={item.etiqueta}
                className="rounded-xl border border-[var(--borde)] bg-[var(--superficie-2)] p-3"
              >
                <p className="text-[10px] font-semibold uppercase tracking-wide text-[var(--texto-suave)]">
                  {item.etiqueta}
                </p>
                <p className="mt-1 text-base font-bold text-[var(--texto)]">{item.valor}</p>
                {item.detalle ? (
                  <p className="mt-0.5 text-[10px] text-[var(--texto-tenue)]">{item.detalle}</p>
                ) : null}
              </div>
            ))}
          </div>
        ) : null}

        {detalles.length > 0 ? (
          <div className="rounded-xl border border-[var(--borde)] bg-[var(--superficie)] px-4 py-2">
            {detalles.map((item) => (
              <Fila key={item.etiqueta} etiqueta={item.etiqueta} valor={item.valor} />
            ))}
          </div>
        ) : null}

        {children}
      </div>
    </Modal>
  );
}
