"use client";

import { Accessibility } from "lucide-react";
import { db } from "@/lib/db/baseDatos";
import { CLAVES_AJUSTES } from "@/lib/utilidades/constantes";
import { aplicarModoAccesible, modoAccesibleActivo } from "@/lib/utilidades/accesibilidad";
import { useVoz } from "@/context/VozContext";
import {
  VOCES_OFFLINE,
  VOZ_OFFLINE_POR_DEFECTO,
  borrarVoz,
  ttsOfflineSoportado,
  vozDescargada,
} from "@/lib/voz/ttsOffline";
import SeccionConfiguracion from "@/components/modules/configuracion/SeccionConfiguracion";
import Boton from "@/components/ui/Boton";
import BotonAyuda from "@/components/ui/BotonAyuda";
import Interruptor from "@/components/ui/Interruptor";
import Selector from "@/components/ui/Selector";
import { useEffect, useState } from "react";

const VELOCIDADES = [
  { valor: 0.85, etiqueta: "Lenta" },
  { valor: 1, etiqueta: "Normal" },
  { valor: 1.15, etiqueta: "Rápida" },
];

const VOLUMENES = [
  { valor: 0.6, etiqueta: "Bajo" },
  { valor: 0.85, etiqueta: "Medio" },
  { valor: 1, etiqueta: "Alto" },
];

