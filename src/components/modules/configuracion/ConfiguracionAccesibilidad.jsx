"use client";

import {
  Accessibility,
  Cpu,
  Download,
  Gauge,
  MonitorSpeaker,
  Play,
  ShieldCheck,
  Trash2,
  TriangleAlert,
  Volume2,
  Wifi,
} from "lucide-react";
import { db } from "@/lib/db/baseDatos";
import { CLAVES_AJUSTES } from "@/lib/utilidades/constantes";
import { aplicarModoAccesible, modoAccesibleActivo } from "@/lib/utilidades/accesibilidad";
import { useVoz } from "@/context/VozContext";
import {
  VOCES_OFFLINE,
  VOZ_OFFLINE_POR_DEFECTO,
  borrarVoz,
  listarVocesOffline,
  ttsOfflineSoportado,
  vozDescargada,
} from "@/lib/voz/ttsOffline";
import { listarVocesNavegador } from "@/lib/voz/sintesisVoz";
import SeccionConfiguracion from "@/components/modules/configuracion/SeccionConfiguracion";
import Alerta from "@/components/ui/Alerta";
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

const MOTORES = [
  { valor: "auto", etiqueta: "Automático (recomendado)" },
  { valor: "piper", etiqueta: "Neuronal local (Piper)" },
  { valor: "navegador", etiqueta: "Voces del navegador" },
  { valor: "ninguno", etiqueta: "Sin voz" },
];

function formatearMb(valor) {
  const numero = Number(valor) || 0;
  return numero >= 10 ? `${Math.round(numero)} MB` : `${numero.toFixed(1)} MB`;
}

function BarraProgreso({ progreso, estado }) {
  const porcentaje = Math.round(Math.min(1, Math.max(0, Number(progreso) || 0)) * 100);
  return (
    <div className="mt-2">
      <div className="h-2 overflow-hidden rounded-full bg-[var(--superficie-3)]">
        <div
          className={[
            "h-full rounded-full transition-all duration-300",
            estado === "error" ? "bg-[var(--peligro)]" : "bg-[var(--primario)]",
          ].join(" ")}
          style={{ width: `${porcentaje}%` }}
        />
      </div>
      <div className="mt-1 flex items-center justify-between text-[10px] text-[var(--texto-suave)]">
        <span>
          {estado === "descargando"
            ? "Descargando..."
            : estado === "error"
              ? "Falló la descarga"
              : estado === "lista"
                ? "Descarga completa"
                : "Listo para descargar"}
        </span>
        <span>{porcentaje}%</span>
      </div>
    </div>
  );
}

