"use client";

import { useEffect, useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { Plus, Smartphone, Wallet } from "lucide-react";
import { toast } from "sonner";
import { db } from "@/lib/db/baseDatos";
import SeccionConfiguracion from "@/components/modules/configuracion/SeccionConfiguracion";
import Boton from "@/components/ui/Boton";
import Campo from "@/components/ui/Campo";
import Entrada from "@/components/ui/Entrada";
import Etiqueta from "@/components/ui/Etiqueta";
import Interruptor from "@/components/ui/Interruptor";
import Alerta from "@/components/ui/Alerta";
import { CLAVES_AJUSTES } from "@/lib/utilidades/constantes";
import {
  guardarComisionRecargasPct,
  guardarMontoRecarga,
  guardarOperadorRecarga,
  listarMontosRecarga,
  listarOperadoresRecarga,
} from "@/lib/db/recargas";
import { guardarAjuste } from "@/lib/db/repositorios";
import { formatearVes, limpiarNumero } from "@/lib/utilidades/formato";

export default function ConfiguracionRecargas() {
  const [abierta, setAbierta] = useState(false);
  const [comision, setComision] = useState("");
  const [cargoPunto, setCargoPunto] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [nuevoOperador, setNuevoOperador] = useState("");
  const [montosNuevos, setMontosNuevos] = useState({});
  const [agregandoOperador, setAgregandoOperador] = useState(false);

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
  const operadores =
    useLiveQuery(() => listarOperadoresRecarga(), [], []) || [];
  const montos = useLiveQuery(() => listarMontosRecarga(), [], []) || [];

  const montosPorOperador = useMemo(() => {
    return montos.reduce((acumulado, registro) => {
      acumulado[registro.operadorId] = acumulado[registro.operadorId] || [];
      acumulado[registro.operadorId].push(registro);
      return acumulado;
    }, {});
  }, [montos]);

  useEffect(() => {
    setComision(String(Number(ajustes[CLAVES_AJUSTES.COMISION_RECARGAS_PCT] ?? 20)));
    setCargoPunto(String(Number(ajustes[CLAVES_AJUSTES.CARGO_PUNTO_PCT] ?? 0)));
  }, [ajustes]);

  async function guardarPorcentajes() {
    setGuardando(true);
    try {
      const comisionValor = await guardarComisionRecargasPct(comision);
      const cargoValor = Math.min(100, Math.max(0, limpiarNumero(cargoPunto, 0)));
      await guardarAjuste(CLAVES_AJUSTES.CARGO_PUNTO_PCT, cargoValor);
      setComision(String(comisionValor));
      setCargoPunto(String(cargoValor));
      toast.success("Porcentajes de recargas y punto guardados.");
    } catch (error) {
      toast.error(error.message || "No se pudieron guardar los porcentajes.");
    } finally {
      setGuardando(false);
    }
  }

  async function alternarOperador(operador) {
    try {
      await guardarOperadorRecarga({
        ...operador,
        activo: operador.activo === false,
      });
    } catch (error) {
      toast.error(error.message || "No se pudo actualizar el operador.");
    }
  }

  async function agregarOperador() {
    if (!nuevoOperador.trim()) return;
    setAgregandoOperador(true);
    try {
      await guardarOperadorRecarga({
        nombre: nuevoOperador,
        activo: true,
        orden: operadores.length + 1,
      });
      setNuevoOperador("");
      toast.success("Operador agregado.");
    } catch (error) {
      toast.error(error.message || "No se pudo agregar el operador.");
    } finally {
      setAgregandoOperador(false);
    }
  }

  async function alternarMonto(registro) {
    try {
      await guardarMontoRecarga({
        ...registro,
        activo: registro.activo === false,
      });
    } catch (error) {
      toast.error(error.message || "No se pudo actualizar el monto.");
    }
  }

  async function agregarMonto(operadorId) {
    const valor = limpiarNumero(montosNuevos[operadorId], 0);
    if (!valor) {
      toast.error("Indica un monto mayor que cero.");
      return;
    }
    try {
      const existente = montos.find(
        (registro) =>
          registro.operadorId === operadorId &&
          Number(registro.monto) === Number(valor)
      );
      await guardarMontoRecarga({
        ...(existente || {}),
        id: existente?.id,
        operadorId,
        monto: valor,
        activo: true,
        orden: existente?.orden || montosPorOperador[operadorId]?.length + 1 || 1,
      });
      setMontosNuevos((actual) => ({ ...actual, [operadorId]: "" }));
      toast.success("Monto de recarga guardado.");
    } catch (error) {
      toast.error(error.message || "No se pudo guardar el monto.");
    }
  }

  return (
    <SeccionConfiguracion
      id="recargas"
      abierto={abierta}
      onAlternar={() => setAbierta((actual) => !actual)}
      icono={Wallet}
      titulo="Recargas y cargo por punto"
      descripcion="Comisión de recargas, operadores, montos y cargo financiero."
      tono="info"
    >
      <div className="space-y-4">
        <Alerta tipo="info">
          El cargo por punto se aplica a las ventas de productos y recargas pagadas con
          Tarjeta / Punto o Biopago. El cliente paga el total y el negocio asume el cargo
          como gasto financiero.
        </Alerta>

        <div className="grid gap-3 sm:grid-cols-2">
          <Campo
            etiqueta="Comisión de recargas (%)"
            ayuda="Porcentaje que paga el operador sobre el monto base."
          >
            <Entrada
              type="number"
              min="0"
              max="100"
              step="0.1"
              inputMode="decimal"
              value={comision}
              onChange={(evento) => setComision(evento.target.value)}
            />
          </Campo>
          <Campo
            etiqueta="Cargo por punto (%)"
            ayuda="Se suma al total cobrado con Tarjeta / Punto o Biopago."
          >
            <Entrada
              type="number"
              min="0"
              max="100"
              step="0.1"
              inputMode="decimal"
              value={cargoPunto}
              onChange={(evento) => setCargoPunto(evento.target.value)}
            />
          </Campo>
        </div>
        <Boton onClick={guardarPorcentajes} cargando={guardando}>
          Guardar porcentajes
        </Boton>

        <div className="border-t border-[var(--borde)] pt-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-[var(--texto-suave)]">
            Operadores
          </p>
          <div className="mt-2 flex gap-2">
            <Entrada
              value={nuevoOperador}
              onChange={(evento) => setNuevoOperador(evento.target.value)}
              placeholder="Nombre del operador"
              maxLength={60}
            />
            <Boton
              variante="secundario"
              onClick={agregarOperador}
              cargando={agregandoOperador}
              disabled={!nuevoOperador.trim()}
            >
              <Plus className="h-4 w-4" />
              Agregar
            </Boton>
          </div>

          <div className="mt-3 space-y-3">
            {operadores.map((operador) => (
              <div
                key={operador.id}
                className="rounded-xl border border-[var(--borde)] p-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Smartphone className="h-4 w-4 text-[var(--primario)]" />
                    <p className="text-sm font-semibold">{operador.nombre}</p>
                    <Etiqueta variante={operador.activo === false ? "neutra" : "exito"}>
                      {operador.activo === false ? "Inactivo" : "Activo"}
                    </Etiqueta>
                  </div>
                  <Boton
                    variante="secundario"
                    tamano="sm"
                    onClick={() => alternarOperador(operador)}
                  >
                    {operador.activo === false ? "Activar" : "Desactivar"}
                  </Boton>
                </div>

                <div className="mt-3 flex flex-wrap gap-1.5">
                  {(montosPorOperador[operador.id] || []).map((registro) => (
                    <button
                      key={registro.id}
                      type="button"
                      onClick={() => alternarMonto(registro)}
                      className={[
                        "rounded-full border px-2.5 py-1 text-[11px] font-semibold transition",
                        registro.activo === false
                          ? "border-[var(--borde)] text-[var(--texto-tenue)] line-through"
                          : "border-[var(--primario)]/30 bg-[var(--primario-suave)] text-[var(--primario-fuerte)]",
                      ].join(" ")}
                      title={
                        registro.activo === false
                          ? "Activar monto"
                          : "Desactivar monto"
                      }
                    >
                      {formatearVes(registro.monto)}
                    </button>
                  ))}
                </div>

                <div className="mt-2 flex gap-2">
                  <Entrada
                    type="number"
                    min="0"
                    step="0.01"
                    value={montosNuevos[operador.id] || ""}
                    onChange={(evento) =>
                      setMontosNuevos((actual) => ({
                        ...actual,
                        [operador.id]: evento.target.value,
                      }))
                    }
                    placeholder="Nuevo monto"
                    className="h-9 max-w-40 text-xs"
                  />
                  <Boton
                    variante="secundario"
                    tamano="sm"
                    onClick={() => agregarMonto(operador.id)}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Monto
                  </Boton>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </SeccionConfiguracion>
  );
}
