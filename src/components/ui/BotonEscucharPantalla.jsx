"use client";

import { useRef } from "react";
import { Volume2 } from "lucide-react";
import { useVoz } from "@/context/VozContext";
import Boton from "@/components/ui/Boton";

export default function BotonEscucharPantalla() {
  const { config, leerPantalla } = useVoz();
  const leerPantallaRef = useRef(leerPantalla);

  leerPantallaRef.current = leerPantalla;

  if (config.activa !== true) return null;

  async function escuchar() {
    const hablo = await leerPantallaRef.current();
    return hablo;
  }

  return (
    <button
      type="button"
      onClick={() => void escuchar()}
      aria-label="Escuchar pantalla"
      title="Escuchar pantalla"
      className="fixed bottom-[7.5rem] right-3 z-50 flex h-11 w-11 items-center justify-center rounded-full border border-[var(--borde)] bg-[var(--superficie)]/90 text-[var(--texto-suave)] shadow-lg backdrop-blur-md transition hover:text-[var(--primario-fuerte)] lg:bottom-16"
    >
      <Volume2 className="h-5 w-5" />
    </button>
  );
}
