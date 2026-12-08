"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { useVoz } from "@/context/VozContext";

export default function NarradorPantalla() {
  const { config, leerPantalla } = useVoz();
  const pathname = usePathname();
  const hablarRef = useRef(leerPantalla);
  const timmerRef = useRef(null);

  hablarRef.current = leerPantalla;

  useEffect(() => {
    if (config.narrarPantalla !== true) return undefined;

    let vivo = true;
    const timmer = setTimeout(() => {
      void (async () => {
        const hablo = await hablarRef.current();
        if (vivo && !hablo) {
          // No se hace nada más; el narrador no guarda estado entre rutas.
        }
      })();
    }, 700);

    return () => {
      vivo = false;
      clearTimeout(timmer);
    };
  }, [pathname, config.narrarPantalla]);

  return null;
}
