"use client";

import { useEffect } from "react";
import { db } from "@/lib/db/baseDatos";
import { CLAVES_AJUSTES } from "@/lib/utilidades/constantes";
import { aplicarModoAccesible, modoAccesibleActivo } from "@/lib/utilidades/accesibilidad";

// Aplica el modo letras grandes guardado. Lee siempre la base de datos activa
// (la instancia de Dexie cambia por usuario) y reacciona al evento de ajustes.
export default function ProveedorAccesibilidad() {
  useEffect(() => {
    let vivo = true;

    async function aplicarDesdeBase() {
      try {
        if (!db) return;
        const fila = await db.ajustes.get(CLAVES_AJUSTES.MODO_ACCESIBLE);
        if (vivo) aplicarModoAccesible(modoAccesibleActivo(fila ? fila.valor : false));
      } catch {
        // Si la lectura falla se conserva el estado visual actual
      }
    }

    aplicarDesdeBase();
    window.addEventListener("inventaven-ajustes", aplicarDesdeBase);
    return () => {
      vivo = false;
      window.removeEventListener("inventaven-ajustes", aplicarDesdeBase);
    };
  }, []);

  return null;
}
