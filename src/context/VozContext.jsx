"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { db } from "@/lib/db/baseDatos";
import { CLAVES_AJUSTES } from "@/lib/utilidades/constantes";
import { hablarTextoVoz } from "@/lib/voz/sintesisVoz";

const OPCIONES_POR_DEFECTO = {
  activa: false,
  narrarAcciones: false,
  narrarPantalla: false,
  velocidad: 1,
  volumen: 1,
};

const CLAVES_VOZ = [
  CLAVES_AJUSTES.VOZ_ACTIVA,
  CLAVES_AJUSTES.VOZ_NARRAR_ACCIONES,
  CLAVES_AJUSTES.VOZ_NARRAR_PANTALLA,
  CLAVES_AJUSTES.VOZ_VELOCIDAD,
  CLAVES_AJUSTES.VOZ_VOLUMEN,
];

const VozContexto = createContext({
  config: OPCIONES_POR_DEFECTO,
  hablar: async (texto, opciones = {}) => Boolean(texto),
  probarVoz: async (texto) => Boolean(texto),
  leerPantalla: async () => false,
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
        ...opciones,
      });
      return resultado;
    },
    [config]
  );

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
    () => ({ config, leerConfig, hablar, probarVoz, leerPantalla, pronto: listo }),
    [config, leerConfig, hablar, probarVoz, leerPantalla, listo]
  );

  return <VozContexto.Provider value={value}>{children}</VozContexto.Provider>;
}

export function useVoz() {
  return useContext(VozContexto);
}
