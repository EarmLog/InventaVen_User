"use client";

import Tarjeta from "@/components/ui/Tarjeta";

export default function TarjetaMetrica({
  etiqueta,
  valor,
  detalle,
  icono: Icono,
  tono = "primario",
  onClick,
  className = "",
}) {
  const tonos = {
    primario: "bg-[var(--primario-suave)] text-[var(--primario)]",
    verde: "bg-emerald-100 text-emerald-700",
    azul: "bg-blue-100 text-blue-700",
    ambar: "bg-amber-100 text-amber-700",
    rojo: "bg-red-100 text-red-700",
  };
  const interactiva = typeof onClick === "function";

  return (
    <Tarjeta
      as={interactiva ? "button" : "section"}
      type={interactiva ? "button" : undefined}
      onClick={onClick}
      title={interactiva ? `Ver detalle: ${etiqueta}` : undefined}
      className={[
        "min-w-0 p-4 text-left sm:p-5",
        interactiva
          ? "cursor-pointer transition hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primario)]"
          : "",
        className,
      ].join(" ")}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="truncate text-[10px] font-semibold uppercase tracking-[0.06em] text-[var(--texto-suave)] sm:text-[11px]">
            {etiqueta}
          </p>
          <p className="mt-2 break-words text-lg font-bold tracking-tight text-[var(--texto)] sm:text-2xl">
            {valor}
          </p>
          {detalle ? (
            <p className="mt-1 text-[10px] leading-relaxed text-[var(--texto-tenue)] sm:text-[11px]">
              {detalle}
            </p>
          ) : null}
          {interactiva ? (
            <p className="mt-2 text-[10px] font-semibold text-[var(--primario)]">
              Ver detalle
            </p>
          ) : null}
        </div>
        {Icono ? (
          <div
            className={[
              "shrink-0 rounded-xl p-2 sm:p-2.5",
              tonos[tono] || tonos.primario,
            ].join(" ")}
          >
            <Icono className="h-4 w-4 sm:h-5 sm:w-5" />
          </div>
        ) : null}
      </div>
    </Tarjeta>
  );
}
