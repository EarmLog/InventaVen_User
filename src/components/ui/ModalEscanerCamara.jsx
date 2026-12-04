"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { Html5Qrcode } from "html5-qrcode";
import Modal from "@/components/ui/Modal";
import Boton from "@/components/ui/Boton";
import { reproducirPitidoExito } from "@/lib/utilidades/audio";
import { registrarEventoDiagnostico } from "@/lib/diagnostico/registro";
import { Camera, RefreshCw, Check, RotateCcw } from "lucide-react";

function describirErrorCamara(error) {
  const nombre = String(error?.name || "");
  const mensaje = String(error?.message || "").toLowerCase();

  if (nombre.includes("NotAllowed") || nombre.includes("Permission")) {
    return "El navegador bloqueó la cámara. Abre el candado de la barra de direcciones y permite el acceso, luego reintenta.";
  }
  if (nombre.includes("NotSupported")) {
    return "Este navegador no permite usar la cámara desde la web. Prueba con Chrome o Edge actualizado.";
  }
  if (nombre.includes("NotFound") || nombre.includes("DevicesNotFound")) {
    return "No se encontró una cámara conectada. Verifica la cámara integrada de tu laptop o conecta una cámara USB.";
  }
  if (nombre.includes("NotReadable") || nombre.includes("TrackStart")) {
    return "La cámara está siendo usada por otra aplicación (Zoom, Teams, Meet u otra pestaña). Ciérrala y reintenta.";
  }
  if (nombre.includes("Overconstrained")) {
    return "La cámara disponible no permite la configuración solicitada. Prueba con otra cámara o reintenta.";
  }
  if (nombre.includes("Security") || mensaje.includes("secure")) {
    return "El navegador bloqueó la cámara por seguridad. Usa HTTPS o abre la app desde localhost.";
  }
  return "No se pudo iniciar la cámara. Revisa los permisos del navegador e intenta de nuevo.";
}

