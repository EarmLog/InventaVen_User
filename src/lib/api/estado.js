const TIEMPO_LIMITE_MS = 4000;

export async function comprobarConexionReal({ tiempoLimite = TIEMPO_LIMITE_MS } = {}) {
  if (typeof window === "undefined" || typeof fetch === "undefined") return false;
  if (typeof navigator !== "undefined" && navigator.onLine === false) return false;

  const controlador = new AbortController();
  const temporizador = window.setTimeout(() => controlador.abort(), tiempoLimite);
  try {
    const respuesta = await fetch("/api/estado", {
      cache: "no-store",
      signal: controlador.signal,
    });
    const datos = await respuesta.json().catch(() => ({}));
    return respuesta.ok && datos?.ok === true;
  } catch {
    return false;
  } finally {
    window.clearTimeout(temporizador);
  }
}
