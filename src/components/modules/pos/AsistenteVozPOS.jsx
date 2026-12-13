"use client";

import { useEffect, useRef, useState } from "react";
import {
  Hand,
  HelpCircle,
  Mic,
  ReceiptText,
  Repeat2,
  Undo2,
  Volume2,
  VolumeX,
} from "lucide-react";
import Modal from "@/components/ui/Modal";
import Boton from "@/components/ui/Boton";
import Alerta from "@/components/ui/Alerta";
import {
  formatearNumero,
  formatearUsd,
  formatearVes,
  formatearVesHablado,
} from "@/lib/utilidades/formato";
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
  detectarMetodoPago,
  esConsultaPrecio,
  esIntencionPago,
  esIntencionVentaCobro,
  extraerCantidadDeComando,
  extraerIndiceOpcion,
  extraerMonto,
  extraerMontoRecibido,
  extraerTextoDeProducto,
  normalizarTextoVoz,
} from "@/lib/voz/comandosVenta";
import { buscarCandidatosVoz, buscarGrupoPrecio } from "@/lib/voz/buscarProductoVoz";
import { calcularResumenVenta } from "@/lib/voz/resumosVentas";
import {
  describirProducto,
  etiquetaMetodoPago,
  textoConfirmacionCobro,
  textoConfirmacionPrecio,
  textoConfirmacionVenta,
  textoPreguntaMetodoPago,
  textoPreguntaMonto,
  textoResultadoVenta,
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
  { titulo: "Forma de pago", ejemplo: "“Efectivo”, “Punto”, “Biopago” o “Pago móvil”" },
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
  ivaActivo,
  porcentajeIva,
  onConfirmSale,
}) {
  const { hablarCliente, silenciado, alternarSilencio, calentarVoz } = useVoz();
  const [abierto, setAbierto] = useState(false);
  const [estado, setEstado] = useState(ESTADOS.INACTIVO);
  const [mensaje, setMensaje] = useState(SALUDO);
  const [transcripcion, setTranscripcion] = useState("");
  const [transcripcionParcial, setTranscripcionParcial] = useState("");
  const [error, setError] = useState("");
  const [pendiente, setPendiente] = useState(null);
  const [solicitud, setSolicitud] = useState(null);
  const [resumen, setResumen] = useState(null);
  const [consultaPrecio, setConsultaPrecio] = useState(null);
  const [mostrarInstrucciones, setMostrarInstrucciones] = useState(false);
  const [pasoPago, setPasoPago] = useState(null);
  const [metodoPago, setMetodoPago] = useState(null);
  const [manosLibres, setManosLibres] = useState(true);

  const instanciaRef = useRef(null);
  const ultimoMensajeRef = useRef(SALUDO);
  const pendienteRef = useRef(null);
  const solicitudRef = useRef(null);
  const resumenRef = useRef(null);
  const consultaPrecioRef = useRef(null);
  const pasoPagoRef = useRef(null);
  const metodoPagoRef = useRef(null);
  const montoRecibidoRef = useRef(null);
  const resultadoRecibidoRef = useRef(false);
  const abiertoRef = useRef(false);
  const estadoRef = useRef(ESTADOS.INACTIVO);
  const manosLibresRef = useRef(true);
  const temporizadorAutoRef = useRef(null);

  useEffect(() => {
    abiertoRef.current = abierto;
  }, [abierto]);

  useEffect(() => {
    estadoRef.current = estado;
  }, [estado]);

  useEffect(() => {
    manosLibresRef.current = manosLibres;
  }, [manosLibres]);

  useEffect(() => {
    return () => {
      detenerReconocimientoVoz(instanciaRef.current);
      detenerVoz();
      if (temporizadorAutoRef.current) clearTimeout(temporizadorAutoRef.current);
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

  function guardarPasoPago(valor) {
    pasoPagoRef.current = valor;
    setPasoPago(valor);
  }

  function guardarMetodoPago(valor) {
    metodoPagoRef.current = valor;
    setMetodoPago(valor);
  }

  function guardarMontoRecibido(valor) {
    montoRecibidoRef.current = valor;
  }

  function programarAutoEscucha() {
    if (!manosLibresRef.current || !abiertoRef.current) return;
    if (temporizadorAutoRef.current) clearTimeout(temporizadorAutoRef.current);
    temporizadorAutoRef.current = setTimeout(() => {
      temporizadorAutoRef.current = null;
      if (!manosLibresRef.current || !abiertoRef.current) return;
      const estadoActual = estadoRef.current;
      if (
        estadoActual === ESTADOS.PROCESANDO ||
        estadoActual === ESTADOS.ESCUCHANDO
      ) {
        return;
      }
      iniciarEscucha({ automatico: true });
    }, 350);
  }

  function decir(texto, opciones = {}) {
    const limpio = String(texto || "").trim();
    if (!limpio) return Promise.resolve(false);
    setMensaje(limpio);
    if (opciones.recordar !== false) ultimoMensajeRef.current = limpio;

    let promesaVoz = null;
    if (opciones.hablar !== false) {
      detenerReconocimientoVoz(instanciaRef.current);
      instanciaRef.current = null;
      promesaVoz = Promise.resolve(
        hablarCliente(limpio, { forzar: true })
      ).catch(() => false);
    }

    if (opciones.autoEscuchar !== false) {
      if (promesaVoz) {
        void promesaVoz.finally(() => programarAutoEscucha());
      } else {
        programarAutoEscucha();
      }
    }

    return promesaVoz || Promise.resolve(true);
  }

  async function fallar(mensajeError) {
    setEstado(ESTADOS.ERROR);
    setError(mensajeError);
    await decir(mensajeError, { autoEscuchar: false });
  }

  function guardarConsultaPrecio(valor) {
    consultaPrecioRef.current = valor;
    setConsultaPrecio(valor);
  }

  function reiniciarConversacion() {
    guardarPendiente(null);
    guardarSolicitud(null, null);
    guardarConsultaPrecio(null);
    guardarPasoPago(null);
    guardarMetodoPago(null);
    guardarMontoRecibido(null);
    setError("");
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
    abiertoRef.current = true;
    setError("");
    setTranscripcion("");
    setTranscripcionParcial("");
    setEstado(ESTADOS.INACTIVO);
    estadoRef.current = ESTADOS.INACTIVO;
    if (!ultimoMensajeRef.current) {
      setMensaje(SALUDO);
      ultimoMensajeRef.current = SALUDO;
    }
    if (calentarVoz) void calentarVoz();
    iniciarEscucha();
  }

  function cerrarAsistente() {
    detenerReconocimientoVoz(instanciaRef.current);
    instanciaRef.current = null;
    detenerVoz();
    if (temporizadorAutoRef.current) {
      clearTimeout(temporizadorAutoRef.current);
      temporizadorAutoRef.current = null;
    }
    setAbierto(false);
    abiertoRef.current = false;
    setEstado(ESTADOS.INACTIVO);
    estadoRef.current = ESTADOS.INACTIVO;
    setTranscripcion("");
    setTranscripcionParcial("");
    setError("");
  }

  function esNavegadorBrave() {
    if (typeof navigator === "undefined") return false;
    return /Brave/i.test(navigator.userAgent || "") || navigator.brave != null;
  }

  function manejarError(codigo) {
    detenerReconocimientoVoz(instanciaRef.current);
    instanciaRef.current = null;
    if (codigo === "no-speech" && manosLibresRef.current && abiertoRef.current) {
      setEstado(ESTADOS.INACTIVO);
      programarAutoEscucha();
      return;
    }
    if (codigo === "aborted") {
      setEstado(ESTADOS.INACTIVO);
      return;
    }
    const mensajeError =
      codigo === "not-allowed" || codigo === "service-not-allowed"
        ? "Necesito permiso para usar el micrófono. Actívalo en el navegador."
        : codigo === "no-speech"
          ? "No te escuché. Toca Hablar e intenta de nuevo."
          : codigo === "audio-capture"
            ? "No se detectó ningún micrófono."
            : codigo === "network"
              ? "El reconocimiento necesita conexión a internet en este navegador. Revisa tu conexión."
              : codigo === "language-not-supported"
                ? "El idioma español no está disponible en este navegador. Prueba con Chrome."
                : codigo === "unsupported"
                  ? esNavegadorBrave()
                    ? "Brave en Android no ofrece un reconocimiento de voz estable. Para hablar usa Chrome; el resto de la app funciona igual."
                    : "Este navegador no soporta reconocimiento de voz. Usa Chrome o Edge."
                  : "No pude escuchar el comando.";
    void fallar(mensajeError);
  }

  function iniciarEscucha() {
    if (!reconocimientoVozDisponible()) {
      void fallar(
        esNavegadorBrave()
          ? "Brave en Android no ofrece un reconocimiento de voz estable. Para hablar usa Chrome; el resto de la app funciona igual."
          : "Este navegador no soporta reconocimiento de voz. Usa Chrome o Edge."
      );
      return;
    }
    const estadoActual = estadoRef.current;
    if (estadoActual === ESTADOS.ESCUCHANDO) {
      detenerReconocimientoVoz(instanciaRef.current);
      instanciaRef.current = null;
      setEstado(ESTADOS.INACTIVO);
      return;
    }
    if (estadoActual === ESTADOS.PROCESANDO) return;

    if (temporizadorAutoRef.current) {
      clearTimeout(temporizadorAutoRef.current);
      temporizadorAutoRef.current = null;
    }
    resultadoRecibidoRef.current = false;
    detenerVoz();
    setError("");
    setTranscripcion("");
    setTranscripcionParcial("");
    setEstado(ESTADOS.ESCUCHANDO);
    instanciaRef.current = iniciarReconocimientoVoz({
      onResultado: (texto) => {
        resultadoRecibidoRef.current = true;
        setTranscripcionParcial("");
        void manejarResultado(texto);
      },
      onTranscripcionParcial: (parcial) => {
        setTranscripcionParcial(parcial);
      },
      onError: (codigo) => manejarError(codigo),
      onEstado: (nuevo) => {
        if (nuevo === ESTADOS.ESCUCHANDO) {
          setEstado(ESTADOS.ESCUCHANDO);
          return;
        }
        if (nuevo === ESTADOS.INACTIVO) {
          setEstado((previo) =>
            previo === ESTADOS.ESCUCHANDO ? ESTADOS.INACTIVO : previo
          );
          if (
            manosLibresRef.current &&
            abiertoRef.current &&
            !resultadoRecibidoRef.current
          ) {
            programarAutoEscucha();
          }
        }
      },
    });
  }

  function mostrarOpciones(tipo, opciones, contexto = {}) {
    guardarPendiente({ tipo, opciones, ...contexto });
    setError("");
  }

  function precioVesProducto(producto) {
    const base = precioUnitarioVariante(producto, null);
    if (Number(base.ves) > 0) return Number(base.ves);
    const primera = producto?.variantes?.[0];
    return primera ? Number(precioUnitarioVariante(producto, primera).ves) || 0 : 0;
  }

  async function leerListaPrecios(lista) {
    const items = (lista?.items || []).slice(0, 10);
    const partes = items.map(({ producto }) => {
      const precio = precioVesProducto(producto);
      return `${producto.nombre} vale ${formatearVesHablado(precio)}`;
    });
    const total = Number(lista?.total) || items.length;
    const restantes = Math.max(0, total - items.length);
    const extra = restantes > 0 ? ` Y quedan ${restantes} más.` : "";
    setEstado(ESTADOS.INACTIVO);
    await decir(`Precios. ${partes.join(". ")}.${extra}`);
  }

  async function responderPrecio(producto, variante) {
    const precios = precioUnitarioVariante(producto, variante);
    const stock = Number(variante ? variante.stock : producto.stock) || 0;
    let texto = `${producto.nombre}${
      variante ? ` variante ${variante.nombre}` : ""
    } vale ${formatearVesHablado(precios.ves)}.`;

    if (producto.variantes?.length && !variante) {
      const detalles = producto.variantes.slice(0, 4).map((registro) => {
        const precioVariante = precioUnitarioVariante(producto, registro);
        return `${registro.nombre} vale ${formatearVesHablado(precioVariante.ves)}`;
      });
      texto += ` Variantes: ${detalles.join(". ")}.`;
    }

    texto += ` Stock disponible: ${formatearNumero(stock)}.`;
    reiniciarConversacion();
    setEstado(ESTADOS.INACTIVO);
    await decir(texto);
  }

  async function prepararVenta(producto, variante, cantidad, opciones = {}) {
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
      ivaActivo,
      porcentajeIva,
    });

    const metodo = opciones.metodoPago || null;
    const montoRecibido = Number(opciones.montoRecibido) || 0;
    const total = Number(calculado.totalVes) || 0;
    const totalTexto = formatearVesHablado(total);

    guardarPendiente(null);
    guardarSolicitud(
      { producto, variante, cantidad: cantidadNumero },
      calculado
    );

    if (!metodo) {
      guardarPasoPago("metodo");
      guardarMetodoPago(null);
      guardarMontoRecibido(montoRecibido > 0 ? montoRecibido : null);
      setEstado(ESTADOS.INACTIVO);
      await decir(
        `Vas a cobrar ${cantidadNumero} de ${describirProducto(
          producto,
          variante
        )} por ${totalTexto}. ${textoPreguntaMetodoPago()}`
      );
      return;
    }

    guardarMetodoPago(metodo);

    if (metodo === "efectivo" && montoRecibido > 0 && montoRecibido < total) {
      guardarPasoPago("monto");
      guardarMontoRecibido(null);
      setEstado(ESTADOS.INACTIVO);
      await decir(
        `El monto es menor al total de ${totalTexto}. ${textoPreguntaMonto(
          totalTexto
        )}`
      );
      return;
    }

    const recibido =
      metodo === "efectivo" && montoRecibido > 0 ? montoRecibido : null;
    guardarPasoPago(null);
    guardarMontoRecibido(recibido);
    setEstado(ESTADOS.INACTIVO);
    await decir(
      textoConfirmacionCobro({
        producto,
        variante,
        cantidad: cantidadNumero,
        metodo,
        totalTexto,
        recibidoTexto: recibido ? formatearVesHablado(recibido) : "",
        cambioTexto:
          recibido && recibido > total ? formatearVesHablado(recibido - total) : "",
      })
    );
  }

  async function resolverOpcion(seleccion, contexto) {
    if (seleccion.accion === "precio") {
      await responderPrecio(seleccion.producto, seleccion.variante);
      return;
    }
    if (seleccion.accion === "cobrar") {
      await resolverOpcion(
        { producto: seleccion.producto, variante: seleccion.variante },
        {
          modo: "venta",
          cantidad: contexto.cantidad || 1,
          metodoPago: contexto.metodoPago,
          montoRecibido: contexto.montoRecibido,
        }
      );
      return;
    }
    if (contexto.modo === "precio") {
      await responderPrecio(seleccion.producto, seleccion.variante);
      return;
    }
    if (contexto.modo === "elegir") {
      await preguntarPrecioOCobro(
        seleccion.producto,
        seleccion.variante,
        contexto.cantidad || 1,
        {
          metodoPago: contexto.metodoPago,
          montoRecibido: contexto.montoRecibido,
        }
      );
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
        metodoPago: contexto.metodoPago,
        montoRecibido: contexto.montoRecibido,
      });
      setEstado(ESTADOS.INACTIVO);
      await decir(
        `¿Cuál variante de ${producto.nombre}? ${opciones
          .map((opcion, indice) => `${indice + 1}: ${opcion.nombre}`)
          .join(". ")}.`
      );
      return;
    }

    await prepararVenta(producto, seleccion.variante, contexto.cantidad, {
      metodoPago: contexto.metodoPago,
      montoRecibido: contexto.montoRecibido,
    });
  }

  function textoOpcionesHabla(opciones, maximo = 3) {
    return opciones
      .slice(0, maximo)
      .map((opcion, indice) => `${indice + 1}: ${opcion.nombre}`)
      .join(". ");
  }

  async function preguntarPrecioOCobro(
    producto,
    variante,
    cantidad = 1,
    opcionesExtra = {}
  ) {
    const opciones = [
      {
        nombre: "Consultar el precio",
        accion: "precio",
        producto,
        variante,
      },
      { nombre: "Cobrarlo", accion: "cobrar", producto, variante },
    ];
    mostrarOpciones("accion", opciones, {
      modo: "accion",
      cantidad,
      ...opcionesExtra,
    });
    setEstado(ESTADOS.INACTIVO);
    await decir(
      `Encontré ${describirProducto(
        producto,
        variante
      )}. ¿Quieres consultar el precio o cobrarlo?`
    );
  }

  async function procesarPedido(texto) {
    const cantidad = Math.max(1, extraerCantidadDeComando(texto));
    const metodoPago = detectarMetodoPago(texto);
    const montoRecibido = extraerMontoRecibido(texto);
    const consulta = extraerTextoDeProducto(texto);
    if (!consulta) {
      setEstado(ESTADOS.INACTIVO);
      await decir("¿Qué producto necesitas?");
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
      mostrarOpciones("producto", opciones, {
        modo: "elegir",
        cantidad,
        metodoPago,
        montoRecibido,
      });
      setEstado(ESTADOS.INACTIVO);
      await decir(
        `Encontré varias coincidencias. ${textoOpcionesHabla(
          opciones
        )}. ¿Cuál? Di el número o el nombre.`
      );
      return;
    }

    await preguntarPrecioOCobro(
      candidatos[0].producto,
      candidatos[0].variante,
      cantidad,
      { metodoPago, montoRecibido }
    );
  }

  async function procesarPrecio(texto) {
    const consulta = extraerTextoDeProducto(texto);
    if (!consulta) {
      setEstado(ESTADOS.INACTIVO);
      await decir("¿De qué producto quieres saber el precio?");
      return;
    }

    const grupo = buscarGrupoPrecio({ texto: consulta, productos });
    if (grupo.esGrupo) {
      mostrarOpciones("lista_precio", [], {
        items: grupo.items,
        total: grupo.total,
        etiqueta: grupo.etiqueta,
        singular: grupo.singular,
        tipo: grupo.tipo,
      });
      setEstado(ESTADOS.INACTIVO);
      await decir(
        `Encontré ${grupo.total} ${grupo.etiqueta}. ¿Te los leo todos?`
      );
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
        `Encontré varias coincidencias. ${textoOpcionesHabla(
          opciones
        )}. ¿Cuál quieres consultar? Di el número o el nombre.`
      );
      return;
    }

    await responderPrecio(candidatos[0].producto, candidatos[0].variante);
  }

  async function procesarVenta(texto) {
    const cantidad = Math.max(1, extraerCantidadDeComando(texto));
    const metodoPago = detectarMetodoPago(texto);
    const montoRecibido = extraerMontoRecibido(texto);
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
      mostrarOpciones("producto", opciones, {
        modo: "venta",
        cantidad,
        metodoPago,
        montoRecibido,
      });
      setEstado(ESTADOS.INACTIVO);
      await decir(
        `Encontré varias coincidencias. ${textoOpcionesHabla(
          opciones
        )}. ¿Cuál quieres cobrar? Di el número o el nombre.`
      );
      return;
    }

    await resolverOpcion(candidatos[0], {
      modo: "venta",
      cantidad,
      metodoPago,
      montoRecibido,
    });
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

    const metodo = metodoPagoRef.current || "efectivo";
    const total = Number(resumenActual.totalVes) || 0;
    const montoRecibido =
      metodo === "efectivo" ? Number(montoRecibidoRef.current) || total : total;

    setEstado(ESTADOS.PROCESANDO);
    const resultado = await Promise.resolve(
      onConfirmSale?.({
        product: solicitudActual.producto,
        quantity: solicitudActual.cantidad,
        total,
        variante: solicitudActual.variante,
        tipoPago: metodo,
        montoRecibidoVes: montoRecibido,
      })
    );

    if (resultado && resultado.ok === false) {
      await fallar(resultado.error || "No se pudo registrar la venta.");
      return;
    }

    const totalCobrado = Number(resultado?.totalCobradoVes ?? total) || total;
    const cambio = Number(resultado?.vueltoVes || 0);

    guardarSolicitud(null, null);
    guardarPasoPago(null);
    guardarMetodoPago(null);
    guardarMontoRecibido(null);
    setEstado(ESTADOS.INACTIVO);
    await decir(
      textoResultadoVenta({
        numeroFactura: resultado?.numeroFactura,
        metodo,
        totalTexto: formatearVesHablado(totalCobrado),
        cambioTexto: cambio > 0 ? formatearVesHablado(cambio) : "",
      })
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
      if (pendienteActual?.tipo === "lista_precio") {
        const intencionLista = detectarIntencionVoz(texto);
        if (intencionLista === "confirmar") {
          guardarPendiente(null);
          await leerListaPrecios(pendienteActual);
          return;
        }
        if (intencionLista === "cancelar") {
          guardarPendiente(null);
          setEstado(ESTADOS.INACTIVO);
          await decir(
            `Listo. ¿Cuál ${pendienteActual.singular || "producto"} te interesa?`
          );
          return;
        }
        guardarPendiente(null);
        await procesarPrecio(texto);
        return;
      }
      if (pendienteActual) {
        const opciones = pendienteActual.opciones || [];
        const indice = extraerIndiceOpcion(texto, opciones.length);
        let seleccion = indice ? opciones[indice - 1] : null;
        if (!seleccion) {
          seleccion = opciones.find((opcion) => coincideOpcion(texto, opcion.nombre));
        }
        if (!seleccion && pendienteActual.tipo === "accion") {
          const limpio = normalizarTextoVoz(texto);
          if (esConsultaPrecio(limpio)) {
            seleccion = opciones.find((opcion) => opcion.accion === "precio");
          } else if (
            esIntencionVentaCobro(limpio) ||
            esIntencionPago(limpio)
          ) {
            seleccion = opciones.find((opcion) => opcion.accion === "cobrar");
          }
        }
        if (seleccion) {
          guardarPendiente(null);
          await resolverOpcion(seleccion, pendienteActual);
          return;
        }
        guardarPendiente(null);
      }

      const intencion = detectarIntencionVoz(texto);
      const cambiaDeTema = ["precio", "venta", "cancelar", "ayuda"].includes(
        intencion
      );
      const pasoActual = cambiaDeTema ? null : pasoPagoRef.current;
      if (pasoActual === "metodo") {
        const metodo = detectarMetodoPago(texto);
        if (!metodo) {
          setEstado(ESTADOS.INACTIVO);
          await decir(`No entendí la forma de pago. ${textoPreguntaMetodoPago()}`);
          return;
        }
        const solicitudActual = solicitudRef.current;
        const total = Number(resumenRef.current?.totalVes) || 0;
        const totalTexto = formatearVesHablado(total);
        if (!solicitudActual) {
          guardarPasoPago(null);
          setEstado(ESTADOS.INACTIVO);
          await decir("No hay ninguna venta pendiente.");
          return;
        }
        const monto =
          extraerMontoRecibido(texto) || Number(montoRecibidoRef.current) || null;
        guardarMetodoPago(metodo);
        if (metodo === "efectivo" && monto && monto < total) {
          guardarPasoPago("monto");
          guardarMontoRecibido(null);
          setEstado(ESTADOS.INACTIVO);
          await decir(
            `El monto es menor al total de ${totalTexto}. ${textoPreguntaMonto(
              totalTexto
            )}`
          );
          return;
        }
        const recibido = metodo === "efectivo" && monto ? monto : null;
        guardarPasoPago(null);
        guardarMontoRecibido(recibido);
        setEstado(ESTADOS.INACTIVO);
        await decir(
          textoConfirmacionCobro({
            producto: solicitudActual.producto,
            variante: solicitudActual.variante,
            cantidad: solicitudActual.cantidad,
            metodo,
            totalTexto,
            recibidoTexto: recibido ? formatearVesHablado(recibido) : "",
            cambioTexto:
              recibido && recibido > total
                ? formatearVesHablado(recibido - total)
                : "",
          })
        );
        return;
      }
      if (pasoActual === "monto") {
        const monto = extraerMonto(texto);
        const total = Number(resumenRef.current?.totalVes) || 0;
        if (!monto) {
          setEstado(ESTADOS.INACTIVO);
          await decir(textoPreguntaMonto(formatearVesHablado(total)));
          return;
        }
        if (monto < total) {
          setEstado(ESTADOS.INACTIVO);
          await decir(
            `El monto es menor al total de ${formatearVesHablado(
              total
            )}. Dime con cuánto paga el cliente.`
          );
          return;
        }
        const solicitudActual = solicitudRef.current;
        guardarMontoRecibido(monto);
        guardarPasoPago(null);
        setEstado(ESTADOS.INACTIVO);
        await decir(
          textoConfirmacionCobro({
            producto: solicitudActual?.producto,
            variante: solicitudActual?.variante,
            cantidad: solicitudActual?.cantidad,
            metodo: "efectivo",
            totalTexto: formatearVesHablado(total),
            recibidoTexto: formatearVesHablado(monto),
            cambioTexto:
              monto > total ? formatearVesHablado(monto - total) : "",
          })
        );
        return;
      }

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
        guardarPasoPago(null);
        guardarMetodoPago(null);
        guardarMontoRecibido(null);
        await procesarPrecio(texto);
        return;
      }
      if (intencion === "venta" || intencion === "pago") {
        guardarConsultaPrecio(null);
        guardarSolicitud(null, null);
        guardarPasoPago(null);
        guardarMetodoPago(null);
        guardarMontoRecibido(null);
        await procesarVenta(texto);
        return;
      }
      if (intencion === "producto") {
        guardarConsultaPrecio(null);
        guardarSolicitud(null, null);
        guardarPasoPago(null);
        guardarMetodoPago(null);
        guardarMontoRecibido(null);
        await procesarPedido(texto);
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

  function elegirMetodoPago(metodo) {
    const solicitudActual = solicitudRef.current;
    const resumenActual = resumenRef.current;
    if (!solicitudActual || !resumenActual) return;
    const totalTexto = formatearVesHablado(resumenActual.totalVes);
    guardarMetodoPago(metodo);
    guardarPasoPago(null);
    guardarMontoRecibido(null);
    setEstado(ESTADOS.INACTIVO);
    void decir(
      textoConfirmacionCobro({
        producto: solicitudActual.producto,
        variante: solicitudActual.variante,
        cantidad: solicitudActual.cantidad,
        metodo,
        totalTexto,
      })
    );
  }

  function alternarManosLibres() {
    const nuevo = !manosLibres;
    setManosLibres(nuevo);
    manosLibresRef.current = nuevo;
    if (nuevo) {
      void decir(
        "Modo manos libres activado. Te escucharé automáticamente después de cada respuesta.",
        { recordar: false }
      );
    } else {
      if (temporizadorAutoRef.current) {
        clearTimeout(temporizadorAutoRef.current);
        temporizadorAutoRef.current = null;
      }
      void decir("Modo manos libres desactivado.", { recordar: false });
    }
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
        <div className="space-y-6 py-2">
          {/* Círculo Gigante de Micrófono con Animaciones y Estados */}
          <div className="flex flex-col items-center justify-center py-4">
            <div className="relative flex items-center justify-center">
              {/* Anillos de pulso de fondo según estado */}
              {escuchando ? (
                <div className="absolute -inset-4 rounded-full bg-emerald-400/30 blur-xl animate-ping" />
              ) : procesando ? (
                <div className="absolute -inset-4 rounded-full bg-violet-400/30 blur-xl animate-pulse" />
              ) : null}

              <div
                className={[
                  "relative flex h-28 w-28 sm:h-36 sm:w-36 items-center justify-center rounded-full shadow-2xl transition-all duration-300",
                  escuchando
                    ? "bg-emerald-500 text-white shadow-emerald-500/50 ring-8 ring-emerald-500/20 animate-pulse"
                    : procesando
                      ? "bg-violet-600 text-white shadow-violet-500/50 ring-8 ring-violet-500/20 animate-pulse"
                      : error
                        ? "bg-[var(--peligro)] text-white shadow-red-500/50 ring-8 ring-red-500/20"
                        : "bg-[var(--primario)] text-white shadow-[var(--primario)]/40 ring-8 ring-[var(--primario)]/20",
                ].join(" ")}
              >
                <Mic className="h-12 w-12 sm:h-16 sm:w-16 animate-pulse" />
              </div>
            </div>

            <p className="mt-4 text-xs font-bold uppercase tracking-wider text-[var(--texto-suave)]">
              {escuchando
                ? "🟢 Escuchando (habla ahora)…"
                : procesando
                  ? "🟣 Analizando comando…"
                  : error
                    ? "🔴 Requiere atención"
                    : "🔵 Listo para escuchar"}
            </p>
          </div>

          {/* Transcripción en tiempo real y mensaje de la app */}
          <div className="rounded-2xl border border-[var(--borde)] bg-[var(--superficie-2)] p-5 text-center shadow-inner">
            <p className="text-xl font-bold leading-relaxed text-[var(--texto)] sm:text-2xl">
              {escuchando ? (transcripcionParcial || "Te escucho, dime qué necesitas…") : mensaje}
            </p>
            {transcripcion && !escuchando ? (
              <p className="mt-3 text-xs font-medium text-[var(--texto-suave)]">
                Tú dijiste: <span className="italic">“{transcripcion}”</span>
              </p>
            ) : null}
            {transcripcionParcial && escuchando ? (
              <p className="mt-3 text-xs font-semibold text-emerald-600 dark:text-emerald-400 animate-pulse">
                Escuchando en vivo: “{transcripcionParcial}”
              </p>
            ) : null}
          </div>

          {error ? (
            <Alerta tipo="error" titulo="Asistente de voz">
              {error}
            </Alerta>
          ) : null}

          <div className="grid grid-cols-2 gap-2">
            <Boton
              variante={manosLibres ? undefined : "secundario"}
              onClick={alternarManosLibres}
              disabled={procesando}
            >
              <Hand className="h-4 w-4" />
              {manosLibres ? "Manos libres: ON" : "Manos libres"}
            </Boton>
            <Boton
              variante="secundario"
              onClick={() => void alternarSilencio?.()}
              title={silenciado ? "Activar voz" : "Silenciar voz"}
            >
              {silenciado ? (
                <VolumeX className="h-4 w-4" />
              ) : (
                <Volume2 className="h-4 w-4" />
              )}
              {silenciado ? "Voz apagada" : "Voz encendida"}
            </Boton>
          </div>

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
              {pasoPago === "metodo" ? (
                <div className="mt-3">
                  <p className="text-xs font-semibold uppercase tracking-wide text-[var(--primario-fuerte)]/80">
                    Forma de pago
                  </p>
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    {[
                      { id: "efectivo", etiqueta: "Efectivo" },
                      { id: "tarjeta", etiqueta: "Punto" },
                      { id: "biopago", etiqueta: "Biopago" },
                      { id: "pagomovil", etiqueta: "Pago Móvil" },
                    ].map((opcion) => (
                      <button
                        key={opcion.id}
                        type="button"
                        onClick={() => elegirMetodoPago(opcion.id)}
                        className={[
                          "rounded-xl border px-3 py-2 text-sm font-bold transition",
                          metodoPago === opcion.id
                            ? "border-[var(--primario)] bg-[var(--primario)] text-white"
                            : "border-[var(--primario)]/30 bg-white/60 text-[var(--primario-fuerte)] hover:bg-white",
                        ].join(" ")}
                      >
                        {opcion.etiqueta}
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}

              {pasoPago === "monto" ? (
                <p className="mt-3 text-sm font-semibold text-[var(--primario-fuerte)]">
                  Di el monto con el que paga el cliente y calculo el cambio.
                </p>
              ) : null}

              <div className="mt-3 grid grid-cols-2 gap-2">
                <Boton variante="secundario" onClick={deshacer}>
                  <Undo2 className="h-4 w-4" />
                  Deshacer
                </Boton>
                <Boton onClick={confirmarVenta} cargando={procesando}>
                  <ReceiptText className="h-4 w-4" />
                  Confirmar {metodoPago ? etiquetaMetodoPago(metodoPago) : "cobro"}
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