export default function ModalEscanerCamara({ abierto, onCerrar, onScan }) {
  const idBase = useId();
  const idLector = `lector-camara-${idBase.replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const scannerRef = useRef(null);
  const camarasRef = useRef([]);
  const onScanRef = useRef(onScan);
  const onCerrarRef = useRef(onCerrar);
  const [camaras, setCamaras] = useState([]);
  const [indiceCamara, setIndiceCamara] = useState(0);
  const [intento, setIntento] = useState(0);
  const [cargando, setCargando] = useState(false);
  const [errorCamara, setErrorCamara] = useState("");
  const [codigoDetectado, setCodigoDetectado] = useState("");

  useEffect(() => {
    onScanRef.current = onScan;
    onCerrarRef.current = onCerrar;
  }, [onScan, onCerrar]);

  const detenerScanner = useCallback(async () => {
    const scanner = scannerRef.current;
    scannerRef.current = null;
    if (!scanner) return;
    try {
      await scanner.stop();
    } catch {
      // Si la cámara aún no terminó de iniciar, html5-qrcode puede rechazar stop().
    }
    try {
      scanner.clear();
    } catch {
      // El contenedor puede haberse desmontado al cerrar el modal.
    }
  }, []);

  useEffect(() => {
    if (!abierto) {
      detenerScanner();
      setCodigoDetectado("");
      setErrorCamara("");
      setCargando(false);
      return undefined;
    }

    if (codigoDetectado) return undefined;

    let activo = true;
    setCargando(true);
    setErrorCamara("");

    const html5QrCode = new Html5Qrcode(idLector);
    scannerRef.current = html5QrCode;

    const config = {
      fps: 10,
      qrbox: { width: 280, height: 180 },
      aspectRatio: 1.0,
      disableFlip: false,
      experimentalFeatures: { useBarCodeDetectorIfSupported: true },
    };

    const alDetectar = (decodedText) => {
      const codigo = String(decodedText || "").trim();
      if (!codigo || !activo) return;
      reproducirPitidoExito();
      setCodigoDetectado(codigo);
      setCargando(false);
      detenerScanner();
      registrarEventoDiagnostico({
        nivel: "info",
        origen: "escaner-camara",
        mensaje: "Código detectado con la cámara.",
        detalle: { longitud: codigo.length },
      });
    };

    const iniciar = async () => {
      try {
        if (typeof window !== "undefined" && !window.isSecureContext) {
          throw Object.assign(new Error("Contexto no seguro"), {
            name: "SecurityError",
          });
        }
        if (!navigator.mediaDevices?.getUserMedia) {
          throw Object.assign(new Error("getUserMedia no disponible"), {
            name: "NotSupportedError",
          });
        }

        let lista = camarasRef.current;
        if (!lista.length) {
          lista = await Html5Qrcode.getCameras().catch((error) => {
            registrarEventoDiagnostico({
              nivel: "advertencia",
              origen: "escaner-camara",
              mensaje: "No se pudieron enumerar las cámaras; se intentará abrir la cámara por defecto.",
              detalle: { error: describirErrorCamara(error) },
            });
            return [];
          });
          if (!activo) return;
          camarasRef.current = lista;
          setCamaras(lista);
        }

        const indice = Math.min(indiceCamara, Math.max(lista.length - 1, 0));
        const fuente = lista.length ? lista[indice].id : { facingMode: "environment" };

        try {
          await html5QrCode.start(fuente, config, alDetectar, () => {});
        } catch (errorInicio) {
          const nombre = String(errorInicio?.name || "");
          if (lista.length && nombre.includes("Overconstrained")) {
            await html5QrCode.start(
              { facingMode: "user" },
              config,
              alDetectar,
              () => {}
            );
          } else {
            throw errorInicio;
          }
        }

        if (!activo) {
          await detenerScanner();
          return;
        }
        setCargando(false);
        registrarEventoDiagnostico({
          nivel: "info",
          origen: "escaner-camara",
          mensaje: "Cámara iniciada correctamente.",
          detalle: { camaras: lista.length || 1 },
        });
      } catch (error) {
        if (!activo) return;
        const descripcion = describirErrorCamara(error);
        setErrorCamara(descripcion);
        setCargando(false);
        detenerScanner();
        registrarEventoDiagnostico({
          nivel: "error",
          origen: "escaner-camara",
          mensaje: descripcion,
          detalle: {
            nombre: error?.name || "Error",
            detalle: String(error?.message || "").slice(0, 300),
          },
        });
      }
    };

    iniciar();

    return () => {
      activo = false;
      detenerScanner();
    };
  }, [abierto, codigoDetectado, detenerScanner, idLector, indiceCamara, intento]);

  const cambiarCamara = () => {
    if (camaras.length > 1) {
      setIndiceCamara((actual) => (actual + 1) % camaras.length);
      return;
    }
    setIntento((actual) => actual + 1);
  };

  const reintentarEscaneo = () => {
    setCodigoDetectado("");
    setErrorCamara("");
    setIntento((actual) => actual + 1);
  };

  const confirmarCodigo = () => {
    if (!codigoDetectado) return;
    onScanRef.current?.(codigoDetectado);
    onCerrarRef.current?.();
  };

  const etiquetaCamara =
    camaras.length > 1
      ? `Cambiar cámara (${(indiceCamara % camaras.length) + 1}/${camaras.length})`
      : "Reintentar cámara";

  return (
    <Modal
      abierto={abierto}
      onCerrar={onCerrar}
      titulo="Escanear código de barras"
      descripcion="Usa la cámara integrada de tu laptop o la cámara de tu teléfono."
      ancho="sm"
    >
      <div className="space-y-4">
        {codigoDetectado ? (
          <div className="rounded-2xl bg-[var(--superficie-2)] border border-[var(--borde)] p-6 text-center space-y-4">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[var(--primario-suave)] text-[var(--primario-fuerte)]">
              <Check className="h-6 w-6" />
            </div>
            <div>
              <p className="text-xs font-semibold text-[var(--texto-suave)] uppercase tracking-wide">
                Código detectado con éxito
              </p>
              <p className="mt-2 font-mono text-2xl font-bold tracking-wider">{codigoDetectado}</p>
              <p className="mt-1 text-xs text-[var(--texto-suave)]">
                ¿Es correcto este código para agregarlo al producto?
              </p>
            </div>
            <div className="flex flex-col sm:flex-row gap-2 pt-2">
              <Boton
                type="button"
                variante="secundario"
                onClick={reintentarEscaneo}
                className="flex-1 bg-white text-slate-800 border border-slate-300 font-bold py-3 rounded-xl flex items-center justify-center gap-2"
              >
                <RotateCcw className="h-4 w-4" />
                Escanear de nuevo
              </Boton>
              <Boton
                type="button"
                variante="primario"
                onClick={confirmarCodigo}
                className="flex-1 font-bold py-3 rounded-xl flex items-center justify-center gap-2"
              >
                <Check className="h-4 w-4" />
                Sí, usar código
              </Boton>
            </div>
          </div>
        ) : (
          <>
            <div className="relative overflow-hidden rounded-2xl bg-black border border-[var(--borde)] aspect-square flex items-center justify-center shadow-inner">
              <div id={idLector} className="w-full h-full"></div>
              {cargando && (
                <div className="absolute inset-0 flex items-center justify-center bg-black/70 text-white text-xs font-semibold gap-2">
                  <div className="h-5 w-5 animate-spin rounded-full border-2 border-white border-t-transparent" />
                  Iniciando cámara...
                </div>
              )}
              {errorCamara && (
                <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/85 text-white p-4 text-center text-xs space-y-3">
                  <Camera className="h-7 w-7 text-red-300" />
                  <p className="text-red-200 font-semibold leading-relaxed">{errorCamara}</p>
                  <Boton
                    variante="secundario"
                    onClick={reintentarEscaneo}
                    className="bg-white text-black font-bold"
                  >
                    <RefreshCw className="h-4 w-4" />
                    Reintentar
                  </Boton>
                </div>
              )}
            </div>

            <p className="text-[11px] leading-relaxed text-[var(--texto-tenue)]">
              Si la cámara no abre, revisa el permiso de cámara en el candado de la barra de
              direcciones. En laptops con una sola cámara, el botón de cambiar cámara
              reintenta la conexión.
            </p>

            <div className="flex items-center justify-between gap-3 pt-1">
              <Boton
                type="button"
                variante="secundario"
                onClick={cambiarCamara}
                className="flex-1 bg-white hover:bg-slate-100 text-slate-900 border border-slate-300 font-bold py-3 rounded-xl shadow-sm flex items-center justify-center gap-2 text-xs"
              >
                <RefreshCw className="h-4 w-4" />
                {etiquetaCamara}
              </Boton>
              <Boton
                type="button"
                variante="secundario"
                onClick={onCerrar}
                className="bg-slate-200 hover:bg-slate-300 text-slate-800 font-bold py-3 px-5 rounded-xl shadow-sm text-xs"
              >
                Cerrar
              </Boton>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}
