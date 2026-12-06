"use client";

import { useEffect, useRef, useState, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { Html5QrcodeScanner } from "html5-qrcode";
import { CheckCircle2, QrCode, ShieldAlert, Smartphone, Wifi } from "lucide-react";
import { obtenerClienteSupabase } from "@/lib/supabase/cliente";
import { reproducirPitidoExito } from "@/lib/utilidades/audio";
import { registrarEventoDiagnostico } from "@/lib/diagnostico/registro";

function ContenidoEscanerMovil() {
  const searchParams = useSearchParams();
  const canalId = searchParams.get("canal");
  const modoParam = searchParams.get("modo");
  const modo = modoParam === "pos" ? "pos" : modoParam === "ticket" ? "ticket" : "inventario";
  const [estado, setEstado] = useState("conectando");
  const [ultimoCodigo, setUltimoCodigo] = useState("");
  const [aviso, setAviso] = useState("");
  const [seguro, setSeguro] = useState(true);
  const ultimoEnvio = useRef({ codigo: "", momento: 0 });

  useEffect(() => {
    if (!canalId) return;
    setSeguro(window.isSecureContext);
    if (!window.isSecureContext) {
      setAviso(
        "La cámara requiere HTTPS. Abre este enlace desde la dirección segura de InventaVen."
      );
    }
    const supabase = obtenerClienteSupabase();
    const canal = supabase.channel(`scanner-${canalId}`);

    canal.subscribe((status) => {
      if (status === "SUBSCRIBED") {
        setEstado("listo");
        setAviso("");
        return;
      }
      if (status === "CHANNEL_ERROR") {
        setEstado("error");
        setAviso("No se pudo conectar con la computadora. Revisa internet y vuelve a abrir el enlace.");
        registrarEventoDiagnostico({
          nivel: "error",
          origen: "escaner-movil",
          mensaje: "Error de conexión Realtime en el escáner móvil.",
        });
        return;
      }
      if (status === "TIMED_OUT") {
        setEstado("error");
        setAviso("La conexión tardó demasiado. Cierra y vuelve a escanear el QR.");
        return;
      }
      if (status === "CLOSED") {
        setEstado("error");
        setAviso("La conexión con la computadora se cerró. Vuelve a escanear el QR.");
      }
    });

    const scanner = new Html5QrcodeScanner(
      "reader-mobile-scanner",
      {
        fps: 15,
        qrbox: { width: 280, height: 180 },
        rememberLastUsedCamera: true,
        experimentalFeatures: { useBarCodeDetectorIfSupported: true },
      },
      false
    );

    scanner.render(
      async (decodedText) => {
        const codigo = String(decodedText || "").trim();
        if (!codigo) return;
        const ahora = Date.now();
        if (
          ultimoEnvio.current.codigo === codigo &&
          ahora - ultimoEnvio.current.momento < 1800
        ) {
          return;
        }
        ultimoEnvio.current = { codigo, momento: ahora };

        reproducirPitidoExito();
        if (typeof navigator !== "undefined" && navigator.vibrate) {
          navigator.vibrate(80);
        }

        setUltimoCodigo(codigo);
        setEstado("enviando");
        try {
          await canal.send({
            type: "broadcast",
            event: "codigo-escaneado",
            payload: { codigo },
          });
          setEstado("enviado");
          setAviso("");
        } catch {
          setEstado("error");
          setAviso(
            "No se pudo enviar el código a la computadora. Revisa internet e intenta de nuevo."
          );
        }
        setTimeout(() => {
          setEstado((actual) => (actual === "error" ? actual : "listo"));
        }, 1200);
      },
      () => {}
    );

    return () => {
      scanner.clear().catch(() => null);
      supabase.removeChannel(canal);
    };
  }, [canalId]);

  if (!canalId) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center p-6 text-center">
        <h1 className="text-xl font-bold text-red-600">Enlace de escáner no válido</h1>
        <p className="mt-2 text-sm text-slate-600">Falta el identificador de canal del código QR.</p>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-slate-950 p-4 text-white">
      <header className="mb-4 flex items-center justify-between border-b border-slate-800 pb-3">
        <div className="flex items-center gap-2">
          <Smartphone className="h-5 w-5 text-emerald-400" />
          <span className="font-bold tracking-tight">InventaVen · Escáner Móvil</span>
        </div>
        <div className="flex items-center gap-1.5 rounded-full bg-slate-900 px-3 py-1 text-xs font-semibold">
          <Wifi className={`h-3.5 w-3.5 ${estado === "listo" ? "text-emerald-400 animate-pulse" : estado === "error" ? "text-red-400" : "text-amber-400"}`} />
          {estado === "listo"
            ? "Conectado a PC"
            : estado === "error"
              ? "Sin conexión"
              : estado === "enviando" || estado === "enviado"
                ? "¡Enviado!"
                : "Conectando..."}
        </div>
        <div className="flex items-center gap-2 rounded-full bg-slate-900 px-3 py-1 text-xs font-semibold">
          <QrCode className="h-3.5 w-3.5 text-emerald-400" />
          {modo === "pos" ? "MODO: PUNTO DE VENTA" : modo === "ticket" ? "MODO: TICKET FÍSICO" : "MODO: REGISTRO DE INVENTARIO"}
        </div>
      </header>

      <main className="flex flex-1 flex-col items-center justify-center space-y-4">
        {!seguro ? (
          <div className="flex max-w-md items-start gap-2 rounded-xl border border-amber-500/40 bg-amber-950/50 px-3 py-2 text-left text-xs text-amber-200">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
            Abre este enlace desde HTTPS para que el navegador permita usar la cámara.
          </div>
        ) : null}

        {aviso ? (
          <div className="max-w-md rounded-xl border border-red-500/40 bg-red-950/50 px-3 py-2 text-center text-xs text-red-200">
            {aviso}
          </div>
        ) : null}

        {estado === "enviado" ? (
          <div className="flex flex-col items-center justify-center rounded-2xl bg-emerald-950/80 p-8 text-center border border-emerald-500/30">
            <CheckCircle2 className="h-16 w-16 text-emerald-400 animate-bounce" />
            <p className="mt-4 text-lg font-bold text-emerald-200">¡Código enviado a la PC!</p>
            <p className="mt-1 font-mono text-sm text-emerald-400">{ultimoCodigo}</p>
          </div>
        ) : null}

        <div className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-800 bg-black p-2">
          <div id="reader-mobile-scanner" className="w-full"></div>
        </div>

        <p className="text-center text-xs text-slate-400">
          {modo === "pos"
            ? "Apunta al código de barras. Los escaneos se envían a tu punto de venta y se agregan al carrito automáticamente."
            : modo === "ticket"
              ? "Apunta al ticket o código. Lo detectado se enviará a la PC para que lo revises y confirmes antes de agregarlo."
              : "Apunta al código de barras del producto. Se enviará automáticamente a tu caja registradora en la computadora."}
        </p>
      </main>
    </div>
  );
}

export default function PaginaEscanerMovil() {
  return (
    <Suspense fallback={<div className="flex min-h-screen items-center justify-center bg-slate-950 text-white">Cargando escáner...</div>}>
      <ContenidoEscanerMovil />
    </Suspense>
  );
}
