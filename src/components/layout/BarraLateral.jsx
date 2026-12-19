"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useLiveQuery } from "dexie-react-hooks";
import {
  BarChart3,
  Boxes,
  ChevronRight,
  FileText,
  HandCoins,
  LayoutDashboard,
  Lock,
  LockOpen,
  ScanBarcode,
  Settings,
  ShieldCheck,
  Store,
  X,
} from "lucide-react";
import { db } from "@/lib/db/baseDatos";
import { esVentaReportada } from "@/lib/utilidades/ventas";
import ModalRecargaLicencia from "@/components/modules/pos/ModalRecargaLicencia";

const ENLACES = [
  { href: "/panel", etiqueta: "Panel", Icono: LayoutDashboard },
  { href: "/panel/inventario", etiqueta: "Inventario", Icono: Boxes },
  { href: "/panel/pos", etiqueta: "Punto de venta", Icono: ScanBarcode },
  {
    href: "/panel/deudas-pendientes",
    etiqueta: "Deudas/Pendientes",
    Icono: HandCoins,
  },
  { href: "/panel/analisis", etiqueta: "Análisis", Icono: BarChart3 },
  { href: "/panel/fiscal", etiqueta: "Facturación/Cierre de Caja", Icono: FileText },
  { href: "/panel/tienda", etiqueta: "Tienda online", Icono: Store },
  { href: "/panel/auditoria", etiqueta: "Auditoría", Icono: ShieldCheck },
  { href: "/panel/configuracion", etiqueta: "Configuración", Icono: Settings },
];

