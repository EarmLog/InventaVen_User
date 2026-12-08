"use client";

import { useEffect, useRef } from "react";
import { useVoz } from "@/context/VozContext";

const SELECTOR_TOAST = "[data-sonner-toast]";

export default function NarradorAcciones() {
  const { config, hablar } = useVoz();
  const hablarRef = useRef(hablar);
  const ultimaRef = useRef({ texto: "", tiempo: 0 });

  hablarRef.current = hablar;

  useEffect(() => {
    if (config.narrarAcciones !== true) return undefined;

    const observador = new MutationObserver((mutaciones) => {
      const listaMutaciones = Array.isArray(mutaciones) ? mutaciones : [];
      for (const mutacion of listaMutaciones) {
        const nodos = Array.from(mutacion?.addedNodes || []);
        for (const nodo of nodos) {
          if (!(nodo instanceof HTMLElement)) continue;
          const toasts = nodo.matches?.(SELECTOR_TOAST)
            ? [nodo]
            : Array.from(nodo.querySelectorAll?.(SELECTOR_TOAST) || []);
          for (const toast of toasts) {
            void (async () => {
              const texto = String(toast.innerText || "")
                .replace(/\s+/g, " ")
                .trim();
              if (texto.length < 2) return;
              const ahora = Date.now();
              const ultima = ultimaRef.current;
              if (ultima.texto === texto && ahora - ultima.tiempo < 1500) return;
              ultimaRef.current = { texto, tiempo: ahora };
              const hablo = await hablarRef.current(texto);
              if (!hablo) ultimaRef.current = { texto: "", tiempo: 0 };
            })();
          }
        }
      }
    });

    const contenedor = document.body;
    if (contenedor) observador.observe(contenedor, { childList: true, subtree: true });

    return () => {
      observador.disconnect();
    };
  }, [config.narrarAcciones]);

  return null;
}
