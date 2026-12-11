"use client";

import { useEffect, useState } from "react";
import {
  Camera,
  Database,
  Download,
  HardDrive,
  MonitorSmartphone,
  Play,
  RefreshCw,
  ScanText,
  Trash2,
  Volume2,
} from "lucide-react";
import { toast } from "sonner";
import { useVoz } from "@/context/VozContext";
import { CLAVES_AJUSTES } from "@/lib/utilidades/constantes";
import {
  VOCES_OFFLINE,
  VOZ_OFFLINE_POR_DEFECTO,
  borrarVoz,
  descargarVoz,
  listarVocesOffline,
  ttsOfflineSoportado,
  vozDescargada,
} from "@/lib/voz/ttsOffline";
import {
  RECURSOS_OCR,
  borrarRecursosOcr,
  descargarRecursosOcr,
  estadoRecursosOcr,
  ocrSoportado,
} from "@/lib/ocr/ocrTicket";
import { auditarCacheApp } from "@/lib/cacheApp";
import Alerta from "@/components/ui/Alerta";
import Boton from "@/components/ui/Boton";
import Etiqueta from "@/components/ui/Etiqueta";

function formatearTamano(bytes) {
  const valor = Number(bytes) || 0;
  if (valor < 1024) return `${valor} B`;
  if (valor < 1024 * 1024) return `${(valor / 1024).toFixed(1)} KB`;
  if (valor < 1024 * 1024 * 1024) {
    return `${(valor / (1024 * 1024)).toFixed(1)} MB`;
  }
  return `${(valor / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function Barra({ progreso }) {
  return (
    <div className="mt-2 h-2 overflow-hidden rounded-full bg-[var(--superficie-3)]">
      <div
        className="h-full rounded-full bg-[var(--primario)] transition-all duration-300"
        style={{ width: `${Math.round(Math.min(1, Math.max(0, progreso)) * 100)}%` }}
      />
    </div>
  );
}

export default function RecursosDescargados() {
  const { config, hablar, estadoDescarga } = useVoz();
  const [voces, setVoces] = useState(VOCES_OFFLINE);
  const [descargadas, setDescargadas] = useState([]);
  const [ocr, setOcr] = useState(null);
  const [cacheApp, setCacheApp] = useState(null);
  const [almacenamiento, setAlmacenamiento] = useState(null);
  const [persistente, setPersistente] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [descargaVoz, setDescargaVoz] = useState(null);
  const [ocrTrabajando, setOcrTrabajando] = useState(false);
  const [ocrProgreso, setOcrProgreso] = useState(0);
  const [error, setError] = useState("");

  const vozSeleccionada = config.vozOfflineId || VOZ_OFFLINE_POR_DEFECTO;

  async function cargarTodo() {
    setCargando(true);
    setError("");
    try {
      const lista = await listarVocesOffline();
      setVoces(lista);
      const estados = await Promise.all(
        lista.map(async (voz) => ({
          id: voz.id,
          descargada: await vozDescargada(voz.id),
        }))
      );
      setDescargadas(estados.filter((item) => item.descargada).map((item) => item.id));
      setOcr(await estadoRecursosOcr());
      try {
        setCacheApp(await auditarCacheApp());
      } catch {
        setCacheApp(null);
      }
      if (typeof navigator !== "undefined" && navigator.storage?.estimate) {
        const estimacion = await navigator.storage.estimate();
        setAlmacenamiento(estimacion);
      }
      if (typeof navigator !== "undefined" && navigator.storage?.persisted) {
        setPersistente(await navigator.storage.persisted());
      }
    } catch {
      setError("No se pudieron leer los recursos descargados.");
    } finally {
      setCargando(false);
    }
  }

  useEffect(() => {
    void cargarTodo();
  }, []);

  useEffect(() => {
    if (estadoDescarga.estado === "lista" || estadoDescarga.estado === "error") {
      void cargarTodo();
    }
  }, [estadoDescarga.estado]);

  async function descargarVozPiper(voz) {
    if (!ttsOfflineSoportado()) {
      toast.error("Este navegador no permite guardar la voz neuronal.");
      return;
    }
    setDescargaVoz({ id: voz.id, progreso: 0 });
    try {
      await descargarVoz(voz.id, (info) => {
        const total = Number(info?.total) || 0;
        const cargado = Number(info?.loaded) || 0;
        setDescargaVoz({
          id: voz.id,
          progreso: total > 0 ? Math.min(1, cargado / total) : 0,
        });
      });
      toast.success(`Voz descargada: ${voz.etiqueta}`);
      await cargarTodo();
    } catch {
      toast.error("No se pudo descargar la voz. Revisa tu conexión.");
    } finally {
      setDescargaVoz(null);
    }
  }

  async function borrarVozPiper(voz) {
    try {
      await borrarVoz(voz.id);
      toast.success("Voz eliminada del dispositivo.");
      await cargarTodo();
    } catch {
      toast.error("No se pudo borrar la voz.");
    }
  }

  async function probarVozPiper(voz) {
    if (!descargadas.includes(voz.id)) {
      toast.info("Descarga primero esta voz para probarla.");
      return;
    }
    await hablar(`Hola. Esta es la voz ${voz.etiqueta} de InventaVen.`, {
      forzar: true,
      motor: "piper",
      voiceId: voz.id,
      offline: true,
    });
  }

  async function descargarOcr() {
    setOcrTrabajando(true);
    setOcrProgreso(0);
    setError("");
    try {
      const resultado = await descargarRecursosOcr((info) => {
        setOcrProgreso(Number(info?.progreso) || 0);
      });
      if (!resultado.ok) {
        setError(resultado.motivo || "No se pudo descargar el OCR.");
        return;
      }
      toast.success(`OCR descargado (${formatearTamano(resultado.bytes)}).`);
      setOcr(await estadoRecursosOcr());
    } catch (err) {
      setError(err?.message || "No se pudo descargar el OCR.");
    } finally {
      setOcrTrabajando(false);
    }
  }

  async function borrarOcr() {
    try {
      await borrarRecursosOcr();
      toast.success("Recursos de OCR eliminados.");
      setOcr(await estadoRecursosOcr());
    } catch {
      toast.error("No se pudieron borrar los recursos de OCR.");
    }
  }

  async function solicitarPersistencia() {
    try {
      const concedido = await navigator.storage?.persist?.();
      setPersistente(Boolean(concedido));
    } catch {
      setPersistente(false);
    }
  }

  const camaraDisponible =
    typeof navigator !== "undefined" && Boolean(navigator.mediaDevices);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[11px] text-[var(--texto-suave)]">
          Estos recursos viven en este dispositivo y no se borran al apagarlo.
        </p>
        <Boton variante="fantasma" tamano="sm" onClick={() => void cargarTodo()} cargando={cargando}>
          <RefreshCw className="h-3.5 w-3.5" />
          Actualizar
        </Boton>
      </div>

      {error ? <Alerta tipo="error">{error}</Alerta> : null}

      <div className="rounded-xl border border-[var(--borde)] bg-[var(--superficie-2)] p-3">
        <div className="flex items-center gap-2">
          <Volume2 className="h-4 w-4 text-[var(--primario)]" />
          <p className="text-sm font-semibold">Voces neuronales (Piper)</p>
          <Etiqueta variante={ttsOfflineSoportado() ? "info" : "advertencia"}>
            {ttsOfflineSoportado() ? "Compatibles" : "No disponibles"}
          </Etiqueta>
        </div>
        <p className="mt-1 text-[11px] text-[var(--texto-suave)]">
          El motor es local; usa CPU y no requiere internet después de descargar.
          {persistente === true
            ? " Almacenamiento persistente concedido."
            : persistente === false
              ? " El navegador podría liberar espacio si se llena."
              : ""}
        </p>
        {persistente === false ? (
          <div className="mt-2">
            <Boton variante="secundario" tamano="sm" onClick={() => void solicitarPersistencia()}>
              Solicitar almacenamiento persistente
            </Boton>
          </div>
        ) : null}

        <div className="mt-3 divide-y divide-[var(--borde)]">
          {voces.map((voz) => {
            const disponible = descargadas.includes(voz.id);
            const descargando = descargaVoz?.id === voz.id;
            return (
              <div key={voz.id} className="flex flex-col gap-2 py-2.5 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="truncate text-xs font-semibold">{voz.etiqueta}</p>
                    <Etiqueta variante={disponible ? "exito" : "neutra"}>
                      {disponible ? "Descargada" : "No descargada"}
                    </Etiqueta>
                    {voz.id === vozSeleccionada ? (
                      <Etiqueta variante="info">En uso</Etiqueta>
                    ) : null}
                  </div>
                  <p className="mt-0.5 text-[10px] text-[var(--texto-suave)]">
                    {voz.region || "Español"} · {voz.calidad || "calidad media"}
                    {voz.tamanoMb ? ` · ${voz.tamanoMb} MB` : ""}
                  </p>
                  {descargando ? <Barra progreso={descargaVoz.progreso} /> : null}
                </div>
                <div className="flex shrink-0 gap-1.5">
                  {disponible ? (
                    <>
                      <Boton variante="secundario" tamano="sm" onClick={() => void probarVozPiper(voz)}>
                        <Play className="h-3.5 w-3.5" />
                        Probar
                      </Boton>
                      <Boton
                        variante="fantasma"
                        tamano="sm"
                        onClick={() => void borrarVozPiper(voz)}
                        disabled={descargando}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Borrar
                      </Boton>
                    </>
                  ) : (
                    <Boton
                      variante="secundario"
                      tamano="sm"
                      onClick={() => void descargarVozPiper(voz)}
                      cargando={descargando}
                      disabled={!ttsOfflineSoportado()}
                    >
                      <Download className="h-3.5 w-3.5" />
                      Descargar
                    </Boton>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="rounded-xl border border-[var(--borde)] bg-[var(--superficie-2)] p-3">
        <div className="flex items-center gap-2">
          <ScanText className="h-4 w-4 text-[var(--primario)]" />
          <p className="text-sm font-semibold">OCR para tickets</p>
          <Etiqueta variante={ocr?.descargado ? "exito" : "neutra"}>
            {ocr?.descargado ? "Descargado" : "No descargado"}
          </Etiqueta>
        </div>
        <p className="mt-1 text-[11px] text-[var(--texto-suave)]">
          Lee fotos de tickets en español. Usa CPU y puede tardar en teléfonos.
          {ocr?.bytes ? ` Ocupa ${formatearTamano(ocr.bytes)}.` : ""}
        </p>
        {!ocrSoportado() ? (
          <p className="mt-2 text-[11px] text-[var(--advertencia)]">
            Este navegador no permite OCR local.
          </p>
        ) : null}
        {ocrTrabajando ? <Barra progreso={ocrProgreso} /> : null}
        <div className="mt-2 flex flex-wrap gap-2">
          <Boton
            variante="secundario"
            tamano="sm"
            onClick={() => void descargarOcr()}
            cargando={ocrTrabajando}
            disabled={!ocrSoportado() || ocr?.descargado}
          >
            <Download className="h-3.5 w-3.5" />
            {ocr?.descargado ? "OCR listo" : "Descargar OCR"}
          </Boton>
          <Boton variante="fantasma" tamano="sm" onClick={() => void borrarOcr()} disabled={!ocr?.descargado}>
            <Trash2 className="h-3.5 w-3.5" />
            Borrar OCR
          </Boton>
          <span className="text-[10px] text-[var(--texto-tenue)]">
            {ocr?.archivos || 0}/{RECURSOS_OCR.length} archivos
          </span>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl border border-[var(--borde)] bg-[var(--superficie-2)] p-3">
          <div className="flex items-center gap-2">
            <Camera className="h-4 w-4 text-[var(--info)]" />
            <p className="text-xs font-semibold">Escáner de códigos</p>
          </div>
          <p className="mt-1 text-[11px] text-[var(--texto-suave)]">
            Librería incluida en la app y cacheada; no descarga modelos pesados.
            {camaraDisponible ? " Cámara disponible." : " Cámara no disponible en este navegador."}
          </p>
        </div>
        <div className="rounded-xl border border-[var(--borde)] bg-[var(--superficie-2)] p-3">
          <div className="flex items-center gap-2">
            <Database className="h-4 w-4 text-[var(--primario)]" />
            <p className="text-xs font-semibold">Pantallas sin conexión</p>
          </div>
          <p className="mt-1 text-[11px] text-[var(--texto-suave)]">
            {cacheApp
              ? `${cacheApp.rutasGuardadas || 0}/${cacheApp.rutasTotales || 0} rutas guardadas.`
              : "Revisando caché..."}
          </p>
        </div>
        <div className="rounded-xl border border-[var(--borde)] bg-[var(--superficie-2)] p-3 sm:col-span-2">
          <div className="flex items-center gap-2">
            <HardDrive className="h-4 w-4 text-[var(--info)]" />
            <p className="text-xs font-semibold">Almacenamiento del dispositivo</p>
          </div>
          <p className="mt-1 text-[11px] text-[var(--texto-suave)]">
            {almacenamiento
              ? `Usado ${formatearTamano(almacenamiento.usage)} de ${formatearTamano(almacenamiento.quota)}.`
              : "El navegador no informa el espacio usado."}
          </p>
          <p className="mt-1 flex items-center gap-1.5 text-[10px] text-[var(--texto-tenue)]">
            <MonitorSmartphone className="h-3.5 w-3.5" />
            Los recursos son por navegador y por dispositivo.
          </p>
        </div>
      </div>
    </div>
  );
}
