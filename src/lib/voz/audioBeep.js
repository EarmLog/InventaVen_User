export function reproducirPitidoInicio() {
  if (typeof window === "undefined") return;
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const oscilador = ctx.createOscillator();
    const ganancia = ctx.createGain();

    oscilador.type = "sine";
    oscilador.frequency.setValueAtTime(880, ctx.currentTime);

    ganancia.gain.setValueAtTime(0.15, ctx.currentTime);
    ganancia.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.18);

    oscilador.connect(ganancia);
    ganancia.connect(ctx.destination);

    oscilador.start();
    oscilador.stop(ctx.currentTime + 0.18);
  } catch {
    // Si el navegador bloquea el audio antes de interacción, se ignora silenciosamente.
  }
}
