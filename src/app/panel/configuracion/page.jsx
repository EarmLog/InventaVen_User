"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useLiveQuery } from "dexie-react-hooks";
import {
  Bug,
  Building2,
  Cloud,
  CloudDownload,
  CloudUpload,
  Download,
  HardDrive,
  KeyRound,
  Landmark,
  LogOut,
  Moon,
  RefreshCw,
  RotateCcw,
  Sun,
  Users,
  Wifi,
  ReceiptText,
} from "lucide-react";
import { toast } from "sonner";
import { db } from "@/lib/db/baseDatos";
import { useSesion } from "@/context/SesionContext";
import { useTasa } from "@/context/TasaContext";
import { useTema } from "@/context/TemaContext";
import SeccionConfiguracion from "@/components/modules/configuracion/SeccionConfiguracion";
import ConfiguracionAccesibilidad from "@/components/modules/configuracion/ConfiguracionAccesibilidad";
import EstadoOffline from "@/components/modules/configuracion/EstadoOffline";
import RecursosDescargados from "@/components/modules/configuracion/RecursosDescargados";
import PanelDiagnostico from "@/components/modules/configuracion/PanelDiagnostico";
import Boton from "@/components/ui/Boton";
import Campo from "@/components/ui/Campo";
import Entrada from "@/components/ui/Entrada";
import Selector from "@/components/ui/Selector";
import Etiqueta from "@/components/ui/Etiqueta";
import Interruptor from "@/components/ui/Interruptor";
import Modal from "@/components/ui/Modal";
import ModalDetalleMetrica from "@/components/ui/ModalDetalleMetrica";
import Alerta from "@/components/ui/Alerta";
import { descargarRespaldo, restaurarRespaldo } from "@/lib/db/respaldo";
import {
  auditarCacheApp,
  calentarRutasSinConexion,
  esperarControladorServiceWorker,
} from "@/lib/cacheApp";
import { ETIQUETA_VERSION } from "@/lib/version";
import { ejecutarCopiaAutomatica } from "@/lib/db/copiaAutomatica";
import { sincronizarConSupabase } from "@/lib/db/sincronizacion";
import {
  descargarRespaldoNube,
  listarRespaldosNube,
} from "@/lib/db/respaldoNube";
import {
  guardarAjuste,
  guardarAjustes,
  listarProductos,
  recalcularPreciosYSaldosForzados,
} from "@/lib/db/repositorios";
import { validarContrasena } from "@/lib/seguridad/contrasena";
import {
  componerNombreNegocio,
  limpiarRif,
  limpiarTelefono,
  separarNombreSufijo,
  validarNombreCuenta,
  validarRifVe,
  validarTelefonoVe,
} from "@/lib/seguridad/validaciones";
import {
  BASES_RESERVA_FISCAL,
  CLAVES_AJUSTES,
  SUFIJOS_LEGALES_VE,
  TIPOS_CUENTA,
} from "@/lib/utilidades/constantes";
import {
  formatearFechaHora,
  formatearNumero,
  formatearVes,
  limpiarTexto,
} from "@/lib/utilidades/formato";
function formatearTamano(bytes) {
  const valor = Number(bytes) || 0;
  if (valor < 1024) return `${valor} B`;
  if (valor < 1024 * 1024) return `${(valor / 1024).toFixed(1)} KB`;
  return `${(valor / (1024 * 1024)).toFixed(1)} MB`;
}

