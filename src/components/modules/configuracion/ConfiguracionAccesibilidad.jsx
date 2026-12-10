"use client";

import { Accessibility } from "lucide-react";
import { db } from "@/lib/db/baseDatos";
import { CLAVES_AJUSTES } from "@/lib/utilidades/constantes";
import { aplicarModoAccesible, modoAccesibleActivo } from "@/lib/utilidades/accesibilidad";
import { useVoz } from "@/context/VozContext";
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
  const { config, hablar, leerPantalla } = useVoz();
  const [letrasGrandes, setLetrasGrandes] = useState(false);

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
