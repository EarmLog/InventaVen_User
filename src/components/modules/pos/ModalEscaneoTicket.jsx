"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Camera,
  CheckCircle2,
  FileSearch,
  ImagePlus,
  QrCode,
  RefreshCcw,
  ScanText,
  TriangleAlert,
  BrainCircuit,
} from "lucide-react";
import { toast } from "sonner";
import Modal from "@/components/ui/Modal";
import Alerta from "@/components/ui/Alerta";
import Boton from "@/components/ui/Boton";
import Entrada from "@/components/ui/Entrada";
import Selector from "@/components/ui/Selector";
import Etiqueta from "@/components/ui/Etiqueta";
import ModalEmparejamientoQR from "@/components/ui/ModalEmparejamientoQR";
import {
  analizarTextoTicket,
  analizarTicketOcr,
  evaluarFilaConProducto,
} from "@/lib/utilidades/ticket";
import {
  etiquetaUnidad,
  esUnidadPaquete,
} from "@/lib/utilidades/ticketColumnas";
import { leerTicketConOcrDetallado, ocrSoportado } from "@/lib/ocr/ocrTicket";
import {
  formatearNumero,
  formatearPeso,
  formatearUsd,
  formatearVes,
  redondear,
} from "@/lib/utilidades/formato";

const ETIQUETA_CONFIANZA = {
  alta: { texto: "Alta", variante: "exito" },
  media: { texto: "Media", variante: "info" },
  baja: { texto: "Baja", variante: "advertencia" },
};

function nivelConfianza(confianza) {
  if (!confianza || confianza <= 0) return null;
  if (confianza >= 80) return ETIQUETA_CONFIANZA.alta;
  if (confianza >= 60) return ETIQUETA_CONFIANZA.media;
  return ETIQUETA_CONFIANZA.baja;
}

function formatoMoneda(valor, moneda) {
  if (moneda === "USD") return formatearUsd(valor);
  if (moneda === "VES") return formatearVes(valor);
  return formatearNumero(valor);
}

function archivoADataUrl(archivo) {
  return new Promise((resolver, rechazar) => {
    const lector = new FileReader();
    lector.onload = () => resolver(String(lector.result));
    lector.onerror = () => rechazar(new Error("No se pudo leer la imagen."));
    lector.readAsDataURL(archivo);
  });
}

function formatearDiferenciaPct(valor) {
  if (valor == null) return "";
  const senal = valor > 0 ? "+" : "";
  return `${senal}${formatearNumero(Math.round(valor * 100) / 100)}%`;
}

