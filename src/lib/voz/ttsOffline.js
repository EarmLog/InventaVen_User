let moduloPromesa = null;
let audioActual = null;
let cacheVoces = null;

export const VOZ_OFFLINE_POR_DEFECTO = "es_MX-ald-medium";

export const VOCES_OFFLINE = [
  { id: "es_MX-ald-medium", etiqueta: "Español latino (Ald)", region: "Latino", calidad: "media", recomendada: true },
  { id: "es_MX-claude-high", etiqueta: "Español latino (Claude)", region: "Latino", calidad: "alta" },
  { id: "es_ES-davefx-medium", etiqueta: "Español España (Dave)", region: "España", calidad: "media" },
  { id: "es_ES-sharvard-medium", etiqueta: "Español España (Sharvard)", region: "España", calidad: "media" },
];

const NOMBRES_REGION = {
  es_MX: "Latino (México)",
  es_ES: "España",
};

function describirVoz(voz) {
  const codigo = String(voz?.language?.code || "");
  const region = NOMBRES_REGION[codigo] || codigo || "Español";
  const CALIDADES = {
    x_low: "muy baja",
    low: "baja",
    medium: "media",
    high: "alta",
  };
  const calidad =
    CALIDADES[String(voz?.quality || "").toLowerCase()] ||
    String(voz?.quality || "media");
  const bytes = Object.values(voz?.files || {}).reduce(
    (total, archivo) => total + (Number(archivo?.size_bytes) || 0),
    0
  );
  return {
    id: voz.key,
    etiqueta: `Español ${region} (${voz.name})`,
    region,
    calidad,
    tamanoMb: bytes ? Math.round((bytes / (1024 * 1024)) * 10) / 10 : null,
    recomendada: codigo === "es_MX" && voz.key === "es_MX-ald-medium",
  };
}

export async function listarVocesOffline() {
  if (cacheVoces) return cacheVoces;
  if (!ttsOfflineSoportado()) return VOCES_OFFLINE;
  try {
    const tts = await cargarModulo();
    if (!tts?.voices) return VOCES_OFFLINE;
    const lista = await tts.voices();
    const espanol = (lista || [])
      .filter((voz) => String(voz?.language?.code || "").startsWith("es_"))
      .map(describirVoz)
      .sort((a, b) => {
        if (a.region === b.region) return a.etiqueta.localeCompare(b.etiqueta);
        return a.region.startsWith("Latino") ? -1 : 1;
      });
    if (espanol.length) cacheVoces = espanol;
    return espanol.length ? espanol : VOCES_OFFLINE;
  } catch {
    return VOCES_OFFLINE;
  }
}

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

export async function calentarVozOffline(voiceId = VOZ_OFFLINE_POR_DEFECTO) {
  if (!ttsOfflineSoportado()) return false;
  try {
    const tts = await cargarModulo();
    if (!tts) return false;
    const disponible = await vozDescargada(voiceId);
    if (!disponible) return false;
    await tts.predict({ text: "Hola", voiceId });
    return true;
  } catch {
    return false;
  }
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

  detenerAudioOffline();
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
