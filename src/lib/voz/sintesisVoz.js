import {
  VOZ_OFFLINE_POR_DEFECTO,
  detenerAudioOffline,
  hablarOffline,
  vozDescargada,
} from "@/lib/voz/ttsOffline";

function esperar(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function soporteSintesisNavegador() {
  return (
    typeof window !== "undefined" &&
    typeof window.speechSynthesis !== "undefined" &&
    typeof window.SpeechSynthesisUtterance !== "undefined"
  );
}

function obtenerVozPrincipal(idioma) {
  if (!soporteSintesisNavegador()) return null;
  const voces = window.speechSynthesis.getVoices?.() || [];
  const objetivo = String(idioma || "es-ve").toLowerCase().replace("_", "-");
  const es = voces.filter((voz) =>
    String(voz?.lang || "")
      .toLowerCase()
      .replace("_", "-")
      .startsWith("es")
  );
  return (
    es.find(
      (voz) => String(voz?.lang || "").toLowerCase().replace("_", "-") === objetivo
    ) ||
    es.find((voz) =>
      String(voz?.lang || "")
        .toLowerCase()
        .replace("_", "-")
        .startsWith("es-ve")
    ) ||
    es[0] ||
    null
  );
}

async function esperarVoces(timeout = 1200) {
  if (!soporteSintesisNavegador()) return;
  const voces = window.speechSynthesis.getVoices?.() || [];
  if (voces.length > 0) return;
  await new Promise((resolve) => {
    let resuelto = false;
    const terminar = () => {
      if (resuelto) return;
      resuelto = true;
      window.speechSynthesis.removeEventListener?.("voiceschanged", terminar);
      resolve();
    };
    window.speechSynthesis.addEventListener?.("voiceschanged", terminar);
    setTimeout(terminar, timeout);
  });
}

export function desbloquearVoz() {
  if (!soporteSintesisNavegador()) return;
  try {
    const sintesis = window.speechSynthesis;
    if (sintesis.paused) sintesis.resume();
    const enunciado = new window.SpeechSynthesisUtterance(" ");
    enunciado.volume = 0;
    sintesis.speak(enunciado);
    sintesis.cancel();
  } catch {
    // Algunos navegadores no permiten el desbloqueo sin gesto; se ignora.
  }
}

async function hablarConNavegador(texto, opciones = {}) {
  if (!soporteSintesisNavegador()) return false;
  const sintesis = window.speechSynthesis;

  try {
    sintesis.cancel();
  } catch {
    // Ignorar errores de cancelación.
  }

  await esperarVoces();

  if (sintesis.paused) {
    try {
      sintesis.resume();
    } catch {
      // Ignorar si no se puede reanudar.
    }
  }

  await esperar(120);

  return new Promise((resolve) => {
    let finalizado = false;
    let temporizador = null;
    const finalizar = (ok) => {
      if (finalizado) return;
      finalizado = true;
      if (temporizador) clearTimeout(temporizador);
      resolve(ok);
    };

    const enunciado = new window.SpeechSynthesisUtterance(String(texto ?? ""));
    enunciado.lang = opciones.idioma || "es-VE";
    const voz = obtenerVozPrincipal(opciones.idioma);
    if (voz) enunciado.voice = voz;
    enunciado.rate = Number(opciones.rate) || 1;
    enunciado.pitch = Number(opciones.pitch) || 1;
    enunciado.volume = Number(opciones.volume) || 1;

    enunciado.onend = () => finalizar(true);
    enunciado.onerror = (evento) => {
      if (evento?.error && evento.error !== "canceled") {
        console.warn("Síntesis de voz del navegador falló:", evento.error);
      }
      finalizar(false);
    };

    const estimado = Math.min(60000, 5000 + String(texto ?? "").length * 130);
    temporizador = setTimeout(() => finalizar(true), estimado);

    try {
      sintesis.speak(enunciado);
    } catch (error) {
      console.warn("No se pudo iniciar la síntesis de voz:", error);
      finalizar(false);
    }
  });
}

export async function hablarTextoVoz(texto, opciones = {}) {
  if (typeof window === "undefined") return false;
  const limpio = String(texto ?? "").trim();
  if (!limpio) return false;

  const voiceId = opciones.voiceId || VOZ_OFFLINE_POR_DEFECTO;

  if (opciones.offline !== false) {
    try {
      const disponible = await vozDescargada(voiceId);
      if (disponible) {
        const hablado = await hablarOffline(limpio, { voiceId });
        if (hablado) return true;
      }
    } catch (error) {
      console.warn("Voz offline no disponible, se usa la del navegador:", error);
    }
  }

  return hablarConNavegador(limpio, opciones);
}

export function detenerVoz() {
  detenerAudioOffline();
  if (!soporteSintesisNavegador()) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // Ignorar errores de cancelación.
  }
}
