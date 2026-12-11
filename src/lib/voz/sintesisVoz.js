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

function vocesEspanol() {
  if (!soporteSintesisNavegador()) return [];
  return (window.speechSynthesis.getVoices?.() || []).filter((voz) =>
    String(voz?.lang || "")
      .toLowerCase()
      .replace("_", "-")
      .startsWith("es")
  );
}

export function listarVocesNavegador() {
  const prioridad = ["es-ve", "es-us", "es-419", "es-mx", "es-es"];
  return vocesEspanol()
    .map((voz) => ({
      uri: voz.voiceURI,
      nombre: voz.name,
      idioma: voz.lang,
      local: voz.localService !== false,
      predeterminada: voz.default === true,
    }))
    .sort((a, b) => {
      const ia = prioridad.findIndex((codigo) =>
        String(a.idioma || "").toLowerCase().startsWith(codigo)
      );
      const ib = prioridad.findIndex((codigo) =>
        String(b.idioma || "").toLowerCase().startsWith(codigo)
      );
      const pa = ia === -1 ? prioridad.length : ia;
      const pb = ib === -1 ? prioridad.length : ib;
      if (pa !== pb) return pa - pb;
      return String(a.nombre).localeCompare(String(b.nombre));
    });
}

function obtenerVozPrincipal(idioma, uriPreferida) {
  const es = vocesEspanol();
  if (!es.length) return null;
  if (uriPreferida) {
    const elegida = es.find((voz) => voz.voiceURI === uriPreferida);
    if (elegida) return elegida;
  }
  const objetivo = String(idioma || "es-ve").toLowerCase().replace("_", "-");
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
    es.find((voz) =>
      String(voz?.lang || "")
        .toLowerCase()
        .replace("_", "-")
        .startsWith("es-us")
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
    const voz = obtenerVozPrincipal(opciones.idioma, opciones.vozNavegadorUri);
    if (voz) {
      enunciado.voice = voz;
      enunciado.lang = voz.lang || enunciado.lang;
    }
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

    const estimado = Math.min(
      15000,
      1800 + String(texto ?? "").length * 85
    );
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

  detenerVoz();

  const motor = opciones.motor || "auto";
  if (motor === "ninguno") return false;

  const voiceId = opciones.voiceId || VOZ_OFFLINE_POR_DEFECTO;

  if (motor !== "navegador" && opciones.offline !== false) {
    try {
      const disponible = await vozDescargada(voiceId);
      if (disponible) {
        const hablado = await hablarOffline(limpio, { voiceId });
        if (hablado) return true;
      }
    } catch (error) {
      console.warn("Voz offline no disponible:", error);
    }
  }

  if (motor === "piper") return false;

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
