"use client";

import { useEffect, useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { CheckCheck, HandCoins, Printer, Search, Wallet } from "lucide-react";
import { toast } from "sonner";
import Modal from "@/components/ui/Modal";
import Boton from "@/components/ui/Boton";
import Campo from "@/components/ui/Campo";
import Entrada from "@/components/ui/Entrada";
import Selector from "@/components/ui/Selector";
import Etiqueta from "@/components/ui/Etiqueta";
import EstadoVacio from "@/components/ui/EstadoVacio";
import { db } from "@/lib/db/baseDatos";
import { useTasa } from "@/context/TasaContext";
import { listarAbonos, listarClientes, listarDeudas, obtenerContextoAbono, registrarAbono } from "@/lib/db/repositorios";
import { ESTADOS_DEUDA, ORIGENES_DEUDA, TIPOS_PAGO } from "@/lib/utilidades/constantes";
import { formatearFecha, formatearUsd, formatearVes, limpiarNumero, redondear } from "@/lib/utilidades/formato";
import { imprimirReciboAbono } from "@/lib/utilidades/impresora";

function hoyParaInput() {
  const ahora = new Date();
  const desfase = ahora.getTimezoneOffset() * 60000;
  return new Date(ahora.getTime() - desfase).toISOString().slice(0, 10);
}

function etiquetaEstado(valor) {
  return ESTADOS_DEUDA.find((e) => e.valor === valor)?.etiqueta || "—";
}
function varianteEstado(valor) {
  if (valor === "pagada") return "exito";
  if (valor === "parcial") return "advertencia";
  return "peligro";
}
function etiquetaOrigen(valor) {
  return ORIGENES_DEUDA.find((o) => o.valor === valor)?.etiqueta || "—";
}

export default function ModalCobrarDeuda({ abierto, onCerrar, perfil }) {
  const { tasa } = useTasa();
  const clientes = useLiveQuery(() => listarClientes(), [], []) || [];
  const deudas = useLiveQuery(() => listarDeudas(), [], []) || [];
  const abonos = useLiveQuery(() => listarAbonos(), [], []) || [];

  const [busqueda, setBusqueda] = useState("");
  const [deudaId, setDeudaId] = useState("");
  const [modo, setModo] = useState("abono"); // abono | saldar
  const [moneda, setMoneda] = useState("VES");
  const [monto, setMonto] = useState("");
  const [metodoPago, setMetodoPago] = useState("efectivo");
  const [fecha, setFecha] = useState(hoyParaInput());
  const [nota, setNota] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");
  const [ultimoRecibo, setUltimoRecibo] = useState(null);

  useEffect(() => {
    if (!abierto) return;
    setBusqueda("");
    setDeudaId("");
    setModo("abono");
    setMoneda("VES");
    setMonto("");
    setMetodoPago("efectivo");
    setFecha(hoyParaInput());
    setNota("");
    setError("");
    setUltimoRecibo(null);
  }, [abierto]);

  const mapaClientes = useMemo(() => clientes.reduce((acc, c) => { acc[c.id] = c; return acc; }, {}), [clientes]);

  const deudasActivas = useMemo(() => {
    const texto = busqueda.trim().toLowerCase();
    return deudas.filter((d) => {
      if (d.estado === "pagada") return false;
      const cliente = mapaClientes[d.clienteId];
      if (!texto) return true;
      return [d.codigo, cliente?.nombre, cliente?.documento, cliente?.telefono].some((v) => String(v || "").toLowerCase().includes(texto));
    });
  }, [deudas, busqueda, mapaClientes]);

  const deuda = useMemo(() => deudas.find((d) => d.id === deudaId) || null, [deudas, deudaId]);
  const cliente = deuda ? mapaClientes[deuda.clienteId] || null : null;

  const tasaUsada = Number(tasa) || Number(deuda?.tasaUsd) || 0;
  const saldoUsd = Math.max(0, Number(deuda?.saldoUsd) || 0);
  const saldoVes = Math.max(0, Number(deuda?.saldoVes) || 0);
  const saldoVesReferencia = redondear(saldoUsd * (tasaUsada || 0));
  const saldoVesMostrar = saldoVes > 0 ? saldoVes : saldoVesReferencia;
  const montoNumero = limpiarNumero(monto, 0);
  const equivalenteUsd = moneda === "USD" ? montoNumero : tasaUsada > 0 ? redondear(montoNumero / tasaUsada, 4) : 0;
  const equivalenteVes = moneda === "VES" ? montoNumero : redondear(montoNumero * tasaUsada);

  const metodosPago = TIPOS_PAGO.filter((t) => !t.oculto && t.valor !== "deuda");

  async function cobrar() {
    if (!deuda) { setError("Selecciona una deuda pendiente."); return; }
    setError("");
    if (tasaUsada <= 0) { setError("Necesitas una tasa del dólar válida para registrar el cobro."); return; }
    if (modo === "abono") {
      if (montoNumero <= 0) { setError("El abono debe ser mayor a cero."); return; }
      if (equivalenteUsd > saldoUsd + 0.001 || equivalenteVes > (saldoVesReferencia || saldoVesMostrar) + 0.01) {
        setError("El abono no puede ser mayor al saldo pendiente."); return;
      }
    } else {
      if (saldoUsd <= 0 && saldoVesMostrar <= 0) { setError("Esta deuda no tiene saldo pendiente."); return; }
    }
    let fechaISO = new Date().toISOString();
    if (fecha) {
      const fechaLocal = new Date(`${fecha}T12:00:00`);
      if (!Number.isNaN(fechaLocal.getTime())) fechaISO = fechaLocal.toISOString();
    }
    setGuardando(true);
    try {
      const resultado = await registrarAbono({
        deudaId: deuda.id,
        monto: modo === "saldar" ? (saldoVesMostrar || equivalenteVes || saldoUsd * tasaUsada) : montoNumero,
        moneda: modo === "saldar" ? "VES" : moneda,
        metodoPago,
        tasaUsd: tasaUsada,
        fecha: fechaISO,
        nota: nota || (modo === "saldar" ? "Deuda saldada desde POS" : "Abono registrado desde POS"),
        saldar: modo === "saldar",
      });
      const contexto = await obtenerContextoAbono(resultado?.abono?.id);
      setUltimoRecibo(contexto);
      toast.success(modo === "saldar" ? "Deuda saldada. Puedes imprimir el recibo." : "Abono registrado. Puedes imprimir el recibo.");
      if (modo === "saldar") {
        setDeudaId("");
        setMonto("");
      } else {
        setMonto("");
      }
    } catch (err) {
      setError(err.message || "No se pudo registrar el cobro de la deuda.");
    } finally {
      setGuardando(false);
    }
  }

  async function imprimirUltimo() {
    if (!ultimoRecibo?.abono) return;
    try {
      await imprimirReciboAbono({ ...ultimoRecibo, perfil });
    } catch (err) {
      toast.error(err.message || "No se pudo imprimir el recibo.");
    }
  }

  return (
    <Modal abierto={abierto} onCerrar={onCerrar} titulo="Cobrar deuda" descripcion="Cobra fiados, Cashea y deudas registradas (total o por partes). No es para ventas con error." ancho="lg"
      pie={<>
        <Boton variante="secundario" onClick={onCerrar}>Cerrar</Boton>
        {ultimoRecibo?.abono ? <Boton variante="secundario" onClick={imprimirUltimo}><Printer className="h-4 w-4" />Imprimir recibo</Boton> : null}
        <Boton onClick={cobrar} cargando={guardando}><CheckCheck className="h-4 w-4" />{modo === "saldar" ? "Saldar deuda" : "Registrar abono"}</Boton>
      </>}>
      <div className="space-y-4">
        <div className="rounded-2xl border border-[var(--primario)]/20 bg-[var(--primario-suave)]/40 p-3 text-xs text-[var(--texto-suave)]">
          <p className="font-semibold text-[var(--texto)]">¿Deuda o Pendiente?</p>
          <p><span className="font-semibold">Deuda:</span> dinero que te deben (fiado/Cashea). Aquí lo cobras.</p>
          <p><span className="font-semibold">Pendiente:</span> venta reportada con error; se corrige en Deudas/Pendientes &gt; Ventas pendientes.</p>
        </div>

        <Campo etiqueta="Buscar deuda pendiente">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--texto-tenue)]" />
            <Entrada className="pl-9" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} placeholder="Cliente, documento o código DEU-" />
          </div>
        </Campo>

        <div className="max-h-48 space-y-2 overflow-auto rounded-2xl border border-[var(--borde)] p-2">
          {deudasActivas.length === 0 ? (
            <EstadoVacio icono={Wallet} titulo="No hay deudas por cobrar" descripcion="Las deudas se crean desde POS al cobrar con método Deuda (fiado/Cashea)." />
          ) : deudasActivas.slice(0, 30).map((d) => {
            const c = mapaClientes[d.clienteId];
            const activa = deudaId === d.id;
            return (
              <button key={d.id} type="button" onClick={() => setDeudaId(d.id)}
                className={`w-full rounded-xl border p-3 text-left transition ${activa ? "border-[var(--primario)] bg-[var(--primario-suave)]/40" : "border-[var(--borde)] bg-[var(--superficie)] hover:bg-[var(--superficie-2)]"}`}>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold">{c?.nombre || "Cliente sin nombre"}</p>
                    <p className="text-[11px] text-[var(--texto-suave)]">{d.codigo} · {etiquetaOrigen(d.origen)} · {formatearFecha(d.fecha)}</p>
                  </div>
                  <div className="text-right">
                    <Etiqueta variante={varianteEstado(d.estado)}>{etiquetaEstado(d.estado)}</Etiqueta>
                    <p className="mt-1 text-xs font-bold text-[var(--primario-fuerte)]">{formatearUsd(d.saldoUsd)}</p>
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {deuda ? (
          <div className="rounded-2xl border border-[var(--borde)] bg-[var(--superficie-2)] p-3">
            <p className="text-xs font-semibold">Deuda seleccionada: {cliente?.nombre || "Cliente"} · {deuda.codigo}</p>
            <p className="mt-1 text-sm">Saldo pendiente: <span className="font-bold text-[var(--primario-fuerte)]">{formatearUsd(saldoUsd)}</span> <span className="text-[var(--texto-suave)]">({formatearVes(saldoVesMostrar)})</span></p>
          </div>
        ) : null}

        <div className="grid gap-3 sm:grid-cols-2">
          <Campo etiqueta="Acción">
            <Selector value={modo} onChange={(e) => setModo(e.target.value)}>
              <option value="abono">Registrar abono parcial</option>
              <option value="saldar">Saldar deuda completa</option>
            </Selector>
          </Campo>
          <Campo etiqueta="Método de pago">
            <Selector value={metodoPago} onChange={(e) => setMetodoPago(e.target.value)}>
              {metodosPago.map((t) => <option key={t.valor} value={t.valor}>{t.etiqueta}</option>)}
            </Selector>
          </Campo>
        </div>

        {modo === "abono" ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <Campo etiqueta="Monto del abono" obligatoria>
              <Entrada type="number" min="0" step="0.01" value={monto} onChange={(e) => setMonto(e.target.value)} placeholder="0.00" />
            </Campo>
            <Campo etiqueta="Moneda">
              <Selector value={moneda} onChange={(e) => setMoneda(e.target.value)}>
                <option value="VES">Bolívares (VES)</option>
                <option value="USD">Dólares (USD)</option>
              </Selector>
            </Campo>
          </div>
        ) : (
          <div className="rounded-xl border border-[var(--borde)] p-3 text-xs text-[var(--texto-suave)]">
            Se registrará el saldo completo como pagado: {formatearUsd(saldoUsd)} / {formatearVes(saldoVesMostrar)}.
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          <Campo etiqueta="Fecha">
            <Entrada type="date" value={fecha} max={hoyParaInput()} onChange={(e) => setFecha(e.target.value)} />
          </Campo>
          <Campo etiqueta="Nota (opcional)">
            <Entrada value={nota} onChange={(e) => setNota(e.target.value)} placeholder="Ej: pago parcial en efectivo" />
          </Campo>
        </div>

        {modo === "abono" && montoNumero > 0 ? (
          <p className="text-[11px] text-[var(--texto-suave)]">Equivalente: {moneda === "USD" ? formatearVes(equivalenteVes) : formatearUsd(equivalenteUsd)}</p>
        ) : null}

        {error ? <p className="text-xs font-semibold text-[var(--peligro)]">{error}</p> : null}
      </div>
    </Modal>
  );
}
