"use client";

import { useEffect } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "@/lib/db/baseDatos";
import { CLAVES_AJUSTES } from "@/lib/utilidades/constantes";
import { aplicarModoAccesible, modoAccesibleActivo } from "@/lib/utilidades/accesibilidad";

export default function ProveedorAccesibilidad() {
  const fila = useLiveQuery(
    () => (db ? db.ajustes.get(CLAVES_AJUSTES.MODO_ACCESIBLE) : null),
    [],
    null
  );

  useEffect(() => {
    aplicarModoAccesible(fila ? modoAccesibleActivo(fila.valor) : false);
  }, [fila]);

  return null;
}
