"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { db } from "@/lib/db/baseDatos";
import { CLAVES_AJUSTES } from "@/lib/utilidades/constantes";
import { detenerVoz, hablarTextoVoz } from "@/lib/voz/sintesisVoz";
import {
  VOZ_OFFLINE_POR_DEFECTO,
  calentarVozOffline,
  descargarVoz,
  ttsOfflineSoportado,
  vozDescargada,
} from "@/lib/voz/ttsOffline";

const OPCIONES_POR_DEFECTO = {
  activa: false,
  narrarAcciones: false,
  narrarPantalla: false,
  velocidad: 1,
  volumen: 1,
  vozCliente: true,
  vozOffline: true,
  vozOfflineId: VOZ_OFFLINE_POR_DEFECTO,
  motor: "auto",
  vozNavegadorUri: "",
};

const CLAVES_VOZ = [
  CLAVES_AJUSTES.VOZ_ACTIVA,
  CLAVES_AJUSTES.VOZ_NARRAR_ACCIONES,
  CLAVES_AJUSTES.VOZ_NARRAR_PANTALLA,
  CLAVES_AJUSTES.VOZ_VELOCIDAD,
  CLAVES_AJUSTES.VOZ_VOLUMEN,
  CLAVES_AJUSTES.VOZ_CLIENTE,
  CLAVES_AJUSTES.VOZ_OFFLINE,
  CLAVES_AJUSTES.VOZ_OFFLINE_ID,
  CLAVES_AJUSTES.VOZ_MOTOR,
  CLAVES_AJUSTES.VOZ_NAVEGADOR_URI,
];

const MOTORES_VALIDOS = ["auto", "piper", "navegador", "ninguno"];

const ESTADO_DESCARGA_INICIAL = {
  estado: "inactivo",
  progreso: 0,
  vozId: VOZ_OFFLINE_POR_DEFECTO,
};

const VozContexto = createContext({
  config: OPCIONES_POR_DEFECTO,
  hablar: async (texto, opciones = {}) => Boolean(texto),
  hablarCliente: async (texto, opciones = {}) => Boolean(texto),
  probarVoz: async (texto) => Boolean(texto),
  leerPantalla: async () => false,
  silenciado: false,
  alternarSilencio: () => {},
  prepararVozOffline: async () => false,
  calentarVoz: async () => false,
  estadoDescarga: ESTADO_DESCARGA_INICIAL,
});

function valorAjuste(fila, defecto) {
  const valor = fila?.valor;
  if (typeof valor === "boolean") return valor;
  if (typeof valor === "number") return valor;
  return typeof valor === "string" ? valor : defecto;
}

