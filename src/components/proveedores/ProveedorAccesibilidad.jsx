"use client";

import { useEffect } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "@/lib/db/baseDatos";
import { AJUSTES_ZOOM, CLAVES_AJUSTES } from "@/lib/utilidades/constantes";

function leerZoom(fila) {
  if (!fila) return AJUSTES_ZOOM.DEFECTO;
  if (typeof fila.valor === "number") return fila.valor;
  return fila.valor === true ? 115 : AJUSTES_ZOOM.DEFECTO;
}

export default function ProveedorAccesibilidad() {
  const filaZoom = useLiveQuery(
    () => (db ? db.ajustes.get(CLAVES_AJUSTES.MODO_ACCESIBLE) : null),
    [],
    null
  );

  useEffect(() => {
    if (typeof document === "undefined") return;
    const raiz = document.documentElement;
    const zoom = leerZoom(filaZoom);
    if (zoom > AJUSTES_ZOOM.DEFECTO) {
      raiz.classList.add("modo-accesible");
      raiz.style.fontSize = `${zoom}%`;
    } else {
      raiz.classList.remove("modo-accesible");
      raiz.style.removeProperty("font-size");
    }
  }, [filaZoom]);

  return null;
}
