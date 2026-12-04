"use client";

import { useEffect } from "react";
import { instalarCapturaDiagnostico } from "@/lib/diagnostico/registro";
import { sincronizarReportesPendientes } from "@/lib/diagnostico/reportes";

export default function ProveedorDiagnostico() {
  useEffect(() => {
    const restaurar = instalarCapturaDiagnostico();
    let activo = true;

    const sincronizar = () => {
      if (!activo) return;
      sincronizarReportesPendientes().catch(() => null);
    };
    const alCambiarVisibilidad = () => {
      if (document.visibilityState === "visible") sincronizar();
    };
    const intervalo = window.setInterval(sincronizar, 2 * 60 * 1000);

    window.addEventListener("online", sincronizar);
    document.addEventListener("visibilitychange", alCambiarVisibilidad);
    sincronizar();

    return () => {
      activo = false;
      window.clearInterval(intervalo);
      window.removeEventListener("online", sincronizar);
      document.removeEventListener("visibilitychange", alCambiarVisibilidad);
      restaurar();
    };
  }, []);

  return null;
}
