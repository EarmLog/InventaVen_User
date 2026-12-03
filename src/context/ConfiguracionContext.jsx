"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { useSesion } from "@/context/SesionContext";
import { solicitarConfiguracion } from "@/lib/api/auth";
import {
  eliminarCambiosColaConfiguracion,
  guardarColaConfiguracion,
  leerColaConfiguracion,
} from "@/lib/configuracionOffline";
import { guardarAjustes, obtenerAjustes } from "@/lib/db/repositorios";
import {
  CLAVES_CONFIGURACION_NUBE,
  CONFIGURACION_NUBE_POR_DEFECTO,
} from "@/lib/utilidades/constantes";

const ConfiguracionContext = createContext(null);

function soloClavesSincronizadas(cambios) {
  const resultado = {};
  for (const clave of CLAVES_CONFIGURACION_NUBE) {
    if (Object.prototype.hasOwnProperty.call(cambios || {}, clave)) {
      resultado[clave] = cambios[clave];
    }
  }
  return resultado;
}

export function ProveedorConfiguracion({ children }) {
  const { sesion } = useSesion();
  const [configuracion, setConfiguracion] = useState(CONFIGURACION_NUBE_POR_DEFECTO);
  const [cargando, setCargando] = useState(true);
  const [listo, setListo] = useState(false);
  const usuarioIdRef = useRef(null);
  const tokenRef = useRef(null);
  const aplicandoRemoto = useRef(false);
  const pendientes = useRef({});
  const temporizador = useRef(null);
  const reintento = useRef(null);
  const cargandoRemoto = useRef(false);
  const enviando = useRef(false);

  tokenRef.current = sesion?.access_token || null;
  usuarioIdRef.current = sesion?.user?.id || null;

  const aplicarLocalmente = useCallback(async (datos) => {
    aplicandoRemoto.current = true;
    try {
      await guardarAjustes(datos);
      window.dispatchEvent(new Event("inventaven-ajustes"));
    } finally {
      aplicandoRemoto.current = false;
    }
  }, []);

  const enviarCambios = useCallback(async () => {
    const usuarioId = usuarioIdRef.current;
    if (!usuarioId || !tokenRef.current || enviando.current) return;
    const cambios = { ...pendientes.current };
    if (!Object.keys(cambios).length) return;

    enviando.current = true;
    try {
      const respuesta = await solicitarConfiguracion("PATCH", cambios);
      const restantes = eliminarCambiosColaConfiguracion(usuarioId, cambios);
      if (usuarioIdRef.current !== usuarioId) return;
      pendientes.current = restantes;
      setConfiguracion((anterior) => ({
        ...anterior,
        ...(respuesta?.configuracion || {}),
        ...restantes,
      }));
      if (Object.keys(restantes).length) {
        window.clearTimeout(reintento.current);
        reintento.current = window.setTimeout(() => enviarCambios(), 800);
      }
    } catch {
      if (usuarioIdRef.current === usuarioId) {
        guardarColaConfiguracion(usuarioId, pendientes.current);
        if (typeof navigator === "undefined" || navigator.onLine !== false) {
          window.clearTimeout(reintento.current);
          reintento.current = window.setTimeout(() => enviarCambios(), 60_000);
        }
      }
    } finally {
      enviando.current = false;
    }
  }, []);

  const recargar = useCallback(async () => {
    const usuarioId = usuarioIdRef.current;
    if (!usuarioId || !tokenRef.current) {
      pendientes.current = {};
      setConfiguracion(CONFIGURACION_NUBE_POR_DEFECTO);
      setCargando(false);
      setListo(true);
      return null;
    }
    if (cargandoRemoto.current) return null;
    cargandoRemoto.current = true;
    setCargando(true);
    try {
      const respuesta = await solicitarConfiguracion("GET");
      const locales = respuesta?.existente
        ? {}
        : await obtenerAjustes().catch(() => ({}));
      const pendientesLocales = leerColaConfiguracion(usuarioId);
      pendientes.current = pendientesLocales;
      const datos = {
        ...CONFIGURACION_NUBE_POR_DEFECTO,
        ...soloClavesSincronizadas(locales),
        ...soloClavesSincronizadas(respuesta?.configuracion || {}),
        ...pendientesLocales,
      };
      await aplicarLocalmente(datos);
      setConfiguracion(datos);
      setListo(true);
      if (Object.keys(pendientesLocales).length) {
        enviarCambios();
      }
      return datos;
    } catch {
      const locales = await obtenerAjustes().catch(() => ({}));
      const pendientesLocales = leerColaConfiguracion(usuarioId);
      pendientes.current = pendientesLocales;
      const datos = {
        ...CONFIGURACION_NUBE_POR_DEFECTO,
        ...soloClavesSincronizadas(locales),
        ...pendientesLocales,
      };
      setConfiguracion(datos);
      setListo(true);
      return datos;
    } finally {
      cargandoRemoto.current = false;
      setCargando(false);
    }
  }, [aplicarLocalmente, enviarCambios]);

  useEffect(() => {
    window.clearTimeout(temporizador.current);
    window.clearTimeout(reintento.current);
    if (!sesion?.user?.id) {
      pendientes.current = {};
      return;
    }
    pendientes.current = leerColaConfiguracion(sesion.user.id);
  }, [sesion?.user?.id]);

  useEffect(() => {
    recargar();
  }, [sesion?.user?.id, recargar]);

  useEffect(() => {
    function alCambiar(evento) {
      if (aplicandoRemoto.current || !usuarioIdRef.current) return;
      const cambios = soloClavesSincronizadas(evento?.detail?.cambios);
      if (!Object.keys(cambios).length) return;
      setConfiguracion((anterior) => ({ ...anterior, ...cambios }));
      Object.assign(pendientes.current, cambios);
      guardarColaConfiguracion(usuarioIdRef.current, pendientes.current);
      window.clearTimeout(temporizador.current);
      temporizador.current = window.setTimeout(enviarCambios, 500);
    }
    function alRecuperarConexion() {
      if (!usuarioIdRef.current || !tokenRef.current) return;
      enviarCambios();
    }
    function alCambiarVisibilidad() {
      if (document.visibilityState === "visible") alRecuperarConexion();
    }
    window.addEventListener("inventaven-configuracion-local", alCambiar);
    window.addEventListener("online", alRecuperarConexion);
    document.addEventListener("visibilitychange", alCambiarVisibilidad);
    return () => {
      window.removeEventListener("inventaven-configuracion-local", alCambiar);
      window.removeEventListener("online", alRecuperarConexion);
      document.removeEventListener("visibilitychange", alCambiarVisibilidad);
      window.clearTimeout(temporizador.current);
      window.clearTimeout(reintento.current);
    };
  }, [enviarCambios]);

  const actualizarConfiguracion = useCallback(
    async (cambios) => {
      const filtrados = soloClavesSincronizadas(cambios);
      if (!Object.keys(filtrados).length) return;
      setConfiguracion((anterior) => ({ ...anterior, ...filtrados }));
      await guardarAjustes(filtrados);
      Object.assign(pendientes.current, filtrados);
      guardarColaConfiguracion(usuarioIdRef.current, pendientes.current);
      window.clearTimeout(temporizador.current);
      temporizador.current = window.setTimeout(enviarCambios, 120);
    },
    [enviarCambios]
  );

  return (
    <ConfiguracionContext.Provider
      value={{
        configuracion,
        cargando,
        listo,
        recargar,
        actualizarConfiguracion,
      }}
    >
      {children}
    </ConfiguracionContext.Provider>
  );
}

export function useConfiguracion() {
  const contexto = useContext(ConfiguracionContext);
  if (!contexto) {
    throw new Error("useConfiguracion debe usarse dentro de ProveedorConfiguracion.");
  }
  return contexto;
}