export default function ConfiguracionAccesibilidad({ abierto, onAlternar }) {
  const {
    config,
    hablar,
    leerPantalla,
    prepararVozOffline,
    calentarVoz,
    estadoDescarga,
  } = useVoz();
  const [letrasGrandes, setLetrasGrandes] = useState(false);
  const [vozLista, setVozLista] = useState(false);
  const [vocesPiper, setVocesPiper] = useState(VOCES_OFFLINE);
  const [vocesNavegador, setVocesNavegador] = useState([]);
  const [persistencia, setPersistencia] = useState(null);
  const [probando, setProbando] = useState(false);
  const [montado, setMontado] = useState(false);
  const vozOfflineId = config.vozOfflineId || VOZ_OFFLINE_POR_DEFECTO;
  const motor = config.motor || "auto";
  const usaPiper = motor === "auto" || motor === "piper";
  const usaNavegador = motor === "auto" || motor === "navegador";
  const vozSeleccionada =
    vocesPiper.find((voz) => voz.id === vozOfflineId) ||
    VOCES_OFFLINE.find((voz) => voz.id === vozOfflineId) ||
    null;
  const esBrave =
    montado && /Brave/i.test(navigator.userAgent || "");
  const soportePiper = montado && ttsOfflineSoportado();
  const soporteNavegador =
    montado && typeof window !== "undefined" &&
    typeof window.speechSynthesis !== "undefined";

  useEffect(() => {
    setMontado(true);
  }, []);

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
    void listarVocesOffline().then((lista) => {
      if (vivo) setVocesPiper(lista);
    });
    return () => {
      vivo = false;
    };
  }, []);

  useEffect(() => {
    function cargarVoces() {
      setVocesNavegador(listarVocesNavegador());
    }
    cargarVoces();
    if (typeof window !== "undefined" && window.speechSynthesis) {
      window.speechSynthesis.addEventListener?.("voiceschanged", cargarVoces);
    }
    return () => {
      if (typeof window !== "undefined" && window.speechSynthesis) {
        window.speechSynthesis.removeEventListener?.(
          "voiceschanged",
          cargarVoces
        );
      }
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

  useEffect(() => {
    let vivo = true;
    void (async () => {
      try {
        if (typeof navigator !== "undefined" && navigator.storage?.persisted) {
          const concedido = await navigator.storage.persisted();
          if (vivo) setPersistencia(concedido);
        }
      } catch {
        if (vivo) setPersistencia(null);
      }
    })();
    return () => {
      vivo = false;
    };
  }, [vozLista]);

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

  async function probarVozActual() {
    setProbando(true);
    try {
      await hablar("Hola, InventaVen. La voz de accesibilidad está activa.", {
        forzar: true,
      });
    } finally {
      setProbando(false);
    }
  }

  async function probarVozPiper(voz) {
    if (!voz?.id) return;
    setProbando(true);
    try {
      const descargada = await prepararVozOffline?.(voz.id);
      if (!descargada) return;
      await guardarValor(CLAVES_AJUSTES.VOZ_OFFLINE_ID, voz.id);
      setVozLista(true);
      await hablar(
        `Hola. Esta es la voz ${voz.etiqueta} de InventaVen.`,
        {
          forzar: true,
          offline: true,
          motor: "piper",
          voiceId: voz.id,
        }
      );
    } finally {
      setProbando(false);
    }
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

  async function probarVozNavegador() {
    setProbando(true);
    try {
      await hablar(
        "Hola. Esta es una voz del navegador para InventaVen.",
        { forzar: true, motor: "navegador" }
      );
    } finally {
      setProbando(false);
    }
  }

  async function solicitarPersistencia() {
    try {
      const concedido = await navigator.storage?.persist?.();
      setPersistencia(Boolean(concedido));
    } catch {
      setPersistencia(false);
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

  const descargandoSeleccionada =
    estadoDescarga.estado === "descargando" &&
    estadoDescarga.vozId === vozOfflineId;

  return (
    <SeccionConfiguracion
      id="accesibilidad"
      abierto={abierto}
      onAlternar={onAlternar}
      icono={Accessibility}
      titulo="Accesibilidad y voz"
      descripcion="Elige cómo habla la app, descarga voces y revisa la compatibilidad."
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

          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--texto-suave)]">
              Motor de voz
            </p>
            <Selector
              className="mt-2"
              value={motor}
              onChange={(evento) =>
                void guardarValor(CLAVES_AJUSTES.VOZ_MOTOR, evento.target.value)
              }
            >
              {MOTORES.map((opcion) => (
                <option key={opcion.valor} value={opcion.valor}>
                  {opcion.etiqueta}
                </option>
              ))}
            </Selector>
            <p className="mt-2 text-[11px] text-[var(--texto-suave)]">
              Automático usa la voz neuronal local si está descargada; si no,
              usa la voz del navegador. Nunca descarga automáticamente.
            </p>
          </div>

          <Interruptor
            activo={config.vozOffline !== false}
            disabled={!usaPiper}
            onCambio={() =>
              void guardarValor(
                CLAVES_AJUSTES.VOZ_OFFLINE,
                config.vozOffline === false
              )
            }
            etiqueta="Usar voz neuronal sin internet"
            descripcion="Reproduce una voz más natural descargada en el equipo; si no está disponible usa la del navegador."
          />

          {usaPiper ? (
            <div className="rounded-xl border border-[var(--borde)] bg-[var(--superficie)] p-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--texto-suave)]">
                    Voz neuronal local
                  </p>
                  <p className="mt-1 text-[11px] text-[var(--texto-suave)]">
                    Se ejecuta en este dispositivo con CPU. No usa servidores ni
                    cuesta dinero.
                  </p>
                </div>
                <Cpu className="h-4 w-4 shrink-0 text-[var(--primario)]" />
              </div>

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
                {vocesPiper.map((voz) => (
                  <option key={voz.id} value={voz.id}>
                    {voz.etiqueta}
                    {voz.calidad ? ` · ${voz.calidad}` : ""}
                    {voz.tamanoMb ? ` · ${formatearMb(voz.tamanoMb)}` : ""}
                    {voz.recomendada ? " (recomendada)" : ""}
                  </option>
                ))}
              </Selector>

              <p className="mt-2 text-[11px] text-[var(--texto-suave)]">
                {!soportePiper
                  ? "Este navegador no permite guardar la voz offline. Puedes usar las voces del navegador."
                  : descargandoSeleccionada
                    ? "Descargando la voz neuronal..."
                    : vozLista
                      ? "Descargada y lista para usar sin internet."
                      : "No descargada. Descárgala una vez para usarla sin internet."}
              </p>

              {(descargandoSeleccionada ||
                (estadoDescarga.estado === "error" &&
                  estadoDescarga.vozId === vozOfflineId)) && (
                <BarraProgreso
                  progreso={estadoDescarga.progreso}
                  estado={estadoDescarga.estado}
                />
              )}

              <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                <Boton
                  onClick={() => void descargarVozSeleccionada()}
                  cargando={descargandoSeleccionada}
                  disabled={!soportePiper || !usaPiper}
                >
                  <Download className="h-4 w-4" />
                  Descargar
                </Boton>
                <Boton
                  variante="secundario"
                  onClick={() => void probarVozPiper(vozSeleccionada)}
                  cargando={probando}
                  disabled={!soportePiper || !usaPiper}
                >
                  <Play className="h-4 w-4" />
                  Probar
                </Boton>
                <Boton
                  variante="secundario"
                  onClick={() => void eliminarVozSeleccionada()}
                  disabled={!vozLista || descargandoSeleccionada}
                >
                  <Trash2 className="h-4 w-4" />
                  Borrar
                </Boton>
                <Boton
                  variante="secundario"
                  onClick={() => void calentarVoz?.()}
                  disabled={!vozLista}
                >
                  <Gauge className="h-4 w-4" />
                  Calentar
                </Boton>
              </div>
              <p className="mt-2 text-[10px] text-[var(--texto-tenue)]">
                Calentar carga el modelo en memoria para que la primera
                respuesta sea más rápida.
              </p>
            </div>
          ) : null}

          {usaNavegador ? (
            <div className="rounded-xl border border-[var(--borde)] bg-[var(--superficie)] p-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--texto-suave)]">
                    Voz del navegador o sistema
                  </p>
                  <p className="mt-1 text-[11px] text-[var(--texto-suave)]">
                    Gratis y sin claves. En Android suele usar las voces de
                    Google; en Windows o Mac usa las voces instaladas.
                  </p>
                </div>
                <MonitorSpeaker className="h-4 w-4 shrink-0 text-[var(--info)]" />
              </div>
              <Selector
                className="mt-2"
                value={config.vozNavegadorUri || ""}
                onChange={(evento) =>
                  void guardarValor(
                    CLAVES_AJUSTES.VOZ_NAVEGADOR_URI,
                    evento.target.value
                  )
                }
                disabled={!soporteNavegador}
              >
                <option value="">Automática (recomendada)</option>
                {vocesNavegador.map((voz) => (
                  <option key={voz.uri} value={voz.uri}>
                    {voz.nombre} · {voz.idioma}
                    {voz.local ? " · local" : " · online"}
                  </option>
                ))}
              </Selector>
              <div className="mt-3 flex flex-wrap gap-2">
                <Boton
                  variante="secundario"
                  onClick={() => void probarVozNavegador()}
                  cargando={probando}
                  disabled={!soporteNavegador}
                >
                  <Play className="h-4 w-4" />
                  Probar voz del navegador
                </Boton>
              </div>
              {!soporteNavegador ? (
                <p className="mt-2 text-[11px] text-[var(--peligro)]">
                  Este navegador no permite síntesis de voz.
                </p>
              ) : vocesNavegador.length === 0 ? (
                <p className="mt-2 text-[11px] text-[var(--advertencia)]">
                  No se detectaron voces en español. Instala una voz de español
                  en tu sistema o usa Piper.
                </p>
              ) : null}
            </div>
          ) : null}

          {motor === "ninguno" ? (
            <Alerta tipo="advertencia" titulo="Voz desactivada">
              El asistente seguirá funcionando en pantalla, pero no hablará.
            </Alerta>
          ) : null}

          <Alerta tipo="info" titulo="Descarga y apagado">
            La voz neuronal se guarda en este dispositivo y no se borra al
            apagar la PC o el teléfono. Solo se elimina si borras los datos del
            sitio o la borras desde aquí.
          </Alerta>

          {persistencia === false ? (
            <Alerta tipo="advertencia" titulo="Almacenamiento no persistente">
              El navegador podría borrar la voz si se queda sin espacio.
              <div className="mt-2">
                <Boton variante="secundario" tamano="sm" onClick={() => void solicitarPersistencia()}>
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Solicitar almacenamiento persistente
                </Boton>
              </div>
            </Alerta>
          ) : persistencia === true ? (
            <p className="flex items-center gap-1.5 text-[10px] text-[var(--texto-suave)]">
              <ShieldCheck className="h-3.5 w-3.5 text-[var(--primario)]" />
              Almacenamiento persistente concedido.
            </p>
          ) : null}

          {esBrave ? (
            <Alerta tipo="advertencia" titulo="Brave y el micrófono">
              El reconocimiento de voz de Brave en Android puede fallar o
              tardar. Para dictar usa Chrome; el resto de la app funciona
              igual.
            </Alerta>
          ) : null}

          {!soportePiper ? (
            <p className="flex items-start gap-1.5 text-[10px] text-[var(--texto-suave)]">
              <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--advertencia)]" />
              Este navegador no permite almacenar la voz neuronal local. Las
              voces del navegador siguen disponibles.
            </p>
          ) : null}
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
          <Boton
            onClick={() => void probarVozActual()}
            ayudaClave="Probar voz"
            cargando={probando}
          >
            <Volume2 className="h-4 w-4" />
            Probar voz
          </Boton>
          <Boton
            variante="secundario"
            onClick={() => void escucharPantalla()}
            ayudaClave="Escuchar pantalla"
          >
            <Wifi className="h-4 w-4" />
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