export default function PaginaConfiguracion() {
  const router = useRouter();
  const {
    sesion,
    perfil,
    actualizarPerfil,
    cambiarClave,
    cerrarSesion,
  } = useSesion();
  const {
    tasa,
    fechaTasa,
    fuente,
    cargandoTasa,
    errorTasa,
    refrescarTasa,
    establecerTasaManual,
    restablecerTasaAutomatica,
    esManual,
  } = useTasa();
  const { tema, cambiarTema } = useTema();

  const [seccionAbierta, setSeccionAbierta] = useState(null);

  const [nombreNegocio, setNombreNegocio] = useState("");
  const [tipoCuenta, setTipoCuenta] = useState("personal");
  const [negocioRegistrado, setNegocioRegistrado] = useState(false);
  const [sufijoLegal, setSufijoLegal] = useState("");
  const [telefono, setTelefono] = useState("");
  const [rif, setRif] = useState("");
  const [direccion, setDireccion] = useState("");
  const [zonaPostal, setZonaPostal] = useState("");
  const [guardandoPerfil, setGuardandoPerfil] = useState(false);
  const [recalculandoPrecios, setRecalculandoPrecios] = useState(false);
  const [tasaManual, setTasaManual] = useState("");
  const [guardandoTasaManual, setGuardandoTasaManual] = useState(false);
  const [modalBajadaAbierto, setModalBajadaAbierto] = useState(false);
  const [detalleMetrica, setDetalleMetrica] = useState(null);

  const [nuevaClave, setNuevaClave] = useState("");
  const [confirmarClave, setConfirmarClave] = useState("");
  const [cambiandoClave, setCambiandoClave] = useState(false);

  const [generando, setGenerando] = useState(false);
  const [archivoRespaldo, setArchivoRespaldo] = useState(null);
  const [restaurando, setRestaurando] = useState(false);
  const [errorRestauracion, setErrorRestauracion] = useState("");
  const entradaArchivo = useRef(null);

  const [respaldosNube, setRespaldosNube] = useState([]);
  const [cargandoNube, setCargandoNube] = useState(false);
  const [creandoCopiaNube, setCreandoCopiaNube] = useState(false);
  const [sincronizandoNube, setSincronizandoNube] = useState(false);
  const [errorNube, setErrorNube] = useState("");
  const [modalNubeAbierto, setModalNubeAbierto] = useState(false);
  const [respaldoNubeSeleccionado, setRespaldoNubeSeleccionado] = useState(null);
  const [restaurandoNube, setRestaurandoNube] = useState(false);
  const [errorRestauracionNube, setErrorRestauracionNube] = useState("");
  const [modalDriveAbierto, setModalDriveAbierto] = useState(false);
  const [preparandoOffline, setPreparandoOffline] = useState(false);

  const [metodoDeudaActivo, setMetodoDeudaActivo] = useState(false);
  const [actualizarSaldosDolar, setActualizarSaldosDolar] = useState(false);
  const [comisionCashea, setComisionCashea] = useState("0");
  const [ivaActivo, setIvaActivo] = useState(false);
  const [mostrarUsdTicket, setMostrarUsdTicket] = useState(false);
  const [guardandoIva, setGuardandoIva] = useState(false);
  const [guardandoComision, setGuardandoComision] = useState(false);
  const [comisionRecargas, setComisionRecargas] = useState("20");
  const [cargoPunto, setCargoPunto] = useState("0");
  const [guardandoComisiones, setGuardandoComisiones] = useState(false);
  const [reservaIvaActiva, setReservaIvaActiva] = useState(false);
  const [reservaIvaPorcentaje, setReservaIvaPorcentaje] = useState("100");
  const [reservaIvaBase, setReservaIvaBase] = useState("iva_neto");
  const [reservaIslrActiva, setReservaIslrActiva] = useState(false);
  const [reservaIslrPorcentaje, setReservaIslrPorcentaje] = useState("0");
  const [reservaIslrBase, setReservaIslrBase] = useState("ganancia");
  const [reservaMunicipalActiva, setReservaMunicipalActiva] = useState(false);
  const [reservaMunicipalPorcentaje, setReservaMunicipalPorcentaje] = useState("0");
  const [reservaMunicipalBase, setReservaMunicipalBase] = useState("ventas");
  const [guardandoReservas, setGuardandoReservas] = useState(false);
  const ajustesInicializados = useRef(false);

  useEffect(() => {
    const parametros = new URLSearchParams(window.location.search);
    const seccion = parametros.get("seccion");
    if (seccion) {
      setSeccionAbierta(seccion);
    }
  }, []);

  const productos =
    useLiveQuery(() => (db ? db.productos.count() : 0), [], 0) || 0;
  const ventas = useLiveQuery(() => (db ? db.ventas.count() : 0), [], 0) || 0;
  const ajustes =
    useLiveQuery(
      async () => {
        if (!db) return {};
        const filas = await db.ajustes.toArray();
        return filas.reduce((acumulado, fila) => {
          acumulado[fila.clave] = fila.valor;
          return acumulado;
        }, {});
      },
      [],
      {}
    ) || {};
  const autoPrecios = Boolean(ajustes[CLAVES_AJUSTES.ACTUALIZAR_PRECIOS_AUTO]);
  const ultimaActualizacion = ajustes[CLAVES_AJUSTES.ULTIMA_ACTUALIZACION_PRECIOS];
  const diasLicencia = Number(perfil?.diasLicencia ?? 0);
  const copiaNubeActiva = Boolean(ajustes[CLAVES_AJUSTES.COPIA_NUBE_ACTIVA]);
  const ultimaCopiaNube = ajustes[CLAVES_AJUSTES.COPIA_NUBE_ULTIMA];
  const fechaUltimaCopiaNube = ajustes[CLAVES_AJUSTES.COPIA_NUBE_ULTIMA_FECHA];
  const errorCopiaNube = ajustes[CLAVES_AJUSTES.COPIA_NUBE_ULTIMO_ERROR];

  useEffect(() => {
    const { nombre, sufijo } = separarNombreSufijo(perfil?.nombreNegocio || "");
    setNombreNegocio(nombre);
    setTipoCuenta(perfil?.tipoCuenta || "personal");
    setNegocioRegistrado(
      Boolean(perfil?.negocioRegistrado) || Boolean(sufijo) || Boolean(perfil?.rif)
    );
    setSufijoLegal(perfil?.sufijoLegal || sufijo || "");
    setTelefono(perfil?.telefono || "");
    setRif(perfil?.rif || ajustes[CLAVES_AJUSTES.RIF_NEGOCIO] || "");
    setDireccion(perfil?.direccion || "");
    setZonaPostal(perfil?.zonaPostal || "");
  }, [perfil, ajustes]);

  useEffect(() => {
    if (ajustesInicializados.current || !Object.keys(ajustes).length) return;
    ajustesInicializados.current = true;
    setMetodoDeudaActivo(
      Boolean(ajustes[CLAVES_AJUSTES.METODO_DEUDA_ACTIVO])
    );
    setActualizarSaldosDolar(
      Boolean(ajustes[CLAVES_AJUSTES.ACTUALIZAR_SALDOS_DEUDOR_DOLAR])
    );
    setComisionCashea(
      String(Number(ajustes[CLAVES_AJUSTES.COMISION_CASHEA] ?? 0))
    );
    setIvaActivo(ajustes[CLAVES_AJUSTES.IVA_ACTIVO] === true);
    setMostrarUsdTicket(Boolean(ajustes[CLAVES_AJUSTES.MOSTRAR_USD_TICKET]));
    setComisionRecargas(String(Number(ajustes[CLAVES_AJUSTES.COMISION_RECARGAS_PCT] ?? 20)));
    setCargoPunto(String(Number(ajustes[CLAVES_AJUSTES.CARGO_PUNTO_PCT] ?? 0)));
    setReservaIvaActiva(ajustes[CLAVES_AJUSTES.RESERVA_IVA_ACTIVA] === true);
    setReservaIvaPorcentaje(String(Number(ajustes[CLAVES_AJUSTES.RESERVA_IVA_PORCENTAJE] ?? 100)));
    setReservaIvaBase(ajustes[CLAVES_AJUSTES.RESERVA_IVA_BASE] || "iva_neto");
    setReservaIslrActiva(ajustes[CLAVES_AJUSTES.RESERVA_ISLR_ACTIVA] === true);
    setReservaIslrPorcentaje(String(Number(ajustes[CLAVES_AJUSTES.RESERVA_ISLR_PORCENTAJE] ?? 0)));
    setReservaIslrBase(ajustes[CLAVES_AJUSTES.RESERVA_ISLR_BASE] || "ganancia");
    setReservaMunicipalActiva(ajustes[CLAVES_AJUSTES.RESERVA_MUNICIPAL_ACTIVA] === true);
    setReservaMunicipalPorcentaje(String(Number(ajustes[CLAVES_AJUSTES.RESERVA_MUNICIPAL_PORCENTAJE] ?? 0)));
    setReservaMunicipalBase(ajustes[CLAVES_AJUSTES.RESERVA_MUNICIPAL_BASE] || "ventas");
  }, [ajustes]);

  function alternarSeccion(id) {
    setSeccionAbierta((actual) => (actual === id ? null : id));
  }

  function cambiarTipoCuenta(valor) {
    setTipoCuenta(valor);
    if (valor === "personal") {
      setNegocioRegistrado(false);
    } else if (valor === "empresa") {
      setNegocioRegistrado(true);
    }
  }

  function cambiarRegistroNegocio(valor) {
    setNegocioRegistrado(valor);
    if (!valor) setSufijoLegal("");
  }

  async function guardarNegocio() {
    const errorNombre = validarNombreCuenta(nombreNegocio);
    if (errorNombre) {
      toast.error(errorNombre);
      return;
    }
    if (tipoCuenta !== "personal" && negocioRegistrado && !sufijoLegal) {
      toast.error("Selecciona el sufijo legal de tu negocio.");
      return;
    }
    const errorTelefono = validarTelefonoVe(telefono);
    if (errorTelefono) {
      toast.error(errorTelefono);
      return;
    }
    const errorRif = validarRifVe(rif, {
      obligatorio: false,
    });
    if (errorRif) {
      toast.error(errorRif);
      return;
    }

    setGuardandoPerfil(true);
    try {
      const actualizado = await actualizarPerfil({
        nombreNegocio,
        telefono,
        rif,
        tipoCuenta,
        negocioRegistrado,
        sufijoLegal,
        direccion,
        zonaPostal,
      });
      await guardarAjuste(
        CLAVES_AJUSTES.NOMBRE_NEGOCIO,
        componerNombreNegocio(nombreNegocio, sufijoLegal)
      );
      await guardarAjuste(CLAVES_AJUSTES.RIF_NEGOCIO, rif);
      setNombreNegocio(
        separarNombreSufijo(actualizado?.nombreNegocio || nombreNegocio).nombre
      );
      toast.success("Datos del negocio actualizados.");
    } catch (error) {
      toast.error(error.message);
    } finally {
      setGuardandoPerfil(false);
    }
  }

  async function alternarAutoPrecios(activo) {
    try {
      await guardarAjuste(CLAVES_AJUSTES.ACTUALIZAR_PRECIOS_AUTO, activo);
      window.dispatchEvent(new Event("inventaven-ajustes"));
      toast.success(
        activo
          ? "Actualización automática activada. Se aplicará con la tasa vigente."
          : "Actualización automática desactivada."
      );
    } catch (error) {
      toast.error(error.message);
    }
  }

  async function alternarMetodoDeuda(activo) {
    try {
      await guardarAjuste(CLAVES_AJUSTES.METODO_DEUDA_ACTIVO, activo);
      setMetodoDeudaActivo(activo);
      window.dispatchEvent(new Event("inventaven-ajustes"));
      toast.success(
        activo
          ? "Método de pago Deuda activado en el POS."
          : "Método de pago Deuda desactivado en el POS."
      );
    } catch (error) {
      toast.error(error.message);
    }
  }

  async function alternarSaldosDolar(activo) {
    try {
      await guardarAjuste(CLAVES_AJUSTES.ACTUALIZAR_SALDOS_DEUDOR_DOLAR, activo);
      setActualizarSaldosDolar(activo);
      window.dispatchEvent(new Event("inventaven-ajustes"));
      toast.success(
        activo
          ? "Los saldos de deudores se actualizarán con la tasa vigente."
          : "Los saldos de deudores ya no se actualizarán con la tasa."
      );
    } catch (error) {
      toast.error(error.message);
    }
  }

  async function alternarMostrarUsdTicket(activo) {
    try {
      await guardarAjuste(CLAVES_AJUSTES.MOSTRAR_USD_TICKET, Boolean(activo));
      setMostrarUsdTicket(Boolean(activo));
      window.dispatchEvent(new Event("inventaven-ajustes"));
      toast.success(
        activo
          ? "Se mostrarán los montos en USD (divisas) en tickets."
          : "Los tickets muestran solo montos en Bolívares."
      );
    } catch (error) {
      toast.error(error?.message || "No se pudo guardar la configuración.");
    }
  }

  async function guardarComisionCashea() {
    const valor = Number(String(comisionCashea).replace(",", "."));
    if (!Number.isFinite(valor) || valor < 0 || valor > 100) {
      toast.error("La comisión debe estar entre 0 y 100.");
      return;
    }
    setGuardandoComision(true);
    try {
      const comision = Math.round(valor * 100) / 100;
      await guardarAjuste(CLAVES_AJUSTES.COMISION_CASHEA, comision);
      setComisionCashea(String(comision));
      await ejecutarCopiaAutomatica("cambio-config");
      toast.success(`Comisión Cashea guardada: ${comision}%.`);
    } catch (error) {
      toast.error(error?.message || "No se pudo guardar la comisión.");
    } finally {
      setGuardandoComision(false);
    }
  }

  async function guardarIvaActivo(activo) {
    setGuardandoIva(true);
    try {
      await guardarAjuste(CLAVES_AJUSTES.IVA_ACTIVO, Boolean(activo));
      setIvaActivo(Boolean(activo));
      try { await actualizarPerfil({ ivaActivo: Boolean(activo) }); } catch (e) { /* se sincroniza luego */ }
      await ejecutarCopiaAutomatica("cambio-config");
      toast.success(activo ? "IVA activado." : "IVA desactivado. No se calculará en ventas.");
    } catch (error) {
      toast.error(error?.message || "No se pudo guardar la configuración de IVA.");
    } finally {
      setGuardandoIva(false);
    }
  }

  async function guardarComisionesYCargos() {
    const com = Number(String(comisionRecargas).replace(",", "."));
    const cargo = Number(String(cargoPunto).replace(",", "."));
    if (!Number.isFinite(com) || com < 0 || com > 100) { toast.error("La comisión de recargas debe estar entre 0 y 100."); return; }
    if (!Number.isFinite(cargo) || cargo < 0 || cargo > 100) { toast.error("El cargo por punto debe estar entre 0 y 100."); return; }
    setGuardandoComisiones(true);
    try {
      const comLimpia = Math.round(com * 100) / 100;
      const cargoLimpio = Math.round(cargo * 100) / 100;
      await guardarAjuste(CLAVES_AJUSTES.COMISION_RECARGAS_PCT, comLimpia);
      await guardarAjuste(CLAVES_AJUSTES.CARGO_PUNTO_PCT, cargoLimpio);
      setComisionRecargas(String(comLimpia));
      setCargoPunto(String(cargoLimpio));
      await ejecutarCopiaAutomatica("cambio-config");
      toast.success("Comisiones y cargos guardados.");
    } catch (error) {
      toast.error(error?.message || "No se pudieron guardar las comisiones y cargos.");
    } finally {
      setGuardandoComisiones(false);
    }
  }

  async function guardarReservasFiscales() {
    const porcentajes = [
      ["IVA", reservaIvaPorcentaje],
      ["ISLR", reservaIslrPorcentaje],
      ["Municipal", reservaMunicipalPorcentaje],
    ];
    for (const [nombre, valor] of porcentajes) {
      const numero = Number(String(valor).replace(",", "."));
      if (!Number.isFinite(numero) || numero < 0 || numero > 100) {
        toast.error(`El porcentaje de ${nombre} debe estar entre 0 y 100.`);
        return;
      }
    }
    setGuardandoReservas(true);
    try {
      const ivaPorcentaje = Math.round(Number(String(reservaIvaPorcentaje).replace(",", ".")) * 100) / 100;
      const islrPorcentaje = Math.round(Number(String(reservaIslrPorcentaje).replace(",", ".")) * 100) / 100;
      const municipalPorcentaje = Math.round(Number(String(reservaMunicipalPorcentaje).replace(",", ".")) * 100) / 100;
      await guardarAjustes({
        [CLAVES_AJUSTES.RESERVA_IVA_ACTIVA]: Boolean(reservaIvaActiva),
        [CLAVES_AJUSTES.RESERVA_IVA_PORCENTAJE]: ivaPorcentaje,
        [CLAVES_AJUSTES.RESERVA_IVA_BASE]: reservaIvaBase,
        [CLAVES_AJUSTES.RESERVA_ISLR_ACTIVA]: Boolean(reservaIslrActiva),
        [CLAVES_AJUSTES.RESERVA_ISLR_PORCENTAJE]: islrPorcentaje,
        [CLAVES_AJUSTES.RESERVA_ISLR_BASE]: reservaIslrBase,
        [CLAVES_AJUSTES.RESERVA_MUNICIPAL_ACTIVA]: Boolean(reservaMunicipalActiva),
        [CLAVES_AJUSTES.RESERVA_MUNICIPAL_PORCENTAJE]: municipalPorcentaje,
        [CLAVES_AJUSTES.RESERVA_MUNICIPAL_BASE]: reservaMunicipalBase,
      });
      setReservaIvaPorcentaje(String(ivaPorcentaje));
      setReservaIslrPorcentaje(String(islrPorcentaje));
      setReservaMunicipalPorcentaje(String(municipalPorcentaje));
      await ejecutarCopiaAutomatica("cambio-config");
      toast.success("Reservas fiscales guardadas.");
    } catch (error) {
      toast.error(error?.message || "No se pudieron guardar las reservas fiscales.");
    } finally {
      setGuardandoReservas(false);
    }
  }

  async function guardarTasaManual() {
    const valor = Number(String(tasaManual).replace(",", "."));
    if (!Number.isFinite(valor) || valor < 10) {
      toast.error("La tasa manual debe ser un número igual o mayor a 10 VES por USD.");
      return;
    }
    setGuardandoTasaManual(true);
    try {
      await establecerTasaManual(valor);
      setTasaManual("");
      toast.success(`Tasa manual guardada: ${formatearVes(valor)} por USD.`);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setGuardandoTasaManual(false);
    }
  }

  async function aplicarBajadaManual() {
    setRecalculandoPrecios(true);
    try {
      const resultado = await recalcularPreciosYSaldosForzados(tasa);
      setModalBajadaAbierto(false);
      toast.success(
        `Bajada aplicada con ${formatearVes(tasa)} por USD: ${resultado.productos} productos y ${resultado.deudas} saldos recalculados.`
      );
    } catch (error) {
      toast.error(error.message);
    } finally {
      setRecalculandoPrecios(false);
    }
  }

  async function restaurarTasaAutomatica() {
    try {
      await restablecerTasaAutomatica();
      toast.success("La tasa automática vuelve a estar activa.");
    } catch (error) {
      toast.error(error.message || "No se pudo restaurar la tasa automática.");
    }
  }

  const cargarRespaldosNube = useCallback(async () => {
    if (!sesion) return;
    setCargandoNube(true);
    try {
      const lista = await listarRespaldosNube();
      setRespaldosNube(lista);
      setErrorNube("");
    } catch (error) {
      setErrorNube(error.message);
    } finally {
      setCargandoNube(false);
    }
  }, [sesion]);

  useEffect(() => {
    cargarRespaldosNube();
  }, [cargarRespaldosNube]);

  useEffect(() => {
    const alCambiarCopia = () => cargarRespaldosNube();
    window.addEventListener("inventaven-copia-nube", alCambiarCopia);
    return () => window.removeEventListener("inventaven-copia-nube", alCambiarCopia);
  }, [cargarRespaldosNube]);

  async function alternarCopiaNube(activo) {
    try {
      await guardarAjuste(CLAVES_AJUSTES.COPIA_NUBE_ACTIVA, activo);
      if (!activo) {
        toast.success("Copia automática diaria desactivada.");
        return;
      }
      setCreandoCopiaNube(true);
      const resultado = await ejecutarCopiaAutomatica({ forzar: true });
      if (!resultado.ejecutada) {
        toast.info(resultado.motivo || "La copia no se pudo ejecutar todavía.");
        return;
      }
      toast.success(`Copia automática activada. Se guardó ${resultado.nombre}.`);
      await cargarRespaldosNube();
    } catch (error) {
      toast.error(error.message);
    } finally {
      setCreandoCopiaNube(false);
    }
  }

  async function crearCopiaNubeAhora() {
    setCreandoCopiaNube(true);
    try {
      const resultado = await ejecutarCopiaAutomatica({ forzar: true });
      if (!resultado.ejecutada) {
        toast.info(resultado.motivo || "La copia no se pudo ejecutar todavía.");
        return;
      }
      toast.success(`Copia guardada en la nube: ${resultado.nombre}`);
      await cargarRespaldosNube();
    } catch (error) {
      toast.error(error.message);
    } finally {
      setCreandoCopiaNube(false);
    }
  }

  async function sincronizarAhora() {
    setSincronizandoNube(true);
    try {
      const resultado = await sincronizarConSupabase();
      if (resultado?.sinDatos) {
        toast.info(resultado.mensaje || "No hay datos pendientes para sincronizar.");
      } else {
        toast.success("Sincronización con Supabase completada correctamente.");
      }
    } catch (error) {
      toast.error(error.message || "No se pudo sincronizar con Supabase.");
    } finally {
      setSincronizandoNube(false);
    }
  }

  async function prepararModoSinConexion() {
    if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) {
      toast.error("Este navegador no permite el modo sin conexión.");
      return;
    }

    if (!navigator.onLine) {
      toast.error("Necesitas conexión a internet para descargar el modo sin conexión.");
      return;
    }

    setPreparandoOffline(true);
    try {
      await Promise.race([
        navigator.serviceWorker.ready,
        new Promise((_, rechazar) =>
          setTimeout(
            () => rechazar(new Error("El service worker no está activo.")),
            8000
          )
        ),
      ]);

      const tieneControl = await esperarControladorServiceWorker(5000);
      if (!tieneControl) {
        throw new Error(
          "El service worker todavía no controla esta pestaña. Recarga la app e intenta de nuevo."
        );
      }

      const calentado = await calentarRutasSinConexion();
      if (calentado.guardadas === 0) {
        throw new Error(
          "No se pudo descargar ninguna pantalla. Verifica tu conexión e intenta de nuevo."
        );
      }

      const productos = await listarProductos().catch(() => []);
      const tokensImagenes = [
        ...new Set(productos.map((producto) => producto.imagenToken).filter(Boolean)),
      ];
      const colaImagenes = [...tokensImagenes];
      let imagenesGuardadas = 0;
      async function guardarImagenes() {
        while (colaImagenes.length) {
          const token = colaImagenes.shift();
          try {
            const respuesta = await fetch(`/api/imagenes/ver/${token}`);
            if (respuesta.ok) imagenesGuardadas += 1;
          } catch {
          }
        }
      }
      await Promise.all(
        Array.from(
          { length: Math.min(4, colaImagenes.length) },
          guardarImagenes
        )
      );

      if (navigator.storage?.persist) {
        await navigator.storage.persist().catch(() => null);
      }

      let auditoria = await auditarCacheApp();
      for (
        let intento = 0;
        intento < 2 &&
        calentado.fallidas.length === 0 &&
        !auditoria.completo;
        intento += 1
      ) {
        await new Promise((resolver) => setTimeout(resolver, 450));
        auditoria = await auditarCacheApp();
      }

      if (calentado.fallidas.length > 0) {
        const rutasFallidas = calentado.fallidas
          .map((fallida) => fallida.ruta)
          .join(", ");
        toast.warning(
          `Se guardaron ${calentado.guardadas} de ${calentado.resultados.length} pantallas. Revisa: ${rutasFallidas}.`
        );
        return;
      }

      if (!auditoria.completo) {
        const faltantes = auditoria.rutas
          .filter((ruta) => !ruta.guardada)
          .map((ruta) => ruta.nombre)
          .join(", ");
        toast.warning(
          `Las pantallas se descargaron, pero la verificación aún reporta pendientes: ${faltantes || "Service Worker sin control"}. Vuelve a verificar en unos segundos.`
        );
        return;
      }

      toast.success(
        `Modo sin conexión listo. Se guardaron ${imagenesGuardadas} imágenes y ${auditoria.rutasGuardadas} pantallas. Abre la app desde el acceso directo aunque no tengas internet.`
      );
    } catch (error) {
      toast.error(
        error?.message ||
          "No se pudo preparar el modo sin conexión. Abre la app una vez con internet e intenta de nuevo."
      );
    } finally {
      setPreparandoOffline(false);
    }
  }

  async function descargarCopiaNube(nombre) {
    try {
      const blob = await descargarRespaldoNube(nombre);
      const url = URL.createObjectURL(blob);
      const enlace = document.createElement("a");
      enlace.href = url;
      enlace.download = nombre;
      document.body.appendChild(enlace);
      enlace.click();
      enlace.remove();
      URL.revokeObjectURL(url);
      toast.success("Copia descargada.");
    } catch (error) {
      toast.error(error.message);
    }
  }

  function abrirRestauracionNube() {
    setRespaldoNubeSeleccionado(null);
    setErrorRestauracionNube("");
    setModalNubeAbierto(true);
    cargarRespaldosNube();
  }

  async function confirmarRestauracionNube() {
    if (!respaldoNubeSeleccionado) return;
    setErrorRestauracionNube("");
    setRestaurandoNube(true);
    try {
      const blob = await descargarRespaldoNube(respaldoNubeSeleccionado.nombre);
      const archivo = new File([blob], respaldoNubeSeleccionado.nombre, {
        type: "application/zip",
      });
      const resultado = await restaurarRespaldo(archivo, { reemplazar: true });
      toast.success(
        `Copia restaurada: ${resultado.productos} productos y ${resultado.ventas} ventas.`
      );
      setModalNubeAbierto(false);
      setRespaldoNubeSeleccionado(null);
      setTimeout(() => window.location.reload(), 900);
    } catch (error) {
      setErrorRestauracionNube(error.message);
    } finally {
      setRestaurandoNube(false);
    }
  }

  async function cambiarContrasena() {
    const errorClave = validarContrasena(nuevaClave);
    if (errorClave) {
      toast.error(errorClave);
      return;
    }
    if (nuevaClave !== confirmarClave) {
      toast.error("Las contraseñas no coinciden.");
      return;
    }
    setCambiandoClave(true);
    try {
      await cambiarClave(nuevaClave);
      setNuevaClave("");
      setConfirmarClave("");
      toast.success("Contraseña actualizada correctamente.");
    } catch (error) {
      toast.error(error.message);
    } finally {
      setCambiandoClave(false);
    }
  }

  async function descargar() {
    setGenerando(true);
    try {
      const nombre = await descargarRespaldo();
      toast.success(`Respaldo generado: ${nombre}`);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setGenerando(false);
    }
  }

  function seleccionarRespaldo(evento) {
    const archivo = evento.target.files?.[0];
    evento.target.value = "";
    if (!archivo) return;
    setErrorRestauracion("");
    setArchivoRespaldo(archivo);
  }

  async function confirmarRestauracion() {
    if (!archivoRespaldo) return;
    setErrorRestauracion("");
    setRestaurando(true);
    try {
      const resultado = await restaurarRespaldo(archivoRespaldo, { reemplazar: true });
      toast.success(
        `Respaldo restaurado: ${resultado.productos} productos y ${resultado.ventas} ventas.`
      );
      setArchivoRespaldo(null);
      setTimeout(() => window.location.reload(), 900);
    } catch (error) {
      setErrorRestauracion(error.message);
    } finally {
      setRestaurando(false);
    }
  }

  async function salir() {
    await cerrarSesion();
    router.replace("/login");
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Configuración</h1>
          <p className="mt-1 text-sm text-[var(--texto-suave)]">
            Datos del negocio, tasa, respaldo, seguridad y apariencia.
          </p>
        </div>
        <Boton variante="secundario" onClick={salir}>
          <LogOut className="h-4 w-4" />
          Cerrar sesión
        </Boton>
      </div>

      <div className="space-y-3">
        <SeccionConfiguracion
          id="negocio"
          abierto={seccionAbierta === "negocio"}
          onAlternar={alternarSeccion}
          icono={Building2}
          titulo="Datos del negocio"
          descripcion="Se muestran en las facturas y en el panel."
          tono="primario"
        >
          <div className="space-y-3">
            <Campo
              etiqueta="Tipo de cuenta"
              ayuda={
                TIPOS_CUENTA.find((tipo) => tipo.valor === tipoCuenta)?.descripcion
              }
            >
              <Selector
                value={tipoCuenta}
                onChange={(evento) => cambiarTipoCuenta(evento.target.value)}
              >
                {TIPOS_CUENTA.map((tipo) => (
                  <option key={tipo.valor} value={tipo.valor}>
                    {tipo.etiqueta}
                  </option>
                ))}
              </Selector>
            </Campo>
            <Campo
              etiqueta={
                tipoCuenta === "personal"
                  ? "Nombre de la cuenta"
                  : "Nombre del negocio"
              }
              requerido
            >
              <Entrada
                value={nombreNegocio}
                onChange={(evento) => setNombreNegocio(evento.target.value)}
                maxLength={160}
              />
            </Campo>
            {tipoCuenta !== "personal" ? (
              <div className="space-y-3 rounded-xl border border-[var(--borde)] bg-[var(--superficie-2)] p-3">
                <Interruptor
                  activo={negocioRegistrado}
                  onCambio={cambiarRegistroNegocio}
                  disabled={tipoCuenta === "empresa"}
                  etiqueta="Negocio registrado legalmente"
                  descripcion={
                    tipoCuenta === "empresa"
                      ? "Las empresas siempre deben indicar su sufijo legal."
                      : "Actívalo para usar un sufijo legal en tus facturas."
                  }
                />
                {negocioRegistrado ? (
                  <Campo etiqueta="Sufijo legal" requerido>
                    <Selector
                      value={sufijoLegal}
                      onChange={(evento) => setSufijoLegal(evento.target.value)}
                    >
                      <option value="">Selecciona el sufijo</option>
                      {SUFIJOS_LEGALES_VE.map((sufijo) => (
                        <option key={sufijo.valor} value={sufijo.valor}>
                          {sufijo.etiqueta}
                        </option>
                      ))}
                    </Selector>
                  </Campo>
                ) : null}
              </div>
            ) : null}
            <Campo
              etiqueta="RIF (opcional)"
              ayuda="Formato venezolano, por ejemplo J-12345678-9. Se usa en facturas y reportes fiscales."
            >
              <Entrada
                value={rif}
                onChange={(evento) =>
                  setRif(limpiarRif(evento.target.value))
                }
                maxLength={12}
                placeholder="J-12345678-9"
                className="font-mono uppercase"
              />
            </Campo>
            <Campo
              etiqueta="Teléfono"
              ayuda="Solo números, sin espacios ni guiones."
            >
              <Entrada
                value={telefono}
                onChange={(evento) =>
                  setTelefono(limpiarTelefono(evento.target.value))
                }
                maxLength={13}
                inputMode="numeric"
                placeholder="04121234567"
              />
            </Campo>
            <Campo etiqueta="Dirección" ayuda="Dirección fiscal o física del negocio.">
              <Entrada
                value={direccion}
                onChange={(evento) =>
                  setDireccion(limpiarTexto(evento.target.value, 200))
                }
                maxLength={200}
                placeholder="Calle, número, localidad"
              />
            </Campo>
            <Campo etiqueta="Zona postal" ayuda="Código postal o zona de entrega.">
              <Entrada
                value={zonaPostal}
                onChange={(evento) =>
                  setZonaPostal(limpiarTexto(evento.target.value, 20))
                }
                maxLength={20}
                placeholder="1060"
              />
            </Campo>
            <div className="flex items-center justify-between rounded-xl bg-[var(--superficie-2)] px-3 py-2 text-[11px]">
              <span className="text-[var(--texto-suave)]">Correo de la cuenta</span>
              <strong>{perfil?.correo || "—"}</strong>
            </div>
            <Boton onClick={guardarNegocio} cargando={guardandoPerfil} className="w-full">
              Guardar cambios
            </Boton>
          </div>
        </SeccionConfiguracion>

        <SeccionConfiguracion
          id="apariencia"
          abierto={seccionAbierta === "apariencia"}
          onAlternar={alternarSeccion}
          icono={tema === "oscuro" ? Moon : Sun}
          titulo="Apariencia"
          descripcion="Elige el tema de la aplicación en este dispositivo."
          tono="violeta"
        >
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => cambiarTema("claro")}
              className={[
                "flex flex-col items-center gap-2 rounded-xl border p-4 text-xs font-semibold transition",
                tema === "claro"
                  ? "border-[var(--primario)] bg-[var(--primario-suave)] text-[var(--primario-fuerte)]"
                  : "border-[var(--borde)] hover:bg-[var(--superficie-2)]",
              ].join(" ")}
            >
              <Sun className="h-5 w-5" />
              Modo claro
            </button>
            <button
              type="button"
              onClick={() => cambiarTema("oscuro")}
              className={[
                "flex flex-col items-center gap-2 rounded-xl border p-4 text-xs font-semibold transition",
                tema === "oscuro"
                  ? "border-[var(--primario)] bg-[var(--primario-suave)] text-[var(--primario-fuerte)]"
                  : "border-[var(--borde)] hover:bg-[var(--superficie-2)]",
              ].join(" ")}
            >
              <Moon className="h-5 w-5" />
              Modo oscuro
            </button>
          </div>
          <div className="mt-4 grid grid-cols-3 gap-2 text-center">
            <button
              type="button"
              onClick={() =>
                setDetalleMetrica({
                  titulo: "Productos registrados",
                  descripcion: "Cantidad de productos guardados en la base local.",
                  resumen: [
                    { etiqueta: "Productos", valor: formatearNumero(productos) },
                  ],
                })
              }
              className="rounded-lg bg-[var(--superficie-2)] py-2 transition hover:bg-[var(--superficie-3)]"
            >
              <p className="text-lg font-bold">{formatearNumero(productos)}</p>
              <p className="text-[10px] text-[var(--texto-tenue)]">productos</p>
            </button>
            <button
              type="button"
              onClick={() =>
                setDetalleMetrica({
                  titulo: "Ventas registradas",
                  descripcion: "Cantidad de ventas guardadas en la base local.",
                  resumen: [{ etiqueta: "Ventas", valor: formatearNumero(ventas) }],
                })
              }
              className="rounded-lg bg-[var(--superficie-2)] py-2 transition hover:bg-[var(--superficie-3)]"
            >
              <p className="text-lg font-bold">{formatearNumero(ventas)}</p>
              <p className="text-[10px] text-[var(--texto-tenue)]">ventas</p>
            </button>
            <button
              type="button"
              onClick={() =>
                setDetalleMetrica({
                  titulo: "Días de licencia",
                  descripcion: "Días restantes de la licencia activa del perfil.",
                  resumen: [{ etiqueta: "Días restantes", valor: String(diasLicencia) }],
                })
              }
              className="rounded-lg bg-[var(--superficie-2)] py-2 transition hover:bg-[var(--superficie-3)]"
            >
              <p className="text-lg font-bold">{diasLicencia}</p>
              <p className="text-[10px] text-[var(--texto-tenue)]">días licencia</p>
            </button>
          </div>
        </SeccionConfiguracion>

        <ConfiguracionAccesibilidad
          abierto={seccionAbierta === "accesibilidad"}
          onAlternar={alternarSeccion}
        />

        <SeccionConfiguracion
          id="recursos"
          abierto={seccionAbierta === "recursos"}
          onAlternar={alternarSeccion}
          icono={HardDrive}
          titulo="Recursos descargados"
          descripcion="Administra las voces, el OCR y la app guardada en este dispositivo."
          tono="info"
        >
          <RecursosDescargados />
        </SeccionConfiguracion>

        <SeccionConfiguracion
          id="comisiones"
          abierto={seccionAbierta === "comisiones"}
          onAlternar={() => alternarSeccion("comisiones")}
          icono={ReceiptText}
          titulo="Comisiones, cargos e IVA"
          descripcion="IVA, comisión de recargas, cargo por punto y comisión Cashea."
          tono="advertencia"
        >
          <div className="space-y-4">
            <Interruptor
              activo={ivaActivo}
              etiqueta="Aplicar IVA (16%) en ventas"
              descripcion={ivaActivo ? "El IVA se calculará en el cobro y se reflejará en tickets/reportes." : "El IVA está desactivado: no se calculará ni se cobrará en ninguna venta."}
              onCambio={(valor) => guardarIvaActivo(valor)}
              disabled={guardandoIva}
            />
            <Interruptor
              activo={mostrarUsdTicket}
              etiqueta="Mostrar montos en USD (divisas) en tickets"
              descripcion={mostrarUsdTicket ? "Los tickets incluirán referencias en USD (Divisas) además de Bolívares." : "Los tickets muestran solo montos en Bolívares, cumpliendo con la normativa local."}
              onCambio={(valor) => alternarMostrarUsdTicket(valor)}
            />
            <p className="-mt-2 text-[11px] text-[var(--texto-suave)]">Esta preferencia se guarda en tu cuenta (Supabase) y en este dispositivo.</p>
            <div className="border-t border-[var(--borde)] pt-4 grid gap-3 sm:grid-cols-2">
              <Campo etiqueta="Comisión de recargas (%)" ayuda="Porcentaje que paga el operador sobre el monto base.">
                <Entrada type="number" min="0" max="100" step="0.1" inputMode="decimal" value={comisionRecargas} onChange={(e) => setComisionRecargas(e.target.value)} />
              </Campo>
              <Campo etiqueta="Cargo por punto (%)" ayuda="Se aplica a ventas con Tarjeta/Punto o Biopago (gasto financiero del negocio).">
                <Entrada type="number" min="0" max="100" step="0.1" inputMode="decimal" value={cargoPunto} onChange={(e) => setCargoPunto(e.target.value)} />
              </Campo>
            </div>
            <div className="flex justify-end">
              <Boton variante="secundario" onClick={guardarComisionesYCargos} cargando={guardandoComisiones}>Guardar comisiones y cargos</Boton>
            </div>
            <div className="border-t border-[var(--borde)] pt-4">
              <Campo etiqueta="Comisión Cashea (%)" ayuda="Porcentaje aplicado a las ventas con origen Cashea.">
                <div className="flex gap-2">
                  <Entrada type="number" min="0" max="100" step="0.01" inputMode="decimal" value={comisionCashea} onChange={(e) => setComisionCashea(e.target.value)} />
                  <Boton variante="secundario" onClick={guardarComisionCashea} cargando={guardandoComision} disabled={comisionCashea === ""}>Guardar</Boton>
                </div>
              </Campo>
            </div>
          </div>
        </SeccionConfiguracion>

        <SeccionConfiguracion
          id="reservas"
          abierto={seccionAbierta === "reservas"}
          onAlternar={() => alternarSeccion("reservas")}
          icono={Landmark}
          titulo="Reservas fiscales"
          descripcion="Separa parte de la caja cobrada para IVA, ISLR y tributos municipales."
          tono="advertencia"
        >
          <div className="space-y-3">
            <div className="rounded-2xl border border-[var(--borde)] bg-[var(--superficie-2)] p-4">
              <Interruptor
                activo={reservaIvaActiva}
                etiqueta="Reservar IVA"
                descripcion="Calcula una reserva sobre el IVA neto estimado o la base que elijas."
                onCambio={setReservaIvaActiva}
              />
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <Campo etiqueta="Porcentaje a reservar (%)">
                  <Entrada
                    type="number"
                    min="0"
                    max="100"
                    step="0.1"
                    inputMode="decimal"
                    value={reservaIvaPorcentaje}
                    onChange={(e) => setReservaIvaPorcentaje(e.target.value)}
                  />
                </Campo>
                <Campo etiqueta="Base de cálculo">
                  <Selector
                    value={reservaIvaBase}
                    onChange={(e) => setReservaIvaBase(e.target.value)}
                  >
                    {BASES_RESERVA_FISCAL.map((base) => (
                      <option key={base.valor} value={base.valor}>
                        {base.etiqueta}
                      </option>
                    ))}
                  </Selector>
                </Campo>
              </div>
            </div>

            <div className="rounded-2xl border border-[var(--borde)] bg-[var(--superficie-2)] p-4">
              <Interruptor
                activo={reservaIslrActiva}
                etiqueta="Reservar ISLR"
                descripcion="Reserva un porcentaje de la ganancia bruta del período."
                onCambio={setReservaIslrActiva}
              />
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <Campo etiqueta="Porcentaje a reservar (%)">
                  <Entrada
                    type="number"
                    min="0"
                    max="100"
                    step="0.1"
                    inputMode="decimal"
                    value={reservaIslrPorcentaje}
                    onChange={(e) => setReservaIslrPorcentaje(e.target.value)}
                  />
                </Campo>
                <Campo etiqueta="Base de cálculo">
                  <Selector
                    value={reservaIslrBase}
                    onChange={(e) => setReservaIslrBase(e.target.value)}
                  >
                    {BASES_RESERVA_FISCAL.map((base) => (
                      <option key={base.valor} value={base.valor}>
                        {base.etiqueta}
                      </option>
                    ))}
                  </Selector>
                </Campo>
              </div>
            </div>

            <div className="rounded-2xl border border-[var(--borde)] bg-[var(--superficie-2)] p-4">
              <Interruptor
                activo={reservaMunicipalActiva}
                etiqueta="Reservar tributo municipal"
                descripcion="Reserva un porcentaje sobre las ventas cobradas o la base que elijas."
                onCambio={setReservaMunicipalActiva}
              />
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <Campo etiqueta="Porcentaje a reservar (%)">
                  <Entrada
                    type="number"
                    min="0"
                    max="100"
                    step="0.1"
                    inputMode="decimal"
                    value={reservaMunicipalPorcentaje}
                    onChange={(e) => setReservaMunicipalPorcentaje(e.target.value)}
                  />
                </Campo>
                <Campo etiqueta="Base de cálculo">
                  <Selector
                    value={reservaMunicipalBase}
                    onChange={(e) => setReservaMunicipalBase(e.target.value)}
                  >
                    {BASES_RESERVA_FISCAL.map((base) => (
                      <option key={base.valor} value={base.valor}>
                        {base.etiqueta}
                      </option>
                    ))}
                  </Selector>
                </Campo>
              </div>
            </div>

            <p className="text-[11px] text-[var(--texto-suave)]">
              El disponible estimado de Facturación/Cierre de Caja resta estas reservas de las
              ventas cobradas del período. Las ventas a crédito sin abonos no se consideran
              efectivo.
            </p>
            <div className="flex justify-end">
              <Boton
                variante="secundario"
                onClick={guardarReservasFiscales}
                cargando={guardandoReservas}
              >
                Guardar reservas fiscales
              </Boton>
            </div>
          </div>
        </SeccionConfiguracion>

        <SeccionConfiguracion
          id="tasa"
          abierto={seccionAbierta === "tasa"}
          onAlternar={alternarSeccion}
          icono={RefreshCw}
          titulo="Tasa del dólar"
          descripcion="Tasa vigente con bajadas controladas y tasa manual persistente."
          tono="info"
        >
          <div className="rounded-2xl border border-[var(--borde)] bg-[var(--superficie-2)] p-4">
            <div className="flex items-end justify-between gap-3">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-wide text-[var(--texto-suave)]">
                  Tasa actual
                </p>
                <p className="text-2xl font-bold tracking-tight">
                  {Number(tasa) > 0 ? formatearVes(tasa) : "No disponible"}
                </p>
              </div>
              <Boton
                variante="secundario"
                tamano="sm"
                onClick={refrescarTasa}
                cargando={cargandoTasa}
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Actualizar
              </Boton>
            </div>
            <p className="mt-2 text-[10px] text-[var(--texto-tenue)]">
              Fuente: {fuente || "—"} · {fechaTasa ? formatearFechaHora(fechaTasa) : "sin fecha"}
            </p>
            {errorTasa ? (
              <p className="mt-1 text-[10px] text-[var(--advertencia)]">{errorTasa}</p>
            ) : null}
            {esManual ? (
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <Etiqueta variante="advertencia">Usando tasa manual</Etiqueta>
                <Boton
                  variante="secundario"
                  tamano="sm"
                  onClick={restaurarTasaAutomatica}
                  ayudaClave="Usar tasa automática"
                >
                  Usar tasa automática
                </Boton>
              </div>
            ) : null}
            <div className="mt-3 border-t border-[var(--borde)] pt-3">
              <Campo
                etiqueta="Tasa manual (VES por USD)"
                ayuda="La tasa manual se guarda en tu configuración y se mantiene en todos tus dispositivos. Las bajadas automáticas están bloqueadas."
              >
                <div className="flex gap-2">
                  <Entrada
                    value={tasaManual}
                    onChange={(evento) => setTasaManual(evento.target.value)}
                    placeholder={Number(tasa) > 0 ? String(tasa) : "Ej. 36,50"}
                    inputMode="decimal"
                  />
                  <Boton
                    variante="secundario"
                    onClick={guardarTasaManual}
                    cargando={guardandoTasaManual}
                    disabled={!tasaManual}
                  >
                    Guardar
                  </Boton>
                </div>
              </Campo>
            </div>
          </div>

          <div className="mt-4 space-y-3">
            <Interruptor
              activo={autoPrecios}
              onCambio={alternarAutoPrecios}
              disabled={recalculandoPrecios}
              etiqueta="Actualizar precios en Bs. automáticamente"
              descripcion="Al activarlo, los precios de venta en bolívares se recalculan desde su equivalente en dólares cada vez que cambia la tasa. Al desactivarlo, los precios se quedan congelados en el último valor."
            />
            <div className="flex flex-wrap items-center gap-2">
              <Boton
                variante="peligroSuave"
                tamano="sm"
                onClick={() => setModalBajadaAbierto(true)}
                disabled={!Number(tasa) || recalculandoPrecios}
                ayudaClave="Aplicar cambio de tasa a precios y saldos"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Aplicar cambio de tasa a precios y saldos
              </Boton>
              <p className="text-[10px] text-[var(--texto-suave)]">
                Las subidas se aplican automáticamente. Para bajar precios o saldos, confirma aquí de forma explícita.
              </p>
            </div>
          </div>
          <p className="mt-3 rounded-lg bg-[var(--superficie-2)] px-3 py-2 text-[10px] text-[var(--texto-suave)]">
            Última actualización de precios:{" "}
            <strong>
              {ultimaActualizacion ? formatearFechaHora(ultimaActualizacion) : "nunca"}
            </strong>
          </p>
        </SeccionConfiguracion>

        <SeccionConfiguracion
          id="deudores"
          abierto={seccionAbierta === "deudores"}
          onAlternar={alternarSeccion}
          icono={Users}
          titulo="Deudores"
          descripcion="Crédito en el POS y actualización de saldos por tasa."
          tono="advertencia"
        >
          <div className="space-y-4">
            <Interruptor
              activo={metodoDeudaActivo}
              onCambio={alternarMetodoDeuda}
              etiqueta="Activar método de pago Deuda en POS"
              descripcion="Permite registrar ventas a crédito desde el punto de venta."
            />
            <Interruptor
              activo={actualizarSaldosDolar}
              onCambio={alternarSaldosDolar}
              etiqueta="Actualizar saldo de deudores con el dólar"
              descripcion="Cada cambio de tasa recalcula el saldo en bolívares desde el saldo en dólares."
            />
          </div>
        </SeccionConfiguracion>

        <SeccionConfiguracion
          id="respaldo"
          abierto={seccionAbierta === "respaldo"}
          onAlternar={alternarSeccion}
          icono={CloudDownload}
          titulo="Copia de seguridad"
          descripcion="Supabase conserva las últimas 14 copias. También puedes descargar un ZIP."
          tono="advertencia"
        >
          <div className="space-y-2">
            <Boton
              onClick={crearCopiaNubeAhora}
              cargando={creandoCopiaNube}
              className="w-full"
              ayudaClave="Crear copia ahora"
            >
              <Cloud className="h-4 w-4" />
              Crear copia ahora
            </Boton>
            <Boton
              onClick={sincronizarAhora}
              cargando={sincronizandoNube}
              variante="secundario"
              className="w-full"
              ayudaClave="Sincronizar datos con Supabase ahora"
            >
              <RefreshCw className="h-4 w-4" />
              Sincronizar datos con Supabase ahora
            </Boton>
            <Boton
              variante="secundario"
              onClick={abrirRestauracionNube}
              className="w-full"
              ayudaClave="Restaurar desde la nube"
            >
              <RotateCcw className="h-4 w-4" />
              Restaurar desde la nube
            </Boton>
            <div className="grid grid-cols-2 gap-2">
              <Boton
                variante="secundario"
                onClick={descargar}
                cargando={generando}
                className="w-full"
                ayudaClave="ZIP local"
              >
                <CloudDownload className="h-4 w-4" />
                ZIP local
              </Boton>
              <Boton
                variante="secundario"
                onClick={() => entradaArchivo.current?.click()}
                className="w-full"
                ayudaClave="Restaurar ZIP"
              >
                <CloudUpload className="h-4 w-4" />
                Restaurar ZIP
              </Boton>
            </div>
            <input
              ref={entradaArchivo}
              type="file"
              accept=".zip,application/zip"
              className="hidden"
              onChange={seleccionarRespaldo}
            />
            <Interruptor
              activo={copiaNubeActiva}
              onCambio={alternarCopiaNube}
              disabled={creandoCopiaNube}
              etiqueta="Copia automática diaria"
              descripcion="Se hace al abrir la app o al recuperar internet. Supabase guarda 14 días."
            />
          </div>
          <div className="mt-3 rounded-xl border border-[var(--borde)] bg-[var(--superficie-2)] px-3 py-2.5">
            <p className="text-[10px] text-[var(--texto-suave)]">
              Última copia en la nube:{" "}
              <strong>
                {fechaUltimaCopiaNube
                  ? formatearFechaHora(fechaUltimaCopiaNube)
                  : "todavía no"}
              </strong>
            </p>
            {ultimaCopiaNube ? (
              <p className="mt-0.5 truncate text-[10px] text-[var(--texto-tenue)]">
                Archivo: {ultimaCopiaNube}
              </p>
            ) : null}
            {errorCopiaNube ? (
              <p className="mt-1 text-[10px] text-[var(--peligro)]">{errorCopiaNube}</p>
            ) : null}
            {errorNube ? (
              <p className="mt-1 text-[10px] text-[var(--advertencia)]">{errorNube}</p>
            ) : null}
          </div>
          <Alerta tipo="advertencia" className="mt-3">
            Restaurar reemplaza el inventario y las ventas de este dispositivo. Haz una
            copia antes de continuar. La copia automática solo corre con la app abierta.
          </Alerta>
        </SeccionConfiguracion>

        <SeccionConfiguracion
          id="drive"
          abierto={seccionAbierta === "drive"}
          onAlternar={alternarSeccion}
          icono={HardDrive}
          titulo="Google Drive (opcional)"
          descripcion="Copia diaria permanente en tu propio Drive."
          tono="info"
        >
          <Alerta tipo="info" titulo="Cómo funcionará">
            Cuando conectes tu Google Drive, se guardará una copia diaria permanente en tu
            Drive. Supabase Storage seguirá guardando las últimas 14 copias para
            restauración rápida.
          </Alerta>
          <div className="mt-3 space-y-2">
            <Boton variante="secundario" disabled className="w-full">
              <HardDrive className="h-4 w-4" />
              Google Drive próximamente
            </Boton>
            <p className="text-[10px] text-[var(--texto-tenue)]">
              Próximamente: falta configurar el acceso de Google. Por ahora las copias se
              guardan en Supabase.
            </p>
          </div>
        </SeccionConfiguracion>

        <SeccionConfiguracion
          id="offline"
          abierto={seccionAbierta === "offline"}
          onAlternar={alternarSeccion}
          icono={Wifi}
          titulo="Modo sin conexión"
          descripcion="Deja la app guardada en este dispositivo para abrirla sin internet."
          tono="primario"
        >
          <EstadoOffline
            preparando={preparandoOffline}
            onPreparar={prepararModoSinConexion}
          />
        </SeccionConfiguracion>

        <SeccionConfiguracion
          id="diagnostico"
          abierto={seccionAbierta === "diagnostico"}
          onAlternar={alternarSeccion}
          icono={Bug}
          titulo="Diagnóstico y soporte"
          descripcion="Revisa errores recientes y envíanos un reporte cuando algo falle."
          tono="info"
        >
          <PanelDiagnostico />
        </SeccionConfiguracion>

        <SeccionConfiguracion
          id="seguridad"
          abierto={seccionAbierta === "seguridad"}
          onAlternar={alternarSeccion}
          icono={KeyRound}
          titulo="Seguridad de la cuenta"
          descripcion="Cambia la contraseña con la que inicias sesión."
          tono="peligro"
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <Campo etiqueta="Nueva contraseña" requerido>
              <Entrada
                type="password"
                value={nuevaClave}
                onChange={(evento) => setNuevaClave(evento.target.value)}
                placeholder="Mínimo 8 caracteres"
                autoComplete="new-password"
              />
            </Campo>
            <Campo etiqueta="Confirmar contraseña" requerido>
              <Entrada
                type="password"
                value={confirmarClave}
                onChange={(evento) => setConfirmarClave(evento.target.value)}
                placeholder="Repite la contraseña"
                autoComplete="new-password"
              />
            </Campo>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Boton
              onClick={cambiarContrasena}
              cargando={cambiandoClave}
              disabled={!nuevaClave || !confirmarClave}
            >
              <KeyRound className="h-4 w-4" />
              Actualizar contraseña
            </Boton>
            <p className="text-[10px] text-[var(--texto-tenue)]">
              La licencia actual es de {diasLicencia} día{diasLicencia === 1 ? "" : "s"}.
            </p>
          </div>
        </SeccionConfiguracion>

        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--borde)] bg-[var(--superficie)] px-4 py-3">
          <div>
            <p className="text-xs font-bold">InventaVen</p>
            <p className="text-[10px] text-[var(--texto-tenue)]">
              Inventario, POS y análisis con datos locales en este dispositivo.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[10px] text-[var(--texto-suave)]">
              Versión instalada
            </span>
            <Etiqueta variante="info">{ETIQUETA_VERSION}</Etiqueta>
          </div>
        </div>
      </div>

      <Modal
        abierto={modalBajadaAbierto}
        onCerrar={() => {
          if (!recalculandoPrecios) setModalBajadaAbierto(false);
        }}
        titulo="Aplicar cambio de tasa"
        descripcion="Confirmación manual de bajada"
        ancho="sm"
        bloqueado={recalculandoPrecios}
        pie={
          <>
            <Boton
              variante="secundario"
              onClick={() => setModalBajadaAbierto(false)}
              disabled={recalculandoPrecios}
            >
              Cancelar
            </Boton>
            <Boton
              variante="peligro"
              onClick={aplicarBajadaManual}
              cargando={recalculandoPrecios}
            >
              Confirmar y aplicar
            </Boton>
          </>
        }
      >
        <div className="space-y-3">
          <Alerta tipo="advertencia" titulo="Puede reducir precios y saldos">
            La tasa vigente es {formatearVes(tasa)} por USD. Solo confirma si deseas recalcular
            precios en bolívares y saldos de deudas con este valor, incluso si es menor al anterior.
          </Alerta>
          <p className="text-xs text-[var(--texto-suave)]">
            Las subidas automáticas seguirán activas. Esta confirmación queda registrada solo en esta sesión.
          </p>
        </div>
      </Modal>

      <Modal
        abierto={Boolean(archivoRespaldo)}
        onCerrar={() => {
          if (!restaurando) setArchivoRespaldo(null);
        }}
        titulo="Restaurar respaldo"
        descripcion={archivoRespaldo?.name}
        ancho="sm"
        bloqueado={restaurando}
        pie={
          <>
            <Boton
              variante="secundario"
              onClick={() => setArchivoRespaldo(null)}
              disabled={restaurando}
            >
              Cancelar
            </Boton>
            <Boton variante="peligro" onClick={confirmarRestauracion} cargando={restaurando}>
              <RotateCcw className="h-4 w-4" />
              Reemplazar mis datos
            </Boton>
          </>
        }
      >
        <div className="space-y-3">
          {errorRestauracion ? <Alerta tipo="error">{errorRestauracion}</Alerta> : null}
          <Alerta tipo="advertencia" titulo="Se reemplazará todo el contenido actual">
            Se eliminarán los {formatearNumero(productos)} productos y{" "}
            {formatearNumero(ventas)} ventas actuales de este dispositivo, y se cargarán
            los datos del archivo ZIP seleccionado.
          </Alerta>
          <div className="flex flex-wrap gap-1.5">
            <Etiqueta variante="neutra">respaldo.json</Etiqueta>
            <Etiqueta variante="neutra">Inventario.xlsx</Etiqueta>
            <Etiqueta variante="neutra">Ventas.xlsx</Etiqueta>
          </div>
        </div>
      </Modal>

      <Modal
        abierto={modalNubeAbierto}
        onCerrar={() => {
          if (!restaurandoNube) {
            setModalNubeAbierto(false);
            setRespaldoNubeSeleccionado(null);
          }
        }}
        titulo={
          respaldoNubeSeleccionado
            ? "Restaurar copia de la nube"
            : "Copias guardadas en la nube"
        }
        descripcion={
          respaldoNubeSeleccionado
            ? respaldoNubeSeleccionado.nombre
            : "Supabase conserva las copias de los últimos 14 días."
        }
        ancho="md"
        bloqueado={restaurandoNube}
        pie={
          respaldoNubeSeleccionado ? (
            <>
              <Boton
                variante="secundario"
                onClick={() => setRespaldoNubeSeleccionado(null)}
                disabled={restaurandoNube}
              >
                Cancelar
              </Boton>
              <Boton
                variante="peligro"
                onClick={confirmarRestauracionNube}
                cargando={restaurandoNube}
              >
                <RotateCcw className="h-4 w-4" />
                Reemplazar mis datos
              </Boton>
            </>
          ) : (
            <>
              <Boton
                variante="secundario"
                onClick={cargarRespaldosNube}
                cargando={cargandoNube}
              >
                <RefreshCw className="h-4 w-4" />
                Actualizar
              </Boton>
              <Boton
                variante="secundario"
                onClick={() => setModalNubeAbierto(false)}
              >
                Cerrar
              </Boton>
            </>
          )
        }
      >
        <div className="space-y-3">
          {errorRestauracionNube ? (
            <Alerta tipo="error">{errorRestauracionNube}</Alerta>
          ) : null}
          {respaldoNubeSeleccionado ? (
            <Alerta tipo="advertencia" titulo="Se reemplazará todo el contenido actual">
              Se eliminarán los {formatearNumero(productos)} productos y{" "}
              {formatearNumero(ventas)} ventas de este dispositivo, y se cargarán los
              datos de la copia del{" "}
              {formatearFechaHora(
                respaldoNubeSeleccionado.fecha ||
                  respaldoNubeSeleccionado.creadoEn
              )}
              .
            </Alerta>
          ) : (
            <>
              {errorNube ? <Alerta tipo="advertencia">{errorNube}</Alerta> : null}
              {cargandoNube && !respaldosNube.length ? (
                <p className="text-xs text-[var(--texto-suave)]">Cargando copias...</p>
              ) : null}
              {!cargandoNube && !respaldosNube.length ? (
                <p className="text-xs text-[var(--texto-suave)]">
                  Todavía no hay copias en la nube. Activa la copia automática o usa
                  “Crear copia ahora”.
                </p>
              ) : null}
              <div className="space-y-2">
                {respaldosNube.map((respaldo) => (
                  <div
                    key={respaldo.nombre}
                    className="flex flex-col gap-2 rounded-xl border border-[var(--borde)] bg-[var(--superficie-2)] px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold">
                        {formatearFechaHora(respaldo.fecha || respaldo.creadoEn)}
                      </p>
                      <p className="truncate text-[10px] text-[var(--texto-tenue)]">
                        {respaldo.nombre} · {formatearTamano(respaldo.tamano)}
                      </p>
                    </div>
                    <div className="flex shrink-0 gap-2">
                      <Boton
                        variante="secundario"
                        tamano="sm"
                        onClick={() => descargarCopiaNube(respaldo.nombre)}
                      >
                        <Download className="h-3.5 w-3.5" />
                        Descargar
                      </Boton>
                      <Boton
                        tamano="sm"
                        onClick={() => setRespaldoNubeSeleccionado(respaldo)}
                      >
                        Restaurar
                      </Boton>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </Modal>

      <Modal
        abierto={modalDriveAbierto}
        onCerrar={() => setModalDriveAbierto(false)}
        titulo="Google Drive (próximamente)"
        descripcion="Copia diaria permanente en tu propio Drive."
        ancho="sm"
        pie={
          <Boton variante="secundario" onClick={() => setModalDriveAbierto(false)}>
            Entendido
          </Boton>
        }
      >
        <div className="space-y-3">
          <Alerta tipo="info">
            Cuando conectes tu Google Drive, se guardará una copia diaria permanente en tu
            Drive. Supabase Storage seguirá guardando las últimas 14 copias para
            restauración rápida.
          </Alerta>
          <p className="text-xs text-[var(--texto-suave)]">
            Para activarlo falta configurar el acceso de Google en este proyecto. Mientras
            tanto, todas las copias se guardan en Supabase y puedes descargarlas o
            restaurarlas desde esta pantalla.
          </p>
          <p className="text-[10px] text-[var(--texto-tenue)]">
            Google Drive depende del espacio disponible de tu cuenta. No es almacenamiento
            ilimitado.
          </p>
        </div>
      </Modal>

      <ModalDetalleMetrica
        abierto={Boolean(detalleMetrica)}
        onCerrar={() => setDetalleMetrica(null)}
        titulo={detalleMetrica?.titulo}
        descripcion={detalleMetrica?.descripcion}
        resumen={detalleMetrica?.resumen || []}
        detalles={detalleMetrica?.detalles || []}
      />
    </div>
  );
}
