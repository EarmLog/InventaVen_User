"use client";

import { useEffect, useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import {
  ArrowLeftRight,
  Banknote,
  ChevronDown,
  CircleDollarSign,
  CreditCard,
  Fingerprint,
  HandCoins,
  Plus,
  ReceiptText,
  Smartphone,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import Modal from "@/components/ui/Modal";
import Boton from "@/components/ui/Boton";
import Campo from "@/components/ui/Campo";
import Entrada from "@/components/ui/Entrada";
import Selector from "@/components/ui/Selector";
import Alerta from "@/components/ui/Alerta";
import { db } from "@/lib/db/baseDatos";
import { registrarVenta } from "@/lib/db/repositorios";
import {
  CLAVES_AJUSTES,
  ORIGENES_DEUDA,
  TIPOS_PAGO,
} from "@/lib/utilidades/constantes";
import { formatearUsd, formatearVes, limpiarNumero, redondear } from "@/lib/utilidades/formato";

const ICONOS = {
  efectivo: Banknote,
  divisas: CircleDollarSign,
  tarjeta: CreditCard,
  biopago: Fingerprint,
  pagomovil: Smartphone,
  transferencia: ArrowLeftRight,
  deuda: HandCoins,
};

const METODOS_CON_CARGO = new Set(["tarjeta", "biopago"]);

function generarIdPago() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export default function ModalCobro({
  abierto,
  items,
  totales,
  tasa,
  porcentajeIva,
  ivaActivo = true,
  onCerrar,
  onVenta,
}) {
  const [tipoPago, setTipoPago] = useState("efectivo");
  const [moneda, setMoneda] = useState("VES");
  const [monto, setMonto] = useState("");
  const [origenCredito, setOrigenCredito] = useState("fiado");
  const [clienteId, setClienteId] = useState("");
  const [clienteNombre, setClienteNombre] = useState("");
  const [clienteTelefono, setClienteTelefono] = useState("");
  const [clienteDocumento, setClienteDocumento] = useState("");
  const [clienteDireccion, setClienteDireccion] = useState("");
  const [clienteNotas, setClienteNotas] = useState("");
  const [notas, setNotas] = useState("");
  const [avanzadoAbierto, setAvanzadoAbierto] = useState(false);
  const [modoDividido, setModoDividido] = useState(false);
  const [pagos, setPagos] = useState([]);
  const [procesando, setProcesando] = useState(false);
  const [error, setError] = useState("");

  const ajusteDeuda = useLiveQuery(
    () => (db ? db.ajustes.get(CLAVES_AJUSTES.METODO_DEUDA_ACTIVO) : null),
    [],
    null
  );
  const ajusteCargoPunto = useLiveQuery(
    () => (db ? db.ajustes.get(CLAVES_AJUSTES.CARGO_PUNTO_PCT) : null),
    [],
    null
  );
  const clientes = useLiveQuery(
    () => (db ? db.clientes.orderBy("nombre").toArray() : []),
    [],
    []
  );
  const metodoDeudaActivo =
    ajusteDeuda?.valor === true || ajusteDeuda?.valor === "true";
  const esDeuda = tipoPago === "deuda";
  const esEfectivo = tipoPago === "efectivo" || tipoPago === "divisas";
  const tasaUsada = Number(tasa) || 0;
  const cargoPuntoPct = Math.min(
    100,
    Math.max(0, Number(ajusteCargoPunto?.valor) || 0)
  );
  const aplicaCargoPunto =
    !esDeuda && (tipoPago === "tarjeta" || tipoPago === "biopago");
  const cargoPuntoVes = aplicaCargoPunto
    ? redondear((totales.totalVes * cargoPuntoPct) / 100)
    : 0;
  const cargoPuntoUsd =
    tasaUsada > 0 ? redondear(cargoPuntoVes / tasaUsada) : 0;
  const totalCobrarVes = redondear(totales.totalVes + cargoPuntoVes);
  const totalCobrarUsd = redondear(totales.totalUsd + cargoPuntoUsd);
  const tiposDisponibles = TIPOS_PAGO.filter((tipo) =>
    tipo.valor === "deuda" ? metodoDeudaActivo : !tipo.oculto
  );
  const tiposTramos = tiposDisponibles.filter(
    (tipo) => tipo.valor !== "deuda"
  );
  const origenEtiqueta =
    ORIGENES_DEUDA.find((origen) => origen.valor === origenCredito)?.etiqueta ||
    "Fiado";

  const pagosConvertidos = useMemo(
    () =>
      pagos.map((pago) => {
        const valor = Math.max(0, limpiarNumero(pago.monto, 0));
        const montoVes =
          pago.moneda === "USD" ? redondear(valor * tasaUsada) : redondear(valor);
        const montoUsd =
          pago.moneda === "USD"
            ? redondear(valor)
            : tasaUsada > 0
              ? redondear(valor / tasaUsada)
              : 0;
        const aplicaCargo = METODOS_CON_CARGO.has(pago.metodo);
        const cargoPct = aplicaCargo ? cargoPuntoPct : 0;
        const cargoVes = redondear((montoVes * cargoPct) / 100);
        const cargoUsd = tasaUsada > 0 ? redondear(cargoVes / tasaUsada) : 0;
        return {
          ...pago,
          valor,
          montoVes,
          montoUsd,
          cargoPct,
          cargoVes,
          cargoUsd,
        };
      }),
    [pagos, tasaUsada, cargoPuntoPct]
  );

  const asignadoVes = redondear(
    pagosConvertidos.reduce((total, pago) => total + pago.montoVes, 0)
  );
  const cargoTramosVes = redondear(
    pagosConvertidos.reduce((total, pago) => total + pago.cargoVes, 0)
  );
  const cargoTramosUsd = redondear(
    pagosConvertidos.reduce((total, pago) => total + pago.cargoUsd, 0)
  );
  const restanteVes = redondear(totales.totalVes - asignadoVes);
  const hayEfectivoTramo = pagosConvertidos.some(
    (pago) => pago.metodo === "efectivo"
  );
  const faltaDividido = restanteVes > 0.02;
  const sobrepagoSinEfectivo = restanteVes < -0.02 && !hayEfectivoTramo;
  const totalVistaVes = modoDividido
    ? redondear(totales.totalVes + cargoTramosVes)
    : esDeuda
      ? totales.totalVes
      : totalCobrarVes;
  const totalVistaUsd = modoDividido
    ? redondear(totales.totalUsd + cargoTramosUsd)
    : esDeuda
      ? totales.totalUsd
      : totalCobrarUsd;
  const cargoVistaVes = modoDividido ? cargoTramosVes : cargoPuntoVes;

  useEffect(() => {
    if (!abierto) return;
    setTipoPago("efectivo");
    setMoneda("VES");
    setOrigenCredito("fiado");
    setClienteId("");
    setClienteNombre("");
    setClienteTelefono("");
    setClienteDocumento("");
    setClienteDireccion("");
    setClienteNotas("");
    setNotas("");
    setError("");
    setAvanzadoAbierto(false);
    setModoDividido(false);
    setPagos([]);
  }, [abierto]);

  useEffect(() => {
    if (!abierto || modoDividido) return;
    if (tipoPago === "divisas") {
      setMoneda("USD");
      setMonto(String(redondear(totalCobrarUsd)));
    } else if (tipoPago === "efectivo") {
      setMoneda("VES");
      setMonto(String(redondear(totalCobrarVes)));
    }
  }, [tipoPago, totalCobrarUsd, totalCobrarVes, abierto, modoDividido]);

  const recibidoVes = useMemo(() => {
    const valor = limpiarNumero(monto, 0);
    if (!esEfectivo) return totalCobrarVes;
    return moneda === "USD" ? redondear(valor * tasaUsada) : redondear(valor);
  }, [monto, moneda, tasaUsada, esEfectivo, totalCobrarVes]);

  const vueltoVes = redondear(recibidoVes - totalCobrarVes);
  const faltante = esEfectivo && vueltoVes < 0;
  const faltaCliente = esDeuda && !clienteNombre.trim();
  const faltaTasaDeuda = esDeuda && tasaUsada <= 0;
  const faltaTramo = modoDividido && pagosConvertidos.length === 0;
  const faltaTasaUsd =
    modoDividido && tasaUsada <= 0 && pagos.some((pago) => pago.moneda === "USD");
  const faltantePago = modoDividido
    ? faltaDividido || sobrepagoSinEfectivo
    : faltante;
  const puedeConfirmar =
    !procesando &&
    !faltantePago &&
    !faltaCliente &&
    !faltaTramo &&
    !faltaTasaUsd &&
    !faltaTasaDeuda;

  useEffect(() => {
    if (!abierto) return;
    setError("");
  }, [abierto, monto, moneda, tipoPago, clienteNombre]);

  function seleccionarCliente(id) {
    setClienteId(id);
    const cliente = clientes.find((registro) => registro.id === id);
    setClienteNombre(cliente?.nombre || "");
    setClienteTelefono(cliente?.telefono || "");
    setClienteDocumento(cliente?.documento || "");
    setClienteDireccion(cliente?.direccion || "");
    setClienteNotas(cliente?.notas || "");
  }

  function activarDividido() {
    const restante = Math.max(0, restanteVes);
    setModoDividido(true);
    setPagos([
      {
        id: generarIdPago(),
        metodo: "efectivo",
        moneda: "VES",
        monto: restante > 0 ? String(redondear(restante)) : "",
      },
    ]);
  }

  function desactivarDividido() {
    setModoDividido(false);
    setPagos([]);
  }

  function agregarTramo() {
    const restante = Math.max(0, restanteVes);
    setPagos((previo) => [
      ...previo,
      {
        id: generarIdPago(),
        metodo: "efectivo",
        moneda: "VES",
        monto: restante > 0 ? String(redondear(restante)) : "",
      },
    ]);
  }

  function actualizarTramo(id, campo, valor) {
    setPagos((previo) =>
      previo.map((pago) => (pago.id === id ? { ...pago, [campo]: valor } : pago))
    );
  }

  function eliminarTramo(id) {
    setPagos((previo) => previo.filter((pago) => pago.id !== id));
  }

  function usarRestante(id) {
    setPagos((previo) =>
      previo.map((pago) =>
        pago.id === id
          ? { ...pago, monto: restanteVes > 0 ? String(redondear(restanteVes)) : "0" }
          : pago
      )
    );
  }

  async function cobrar() {
    setError("");
    if (!items.length) {
      setError("El carrito está vacío.");
      return;
    }
    if (modoDividido) {
      if (!pagosConvertidos.length) {
        setError("Agrega al menos un método de pago.");
        return;
      }
      if (tasaUsada <= 0 && pagos.some((pago) => pago.moneda === "USD")) {
        setError("No hay una tasa del dólar disponible para los montos en dólares.");
        return;
      }
      if (faltaDividido) {
        setError(`Faltan ${formatearVes(Math.abs(restanteVes))} por cubrir.`);
        return;
      }
      if (sobrepagoSinEfectivo) {
        setError("El monto supera el total y no hay efectivo para dar vuelto.");
        return;
      }
    } else {
      if (esEfectivo && tasaUsada <= 0) {
        setError("No hay una tasa del dólar disponible para procesar el pago en efectivo.");
        return;
      }
      if (esEfectivo && faltante) {
        setError("El monto recibido es menor al total de la venta.");
        return;
      }
    }
    if (esDeuda && tasaUsada <= 0) {
      setError("Necesitas una tasa del dólar válida para registrar la deuda.");
      return;
    }
    if (esDeuda && !clienteNombre.trim()) {
      setError("El nombre del cliente es obligatorio para registrar la deuda.");
      return;
    }
    setProcesando(true);
    try {
      const venta = await registrarVenta({
        items,
        tipoPago: modoDividido ? "mixto" : tipoPago,
        clienteNombre,
        clienteDocumento,
        notas,
        tasaUsd: tasaUsada,
        montoRecibidoVes: esDeuda
          ? 0
          : modoDividido
            ? 0
            : esEfectivo
              ? recibidoVes
              : totalCobrarVes,
        pagos: modoDividido
          ? pagosConvertidos
              .filter((pago) => pago.valor > 0)
              .map((pago) => ({
                metodo: pago.metodo,
                moneda: pago.moneda,
                monto: pago.valor,
              }))
          : [],
        ivaActivo,
        porcentajeIva,
        clienteId: esDeuda ? clienteId || null : null,
        cliente: esDeuda
          ? {
              ...(clienteId ? { id: clienteId } : {}),
              nombre: clienteNombre,
              telefono: clienteTelefono,
              documento: clienteDocumento,
              direccion: clienteDireccion,
              notas: clienteNotas,
            }
          : null,
        esCredito: esDeuda,
        origenCredito: esDeuda ? origenCredito : "fiado",
      });
      toast.success(
        esDeuda
          ? `Deuda ${venta.numeroFactura} registrada y facturada con éxito.`
          : `Venta ${venta.numeroFactura} registrada y guardada en facturación correctamente.`
      );
      onVenta?.(venta);
      onCerrar?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setProcesando(false);
    }
  }

  return (
    <Modal
      abierto={abierto}
      onCerrar={onCerrar}
      titulo="Cobrar venta"
      descripcion={`${items.length} línea${items.length === 1 ? "" : "s"} en el carrito`}
      ancho="lg"
      bloqueado={procesando}
      pie={
        <>
          <Boton variante="secundario" onClick={onCerrar} disabled={procesando}>
            Volver al carrito
          </Boton>
          <Boton onClick={cobrar} cargando={procesando} disabled={!puedeConfirmar}>
            {esDeuda ? (
              <HandCoins className="h-4 w-4" />
            ) : (
              <ReceiptText className="h-4 w-4" />
            )}
            {esDeuda ? "Confirmar deuda" : "Confirmar cobro"} ·{" "}
            {formatearVes(totalVistaVes)}
          </Boton>
        </>
      }
    >
      <div className="space-y-4">
        {error ? <Alerta tipo="error">{error}</Alerta> : null}

        <div className="rounded-2xl border border-[var(--primario)]/30 bg-[var(--primario-suave)] px-4 py-3">
          <div className="flex items-end justify-between">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wide text-[var(--primario-fuerte)]">
                Total a cobrar
              </p>
              <p className="text-3xl font-bold tracking-tight text-[var(--primario-fuerte)]">
                {formatearVes(totalVistaVes)}
              </p>
            </div>
            <p className="text-sm font-semibold text-[var(--primario-fuerte)]">
              {formatearUsd(totalVistaUsd)}
            </p>
          </div>
          {cargoVistaVes > 0 ? (
            <p className="mt-1 text-[10px] font-semibold text-[var(--primario-fuerte)]/80">
              Incluye {formatearVes(cargoVistaVes)} de cargo por punto ({cargoPuntoPct}%).
            </p>
          ) : null}
          {totales.descuentoVes > 0 ? (
            <p className="mt-1 text-[10px] text-[var(--primario-fuerte)]/80">
              Incluye {formatearVes(totales.descuentoVes)} de descuento por ofertas.
            </p>
          ) : null}
          {Number(totales.ivaVes) > 0 ? (
            <p className="mt-1 text-[10px] text-[var(--primario-fuerte)]/80">
              Base gravada {formatearVes(totales.baseGravadaVes || 0)} + IVA{" "}
              {formatearVes(totales.ivaVes)}
              {Number(totales.baseExentaVes) > 0
                ? ` · Exento ${formatearVes(totales.baseExentaVes)}`
                : ""}
            </p>
          ) : null}
          {esDeuda ? (
            <div className="mt-2 flex items-start gap-2 border-t border-[var(--primario)]/20 pt-2">
              <HandCoins className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <p className="text-[11px] font-semibold leading-relaxed text-[var(--primario-fuerte)]">
                {faltaTasaDeuda
                  ? "Necesitas una tasa del dólar válida para registrar esta deuda (fiado o Cashea)."
                  : `Deuda = vendes ahora y cobras después (${origenEtiqueta}, fiado/Cashea). Quedará por cobrar y podrás recibir abonos desde "Cobrar Deuda" en el POS o en Deudas/Pendientes. Si fue un error de cobro, no uses Deuda: repórtala como venta pendiente.`}
              </p>
            </div>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--texto-suave)]">
            {modoDividido ? "Pagos divididos" : "Método de pago"}
          </p>
          <div className="inline-flex rounded-xl border border-[var(--borde)] bg-[var(--superficie-2)] p-0.5">
            <button
              type="button"
              onClick={desactivarDividido}
              className={[
                "rounded-lg px-3 py-1.5 text-xs font-semibold transition",
                !modoDividido
                  ? "bg-[var(--superficie)] text-[var(--primario-fuerte)] shadow-sm"
                  : "text-[var(--texto-suave)]",
              ].join(" ")}
            >
              Pago único
            </button>
            <button
              type="button"
              onClick={esDeuda ? undefined : activarDividido}
              disabled={esDeuda}
              className={[
                "inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold transition disabled:opacity-40",
                modoDividido
                  ? "bg-[var(--superficie)] text-[var(--primario-fuerte)] shadow-sm"
                  : "text-[var(--texto-suave)]",
              ].join(" ")}
            >
              <Plus className="h-3.5 w-3.5" /> Dividir pago
            </button>
          </div>
        </div>

        {modoDividido ? (
          <div className="space-y-3 rounded-2xl border border-[var(--borde)] p-4">
            <p className="text-[11px] text-[var(--texto-suave)]">
              Asigna el monto de la venta a cada método. Puedes combinarlos en
              bolívares o dólares.
            </p>
            <div className="space-y-2">
              {pagosConvertidos.map((pago) => (
                <div
                  key={pago.id}
                  className="rounded-xl border border-[var(--borde)] bg-[var(--superficie-2)] p-2.5"
                >
                  <div className="grid gap-2 sm:grid-cols-[1.2fr_auto_1fr_auto]">
                    <Selector
                      value={pago.metodo}
                      onChange={(evento) =>
                        actualizarTramo(pago.id, "metodo", evento.target.value)
                      }
                    >
                      {tiposTramos.map((tipo) => (
                        <option key={tipo.valor} value={tipo.valor}>
                          {tipo.etiqueta}
                        </option>
                      ))}
                    </Selector>
                    <Selector
                      className="w-auto"
                      value={pago.moneda}
                      onChange={(evento) =>
                        actualizarTramo(pago.id, "moneda", evento.target.value)
                      }
                    >
                      <option value="VES">Bs.</option>
                      <option value="USD">USD</option>
                    </Selector>
                    <Entrada
                      type="number"
                      min="0"
                      step="0.01"
                      value={pago.monto}
                      onChange={(evento) =>
                        actualizarTramo(pago.id, "monto", evento.target.value)
                      }
                      placeholder="Monto"
                      className="font-bold"
                    />
                    <Boton
                      variante="fantasma"
                      tamano="icono"
                      onClick={() => eliminarTramo(pago.id)}
                      disabled={pagosConvertidos.length === 1}
                      title="Quitar método"
                    >
                      <Trash2 className="h-4 w-4 text-[var(--peligro)]" />
                    </Boton>
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center justify-between gap-1 text-[10px] text-[var(--texto-tenue)]">
                    <span>
                      Cubre {formatearVes(pago.montoVes)}
                      {pago.moneda === "USD"
                        ? ` · ${formatearUsd(pago.montoUsd)}`
                        : ""}
                    </span>
                    <button
                      type="button"
                      onClick={() => usarRestante(pago.id)}
                      className="font-semibold text-[var(--primario)] hover:underline"
                    >
                      Usar restante
                    </button>
                  </div>
                  {pago.cargoVes > 0 ? (
                    <p className="mt-1 text-[10px] font-semibold text-[var(--primario-fuerte)]/80">
                      Cargo por punto {pago.cargoPct}%: +{formatearVes(pago.cargoVes)}
                      {" "}· se cobra a la tarjeta{" "}
                      {formatearVes(pago.montoVes + pago.cargoVes)}
                    </p>
                  ) : null}
                </div>
              ))}
            </div>
            <Boton variante="secundario" tamano="sm" onClick={agregarTramo}>
              <Plus className="h-3.5 w-3.5" /> Agregar método
            </Boton>

            <div className="rounded-xl border border-[var(--borde)] bg-[var(--superficie-2)] p-3 text-[11px]">
              <div className="flex items-center justify-between">
                <span className="text-[var(--texto-suave)]">Total de la venta</span>
                <span className="font-semibold">{formatearVes(totales.totalVes)}</span>
              </div>
              {cargoTramosVes > 0 ? (
                <div className="mt-1 flex items-center justify-between">
                  <span className="text-[var(--texto-suave)]">Cargo por punto</span>
                  <span className="font-semibold">{formatearVes(cargoTramosVes)}</span>
                </div>
              ) : null}
              <div className="mt-1 flex items-center justify-between">
                <span className="text-[var(--texto-suave)]">Asignado</span>
                <span className="font-semibold">{formatearVes(asignadoVes)}</span>
              </div>
              <div className="mt-1 flex items-center justify-between border-t border-[var(--borde)] pt-1">
                <span className="text-[var(--texto-suave)]">
                  {restanteVes >= 0 ? "Restante por cobrar" : "Vuelto"}
                </span>
                <span
                  className={[
                    "font-bold",
                    restanteVes > 0.02
                      ? "text-[var(--peligro)]"
                      : "text-[var(--primario-fuerte)]",
                  ].join(" ")}
                >
                  {formatearVes(Math.abs(restanteVes))}
                </span>
              </div>
              {cargoTramosVes > 0 ? (
                <div className="mt-1 flex items-center justify-between">
                  <span className="text-[var(--texto-suave)]">Total a liquidar</span>
                  <span className="font-bold">{formatearVes(totalVistaVes)}</span>
                </div>
              ) : null}
            </div>

            {sobrepagoSinEfectivo ? (
              <Alerta tipo="advertencia">
                El monto asignado supera el total. Agrega un tramo en efectivo para
                registrar el vuelto.
              </Alerta>
            ) : null}
            {faltaTasaUsd ? (
              <Alerta tipo="advertencia">
                Configura la tasa del dólar para registrar montos en divisas.
              </Alerta>
            ) : null}
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
              {tiposDisponibles.map((tipo) => {
                const Icono = ICONOS[tipo.valor] || Banknote;
                const activo = tipoPago === tipo.valor;
                return (
                  <button
                    key={tipo.valor}
                    type="button"
                    onClick={() => setTipoPago(tipo.valor)}
                    className={[
                      "flex flex-col items-center gap-1.5 rounded-xl border px-2 py-3 text-xs font-semibold transition",
                      activo
                        ? "border-[var(--primario)] bg-[var(--primario-suave)] text-[var(--primario-fuerte)]"
                        : "border-[var(--borde)] bg-[var(--superficie)] text-[var(--texto-suave)] hover:bg-[var(--superficie-2)]",
                    ].join(" ")}
                  >
                    <Icono className="h-5 w-5" />
                    {tipo.etiqueta}
                  </button>
                );
              })}
            </div>

            {esEfectivo ? (
              <div className="rounded-2xl border border-[var(--borde)] p-4">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--texto-suave)]">
                    Monto recibido
                  </p>
                  <Selector
                    className="w-auto py-1 text-xs"
                    value={moneda}
                    onChange={(evento) => setMoneda(evento.target.value)}
                  >
                    <option value="VES">Bolívares</option>
                    <option value="USD">Dólares</option>
                  </Selector>
                </div>
                <div className="mt-2 flex gap-2">
                  <Entrada
                    type="number"
                    min="0"
                    step="0.01"
                    value={monto}
                    onChange={(evento) => setMonto(evento.target.value)}
                    className="text-lg font-bold"
                  />
                  <Boton
                    variante="secundario"
                    onClick={() =>
                      setMonto(
                        String(
                          moneda === "USD"
                            ? redondear(totalCobrarUsd)
                            : redondear(totalCobrarVes)
                        )
                      )
                    }
                  >
                    Exacto
                  </Boton>
                </div>
                <div className="mt-2 flex items-center justify-between text-[11px]">
                  <span className="text-[var(--texto-suave)]">
                    Equivale a {formatearUsd(recibidoVes / (tasaUsada || 1))}
                  </span>
                  <span
                    className={
                      faltante
                        ? "font-bold text-[var(--peligro)]"
                        : "font-bold text-[var(--primario-fuerte)]"
                    }
                  >
                    {faltante ? "Falta" : "Vuelto"} {formatearVes(Math.abs(vueltoVes))}
                  </span>
                </div>
              </div>
            ) : esDeuda ? (
              <Alerta tipo="advertencia">
                Se registrará {formatearVes(totales.totalVes)} como deuda por{" "}
                {origenEtiqueta}. No se solicita monto recibido ni vuelto; el stock se
                descontará al confirmar.
              </Alerta>
            ) : (
              <Alerta tipo="info">
                Confirma el cobro por {formatearVes(totalCobrarVes)} mediante{" "}
                {TIPOS_PAGO.find((tipo) => tipo.valor === tipoPago)?.etiqueta}. El
                stock se descontará al confirmar.
                {cargoPuntoVes > 0
                  ? ` El cargo por punto (${cargoPuntoPct}%) se registra como gasto del negocio.`
                  : ""}
              </Alerta>
            )}
          </>
        )}

        {esDeuda ? (
          <div className="space-y-3 rounded-2xl border border-[var(--borde)] p-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <Campo etiqueta="Origen de la deuda" requerido>
                <Selector
                  value={origenCredito}
                  onChange={(evento) => setOrigenCredito(evento.target.value)}
                >
                  {ORIGENES_DEUDA.map((origen) => (
                    <option key={origen.valor} value={origen.valor}>
                      {origen.etiqueta}
                    </option>
                  ))}
                </Selector>
              </Campo>
              <Campo etiqueta="Cliente" requerido>
                <Selector
                  value={clienteId}
                  onChange={(evento) => seleccionarCliente(evento.target.value)}
                >
                  <option value="">Nuevo cliente</option>
                  {clientes.map((cliente) => (
                    <option key={cliente.id} value={cliente.id}>
                      {cliente.nombre}
                      {cliente.documento ? ` · ${cliente.documento}` : ""}
                    </option>
                  ))}
                </Selector>
              </Campo>
              <Campo etiqueta="Nombre del cliente" requerido className="sm:col-span-2">
                <Entrada
                  value={clienteNombre}
                  onChange={(evento) => setClienteNombre(evento.target.value)}
                  placeholder="Nombre o razón social"
                  maxLength={160}
                />
              </Campo>
            </div>
          </div>
        ) : null}

        <div className="rounded-2xl border border-[var(--borde)]">
          <button
            type="button"
            onClick={() => setAvanzadoAbierto((anterior) => !anterior)}
            className="flex w-full items-center justify-between gap-2 px-4 py-3 text-left"
          >
            <span>
              <span className="block text-xs font-semibold text-[var(--texto)]">
                Más opciones
              </span>
              <span className="block text-[10px] text-[var(--texto-suave)]">
                IVA, cliente y notas
              </span>
            </span>
            <ChevronDown
              className={[
                "h-4 w-4 shrink-0 text-[var(--texto-suave)] transition-transform",
                avanzadoAbierto ? "rotate-180" : "",
              ].join(" ")}
            />
          </button>
          {avanzadoAbierto ? (
            <div className="space-y-3 border-t border-[var(--borde)] px-4 py-3">
              <p className="rounded-xl bg-[var(--superficie-2)] px-3 py-2 text-[11px] text-[var(--texto-suave)]">
                {ivaActivo
                  ? `El IVA (${porcentajeIva}%) se aplica automáticamente solo a los productos gravados. Los productos exentos se mantienen sin IVA.`
                  : "El IVA global está desactivado. Todos los productos se cobran sin IVA."}
              </p>

              {esDeuda ? (
                <div className="grid gap-3 sm:grid-cols-2">
                  <Campo etiqueta="Teléfono">
                    <Entrada
                      value={clienteTelefono}
                      onChange={(evento) => setClienteTelefono(evento.target.value)}
                      placeholder="0414-1234567"
                      maxLength={40}
                    />
                  </Campo>
                  <Campo etiqueta="Cédula / RIF">
                    <Entrada
                      value={clienteDocumento}
                      onChange={(evento) => setClienteDocumento(evento.target.value)}
                      placeholder="V-12345678"
                      maxLength={40}
                    />
                  </Campo>
                  <Campo etiqueta="Dirección" className="sm:col-span-2">
                    <Entrada
                      value={clienteDireccion}
                      onChange={(evento) => setClienteDireccion(evento.target.value)}
                      placeholder="Dirección del cliente"
                      maxLength={200}
                    />
                  </Campo>
                  <Campo etiqueta="Notas del cliente" className="sm:col-span-2">
                    <textarea
                      className="campo min-h-16 resize-y"
                      value={clienteNotas}
                      onChange={(evento) => setClienteNotas(evento.target.value)}
                      placeholder="Referencias, contacto, observaciones..."
                      maxLength={500}
                    />
                  </Campo>
                </div>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  <Campo etiqueta="Cliente (opcional)">
                    <Entrada
                      value={clienteNombre}
                      onChange={(evento) => setClienteNombre(evento.target.value)}
                      placeholder="Nombre o razón social"
                      maxLength={160}
                    />
                  </Campo>
                  <Campo etiqueta="Cédula / RIF (opcional)">
                    <Entrada
                      value={clienteDocumento}
                      onChange={(evento) => setClienteDocumento(evento.target.value)}
                      placeholder="V-12345678"
                      maxLength={40}
                    />
                  </Campo>
                </div>
              )}

              <Campo etiqueta="Notas de la venta (opcional)">
                <textarea
                  className="campo min-h-20 resize-y"
                  value={notas}
                  onChange={(evento) => setNotas(evento.target.value)}
                  maxLength={500}
                  placeholder="Referencia, observaciones del pago..."
                />
              </Campo>
            </div>
          ) : null}
        </div>
      </div>
    </Modal>
  );
}