function Contenido({ perfil, alNavegar, compacta = false, onAlternarCompacta }) {
  const pathname = usePathname();
  const dias = Number(perfil?.diasLicencia ?? 0);
  const [modalRecargaAbierto, setModalRecargaAbierto] = useState(false);
  const pendientes =
    useLiveQuery(
      () =>
        db
          ? db.ventas.filter(esVentaReportada).count()
          : 0,
      [],
      0
    ) || 0;
  const deudasActivas =
    useLiveQuery(
      () =>
        db
          ? db.deudas.filter((deuda) => deuda.estado !== "pagada").count()
          : 0,
      [],
      0
    ) || 0;

  return (
    <div className="flex h-full flex-col">
      <div
        className={[
          "flex items-center gap-3 py-5",
          compacta ? "justify-center px-2" : "px-5",
        ].join(" ")}
      >
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--primario)] text-white shadow-lg shadow-emerald-900/20">
          <Boxes className="h-5 w-5" />
        </div>
        {compacta ? null : (
          <div className="min-w-0">
            <p className="text-base font-bold tracking-tight">InventaVen</p>
            <p className="text-[10px] uppercase tracking-[0.2em] text-[var(--texto-tenue)]">
              Gestión de negocio
            </p>
          </div>
        )}
      </div>

      {compacta ? null : (
        <div className="mx-4 mb-4 rounded-xl border border-[var(--borde)] bg-[var(--superficie-2)] px-3 py-2.5">
          <p className="truncate text-xs font-semibold text-[var(--texto)]">
            {perfil?.nombreNegocio || "Mi negocio"}
          </p>
          <p className="mt-0.5 truncate text-[10px] text-[var(--texto-suave)]">
            {perfil?.correo || "Cuenta InventaVen"}
          </p>
        </div>
      )}

      <nav
        className={["flex-1 space-y-1", compacta ? "px-2" : "px-3"].join(" ")}
      >
        {ENLACES.map(({ href, etiqueta, Icono }) => {
          const activo =
            href === "/panel" ? pathname === "/panel" : pathname.startsWith(href);
          const cantidad =
            etiqueta === "Deudas/Pendientes" ? pendientes + deudasActivas : 0;
          return (
            <Link
              key={href}
              href={href}
              onClick={alNavegar}
              title={etiqueta}
              aria-label={etiqueta}
              className={[
                "group relative flex items-center rounded-xl text-sm font-medium transition",
                compacta ? "justify-center px-0 py-3" : "gap-3 px-3 py-2.5",
                activo
                  ? "bg-[var(--primario)] text-white shadow-sm"
                  : "text-[var(--texto-suave)] hover:bg-[var(--superficie-2)] hover:text-[var(--texto)]",
              ].join(" ")}
            >
              <Icono className={compacta ? "h-5 w-5" : "h-[18px] w-[18px]"} />
              {compacta ? null : <span className="flex-1">{etiqueta}</span>}
              {compacta ? (
                cantidad > 0 ? (
                  <span
                    aria-hidden="true"
                    className={[
                      "absolute right-2 top-2 h-2 w-2 rounded-full",
                      activo ? "bg-white" : "bg-[var(--advertencia)]",
                    ].join(" ")}
                  />
                ) : null
              ) : cantidad > 0 ? (
                <span
                  aria-label={`${cantidad} registros entre deudas y ventas pendientes`}
                  className={[
                    "rounded-full px-1.5 py-0.5 text-[10px] font-bold",
                    activo
                      ? "bg-white/20 text-white"
                      : "bg-[var(--advertencia-suave)] text-[var(--advertencia)]",
                  ].join(" ")}
                >
                  {cantidad}
                </span>
              ) : (
                <ChevronRight
                  className={[
                    "h-4 w-4 transition",
                    activo ? "opacity-90" : "opacity-0 group-hover:opacity-50",
                  ].join(" ")}
                />
              )}
            </Link>
          );
        })}
      </nav>

      {onAlternarCompacta ? (
        <div className={compacta ? "px-2 pb-2" : "px-3 pb-2"}>
          <button
            type="button"
            onClick={onAlternarCompacta}
            aria-pressed={!compacta}
            title={compacta ? "Mostrar barra completa" : "Mostrar solo iconos"}
            aria-label={
              compacta ? "Mostrar barra completa" : "Mostrar solo iconos"
            }
            className={[
              "flex w-full items-center rounded-xl text-[11px] font-semibold transition",
              compacta ? "justify-center px-0 py-2.5" : "gap-2 px-3 py-2.5",
              compacta
                ? "text-[var(--texto-suave)] hover:bg-[var(--superficie-2)] hover:text-[var(--texto)]"
                : "bg-[var(--primario-suave)] text-[var(--primario-fuerte)]",
            ].join(" ")}
          >
            {compacta ? (
              <LockOpen className="h-4 w-4" />
            ) : (
              <Lock className="h-4 w-4" />
            )}
            {compacta ? null : <span>Barra completa</span>}
          </button>
        </div>
      ) : null}

      {compacta ? null : (
        <>
          <button
            type="button"
            onClick={() => setModalRecargaAbierto(true)}
            className="m-3 block w-[calc(100%-1.5rem)] text-left rounded-2xl border border-[var(--borde)] bg-[var(--superficie-2)] p-3.5 transition hover:border-[var(--primario)]/50 hover:bg-[var(--superficie-3)] cursor-pointer shadow-sm group"
            title="Haz clic para reportar pago y renovar licencia"
          >
            <div className="flex items-center gap-2">
              <ShieldCheck
                className={[
                  "h-4 w-4 group-hover:scale-110 transition",
                  dias > 0 ? "text-[var(--primario)]" : "text-[var(--peligro)]",
                ].join(" ")}
              />
              <p className="text-xs font-semibold text-[var(--texto)]">
                {dias > 0 ? `Licencia activa` : "Licencia vencida"}
              </p>
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-[var(--texto-suave)]">
              {dias > 0
                ? `Te quedan ${dias} día${dias === 1 ? "" : "s"} de licencia.`
                : "Haz clic aquí para renovar o reportar pago."}
            </p>
            <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-[var(--superficie-3)]">
              <div
                className={[
                  "h-full rounded-full transition-all",
                  dias > 0 ? "bg-[var(--primario)]" : "bg-[var(--peligro)]",
                ].join(" ")}
                style={{
                  width: `${Math.min(100, Math.max(4, (dias / 30) * 100))}%`,
                }}
              />
            </div>
            <p className="mt-2 text-[10px] text-[var(--texto-tenue)]">
              Inventario y ventas guardados en este dispositivo.
            </p>
          </button>

          <ModalRecargaLicencia
            abierto={modalRecargaAbierto}
            perfil={perfil}
            onCerrar={() => setModalRecargaAbierto(false)}
          />
        </>
      )}
    </div>
  );
}

export default function BarraLateral({
  abierto,
  onCerrar,
  perfil,
  compacta = false,
  onAlternarCompacta,
}) {
  return (
    <>
      <aside
        className={[
          "fixed inset-y-0 left-0 z-30 hidden w-64 border-r border-[var(--borde)] bg-[var(--superficie)] transition-[width] duration-200 lg:block",
          compacta ? "lg:w-20" : "lg:w-64",
        ].join(" ")}
      >
        <Contenido
          perfil={perfil}
          compacta={compacta}
          onAlternarCompacta={onAlternarCompacta}
        />
      </aside>

      {abierto ? (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            type="button"
            className="absolute inset-0 bg-slate-950/50 backdrop-blur-sm"
            onClick={onCerrar}
            aria-label="Cerrar menú"
          />
          <aside className="deslizar-entrada absolute inset-y-0 left-0 w-[84vw] max-w-xs border-r border-[var(--borde)] bg-[var(--superficie)] shadow-2xl">
            <button
              type="button"
              onClick={onCerrar}
              className="absolute right-3 top-3 rounded-lg p-1.5 text-[var(--texto-suave)] hover:bg-[var(--superficie-3)]"
              aria-label="Cerrar menú"
            >
              <X className="h-5 w-5" />
            </button>
            <Contenido perfil={perfil} alNavegar={onCerrar} />
          </aside>
        </div>
      ) : null}
    </>
  );
}
