"use client";

import { useEffect } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "@/lib/db/baseDatos";
import { CLAVES_AJUSTES } from "@/lib/utilidades/constantes";

export default function ProveedorAccesibilidad() {
  const modoAccesibleActivo = useLiveQuery(
    async () => {
      if (!db) return false;
      const fila = await db.ajustes.get(CLAVES_AJUSTES.MODO_ACCESIBLE);
      return fila ? Boolean(fila.valor) : false;
    },
    [],
    false
  );

  useEffect(() => {
    if (typeof document !== "undefined") {
      document.documentElement.classList.toggle("modo-accesible", Boolean(modoAccesibleActivo));
    }
  }, [modoAccesibleActivo]);

  return null;
}
