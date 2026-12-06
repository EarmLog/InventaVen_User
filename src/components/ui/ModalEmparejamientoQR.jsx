"use client";

import { useEffect, useRef, useState } from "react";
import { CheckCircle2, RefreshCw, ShieldAlert, Smartphone, Wifi } from "lucide-react";
import Modal from "@/components/ui/Modal";
import Boton from "@/components/ui/Boton";
import Alerta from "@/components/ui/Alerta";
import { obtenerClienteSupabase } from "@/lib/supabase/cliente";
import { reproducirPitidoExito } from "@/lib/utilidades/audio";
import { registrarEventoDiagnostico } from "@/lib/diagnostico/registro";

export default function ModalEmparejamientoQR({
  abierto,
  onCerrar,
  onScan,
  cerrarAlEscanear = true,
  modo = "inventario",
}) {
  const [canalId, setCanalId] = useState("");
  const [origen, setOrigen] = useState("");
  const [origenSeguro, setOrigenSeguro] = useState(true);
  const [conectado, setConectado] = useState(false);
  const [estadoCanal, setEstadoCanal] = useState("conectando");
  const [errorCanal, setErrorCanal] = useState("");
  const [intento, setIntento] = useState(0);
  const [ultimoCodigo, setUltimoCodigo] = useState("");
  const [totalEscaneos, setTotalEscaneos] = useState(0);
  const modoEscaner = modo === "pos" ? "pos" : modo === "ticket" ? "ticket" : "inventario";
  const onScanRef = useRef(onScan);
  const onCerrarRef = useRef(onCerrar);
  const cerrarRef = useRef(cerrarAlEscanear);

  useEffect(() => {
    onScanRef.current = onScan;
    onCerrarRef.current = onCerrar;
    cerrarRef.current = cerrarAlEscanear;
  }, [onScan, onCerrar, cerrarAlEscanear]);

  useEffect(() => {
    if (!abierto) return undefined;
    const id = Math.random().toString(36).substring(2, 10);
    setCanalId(id);
    setConectado(false);
    setEstadoCanal("conectando");
    setErrorCanal("");
    setUltimoCodigo("");
    setTotalEscaneos(0);
    setOrigen(window.location.origin);
    setOrigenSeguro(window.isSecureContext);

    const supabase = obtenerClienteSupabase();
    const canal = supabase.channel(`scanner-${id}`);

    canal
      .on("broadcast", { event: "codigo-escaneado" }, ({ payload }) => {
        const codigo = String(payload?.codigo || "").trim();
        if (!codigo) return;
        setUltimoCodigo(codigo);
        setTotalEscaneos((total) => total + 1);
        reproducirPitidoExito();
        registrarEventoDiagnostico({
          nivel: "info",
          origen: "escaner-qr",
          mensaje: "Código recibido desde el teléfono.",
          detalle: { longitud: codigo.length, modo: modoEscaner },
        });
        onScanRef.current?.(codigo);
        if (cerrarRef.current) onCerrarRef.current?.();
      })
      .subscribe((status) => {
        if (status === "SUBSCRIBED") {
          setConectado(true);
          setEstadoCanal("listo");
          setErrorCanal("");
          return;
        }
        if (status === "CHANNEL_ERROR") {
          setConectado(false);
          setEstadoCanal("error");
          setErrorCanal(
            "No se pudo conectar con el servidor en tiempo real. Revisa internet y reintenta."
          );
          registrarEventoDiagnostico({
            nivel: "error",
            origen: "escaner-qr",
            mensaje: "Error al conectar el canal Realtime del escáner QR.",
          });
          return;
        }
        if (status === "TIMED_OUT") {
          setConectado(false);
          setEstadoCanal("error");
          setErrorCanal("La conexión con el escáner móvil tardó demasiado. Reintenta.");
          return;
        }
        if (status === "CLOSED") {
          setConectado(false);
          setEstadoCanal("cerrado");
        }
      });

    return () => {
      supabase.removeChannel(canal);
    };
  }, [abierto, intento, modoEscaner]);

  const urlEscaneo =
    origen && canalId
      ? `${origen}/escaner?canal=${canalId}&modo=${modoEscaner}`
      : "";
  const urlQr = urlEscaneo
    ? `https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=${encodeURIComponent(urlEscaneo)}`
    : "";

  const reintentarCanal = () => {
    setIntento((actual) => actual + 1);
  };

  const textoTitulo =
    modoEscaner === "pos"
      ? "Conectar escáner móvil (QR) · Modo Punto de venta"
      : modoEscaner === "ticket"
        ? "Conectar escáner móvil (QR) · Modo Ticket físico"
        : "Conectar escáner móvil (QR) · Modo Registro de inventario";
  const textoDescripcion =
    modoEscaner === "pos"
      ? "Escanea este código QR con la cámara de tu teléfono para usarlo como pistola de códigos de barras en tu punto de venta."
      : modoEscaner === "ticket"
        ? "Escanea este código QR con tu teléfono para capturar el ticket físico y enviar el texto/escaneo a esta PC."
        : "Escanea este código QR con la cámara de tu teléfono para usarlo como pistola de códigos de barras para el registro de inventario.";

  return (
    <Modal
      abierto={abierto}
      onCerrar={onCerrar}
      titulo={textoTitulo}
      descripcion={textoDescripcion}
      ancho="sm"
    >
      <div className="flex flex-col items-center justify-center space-y-4 text-center">
        {!origenSeguro ? (
          <Alerta tipo="advertencia" titulo="Conexión no segura" className="w-full text-left">
            El teléfono no podrá abrir la cámara si la app no está en HTTPS. Entra desde
            la dirección de producción; si usas una IP local, la cámara móvil quedará
            bloqueada por el navegador.
          </Alerta>
        ) : null}

        {errorCanal ? (
          <Alerta tipo="error" className="w-full text-left">
            <div className="flex flex-col gap-2">
              <p>{errorCanal}</p>
              <Boton variante="secundario" tamano="sm" onClick={reintentarCanal}>
                <RefreshCw className="h-3.5 w-3.5" />
                Reintentar conexión
              </Boton>
            </div>
          </Alerta>
        ) : null}

        <div className="flex items-center gap-2 rounded-full bg-[var(--primario-suave)] px-3 py-1 text-xs font-semibold text-[var(--primario-fuerte)]">
          <Wifi
            className={`h-3.5 w-3.5 ${conectado ? "text-emerald-500 animate-pulse" : "text-amber-500"}`}
          />
          {conectado
            ? "Listo para recibir escaneos"
            : estadoCanal === "error"
              ? "Conexión con problemas"
              : "Conectando canal seguro..."}
        </div>

        <div className="rounded-2xl border border-[var(--borde)] bg-white p-3 shadow-sm">
          {urlQr ? (
            <img
              src={urlQr}
              alt="Código QR de emparejamiento"
              className="h-56 w-56 object-contain"
            />
          ) : (
            <div className="flex h-56 w-56 items-center justify-center text-xs text-[var(--texto-tenue)]">
              Generando QR...
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 rounded-full bg-[var(--superficie)] px-3 py-1 text-xs font-semibold text-[var(--texto-suave)]">
          {modoEscaner === "pos" ? "MODO: PUNTO DE VENTA" : "MODO: REGISTRO DE INVENTARIO"}
        </div>

        <p className="text-xs text-[var(--texto-suave)]">
          {modoEscaner === "pos"
            ? "Apunta con la cámara de tu teléfono al código anterior o abre el enlace en tu celular. En modo punto de venta los escaneos se acumulan directamente en el carrito."
            : modoEscaner === "ticket"
              ? "Apunta con la cámara de tu teléfono al código anterior. Podrás usar la cámara del teléfono para leer el ticket y enviar lo detectado a esta pantalla."
              : "Apunta con la cámara de tu teléfono al código anterior o abre el enlace en tu celular. Al enfocar cualquier producto, se enviará al instante a esta pantalla."}
        </p>

        {ultimoCodigo ? (
          <div className="flex w-full items-center justify-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-emerald-700">
            <CheckCircle2 className="h-4 w-4" />
            <span className="font-mono text-xs font-semibold">{ultimoCodigo}</span>
            <span className="text-[10px] opacity-70">({totalEscaneos})</span>
          </div>
        ) : null}

        <div className="flex items-center gap-1.5 text-[11px] font-medium text-[var(--texto-tenue)]">
          <Smartphone className="h-4 w-4" />
          Cualquier Android o iPhone compatible
        </div>

        {!origenSeguro ? (
          <p className="flex items-center gap-1.5 text-[10px] text-[var(--advertencia)]">
            <ShieldAlert className="h-3.5 w-3.5" />
            El escaneo móvil requiere un origen HTTPS.
          </p>
        ) : null}
      </div>
    </Modal>
  );
}
