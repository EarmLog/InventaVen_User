let moduloPromesa = null;
let audioActual = null;

export const VOZ_OFFLINE_POR_DEFECTO = "es_MX-ald-medium";

export const VOCES_OFFLINE = [
  { id: "es_MX-ald-medium", etiqueta: "Español latino (Ald)", recomendada: true },
  { id: "es_MX-claude-high", etiqueta: "Español latino (Claude)" },
  { id: "es_ES-davefx-medium", etiqueta: "Español España (Dave)" },
  { id: "es_ES-sharvard-medium", etiqueta: "Español España (Sharvard)" },
];

function cargarModulo() {
  if (typeof window === "undefined") return Promise.resolve(null);
  if (!moduloPromesa) {
    moduloPromesa = import("@diffusionstudio/vits-web").catch((error) => {
      moduloPromesa = null;
      throw error;
    });
  }
  return moduloPromesa;
}

export function ttsOfflineSoportado() {
  if (typeof window === "undefined") return false;
  if (typeof Audio === "undefined") return false;
  return Boolean(window.navigator?.storage?.getDirectory);
}

export function detenerAudioOffline() {
  if (!audioActual) return;
  try {
    audioActual.pause();
  } catch {
    // El audio ya puede estar detenido o liberado.
  }
  audioActual = null;
}

export async function vozDescargada(voiceId = VOZ_OFFLINE_POR_DEFECTO) {
  if (!ttsOfflineSoportado()) return false;
  try {
    const tts = await cargarModulo();
    if (!tts) return false;
    const lista = await tts.stored();
    return Array.isArray(lista) && lista.includes(voiceId);
  } catch {
    return false;
  }
}

export async function descargarVoz(
  voiceId = VOZ_OFFLINE_POR_DEFECTO,
  onProgreso
) {
  const tts = await cargarModulo();
  if (!tts) return false;
  await tts.download(voiceId, (progreso) => {
    if (typeof onProgreso === "function") onProgreso(progreso);
  });
  return true;
}

export async function borrarVoz(voiceId = VOZ_OFFLINE_POR_DEFECTO) {
  const tts = await cargarModulo();
  if (!tts) return false;
  await tts.remove(voiceId);
  return true;
}

export async function hablarOffline(
  texto,
  { voiceId = VOZ_OFFLINE_POR_DEFECTO } = {}
) {
  const limpio = String(texto ?? "").trim();
  if (!limpio || !ttsOfflineSoportado()) return false;

  const tts = await cargarModulo();
  if (!tts) return false;

  const disponible = await vozDescargada(voiceId);
  if (!disponible) return false;

  const blob = await tts.predict({ text: limpio, voiceId });
  if (!blob) return false;

  const url = URL.createObjectURL(blob);
  return new Promise((resolve) => {
    const audio = new Audio(url);
    audioActual = audio;
    const liberar = (ok) => {
      try {
        URL.revokeObjectURL(url);
      } catch {
        // La URL ya pudo ser liberada.
      }
      if (audioActual === audio) audioActual = null;
      resolve(ok);
    };
    audio.onended = () => liberar(true);
    audio.onerror = () => liberar(false);
    audio.play().catch(() => liberar(false));
  });
}