export function ProveedorVoz({ children }) {
  const [config, setConfig] = useState(OPCIONES_POR_DEFECTO);
  const [listo, setListo] = useState(false);
  const [silenciado, setSilenciado] = useState(false);
  const [estadoDescarga, setEstadoDescarga] = useState(ESTADO_DESCARGA_INICIAL);
  const descargaEnCursoRef = useRef(false);

  const leerConfig = useCallback(async () => {
    try {
      const valores = await Promise.all(
        CLAVES_VOZ.map((clave) => db?.ajustes?.get(clave))
      );
      const activa = valorAjuste(valores[0], false) === true;
      const nueva = {
        activa,
        narrarAcciones: valorAjuste(valores[1], false) === true,
        narrarPantalla: valorAjuste(valores[2], false) === true,
        velocidad: Number(valorAjuste(valores[3], 1)) || 1,
        volumen: Number(valorAjuste(valores[4], 1)) || 1,
        vozCliente: valorAjuste(valores[5], true) !== false,
        vozOffline: valorAjuste(valores[6], true) !== false,
        vozOfflineId:
          String(valorAjuste(valores[7], VOZ_OFFLINE_POR_DEFECTO) || "") ||
          VOZ_OFFLINE_POR_DEFECTO,
        motor: MOTORES_VALIDOS.includes(valorAjuste(valores[8], "auto"))
          ? valorAjuste(valores[8], "auto")
          : "auto",
        vozNavegadorUri: String(valorAjuste(valores[9], "") || ""),
      };
      setConfig(nueva);
      setListo(true);
    } catch {
      setConfig(OPCIONES_POR_DEFECTO);
      setListo(true);
    }
  }, []);

  useEffect(() => {
    void leerConfig();
    window.addEventListener("inventaven-ajustes", leerConfig);
    return () => {
      window.removeEventListener("inventaven-ajustes", leerConfig);
    };
  }, [leerConfig]);

  const hablar = useCallback(
    async (texto, opciones = {}) => {
      const usarVoz = config.activa === true || opciones.forzar === true;
      if (!usarVoz) return false;
      const resultado = await hablarTextoVoz(texto, {
        rate: Number(config.velocidad) || 1,
        volume: Number(config.volumen) || 1,
        offline: config.vozOffline !== false,
        voiceId: config.vozOfflineId,
        motor: config.motor || "auto",
        vozNavegadorUri: config.vozNavegadorUri || "",
        ...opciones,
      });
      return resultado;
    },
    [config]
  );

  const hablarCliente = useCallback(
    async (texto, opciones = {}) => {
      if (silenciado) return false;
      if (config.vozCliente === false) return false;
      const limpio = String(texto || "").trim();
      if (!limpio) return false;
      return hablar(limpio, { forzar: true, ...opciones });
    },
    [hablar, silenciado, config.vozCliente]
  );

  const alternarSilencio = useCallback(() => {
    setSilenciado((previo) => {
      const nuevo = !previo;
      if (nuevo) detenerVoz();
      return nuevo;
    });
  }, []);

  const prepararVozOffline = useCallback(
    async (vozId) => {
      const objetivo =
        vozId || config.vozOfflineId || VOZ_OFFLINE_POR_DEFECTO;
      if (!ttsOfflineSoportado()) return false;
      if (descargaEnCursoRef.current) return false;
      try {
        const ya = await vozDescargada(objetivo);
        if (ya) {
          setEstadoDescarga({ estado: "lista", progreso: 1, vozId: objetivo });
          return true;
        }
        descargaEnCursoRef.current = true;
        setEstadoDescarga({ estado: "descargando", progreso: 0, vozId: objetivo });
        const ok = await descargarVoz(objetivo, (info) => {
          const total = Number(info?.total) || 0;
          const cargado = Number(info?.loaded) || 0;
          const progreso = total > 0 ? Math.min(1, cargado / total) : 0;
          setEstadoDescarga({
            estado: "descargando",
            progreso,
            vozId: objetivo,
          });
        });
        setEstadoDescarga({
          estado: ok ? "lista" : "error",
          progreso: ok ? 1 : 0,
          vozId: objetivo,
        });
        return ok;
      } catch {
        setEstadoDescarga({ estado: "error", progreso: 0, vozId: objetivo });
        return false;
      } finally {
        descargaEnCursoRef.current = false;
      }
    },
    [config.vozOfflineId]
  );

  const calentarVoz = useCallback(async () => {
    if (config.motor === "navegador" || config.motor === "ninguno") return false;
    if (config.vozOffline === false) return false;
    const vozId = config.vozOfflineId || VOZ_OFFLINE_POR_DEFECTO;
    try {
      const disponible = await vozDescargada(vozId);
      if (!disponible) return false;
      return await calentarVozOffline(vozId);
    } catch {
      return false;
    }
  }, [config.motor, config.vozOffline, config.vozOfflineId]);

  const probarVoz = useCallback(async (texto = "Hola, InventaVen. La voz está activa.") => {
    const resultado = await hablar(texto, { forzar: true });
    return resultado;
  }, [hablar]);

  const leerPantalla = useCallback(async () => {
    if (typeof document === "undefined") return false;
    const raiz = document.querySelector("main") || document.body;
    const titulos = Array.from(raiz.querySelectorAll("h1,h2,h3,h4"))
      .map((titulo) => String(titulo.textContent || "").trim())
      .filter(Boolean);
    const texto = titulos.length
      ? `${titulos[0]} ${titulos.slice(1).join(". ")}`
      : String(raiz.innerText || "").trim();
    const contenido = texto.trim();
    if (!contenido) return false;
    const resultado = await hablar(contenido, { forzar: true });
    return Boolean(resultado);
  }, [hablar]);

  const value = useMemo(
    () => ({
      config,
      leerConfig,
      hablar,
      hablarCliente,
      probarVoz,
      leerPantalla,
      pronto: listo,
      silenciado,
      alternarSilencio,
      prepararVozOffline,
      calentarVoz,
      estadoDescarga,
    }),
    [
      config,
      leerConfig,
      hablar,
      hablarCliente,
      probarVoz,
      leerPantalla,
      listo,
      silenciado,
      alternarSilencio,
      prepararVozOffline,
      calentarVoz,
      estadoDescarga,
    ]
  );

  return <VozContexto.Provider value={value}>{children}</VozContexto.Provider>;
}

export function useVoz() {
  return useContext(VozContexto);
}
