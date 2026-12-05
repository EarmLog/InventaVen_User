function obtenerVozPrincipal() {
  if (typeof window === "undefined" || typeof window.speechSynthesis !== "function") {
    return null;
  }
  const voces = window.speechSynthesis.getVoices?.() || [];
  const es = voces.filter(
    (voz) => String(voz?.lang || "").toLowerCase().replace("_", "-").startsWith("es")
  );
  return (
    es.find(
      (voz) => String(voz?.lang || "").toLowerCase().replace("_", "-") === "es-ve"
    ) || es[0] || null
  );
}

export async function hablarTextoVoz(texto, opciones = {}) {
  if (typeof window === "undefined" || typeof window.speechSynthesis !== "function") {
    return false;
  }
  const sintetizador = window.speechSynthesis;
  sintetizador.cancel();
  const enunciado = new SpeechSynthesisUtterance(String(texto ?? ""));
  enunciado.lang = opciones.idioma || "es-VE";
  const voz = obtenerVozPrincipal();
  if (voz) enunciado.voice = voz;
  enunciado.rate = opciones.rate || 1;
  enunciado.pitch = opciones.pitch || 1;
  enunciado.volume = opciones.volume || 1;
  return new Promise((resolve) => {
    enunciado.onend = () => resolve(true);
    enunciado.onerror = () => resolve(false);
    sintetizador.speak(enunciado);
  });
}

export function detenerVoz() {
  if (typeof window === "undefined" || typeof window.speechSynthesis !== "function") {
    return;
  }
  window.speechSynthesis.cancel();
}
