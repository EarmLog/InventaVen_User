"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { comprobarConexionReal } from "@/lib/api/estado";

export function useEstadoConexion() {
  const [enLinea, setEnLinea] = useState(true);
  const [verificando, setVerificando] = useState(true);
  const [ultimaVerificacion, setUltimaVerificacion] = useState(null);
  const comprobando = useRef(false);
  const montado = useRef(true);

  const verificar = useCallback(async () => {
    if (comprobando.current) return;
    comprobando.current = true;
    try {
      const disponible = await comprobarConexionReal();
      if (!montado.current) return;
      setEnLinea(disponible);
      setVerificando(false);
      setUltimaVerificacion(Date.now());
    } finally {
      comprobando.current = false;
    }
  }, []);

  useEffect(() => {
    montado.current = true;
    verificar();
    return () => {
      montado.current = false;
    };
  }, [verificar]);

  useEffect(() => {
    if (verificando) return undefined;
    const intervalo = window.setInterval(
      verificar,
      enLinea ? 30_000 : 15_000
    );
    return () => window.clearInterval(intervalo);
  }, [enLinea, verificando, verificar]);

  useEffect(() => {
    function alRecuperarConexion() {
      setVerificando(true);
      verificar();
    }
    function alPerderConexion() {
      setEnLinea(false);
      setVerificando(false);
      setUltimaVerificacion(Date.now());
    }
    function alCambiarVisibilidad() {
      if (document.visibilityState === "visible") verificar();
    }
    window.addEventListener("online", alRecuperarConexion);
    window.addEventListener("offline", alPerderConexion);
    document.addEventListener("visibilitychange", alCambiarVisibilidad);
    return () => {
      window.removeEventListener("online", alRecuperarConexion);
      window.removeEventListener("offline", alPerderConexion);
      document.removeEventListener("visibilitychange", alCambiarVisibilidad);
    };
  }, [verificar]);

  return {
    enLinea,
    verificando,
    sinConexion: !verificando && !enLinea,
    ultimaVerificacion,
    verificar,
  };
}
