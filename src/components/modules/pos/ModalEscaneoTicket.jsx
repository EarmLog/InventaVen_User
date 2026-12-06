"use client";

import { useEffect, useMemo, useState } from "react";
import { Camera, CheckCircle2, FileSearch, ImagePlus, QrCode, TriangleAlert } from "lucide-react";
import { toast } from "sonner";
import Modal from "@/components/ui/Modal";
import Boton from "@/components/ui/Boton";
import Entrada from "@/components/ui/Entrada";
import ModalEmparejamientoQR from "@/components/ui/ModalEmparejamientoQR";
import { analizarTextoTicket } from "@/lib/utilidades/ticket";

export default function ModalEscaneoTicket({
  abierto,
  onCerrar,
  productos = [],
  onAgregarLineas,
}) {
  const [imagen, setImagen] = useState(null);
  const [texto, setTexto] = useState("");
  const [resultados, setResultados] = useState([]);
  const [analizado, setAnalizado] = useState(false);
  const [modalQr, setModalQr] = useState(false);

  useEffect(() => {
    if (!abierto) return;
    setImagen(null);
    setTexto("");
    setResultados([]);
    setAnalizado(false);
    setModalQr(false);
  }, [abierto]);

  const seleccionados = useMemo(
    () => resultados.filter((r) => r.seleccionado && r.producto && r.estado !== "no_encontrado"),
    [resultados]
  );

  function alCambiarImagen(evento) {
    const archivo = evento.target.files?.[0];
    if (!archivo) return;
    const url = URL.createObjectURL(archivo);
    setImagen({ archivo, url });
  }

  function agregarTextoEscaneado(codigo) {
    const limpio = String(codigo || "").trim();
    if (!limpio) return;
    setTexto((prev) => (prev ? `${prev}\n${limpio}` : limpio));
    setAnalizado(false);
    toast.success("Texto recibido desde el teléfono.");
  }

  function analizar() {
    const salida = analizarTextoTicket(texto, productos);
    setResultados(salida);
    setAnalizado(true);
    if (!salida.length) {
      toast.info("No se detectaron líneas de productos. Revisa el texto del ticket.");
    }
  }

  function cambiarSeleccion(indice) {
    setResultados((prev) =>
      prev.map((item, i) => (i === indice ? { ...item, seleccionado: !item.seleccionado } : item))
    );
  }

  function cambiarCantidad(indice, valor) {
    const cantidad = Math.max(1, Math.floor(Number(valor) || 1));
    setResultados((prev) =>
      prev.map((item, i) => (i === indice ? { ...item, cantidad } : item))
    );
  }

  function agregar() {
    if (!seleccionados.length) {
      toast.error("Selecciona al menos un producto encontrado.");
      return;
    }
    onAgregarLineas?.(
      seleccionados.map((item) => ({
        producto: item.producto,
        varianteId: item.variante?.id || null,
        cantidad: item.cantidad,
      }))
    );
    toast.success(`${seleccionados.length} producto(s) agregados al carrito.`);
    onCerrar?.();
  }

  return (
    <Modal
      abierto={abierto}
      onCerrar={onCerrar}
      titulo="Escanear ticket físico"
      descripcion="Carga una foto del ticket, pega o escribe las líneas y confirma los productos antes de agregarlos al carrito."
      ancho="xl"
    >
      <div className="space-y-4">
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="space-y-3">
            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-[var(--texto-suave)]">Foto del ticket (opcional)</span>
              <input
                type="file"
                accept="image/*"
                capture="environment"
                onChange={alCambiarImagen}
                className="block w-full text-xs text-[var(--texto-suave)] file:mr-3 file:rounded-lg file:border-0 file:bg-[var(--superficie-2)] file:px-3 file:py-2 file:text-xs file:font-semibold"
              />
            </label>
            {imagen?.url ? (
              <div className="overflow-hidden rounded-xl border border-[var(--borde)] bg-[var(--superficie-2)]">
                <img src={imagen.url} alt="Ticket" className="max-h-56 w-full object-contain" />
              </div>
            ) : (
              <div className="flex min-h-36 items-center justify-center rounded-xl border border-dashed border-[var(--borde)] bg-[var(--superficie-2)] p-4 text-center text-xs text-[var(--texto-suave)]">
                <div>
                  <ImagePlus className="mx-auto mb-2 h-6 w-6" />
                  Puedes tomar foto del ticket para revisarlo mientras confirmas el texto.
                </div>
              </div>
            )}
          </div>

          <div className="space-y-3">
            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-[var(--texto-suave)]">Texto del ticket (una línea por producto)</span>
              <textarea
                value={texto}
                onChange={(e) => setTexto(e.target.value)}
                rows={10}
                placeholder={"Ejemplo:\n2x Harina PAN\n1 Aceite 1L\n3 Refresco Cola"}
                className="w-full rounded-xl border border-[var(--borde)] bg-[var(--superficie)] px-3 py-2 text-sm outline-none focus:border-[var(--primario)]"
              />
            </label>
            <div className="flex flex-wrap justify-end gap-2">
              <Boton variante="secundario" onClick={() => setModalQr(true)}>
                <QrCode className="h-4 w-4" />
                Usar teléfono
              </Boton>
              <Boton variante="secundario" onClick={analizar}>
                <FileSearch className="h-4 w-4" />
                Analizar texto
              </Boton>
            </div>
            <p className="text-[11px] text-[var(--texto-suave)]">Puedes usar la cámara de esta PC cargando la foto o conectar tu teléfono con QR para escanear.</p>
          </div>
        </div>

        {analizado ? (
          <div className="rounded-2xl border border-[var(--borde)]">
            <div className="border-b border-[var(--borde)] px-4 py-3">
              <p className="text-sm font-semibold">Productos detectados</p>
              <p className="text-[11px] text-[var(--texto-suave)]">Revisa coincidencias antes de agregarlas al carrito.</p>
            </div>
            {resultados.length === 0 ? (
              <div className="px-4 py-6 text-center text-sm text-[var(--texto-suave)]">No se detectaron productos.</div>
            ) : (
              <div className="divide-y divide-[var(--borde)]">
                {resultados.map((item, indice) => {
                  const nombre = item.producto
                    ? `${item.producto.nombre}${item.variante?.nombre ? ` · ${item.variante.nombre}` : ""}`
                    : item.nombreDetectado;
                  const encontrado = item.estado === "encontrado";
                  const sinStock = item.estado === "sin_stock";
                  return (
                    <div key={`${item.linea}-${indice}`} className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          {encontrado ? (
                            <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--primario)]" />
                          ) : (
                            <TriangleAlert className={`h-4 w-4 shrink-0 ${sinStock ? "text-[var(--advertencia)]" : "text-[var(--peligro)]"}`} />
                          )}
                          <p className="truncate text-sm font-medium text-[var(--texto)]">{nombre}</p>
                        </div>
                        <p className="mt-0.5 text-[11px] text-[var(--texto-suave)]">
                          Ticket: “{item.linea}” · {encontrado ? "Encontrado en inventario" : sinStock ? "Encontrado pero sin stock suficiente" : "No encontrado en inventario"}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <Entrada
                          type="number"
                          min="1"
                          step="1"
                          value={item.cantidad}
                          onChange={(e) => cambiarCantidad(indice, e.target.value)}
                          className="w-20"
                          disabled={!item.producto}
                        />
                        <label className="flex items-center gap-2 text-xs text-[var(--texto-suave)]">
                          <input
                            type="checkbox"
                            checked={item.seleccionado}
                            onChange={() => cambiarSeleccion(indice)}
                            disabled={!item.producto}
                          />
                          Agregar
                        </label>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ) : null}

        <div className="flex justify-end gap-2">
          <Boton variante="secundario" onClick={onCerrar}>Cerrar</Boton>
          <Boton onClick={agregar} disabled={!seleccionados.length}>
            <Camera className="h-4 w-4" />
            Agregar al carrito ({seleccionados.length})
          </Boton>
        </div>
      </div>
      <ModalEmparejamientoQR
        abierto={modalQr}
        onCerrar={() => setModalQr(false)}
        onScan={agregarTextoEscaneado}
        cerrarAlEscanear={false}
        modo="ticket"
      />
    </Modal>
  );
}