export default function ConfiguracionAccesibilidad({ abierto, onAlternar }) {
  const { config, hablar, leerPantalla, prepararVozOffline, estadoDescarga } =
    useVoz();
  const [letrasGrandes, setLetrasGrandes] = useState(false);
  const [vozLista, setVozLista] = useState(false);
  const vozOfflineId = config.vozOfflineId || VOZ_OFFLINE_POR_DEFECTO;

  useEffect(() => {
    let vivo = true;
    void (async () => {
      try {
        const fila = await db?.ajustes?.get(CLAVES_AJUSTES.MODO_ACCESIBLE);
        if (vivo) setLetrasGrandes(modoAccesibleActivo(fila?.valor));
      } catch {
        // Sin base local no cambia el estado visual.
      }
    })();
    return () => {
      vivo = false;
    };
  }, []);

  useEffect(() => {
    let vivo = true;
    void (async () => {
      try {
        const lista = await vozDescargada(vozOfflineId);
        if (vivo) setVozLista(lista);
      } catch {
        if (vivo) setVozLista(false);
      }
    })();
    return () => {
      vivo = false;
    };
  }, [vozOfflineId, estadoDescarga.estado]);

  async function guardarValor(clave, valor) {
    try {
      await db.ajustes.put({ clave, valor });
      window.dispatchEvent(new Event("inventaven-ajustes"));
    } catch {
      // Sin base local no se persiste la preferencia.
    }
  }

  async function alternarVoz() {
    await guardarValor(CLAVES_AJUSTES.VOZ_ACTIVA, config.activa !== true);
  }

  async function alternarAcciones() {
    await guardarValor(
      CLAVES_AJUSTES.VOZ_NARRAR_ACCIONES,
      !(config.narrarAcciones ?? false)
    );
  }

  async function alternarPantalla() {
    await guardarValor(
      CLAVES_AJUSTES.VOZ_NARRAR_PANTALLA,
      !(config.narrarPantalla ?? false)
    );
  }

  async function probarVoz() {
    await hablar("Hola, InventaVen. La voz de accesibilidad está activa.", {
      forzar: true,
    });
  }

  async function descargarVozSeleccionada() {
    const ok = await prepararVozOffline?.(vozOfflineId);
    if (ok) setVozLista(true);
  }

  async function eliminarVozSeleccionada() {
    try {
      await borrarVoz(vozOfflineId);
      setVozLista(false);
    } catch {
      // La voz no se pudo eliminar; se mantiene el estado visual.
    }
  }

  async function escucharPantalla() {
    await leerPantalla();
  }

  async function alternarLetras() {
    const nuevo = !letrasGrandes;
    setLetrasGrandes(nuevo);
    aplicarModoAccesible(nuevo);
    try {
      await db.ajustes.put({ clave: CLAVES_AJUSTES.MODO_ACCESIBLE, valor: nuevo });
      window.dispatchEvent(new Event("inventaven-ajustes"));
    } catch {
      setLetrasGrandes(!nuevo);
      aplicarModoAccesible(!nuevo);
    }
  }

  return (
    <SeccionConfiguracion
      id="accesibilidad"
      abierto={abierto}
      onAlternar={onAlternar}
      icono={Accessibility}
      titulo="Accesibilidad"
      descripcion="Voz, letras grandes y apoyo para personas con discapacidad."
      tono="violeta"
    >
      <div className="space-y-4">
        <Interruptor
          activo={config.activa === true}
          onCambio={() => void alternarVoz()}
          etiqueta="Voz de la aplicación"
          descripcion="Activa el asistente, los avisos y la lectura de pantalla."
        />

        {config.activa === true ? (
          <>
            <Interruptor
              activo={config.narrarAcciones === true}
              disabled={config.activa !== true}
              onCambio={() => void alternarAcciones()}
              etiqueta="Narrar cada acción"
              descripcion="Lee en voz alta los avisos y confirmaciones de lo que ocurre."
            />
            <Interruptor
              activo={config.narrarPantalla === true}
              disabled={config.activa !== true}
              onCambio={() => void alternarPantalla()}
              etiqueta="Narrar pantalla al navegar"
              descripcion="Lee el título y las secciones al entrar a cada pantalla."
            />
          </>
        ) : null}

        <div className="space-y-3 rounded-xl border border-[var(--borde)] bg-[var(--superficie-2)] p-3">
          <div>
            <p className="text-sm font-semibold">Voz del cliente (POS)</p>
            <p className="text-[11px] text-[var(--texto-suave)]">
              El asistente del punto de venta responde en voz alta sin depender
              de la voz general de la aplicación.
            </p>
          </div>
          <Interruptor
            activo={config.vozCliente !== false}
            onCambio={() =>
              void guardarValor(
                CLAVES_AJUSTES.VOZ_CLIENTE,
                config.vozCliente === false
              )
            }
            etiqueta="Asistente del POS en voz alta"
            descripcion="Responde siempre en voz alta al cobrar por voz."
          />
          <Interruptor
            activo={config.vozOffline !== false}
            onCambio={() =>
              void guardarValor(
                CLAVES_AJUSTES.VOZ_OFFLINE,
                config.vozOffline === false
              )
            }
            etiqueta="Usar voz neuronal sin internet"
            descripcion="Reproduce una voz más natural descargada en el equipo; si no está disponible usa la del navegador."
          />

          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--texto-suave)]">
              Voz neuronal
            </p>
            <Selector
              className="mt-2"
              value={vozOfflineId}
              onChange={(evento) =>
                void guardarValor(
                  CLAVES_AJUSTES.VOZ_OFFLINE_ID,
                  evento.target.value
                )
              }
            >
              {VOCES_OFFLINE.map((voz) => (
                <option key={voz.id} value={voz.id}>
                  {voz.etiqueta}
                  {voz.recomendada ? " (recomendada)" : ""}
                </option>
              ))}
            </Selector>
            <p className="mt-2 text-[11px] text-[var(--texto-suave)]">
              {ttsOfflineSoportado()
                ? vozLista
                  ? "Descargada y lista para usar sin internet."
                  : "No descargada. Descárgala una vez para usarla sin internet."
                : "Este navegador no permite guardar la voz offline."}
              {estadoDescarga.estado === "descargando"
                ? ` Descargando: ${Math.round(
                    (Number(estadoDescarga.progreso) || 0) * 100
                  )}%.`
                : ""}
            </p>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <Boton
                onClick={() => void descargarVozSeleccionada()}
                cargando={estadoDescarga.estado === "descargando"}
                disabled={!ttsOfflineSoportado()}
              >
                Descargar voz
              </Boton>
              <Boton
                variante="secundario"
                onClick={() => void eliminarVozSeleccionada()}
                disabled={!vozLista || estadoDescarga.estado === "descargando"}
              >
                Borrar voz
              </Boton>
            </div>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-[var(--borde)] bg-[var(--superficie-2)] p-3">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--texto-suave)]">
              Velocidad de voz
            </p>
            <BotonAyuda clave="Velocidad de voz" />
            <Selector
              className="mt-2"
              value={String(config.velocidad ?? 1)}
              onChange={(evento) =>
                void guardarValor(CLAVES_AJUSTES.VOZ_VELOCIDAD, Number(evento.target.value))
              }
            >
              {VELOCIDADES.map((opcion) => (
                <option key={opcion.valor} value={String(opcion.valor)}>
                  {opcion.etiqueta}
                </option>
              ))}
            </Selector>
          </div>
          <div className="rounded-xl border border-[var(--borde)] bg-[var(--superficie-2)] p-3">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--texto-suave)]">
              Volumen de voz
            </p>
            <BotonAyuda clave="Volumen de voz" />
            <Selector
              className="mt-2"
              value={String(config.volumen ?? 1)}
              onChange={(evento) =>
                void guardarValor(CLAVES_AJUSTES.VOZ_VOLUMEN, Number(evento.target.value))
              }
            >
              {VOLUMENES.map((opcion) => (
                <option key={opcion.valor} value={String(opcion.valor)}>
                  {opcion.etiqueta}
                </option>
              ))}
            </Selector>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <Boton onClick={() => void probarVoz()} ayudaClave="Probar voz">Probar voz</Boton>
          <Boton variante="secundario" onClick={() => void escucharPantalla()} ayudaClave="Escuchar pantalla">
            Escuchar pantalla
          </Boton>
        </div>

        <div className="flex items-center justify-between rounded-xl bg-[var(--superficie-2)] px-3 py-2">
          <div>
            <p className="text-sm font-semibold">Letras grandes</p>
            <p className="text-[11px] text-[var(--texto-suave)]">
              Aumento visual del texto.
            </p>
            <BotonAyuda clave="Letras grandes" />
          </div>
          <Interruptor
            activo={letrasGrandes}
            onCambio={() => void alternarLetras()}
            etiqueta=""
            descripcion=""
          />
        </div>
      </div>
    </SeccionConfiguracion>
  );
}