export default function ModalEscaneoTicket({
  abierto,
  onCerrar,
  productos = [],
  onAgregarLineas,
  tasa = 0,
  toleranciaPrecio = 5,
}) {
  const [imagen, setImagen] = useState(null);
  const [texto, setTexto] = useState("");
  const [resultados, setResultados] = useState([]);
  const [analizado, setAnalizado] = useState(false);
  const [modalQr, setModalQr] = useState(false);
  const [ocrActivo, setOcrActivo] = useState(false);
  const [ocrProgreso, setOcrProgreso] = useState(null);
  const [ocrError, setOcrError] = useState("");
  const [rotacion, setRotacion] = useState(0);
  const [lineasOcr, setLineasOcr] = useState([]);
  const [iaActivo, setIaActivo] = useState(false);
  const [iaError, setIaError] = useState("");

  const opciones = useMemo(
    () => ({ tasa: Number(tasa) || 0, toleranciaPrecio: Number(toleranciaPrecio) || 5 }),
    [tasa, toleranciaPrecio]
  );

  useEffect(() => {
    if (!abierto) return;
    setImagen(null);
    setTexto("");
    setResultados([]);
    setAnalizado(false);
    setModalQr(false);
    setOcrActivo(false);
    setOcrProgreso(null);
    setOcrError("");
    setRotacion(0);
    setLineasOcr([]);
    setIaActivo(false);
    setIaError("");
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
    setRotacion(0);
    setLineasOcr([]);
    setResultados([]);
    setAnalizado(false);
    setOcrError("");
    setIaError("");
  }

  function agregarTextoEscaneado(codigo) {
    const limpio = String(codigo || "").trim();
    if (!limpio) return;
    setTexto((prev) => (prev ? `${prev}\n${limpio}` : limpio));
    setAnalizado(false);
    toast.success("Texto recibido desde el teléfono.");
  }

  function analizar(entrada = texto) {
    const filas = analizarTextoTicket(entrada, productos, opciones);
    setResultados(filas);
    setAnalizado(true);
    if (!filas.length) {
      toast.info("No se detectaron líneas de productos. Revisa el texto del ticket.");
    }
  }

  async function leerConOcr() {
    if (!imagen?.archivo) {
      toast.error("Carga primero una foto del ticket.");
      return;
    }
    setOcrActivo(true);
    setOcrError("");
    setOcrProgreso({ progreso: 0, mensaje: "Preparando OCR..." });
    try {
      const salida = await leerTicketConOcrDetallado(imagen.archivo, {
        rotar: rotacion,
        onProgreso: setOcrProgreso,
      });
      if (!salida || !salida.texto) {
        toast.info("No se detectó texto en la foto. Prueba con mejor luz o escríbelo a mano.");
        setTexto("");
        return;
      }
      setTexto(salida.texto);
      setLineasOcr(salida.lineas || []);
      const filas = (salida.lineas || []).length
        ? analizarTicketOcr(salida.lineas, productos, opciones)
        : analizarTextoTicket(salida.texto, productos, opciones);
      setResultados(filas);
      setAnalizado(true);
      toast.success("Texto reconocido con OCR.");
    } catch (error) {
      setOcrError(error?.message || "No se pudo leer la foto del ticket.");
      toast.error(error?.message || "No se pudo leer la foto del ticket.");
    } finally {
      setOcrActivo(false);
    }
  }

  function rotarImagen() {
    setRotacion((prev) => (prev + 90) % 360);
    setResultados([]);
    setAnalizado(false);
    setTexto("");
    setLineasOcr([]);
    toast.info("Imagen rotada. Presiona «Leer foto con OCR» para volver a analizar.");
  }

  async function leerConIa() {
    if (!imagen?.archivo) {
      toast.error("Carga primero una foto del ticket.");
      return;
    }
    setIaActivo(true);
    setIaError("");
    try {
      const dataUrl = await archivoADataUrl(imagen.archivo);
      const respuesta = await fetch("/api/ocr", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ imagen: dataUrl }),
      });
      const datos = await respuesta.json().catch(() => ({}));
      if (!respuesta.ok || !datos?.filas?.length) {
        throw new Error(
          datos?.error || "La lectura con IA no devolvió resultados o no está configurada."
        );
      }
      const textoFila = datos.filas
        .map((f) => `${f.cantidad || 1} ${f.descripcion}`)
        .join("\n");
      setTexto(textoFila);
      const filas = analizarTextoTicket(textoFila, productos, opciones);
      setResultados(filas);
      setAnalizado(true);
      toast.success(`${datos.filas.length} producto(s) reconocidos con IA.`);
    } catch (error) {
      setIaError(error?.message || "Error al leer con IA.");
      toast.error(error?.message || "Error al leer con IA.");
    } finally {
      setIaActivo(false);
    }
  }

  function cambiarSeleccion(indice) {
    setResultados((prev) =>
      prev.map((item, i) => (i === indice ? { ...item, seleccionado: !item.seleccionado } : item))
    );
  }

  function cambiarCantidad(indice, valor) {
    const cantidad = Math.max(0.001, Number(valor) || 0);
    setResultados((prev) => {
      const items = [...prev];
      const item = { ...items[indice], cantidadUnidades: redondear(cantidad, 3) };
      if (item.producto) {
        const evaluado = evaluarFilaConProducto(item, item.producto, item.variante, opciones);
        items[indice] = evaluado;
      } else {
        items[indice] = item;
      }
      return items;
    });
  }

  const opcionesProductos = useMemo(() => {
    const lista = [];
    for (const producto of productos || []) {
      if (producto?.activo === false) continue;
      const variantes = (producto.variantes || []).filter((v) => v.activo !== false);
      if (!variantes.length) {
        lista.push({ valor: `${producto.id}::base`, etiqueta: producto.nombre });
      } else {
        for (const variante of variantes) {
          lista.push({
            valor: `${producto.id}::${variante.id}`,
            etiqueta: `${producto.nombre} · ${variante.nombre}`,
          });
        }
      }
    }
    return lista;
  }, [productos]);

  function reasignar(indice, valor) {
    if (!valor) return;
    const [productoId, varianteId] = valor.split("::");
    const producto = productos.find((p) => p.id === productoId);
    const variante = varianteId !== "base" ? (producto?.variantes || []).find((v) => v.id === varianteId) : null;
    if (!producto) return;
    setResultados((prev) =>
      prev.map((item, i) =>
        i === indice
          ? { ...evaluarFilaConProducto(item, producto, variante, { ...opciones, ambiguo: false }) }
          : item
      )
    );
  }

  function agregar() {
    const lineasAEnviar = [];
    const acumulados = {};
    for (const item of seleccionados) {
      if (!item.producto) continue;
      const variante = (item.producto?.variantes || []).find((v) => v.id === item.varianteId) || null;
      const stock = Number(variante ? variante.stock : item.producto.stock) || 0;
      const clave = `${item.producto.id}::${variante?.id || "base"}`;
      const ya = acumulados[clave] || 0;
      const disponible = Math.max(0, stock - ya);
      const cantidad = Math.min(
        Number(item.cantidadUnidades) || Number(item.cantidad) || 1,
        disponible
      );
      if (cantidad <= 0) {
        toast.warning(
          `Sin stock suficiente para ${item.producto.nombre}${item.variante ? ` (${item.variante.nombre})` : ""}.`
        );
        continue;
      }
      acumulados[clave] = (acumulados[clave] || 0) + cantidad;
      lineasAEnviar.push({
        producto: item.producto,
        varianteId: item.variante?.id || null,
        cantidad,
      });
    }
    if (!lineasAEnviar.length) {
      toast.error("Selecciona al menos un producto con stock disponible.");
      return;
    }
    onAgregarLineas?.(lineasAEnviar);
    toast.success(`${lineasAEnviar.length} producto(s) agregados al carrito.`);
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
              <span className="mb-1 block text-xs font-semibold text-[var(--texto-suave)]">
                Foto del ticket
              </span>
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
                <img
                  src={imagen.url}
                  alt="Ticket"
                  className="max-h-56 w-full object-contain transition-transform duration-300"
                  style={{ transform: `rotate(${rotacion}deg)` }}
                />
              </div>
            ) : (
              <div className="flex min-h-36 items-center justify-center rounded-xl border border-dashed border-[var(--borde)] bg-[var(--superficie-2)] p-4 text-center text-xs text-[var(--texto-suave)]">
                <div>
                  <ImagePlus className="mx-auto mb-2 h-6 w-6" />
                  Puedes tomar foto del ticket para revisarlo mientras confirmas el texto.
                </div>
              </div>
            )}

            <div className="flex flex-wrap gap-2">
              <Boton
                variante="secundario"
                onClick={() => void leerConOcr()}
                cargando={ocrActivo}
                disabled={!imagen?.archivo || !ocrSoportado()}
                className="flex-1"
              >
                <ScanText className="h-4 w-4" />
                Leer foto con OCR
              </Boton>
              {imagen?.archivo ? (
                <Boton variante="fantasma" onClick={rotarImagen} title="Rotar 90°">
                  <RefreshCcw className="h-4 w-4" />
                </Boton>
              ) : null}
              {imagen?.archivo ? (
                <Boton
                  variante="secundario"
                  onClick={() => void leerConIa()}
                  cargando={iaActivo}
                  disabled={iaActivo}
                >
                  <BrainCircuit className="h-4 w-4" />
                  IA
                </Boton>
              ) : null}
            </div>

            {rotacion !== 0 ? (
              <p className="text-[11px] text-[var(--advertencia)]">Rotada {rotacion}°</p>
            ) : null}

            {ocrProgreso && ocrActivo ? (
              <div>
                <div className="h-2 overflow-hidden rounded-full bg-[var(--superficie-3)]">
                  <div
                    className="h-full rounded-full bg-[var(--primario)] transition-all duration-300"
                    style={{
                      width: `${Math.round(
                        Math.min(1, Number(ocrProgreso.progreso) || 0) * 100
                      )}%`,
                    }}
                  />
                </div>
                <p className="mt-1 text-[10px] text-[var(--texto-suave)]">
                  {ocrProgreso.mensaje || "Procesando imagen..."}
                </p>
              </div>
            ) : null}
            {ocrError ? (
              <Alerta tipo="error" titulo="OCR no disponible">
                {ocrError}
              </Alerta>
            ) : null}
            {iaError ? (
              <Alerta tipo="error" titulo="IA no disponible">
                {iaError}
              </Alerta>
            ) : null}
            <p className="text-[10px] text-[var(--texto-tenue)]">
              El OCR es local y puede tardar unos segundos en teléfonos.
            </p>
          </div>

          <div className="space-y-3">
            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-[var(--texto-suave)]">
                Texto del ticket (una línea por producto)
              </span>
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
              <Boton variante="secundario" onClick={() => analizar()}>
                <FileSearch className="h-4 w-4" />
                Analizar texto
              </Boton>
            </div>
            <p className="text-[11px] text-[var(--texto-suave)]">
              Puedes usar la cámara de esta PC cargando la foto o conectar tu teléfono con QR para
              escanear.
            </p>
          </div>
        </div>

        {analizado ? (
          <div className="space-y-3">
            <p className="text-sm font-semibold">
              Productos detectados ({resultados.length})
            </p>
            {resultados.length === 0 ? (
              <div className="py-4 text-center text-sm text-[var(--texto-suave)]">
                No se detectaron productos.
              </div>
            ) : (
              <div className="space-y-2">
                {resultados.map((item, indice) => {
                  const nombre = item.producto
                    ? `${item.producto.nombre}${item.variante?.nombre ? ` · ${item.variante.nombre}` : ""}`
                    : item.descripcion;
                  const confianza = nivelConfianza(item.confianza);
                  const valorSelector = item.producto
                    ? `${item.producto.id}::${item.variante?.id || "base"}`
                    : "";
                  return (
                    <div
                      key={`${item.linea}-${indice}`}
                      className="rounded-xl border border-[var(--borde)] bg-[var(--superficie)] p-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold text-[var(--texto)]">
                            {nombre}
                          </p>
                          <p className="mt-0.5 truncate text-[11px] text-[var(--texto-suave)]">
                            “{item.linea}”
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {item.estado === "encontrado" ? (
                            <Etiqueta variante="exito">Encontrado</Etiqueta>
                          ) : item.estado === "precio_distinto" ? (
                            <Etiqueta variante="advertencia">Precio distinto</Etiqueta>
                          ) : item.estado === "sin_stock" ? (
                            <Etiqueta variante="peligro">Sin stock</Etiqueta>
                          ) : item.estado === "ambiguo" ? (
                            <Etiqueta variante="info">Ambiguo</Etiqueta>
                          ) : (
                            <Etiqueta variante="peligro">No encontrado</Etiqueta>
                          )}
                          {confianza ? (
                            <Etiqueta variante={confianza.variante}>
                              {confianza.texto}
                            </Etiqueta>
                          ) : null}
                          {item.puntaje ? (
                            <Etiqueta variante="neutra">{item.puntaje}</Etiqueta>
                          ) : null}
                        </div>
                      </div>

                      {item.producto ? (
                        <div className="mt-2 grid gap-2 text-xs sm:grid-cols-2 lg:grid-cols-3">
                          <div>
                            <label className="block text-[10px] text-[var(--texto-tenue)]">
                              Coincidencia
                            </label>
                            <Selector
                              value={valorSelector}
                              onChange={(e) => reasignar(indice, e.target.value)}
                              className="mt-0.5 w-full text-xs"
                            >
                              <option value="">Elegir producto</option>
                              {opcionesProductos.map((op) => (
                                <option key={op.valor} value={op.valor}>
                                  {op.etiqueta}
                                </option>
                              ))}
                            </Selector>
                          </div>
                          <div>
                            <label className="block text-[10px] text-[var(--texto-tenue)]">
                              Cantidad (unidades)
                            </label>
                            <Entrada
                              type="number"
                              min="0.001"
                              step="0.001"
                              value={redondear(
                                Number(item.cantidadUnidades) || Number(item.cantidad) || 1,
                                3
                              )}
                              onChange={(e) => cambiarCantidad(indice, e.target.value)}
                              className="mt-0.5 w-full"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] text-[var(--texto-tenue)]">
                              Stock
                            </label>
                            <p className="mt-0.5 font-semibold">
                              {Number.isFinite(item.stock)
                                ? formatearNumero(item.stock)
                                : "—"}
                            </p>
                          </div>
                          {item.empaque && item.empaque.unidadesPorEmpaque > 1 ? (
                            <div>
                              <label className="block text-[10px] text-[var(--texto-tenue)]">
                                Empaque
                              </label>
                              <p className="mt-0.5">
                                x{item.empaque.unidadesPorEmpaque} unidades
                              </p>
                            </div>
                          ) : null}
                          {item.comparacion ? (
                            <div className="sm:col-span-2 lg:col-span-3">
                              <label className="block text-[10px] text-[var(--texto-tenue)]">
                                Precio
                              </label>
                              <p className="mt-0.5">
                                Ticket:{" "}
                                {formatoMoneda(
                                  item.comparacion.precioTicket,
                                  item.comparacion.moneda
                                )}{" "}
                                · Sistema:{" "}
                                {formatoMoneda(
                                  item.comparacion.esperadoUnit,
                                  item.comparacion.moneda
                                )}
                                <span
                                  className={
                                    item.precioDistinto
                                      ? "ml-1 text-[var(--advertencia)]"
                                      : "ml-1 text-[var(--texto-suave)]"
                                  }
                                >
                                  ({formatearDiferenciaPct(item.comparacion.diferenciaPct)})
                                </span>
                              </p>
                            </div>
                          ) : null}
                        </div>
                      ) : (
                        <p className="mt-1 text-[11px] text-[var(--peligro)]">
                          No se encontró en el inventario. Puedes escribir el nombre manualmente en el
                          selector de arriba.
                        </p>
                      )}

                      <div className="mt-2 flex items-center justify-between border-t border-[var(--borde)] pt-2">
                        <label className="flex items-center gap-1.5 text-xs">
                          <input
                            type="checkbox"
                            checked={item.seleccionado}
                            onChange={() => cambiarSeleccion(indice)}
                            disabled={!item.producto || item.estado === "sin_stock"}
                          />
                          Agregar al carrito
                        </label>
                        {item.estado === "precio_distinto" ? (
                          <span className="text-[11px] text-[var(--advertencia)]">
                            El precio del ticket no coincide con el registrado
                          </span>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ) : null}

        <div className="flex justify-end gap-2">
          <Boton variante="secundario" onClick={onCerrar}>
            Cerrar
          </Boton>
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