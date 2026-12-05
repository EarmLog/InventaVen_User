"use client";

import { useEffect, useRef, useState } from "react";
import { Mic, ReceiptText } from "lucide-react";
import Modal from "@/components/ui/Modal";
import Boton from "@/components/ui/Boton";
import Alerta from "@/components/ui/Alerta";
import Etiqueta from "@/components/ui/Etiqueta";
import { formatearNumero, formatearUsd, formatearVes } from "@/lib/utilidades/formato";
import { iniciarReconocimientoVoz, detenerReconocimientoVoz } from "@/lib/voz/reconocimientoVoz";
import { hablarTextoVoz, detenerVoz } from "@/lib/voz/sintesisVoz";
import {
  esIntencionVentaCobro,
  extraerCantidadDeComando,
  extraerTextoDeProducto,
} from "@/lib/voz/comandosVenta";
import { buscarProductoVoz } from "@/lib/voz/buscarProductoVoz";
import { calcularResumenVenta } from "@/lib/voz/resumosVentas";

const ESTADOS = {
  INACTIVO: "inactivo",
  ESCUCHANDO: "escuchando",
  PROCESANDO: "procesando",
  CONFIRMACION: "confirmacion",
  ERROR: "error",
};

export default function AsistenteVozPOS({
  productos,
  aplicarIva,
  porcentajeIva,
  onConfirmSale,
}) {
  const [estado, setEstado] = useState(ESTADOS.INACTIVO);
  const [error, setError] = useState("");
  const [solicitud, setSolicitud] = useState(null);
  const [resumen, setResumen] = useState(null);
  const instanciaRef = useRef(null);
  const estadoRef = useRef(ESTADOS.INACTIVO);

  function cambiarEstado(nuevo) {
    estadoRef.current = nuevo;
    setEstado(nuevo);
  }

  useEffect(() => {
    return () => {
      detenerReconocimientoVoz(instanciaRef.current);
      detenerVoz();
    };
  }, []);

  function fallar(mensaje) {
    cambiarEstado(ESTADOS.ERROR);
    setError(mensaje);
    void hablarTextoVoz(mensaje);
  }

  function manejarError(codigo) {
    detenerReconocimientoVoz(instanciaRef.current);
    instanciaRef.current = null;
    const mensaje =
      codigo === "not-allowed" || codigo === "service-not-allowed"
        ? "Necesito permiso para usar el micrófono."
        : codigo === "no-speech"
          ? "No te escuché. Repite el comando."
          : codigo === "audio-capture"
            ? "No se detectó el micrófono."
            : "No pude escuchar el comando.";
    fallar(mensaje);
  }

  async function manejarResultado(texto) {
    cambiarEstado(ESTADOS.PROCESANDO);

    if (!esIntencionVentaCobro(texto)) {
      fallar("Solo se permite el comando de cobro en el POS por ahora.");
      return;
    }

    const cantidad = extraerCantidadDeComando(texto);
    const productoTexto = extraerTextoDeProducto(texto);
    const busqueda = buscarProductoVoz({ texto: productoTexto, productos });

    if (busqueda.error) {
      fallar(busqueda.error);
      return;
    }

    const producto = busqueda.producto;
    const variante = busqueda.variante;
    const stock = Number(variante ? variante.stock : producto.stock) || 0;

    if (stock <= 0) {
      fallar(`No hay stock disponible de ${producto.nombre}.`);
      return;
    }

    if (cantidad > stock) {
      fallar(`Solo hay ${formatearNumero(stock)} disponibles de ${producto.nombre}.`);
      return;
    }

    const resumenCalculado = calcularResumenVenta({
      producto,
      variante,
      cantidad,
      aplicarIva,
      porcentajeIva,
    });

    setSolicitud({ producto, variante, cantidad, texto });
    setResumen(resumenCalculado);
    const mensaje = `Entendí: cobrar ${cantidad} ${cantidad === 1 ? "unidad" : "unidades"} de ${producto.nombre} por ${formatearVes(
      resumenCalculado.totalVes
    )}. ¿Confirmas?`;
    await hablarTextoVoz(mensaje);
    cambiarEstado(ESTADOS.CONFIRMACION);
  }

  function iniciarEscucha() {
    if (estadoRef.current === ESTADOS.ESCUCHANDO) {
      detenerReconocimientoVoz(instanciaRef.current);
      instanciaRef.current = null;
      cambiarEstado(ESTADOS.INACTIVO);
      return;
    }

    if (estadoRef.current === ESTADOS.PROCESANDO) return;

    cambiarEstado(ESTADOS.ESCUCHANDO);
    const instancia = iniciarReconocimientoVoz({
      onResultado: (texto) => {
        void manejarResultado(texto);
      },
      onError: (codigo) => {
        manejarError(codigo);
      },
      onEstado: (nuevo) => {
        if (nuevo) cambiarEstado(nuevo);
      },
    });
    instanciaRef.current = instancia;
  }

  function alConfirmar() {
    if (!solicitud || !resumen) return;
    onConfirmSale?.({
      product: solicitud.producto,
      quantity: solicitud.cantidad,
      total: resumen.totalVes,
      variante: solicitud.variante,
    });
    detenerReconocimientoVoz(instanciaRef.current);
    instanciaRef.current = null;
    setSolicitud(null);
    setResumen(null);
    setError("");
    cambiarEstado(ESTADOS.INACTIVO);
  }

  function alCerrar() {
    detenerReconocimientoVoz(instanciaRef.current);
    instanciaRef.current = null;
    setSolicitud(null);
    setResumen(null);
    setError("");
    cambiarEstado(ESTADOS.INACTIVO);
  }

  return (
    <div className="flex items-center gap-2">
      <Boton
        variante="secundario"
        onClick={iniciarEscucha}
        disabled={estado === ESTADOS.PROCESANDO}
        title="Asistente por voz"
      >
        <Mic className="h-4 w-4" />
        <span className="hidden sm:inline">
          {estado === ESTADOS.ESCUCHANDO
            ? "Escuchando…"
            : estado === ESTADOS.PROCESANDO
              ? "Procesando…"
              : "Voz"}
        </span>
      </Boton>
      {estado === ESTADOS.ERROR ? (
        <Alerta tipo="error" titulo="Asistente de voz">
          {error}
        </Alerta>
      ) : null}
      <Modal
        abierto={estado === ESTADOS.CONFIRMACION && Boolean(solicitud) && Boolean(resumen)}
        onCerrar={alCerrar}
        titulo="Confirmar venta"
        descripcion="Revisa el comando detectado antes de registrar la venta."
        ancho="md"
        bloqueado={estado === ESTADOS.PROCESANDO}
        pie={
          solicitud && resumen ? (
            <>
              <Boton
                variante="secundario"
                onClick={iniciarEscucha}
                disabled={estado === ESTADOS.ESCUCHANDO || estado === ESTADOS.PROCESANDO}
              >
                <Mic className="h-4 w-4" />
                Escuchar de nuevo
              </Boton>
              <Boton onClick={alConfirmar} disabled={estado === ESTADOS.PROCESANDO}>
                <ReceiptText className="h-4 w-4" />
                Confirmar
              </Boton>
            </>
          ) : null
        }
      >
        {solicitud && resumen ? (
          <div className="space-y-3">
            <Alerta tipo="exito" titulo="Venta detectada">
              Revisa los datos antes de confirmar.
            </Alerta>
            <div className="rounded-2xl border border-[var(--borde)] bg-[var(--superficie)] p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-bold text-[var(--texto)]">
                    {solicitud.producto.nombre}
                  </p>
                  {solicitud.variante ? (
                    <p className="mt-0.5 text-xs text-[var(--texto-suave)]">
                      Variante: {solicitud.variante.nombre}
                    </p>
                  ) : null}
                  <p className="mt-1 text-xs text-[var(--texto-suave)]">
                    Cantidad: {formatearNumero(solicitud.cantidad)}
                  </p>
                  <p className="mt-1 text-xs text-[var(--texto-suave)]">
                    Precio unitario: {formatearVes(resumen.precioUnitarioVes)} /{" "}
                    {formatearUsd(resumen.precioUnitarioUsd)}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-lg font-bold text-[var(--texto)]">
                    {formatearVes(resumen.totalVes)}
                  </p>
                  <p className="text-xs text-[var(--texto-suave)]">{formatearUsd(resumen.totalUsd)}</p>
                </div>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <Etiqueta variante="neutra">Stock: {formatearNumero(resumen.stock)}</Etiqueta>
                {resumen.descuentoVes > 0 ? (
                  <Etiqueta variante="advertencia">
                    Oferta -{formatearNumero((resumen.subtotalVes - resumen.baseVes) / Math.max(resumen.subtotalVes, 1) * 100)}
                  </Etiqueta>
                ) : null}
                {resumen.ivaVes > 0 ? (
                  <Etiqueta variante="info">
                    IVA {formatearNumero((resumen.ivaVes / Math.max(resumen.baseVes, 1)) * 100)}%
                  </Etiqueta>
                ) : null}
              </div>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
