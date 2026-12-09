"use client";

import { useEffect, useRef, useState } from "react";
import {
  HelpCircle,
  Mic,
  ReceiptText,
  Repeat2,
  Undo2,
  Volume2,
} from "lucide-react";
import Modal from "@/components/ui/Modal";
import Boton from "@/components/ui/Boton";
import Alerta from "@/components/ui/Alerta";
import Etiqueta from "@/components/ui/Etiqueta";
import { formatearNumero, formatearUsd, formatearVes } from "@/lib/utilidades/formato";
import { precioUnitarioVariante } from "@/lib/utilidades/precios";
import {
  iniciarReconocimientoVoz,
  detenerReconocimientoVoz,
  reconocimientoVozDisponible,
} from "@/lib/voz/reconocimientoVoz";
import { detenerVoz } from "@/lib/voz/sintesisVoz";
import { useVoz } from "@/context/VozContext";
import {
  detectarIntencionVoz,
  extraerCantidadDeComando,
  extraerIndiceOpcion,
  extraerTextoDeProducto,
  normalizarTextoVoz,
} from "@/lib/voz/comandosVenta";
import { buscarCandidatosVoz } from "@/lib/voz/buscarProductoVoz";
import { calcularResumenVenta } from "@/lib/voz/resumosVentas";
import {
  textoConfirmacionPrecio,
  textoConfirmacionVenta,
} from "@/lib/voz/confirmaciones";

const ESTADOS = {
  INACTIVO: "inactivo",
  ESCUCHANDO: "escuchando",
  PROCESANDO: "procesando",
  ERROR: "error",
};

const INSTRUCCIONES = [
  { titulo: "Consultar precio", ejemplo: "“Precio Doritos”" },
  { titulo: "Cobrar un producto", ejemplo: "“Cobrar tres harinas PAN”" },
  { titulo: "Confirmar la venta", ejemplo: "“Sí” o “Confirmo”" },
  { titulo: "Elegir una opción", ejemplo: "“La dos” o di el nombre" },
  { titulo: "Repetir", ejemplo: "“Repite”" },
  { titulo: "Deshacer / cancelar", ejemplo: "“Deshacer”" },
];

const SALUDO =
  "Hola. Puedo consultar precios o registrar ventas con tus datos. Toca Hablar y dime, por ejemplo: precio del atún, o cobrar tres harinas PAN.";

function coincideOpcion(texto, nombre) {
  const consulta = normalizarTextoVoz(texto);
  const objetivo = normalizarTextoVoz(nombre);
  if (!consulta || !objetivo) return false;
  if (consulta.includes(objetivo)) return true;
  const tokensObjetivo = objetivo.split(" ").filter(Boolean);
  return tokensObjetivo.every((token) => consulta.split(" ").includes(token));
}

