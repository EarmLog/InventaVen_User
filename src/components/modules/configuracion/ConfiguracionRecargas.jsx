"use client";

import { useEffect, useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { Smartphone } from "lucide-react";
import { toast } from "sonner";
import { db } from "@/lib/db/baseDatos";
import SeccionConfiguracion from "@/components/modules/configuracion/SeccionConfiguracion";
import Boton from "@/components/ui/Boton";
import Entrada from "@/components/ui/Entrada";
import Etiqueta from "@/components/ui/Etiqueta";
import Alerta from "@/components/ui/Alerta";
import { CLAVES_AJUSTES } from "@/lib/utilidades/constantes";
import { obtenerMontosRapidosPorOperador } from "@/lib/utilidades/recargas";
import {
  guardarMontoRecarga,
  listarMontosRecarga,
  listarOperadoresRecarga,
} from "@/lib/db/recargas";
import { guardarAjuste } from "@/lib/db/repositorios";

export default function ConfiguracionRecargas({ abierta = false, onAlternar = () => {} }) {
  const [montosPorOp, setMontosPorOp] = useState({});
  const [guardando, setGuardando] = useState(false);

  const ajustes =
    useLiveQuery(
      async () => {
        if (!db) return {};
        const filas = await db.ajustes.toArray();
        return filas.reduce((acumulado, fila) => {
          acumulado[fila.clave] = fila.valor;
          return acumulado;
        }, {});
      },
      [],
      {}
    ) || {};
  const operadores = useLiveQuery(() => listarOperadoresRecarga(), [], []) || [];
  const montos = useLiveQuery(() => listarMontosRecarga(), [], []) || [];

  const montosPorOperador = useMemo(() => {
    return montos.reduce((acumulado, registro) => {
      acumulado[registro.operadorId] = acumulado[registro.operadorId] || [];
      acumulado[registro.operadorId].push(registro);
      return acumulado;
    }, {});
  }, [montos]);

  useEffect(() => {
    const guardado = ajustes[CLAVES_AJUSTES.MONTOS_RAPIDOS_RECARGA_POR_OPERADOR];
    const base = guardado && typeof guardado === "object" ? guardado : {};
    const siguiente = {};
    operadores.forEach((op) => {
      const nombre = op.nombre || "";
      const deAjuste = Array.isArray(base[nombre]) ? base[nombre] : null;
      const deTabla = (montosPorOperador[op.id] || []).filter((m) => m.activo !== false).map((m) => Number(m.monto));
      const fuente = (deAjuste && deAjuste.length ? deAjuste : (deTabla.length ? deTabla : obtenerMontosRapidosPorOperador(nombre)));
      const slots = Array.from({ length: 9 }, (_, i) => (fuente[i] !== undefined && fuente[i] !== null ? String(fuente[i]) : ""));
      siguiente[nombre] = slots;
    });
    if (operadores.length) setMontosPorOp((actual) => ({ ...siguiente, ...Object.keys(actual).length ? {} : {} , ...siguiente }));
  }, [ajustes, operadores, montosPorOperador]);

  function cambiarMonto(nombre, indice, valor) {
    setMontosPorOp((actual) => {
      const lista = Array.from({ length: 9 }, (_, i) => (actual[nombre]?.[i] ?? ""));
      lista[indice] = valor;
      return { ...actual, [nombre]: lista };
    });
  }

  async function guardarAccesosRapidos() {
    setGuardando(true);
    try {
      const limpio = {};
      for (const op of operadores) {
        const nombre = op.nombre || "";
        const nums = (montosPorOp[nombre] || [])
          .map((v) => Number(String(v).replace(",", ".")))
          .filter((n) => Number.isFinite(n) && n > 0);
        const unicos = [...new Set(nums)].slice(0, 9);
        limpio[nombre] = unicos;
        // sincronizar tabla de montos de recarga para que el POS use estos valores
        const existentes = montosPorOperador[op.id] || [];
        for (const n of unicos) {
          const ya = existentes.find((r) => Number(r.monto) === n);
          await guardarMontoRecarga({ ...(ya || {}), id: ya?.id, operadorId: op.id, monto: n, activo: true, orden: unicos.indexOf(n) + 1 });
        }
        for (const ex of existentes) {
          if (!unicos.includes(Number(ex.monto))) {
            await guardarMontoRecarga({ ...ex, activo: false });
          }
        }
      }
      await guardarAjuste(CLAVES_AJUSTES.MONTOS_RAPIDOS_RECARGA_POR_OPERADOR, limpio);
      toast.success("Accesos rápidos de recargas guardados.");
    } catch (error) {
      toast.error(error?.message || "No se pudieron guardar los accesos rápidos.");
    } finally {
      setGuardando(false);
    }
  }

  return (
    <SeccionConfiguracion
      id="accesos-recargas"
      abierto={abierta}
      onAlternar={onAlternar}
      icono={Smartphone}
      titulo="Accesos rápidos de recargas"
      descripcion="Configura hasta 9 montos rápidos por operador (solo desde aquí)."
      tono="info"
    >
      <div className="space-y-4">
        <Alerta tipo="info">
          Estos montos aparecen como accesos rápidos al registrar una recarga. Puedes definir hasta 9 por operador.
        </Alerta>
        {operadores.length === 0 ? (
          <p className="text-xs text-[var(--texto-suave)]">No hay operadores registrados.</p>
        ) : null}
        {operadores.map((op) => {
          const nombre = op.nombre || "";
          const lista = montosPorOp[nombre] || Array.from({ length: 9 }, () => "");
          return (
            <div key={op.id} className="rounded-xl border border-[var(--borde)] p-3">
              <div className="mb-2 flex items-center gap-2">
                <p className="text-sm font-semibold">{nombre}</p>
                <Etiqueta variante={op.activo === false ? "neutra" : "exito"}>{op.activo === false ? "Inactivo" : "Activo"}</Etiqueta>
              </div>
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
                {Array.from({ length: 9 }).map((_, i) => (
                  <Entrada
                    key={i}
                    type="number"
                    min="0"
                    step="1"
                    inputMode="numeric"
                    value={lista[i] ?? ""}
                    onChange={(e) => cambiarMonto(nombre, i, e.target.value)}
                    placeholder={`Monto ${i + 1}`}
                  />
                ))}
              </div>
            </div>
          );
        })}
        <Boton onClick={guardarAccesosRapidos} cargando={guardando} disabled={!operadores.length}>
          Guardar accesos rápidos
        </Boton>
      </div>
    </SeccionConfiguracion>
  );
}