export default function AsistenteVozPOS({
  productos,
  aplicarIva,
  porcentajeIva,
  onConfirmSale,
}) {
  const { hablar: hablarConVoz } = useVoz();
  const [abierto, setAbierto] = useState(false);
  const [estado, setEstado] = useState(ESTADOS.INACTIVO);
  const [mensaje, setMensaje] = useState(SALUDO);
  const [transcripcion, setTranscripcion] = useState("");
  const [error, setError] = useState("");
  const [pendiente, setPendiente] = useState(null);
  const [solicitud, setSolicitud] = useState(null);
  const [resumen, setResumen] = useState(null);
  const [consultaPrecio, setConsultaPrecio] = useState(null);
  const [mostrarInstrucciones, setMostrarInstrucciones] = useState(false);

  const instanciaRef = useRef(null);
  const ultimoMensajeRef = useRef(SALUDO);
  const pendienteRef = useRef(null);
  const solicitudRef = useRef(null);
  const resumenRef = useRef(null);
  const consultaPrecioRef = useRef(null);

  useEffect(() => {
    return () => {
      detenerReconocimientoVoz(instanciaRef.current);
      detenerVoz();
    };
  }, []);

  function guardarPendiente(valor) {
    pendienteRef.current = valor;
    setPendiente(valor);
  }

  function guardarSolicitud(nuevaSolicitud, nuevoResumen) {
    solicitudRef.current = nuevaSolicitud;
    resumenRef.current = nuevoResumen;
    setSolicitud(nuevaSolicitud);
    setResumen(nuevoResumen);
  }

  async function decir(texto, opciones = {}) {
    const limpio = String(texto || "").trim();
    if (!limpio) return;
    setMensaje(limpio);
    if (opciones.recordar !== false) ultimoMensajeRef.current = limpio;
    if (opciones.hablar === false) return;
    detenerReconocimientoVoz(instanciaRef.current);
    instanciaRef.current = null;
    await hablarConVoz(limpio, { forzar: true });
  }

  async function fallar(mensajeError) {
    setEstado(ESTADOS.ERROR);
    setError(mensajeError);
    await decir(mensajeError);
  }

  function guardarConsultaPrecio(valor) {
    consultaPrecioRef.current = valor;
    setConsultaPrecio(valor);
  }

  function reiniciarConversacion() {
    guardarPendiente(null);
    guardarSolicitud(null, null);
    guardarConsultaPrecio(null);
    setError("");
  }

  async function solicitarConfirmacionPrecio(producto, variante) {
    guardarConsultaPrecio({ producto, variante });
    const pregunta = textoConfirmacionPrecio(producto, variante);
    setEstado(ESTADOS.INACTIVO);
    await decir(pregunta);
  }

  async function confirmarConsultaPrecio() {
    const consulta = consultaPrecioRef.current;
    if (!consulta) {
      setEstado(ESTADOS.INACTIVO);
      await decir("No tengo ninguna pregunta pendiente.");
      return;
    }
    guardarConsultaPrecio(null);
    setEstado(ESTADOS.INACTIVO);
    await responderPrecio(consulta.producto, consulta.variante);
  }

  function abrirAsistente() {
    setAbierto(true);
    setError("");
    setTranscripcion("");
    setEstado(ESTADOS.INACTIVO);
    if (!ultimoMensajeRef.current) {
      setMensaje(SALUDO);
      ultimoMensajeRef.current = SALUDO;
    }
    void hablarConVoz(ultimoMensajeRef.current || SALUDO, { forzar: true });
  }

  function cerrarAsistente() {
    detenerReconocimientoVoz(instanciaRef.current);
    instanciaRef.current = null;
    detenerVoz();
    setAbierto(false);
    setEstado(ESTADOS.INACTIVO);
    setTranscripcion("");
    setError("");
  }

  function manejarError(codigo) {
    detenerReconocimientoVoz(instanciaRef.current);
    instanciaRef.current = null;
    const mensajeError =
      codigo === "not-allowed" || codigo === "service-not-allowed"
        ? "Necesito permiso para usar el micrófono. Actívalo en el navegador."
        : codigo === "no-speech"
          ? "No te escuché. Toca Hablar e intenta de nuevo."
          : codigo === "audio-capture"
            ? "No se detectó ningún micrófono."
            : codigo === "unsupported"
              ? "Este navegador no soporta reconocimiento de voz. Usa Chrome o Edge."
              : "No pude escuchar el comando.";
    void fallar(mensajeError);
  }

  function iniciarEscucha() {
    if (!reconocimientoVozDisponible()) {
      void fallar(
        "Este navegador no soporta reconocimiento de voz. Usa Chrome o Edge."
      );
      return;
    }
    if (estado === ESTADOS.ESCUCHANDO) {
      detenerReconocimientoVoz(instanciaRef.current);
      instanciaRef.current = null;
      setEstado(ESTADOS.INACTIVO);
      return;
    }
    if (estado === ESTADOS.PROCESANDO) return;

    detenerVoz();
    setError("");
    setTranscripcion("");
    setEstado(ESTADOS.ESCUCHANDO);
    instanciaRef.current = iniciarReconocimientoVoz({
      onResultado: (texto) => {
        void manejarResultado(texto);
      },
      onError: (codigo) => manejarError(codigo),
      onEstado: (nuevo) => {
        if (nuevo === ESTADOS.ESCUCHANDO) setEstado(ESTADOS.ESCUCHANDO);
      },
    });
  }

  function mostrarOpciones(tipo, opciones, contexto = {}) {
    guardarPendiente({ tipo, opciones, ...contexto });
    setError("");
  }

  async function responderPrecio(producto, variante) {
    const precios = precioUnitarioVariante(producto, variante);
    const stock = Number(variante ? variante.stock : producto.stock) || 0;
    let texto = `El precio de ${producto.nombre}${
      variante ? ` variante ${variante.nombre}` : ""
    } es ${formatearVes(precios.ves)}, ${formatearUsd(precios.usd)}.`;

    if (producto.variantes?.length && !variante) {
      const detalles = producto.variantes.slice(0, 4).map((registro) => {
        const precioVariante = precioUnitarioVariante(producto, registro);
        return `${registro.nombre}: ${formatearVes(precioVariante.ves)}`;
      });
      texto += ` Variantes: ${detalles.join(". ")}.`;
    }

    texto += ` Stock disponible: ${formatearNumero(stock)}.`;
    reiniciarConversacion();
    setEstado(ESTADOS.INACTIVO);
    await decir(texto);
  }

  async function prepararVenta(producto, variante, cantidad) {
    const cantidadNumero = Math.max(1, Math.floor(Number(cantidad) || 1));
    const stock = Number(variante ? variante.stock : producto.stock) || 0;

    if (stock <= 0) {
      guardarPendiente(null);
      await fallar(`No hay stock disponible de ${producto.nombre}.`);
      return;
    }
    if (cantidadNumero > stock) {
      guardarPendiente(null);
      await fallar(
        `Solo hay ${formatearNumero(stock)} disponibles de ${producto.nombre}.`
      );
      return;
    }

    const calculado = calcularResumenVenta({
      producto,
      variante,
      cantidad: cantidadNumero,
      aplicarIva,
      porcentajeIva,
    });

    guardarPendiente(null);
    guardarSolicitud(
      { producto, variante, cantidad: cantidadNumero },
      calculado
    );
    setEstado(ESTADOS.INACTIVO);
    await decir(
      textoConfirmacionVenta({
        producto,
        variante,
        cantidad: cantidadNumero,
        totalTexto: formatearVes(calculado.totalVes),
      })
    );
  }

  async function resolverOpcion(seleccion, contexto) {
    if (contexto.modo === "precio") {
      await solicitarConfirmacionPrecio(seleccion.producto, seleccion.variante);
      return;
    }

    const producto = seleccion.producto;
    if (producto.variantes?.length && !seleccion.variante) {
      const opciones = producto.variantes.map((variante) => ({
        nombre: variante.nombre,
        producto,
        variante,
      }));
      mostrarOpciones("variante", opciones, {
        modo: "venta",
        cantidad: contexto.cantidad,
      });
      setEstado(ESTADOS.INACTIVO);
      await decir(
        `¿Cuál variante de ${producto.nombre}? ${opciones
          .map((opcion, indice) => `${indice + 1}: ${opcion.nombre}`)
          .join(". ")}.`
      );
      return;
    }

    await prepararVenta(producto, seleccion.variante, contexto.cantidad);
  }

  async function procesarPrecio(texto) {
    const consulta = extraerTextoDeProducto(texto);
    if (!consulta) {
      setEstado(ESTADOS.INACTIVO);
      await decir("¿De qué producto quieres saber el precio?");
      return;
    }

    const candidatos = buscarCandidatosVoz({ texto: consulta, productos });
    if (candidatos.length === 0) {
      setEstado(ESTADOS.INACTIVO);
      await decir(
        `No encontré "${consulta}" en tu inventario activo. Intenta con otro nombre.`
      );
      return;
    }

    const ambiguo =
      candidatos.length > 1 &&
      candidatos[1].puntuacion >= candidatos[0].puntuacion - 20;

    if (ambiguo) {
      const opciones = candidatos.slice(0, 5).map((candidato) => ({
        nombre: candidato.variante
          ? `${candidato.producto.nombre} ${candidato.variante.nombre}`
          : candidato.producto.nombre,
        producto: candidato.producto,
        variante: candidato.variante,
      }));
      mostrarOpciones("producto", opciones, { modo: "precio" });
      setEstado(ESTADOS.INACTIVO);
      await decir(
        `Encontré varios productos. ${opciones
          .map((opcion, indice) => `${indice + 1}: ${opcion.nombre}`)
          .join(". ")}. ¿Cuál quieres consultar?`
      );
      return;
    }

    await solicitarConfirmacionPrecio(
      candidatos[0].producto,
      candidatos[0].variante
    );
  }

  async function procesarVenta(texto) {
    const cantidad = Math.max(1, extraerCantidadDeComando(texto));
    const consulta = extraerTextoDeProducto(texto);
    if (!consulta) {
      setEstado(ESTADOS.INACTIVO);
      await decir("¿Qué producto quieres cobrar?");
      return;
    }

    const candidatos = buscarCandidatosVoz({ texto: consulta, productos });
    if (candidatos.length === 0) {
      setEstado(ESTADOS.INACTIVO);
      await decir(
        `No encontré "${consulta}" en tu inventario activo. Intenta con otro nombre.`
      );
      return;
    }

    const ambiguo =
      candidatos.length > 1 &&
      candidatos[1].puntuacion >= candidatos[0].puntuacion - 20;

    if (ambiguo) {
      const opciones = candidatos.slice(0, 5).map((candidato) => ({
        nombre: candidato.variante
          ? `${candidato.producto.nombre} ${candidato.variante.nombre}`
          : candidato.producto.nombre,
        producto: candidato.producto,
        variante: candidato.variante,
      }));
      mostrarOpciones("producto", opciones, { modo: "venta", cantidad });
      setEstado(ESTADOS.INACTIVO);
      await decir(
        `Encontré varios productos. ${opciones
          .map((opcion, indice) => `${indice + 1}: ${opcion.nombre}`)
          .join(". ")}. ¿Cuál quieres cobrar?`
      );
      return;
    }

    await resolverOpcion(candidatos[0], { modo: "venta", cantidad });
  }

  async function confirmarVenta() {
    const solicitudActual = solicitudRef.current;
    const resumenActual = resumenRef.current;
    if (!solicitudActual || !resumenActual) {
      setEstado(ESTADOS.INACTIVO);
      await decir(
        "No hay ninguna venta pendiente. Di, por ejemplo: cobrar dos harinas PAN."
      );
      return;
    }

    setEstado(ESTADOS.PROCESANDO);
    const resultado = await Promise.resolve(
      onConfirmSale?.({
        product: solicitudActual.producto,
        quantity: solicitudActual.cantidad,
        total: resumenActual.totalVes,
        variante: solicitudActual.variante,
      })
    );

    if (resultado && resultado.ok === false) {
      await fallar(resultado.error || "No se pudo registrar la venta.");
      return;
    }

    guardarSolicitud(null, null);
    setEstado(ESTADOS.INACTIVO);
    await decir(
      `Listo. ${
        resultado?.numeroFactura
          ? `Factura ${resultado.numeroFactura} registrada`
          : "Venta registrada"
      } por ${formatearVes(resumenActual.totalVes)}.`
    );
  }

  async function deshacer() {
    reiniciarConversacion();
    setEstado(ESTADOS.INACTIVO);
    await decir("Listo, cancelé la acción pendiente.");
  }

  async function repetir() {
    setEstado(ESTADOS.INACTIVO);
    await decir(ultimoMensajeRef.current || SALUDO, { recordar: false });
  }

  async function alternarInstrucciones() {
    const nuevo = !mostrarInstrucciones;
    setMostrarInstrucciones(nuevo);
    if (nuevo) {
      await decir(
        "Puedes decir: precio del atún. Cobrar tres harinas PAN. Sí, para confirmar. La dos, para elegir una opción. Repite, para escuchar otra vez. Deshacer, para cancelar.",
        { recordar: false }
      );
    }
  }

  async function manejarResultado(texto) {
    setEstado(ESTADOS.PROCESANDO);
    setTranscripcion(texto);

    try {
      const pendienteActual = pendienteRef.current;
      if (pendienteActual) {
        const opciones = pendienteActual.opciones || [];
        const indice = extraerIndiceOpcion(texto, opciones.length);
        let seleccion = indice ? opciones[indice - 1] : null;
        if (!seleccion) {
          seleccion = opciones.find((opcion) => coincideOpcion(texto, opcion.nombre));
        }
        if (seleccion) {
          guardarPendiente(null);
          await resolverOpcion(seleccion, pendienteActual);
          return;
        }
        guardarPendiente(null);
      }

      const intencion = detectarIntencionVoz(texto);
      if (intencion === "confirmar") {
        const consultaActual = consultaPrecioRef.current;
        if (consultaActual) {
          await confirmarConsultaPrecio();
          return;
        }
        await confirmarVenta();
        return;
      }
      if (intencion === "cancelar") {
        await deshacer();
        return;
      }
      if (intencion === "repetir") {
        await repetir();
        return;
      }
      if (intencion === "ayuda") {
        setMostrarInstrucciones(true);
        setEstado(ESTADOS.INACTIVO);
        await decir(
          "Puedo consultar precios y registrar ventas con tus datos locales. Di: precio del atún, o cobrar tres harinas PAN. También puedes decir repetir, deshacer o ayuda."
        );
        return;
      }
      if (intencion === "precio") {
        guardarConsultaPrecio(null);
        guardarSolicitud(null, null);
        await procesarPrecio(texto);
        return;
      }
      if (intencion === "venta") {
        guardarConsultaPrecio(null);
        guardarSolicitud(null, null);
        await procesarVenta(texto);
        return;
      }

      setEstado(ESTADOS.INACTIVO);
      await decir(
        "No entendí el comando. Puedes decir: precio del atún, o cobrar tres harinas PAN."
      );
    } catch (err) {
      await fallar(err?.message || "Ocurrió un error procesando el comando.");
    }
  }

  function elegirOpcion(indice) {
    const pendienteActual = pendienteRef.current;
    if (!pendienteActual) return;
    const seleccion = pendienteActual.opciones?.[indice];
    if (!seleccion) return;
    guardarPendiente(null);
    void resolverOpcion(seleccion, pendienteActual);
  }

  const escuchando = estado === ESTADOS.ESCUCHANDO;
  const procesando = estado === ESTADOS.PROCESANDO;

  return (
    <div className="flex items-center gap-2">
      <Boton
        variante="secundario"
        onClick={abrirAsistente}
        title="Asistente de voz"
      >
        <Mic className="h-4 w-4" />
        <span className="hidden sm:inline">Voz</span>
      </Boton>

      <Modal
        abierto={abierto}
        onCerrar={cerrarAsistente}
        titulo="Asistente de voz"
        descripcion="Consulta precios y registra ventas usando solo los datos de este equipo."
        ancho="md"
        bloqueado={procesando}
      >
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <Etiqueta
              variante={escuchando ? "info" : error ? "peligro" : "exito"}
            >
              <span
                className={[
                  "h-2 w-2 rounded-full",
                  escuchando
                    ? "animate-pulse bg-[var(--info)]"
                    : error
                      ? "bg-[var(--peligro)]"
                      : "bg-[var(--primario)]",
                ].join(" ")}
              />
              {escuchando
                ? "Escuchando…"
                : procesando
                  ? "Procesando…"
                  : error
                    ? "Necesito atención"
                    : "Listo para escuchar"}
            </Etiqueta>
            <span className="text-[10px] uppercase tracking-wide text-[var(--texto-tenue)]">
              Datos locales
            </span>
          </div>

          <div className="rounded-2xl border border-[var(--borde)] bg-[var(--superficie-2)] p-4">
            <p className="text-2xl font-bold leading-snug text-[var(--texto)] sm:text-3xl">
              {escuchando ? "Te escucho…" : mensaje}
            </p>
            {transcripcion ? (
              <p className="mt-3 text-sm text-[var(--texto-suave)]">
                Tú dijiste: “{transcripcion}”
              </p>
            ) : null}
          </div>

          {error ? (
            <Alerta tipo="error" titulo="Asistente de voz">
              {error}
            </Alerta>
          ) : null}

          {consultaPrecio ? (
            <div className="rounded-2xl border border-[var(--borde)] bg-[var(--superficie)] p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--texto-suave)]">
                Confirmación
              </p>
              <p className="mt-2 text-lg font-bold text-[var(--texto)]">
                {textoConfirmacionPrecio(consultaPrecio.producto, consultaPrecio.variante)}
              </p>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <Boton variante="secundario" onClick={deshacer}>
                  No
                </Boton>
                <Boton onClick={confirmarConsultaPrecio} disabled={procesando}>
                  Sí, decir precio
                </Boton>
              </div>
            </div>
          ) : null}

          {pendiente?.opciones?.length ? (
            <div className="grid gap-2">
              {pendiente.opciones.map((opcion, indice) => (
                <button
                  key={`${opcion.nombre}-${indice}`}
                  type="button"
                  onClick={() => elegirOpcion(indice)}
                  className="flex items-center gap-3 rounded-xl border border-[var(--borde)] bg-[var(--superficie)] px-3 py-2.5 text-left text-base font-semibold transition hover:border-[var(--primario)]/50 hover:bg-[var(--superficie-2)]"
                >
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--primario-suave)] text-sm font-bold text-[var(--primario-fuerte)]">
                    {indice + 1}
                  </span>
                  {opcion.nombre}
                </button>
              ))}
            </div>
          ) : null}

          {solicitud && resumen ? (
            <div className="rounded-2xl border border-[var(--primario)]/30 bg-[var(--primario-suave)] p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-base font-bold text-[var(--primario-fuerte)]">
                    {solicitud.producto.nombre}
                    {solicitud.variante ? ` · ${solicitud.variante.nombre}` : ""}
                  </p>
                  <p className="mt-1 text-sm font-semibold text-[var(--primario-fuerte)]">
                    {textoConfirmacionVenta({
                      producto: solicitud.producto,
                      variante: solicitud.variante,
                      cantidad: solicitud.cantidad,
                      totalTexto: formatearVes(resumen.totalVes),
                    })}
                  </p>
                  <p className="mt-1 text-sm text-[var(--primario-fuerte)]/80">
                    Cantidad: {formatearNumero(solicitud.cantidad)}
                  </p>
                  <p className="mt-1 text-sm text-[var(--primario-fuerte)]/80">
                    Unitario: {formatearVes(resumen.precioUnitarioVes)}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-xl font-bold text-[var(--primario-fuerte)]">
                    {formatearVes(resumen.totalVes)}
                  </p>
                  <p className="text-xs text-[var(--primario-fuerte)]/80">
                    {formatearUsd(resumen.totalUsd)}
                  </p>
                </div>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <Boton variante="secundario" onClick={deshacer}>
                  <Undo2 className="h-4 w-4" />
                  Deshacer
                </Boton>
                <Boton onClick={confirmarVenta} cargando={procesando}>
                  <ReceiptText className="h-4 w-4" />
                  Confirmar cobro
                </Boton>
              </div>
            </div>
          ) : null}

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Boton
              onClick={iniciarEscucha}
              disabled={procesando}
              className="col-span-2 h-14 text-base"
            >
              <Mic className="h-5 w-5" />
              {escuchando ? "Detener" : "Hablar"}
            </Boton>
            <Boton variante="secundario" onClick={repetir} disabled={procesando}>
              <Repeat2 className="h-4 w-4" />
              Repetir
            </Boton>
            <Boton
              variante="secundario"
              onClick={alternarInstrucciones}
              disabled={procesando}
            >
              <HelpCircle className="h-4 w-4" />
              Instrucciones
            </Boton>
          </div>

          <Boton
            variante="fantasma"
            onClick={deshacer}
            disabled={procesando}
            className="w-full"
          >
            <Undo2 className="h-4 w-4" />
            Deshacer / cancelar
          </Boton>

          {mostrarInstrucciones ? (
            <div className="rounded-2xl border border-[var(--borde)] p-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-[var(--texto-suave)]">
                  Qué puedes decir
                </p>
                <Boton
                  variante="fantasma"
                  tamano="sm"
                  onClick={() => void decir(INSTRUCCIONES.map((item) => item.ejemplo.replace(/[“”]/g, "")).join(". "), { recordar: false })}
                >
                  <Volume2 className="h-3.5 w-3.5" />
                  Escuchar
                </Boton>
              </div>
              <ul className="mt-2 space-y-1.5 text-xs text-[var(--texto-suave)]">
                {INSTRUCCIONES.map((item) => (
                  <li key={item.titulo} className="flex flex-wrap gap-1">
                    <strong className="text-[var(--texto)]">{item.titulo}:</strong>
                    <span>{item.ejemplo}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      </Modal>
    </div>
  );
}
