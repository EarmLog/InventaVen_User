export function reproducirPitidoInicio() {
  if (typeof window === "undefined") return;
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();

    const reproducir = () => {
      const oscilador = ctx.createOscillator();
      const ganancia = ctx.createGain();
      const duracion = 0.28;

      oscilador.type = "sine";
      oscilador.frequency.setValueAtTime(880, ctx.currentTime);

      ganancia.gain.setValueAtTime(0.35, ctx.currentTime);
      ganancia.gain.exponentialRampToValueAtTime(
        0.001,
        ctx.currentTime + duracion
      );

      oscilador.connect(ganancia);
      ganancia.connect(ctx.destination);
      oscilador.start();
      oscilador.stop(ctx.currentTime + duracion);
      oscilador.onended = () => {
        Promise.resolve(ctx.close()).catch(() => {});
      };
    };

    if (ctx.state === "suspended" && typeof ctx.resume === "function") {
      ctx.resume().then(reproducir).catch(() => {
        try {
          reproducir();
        } catch (error) {
          void error;
        }
      });
      return;
    }

    reproducir();
  } catch {
    // Si el navegador bloquea el audio antes de interacción, se ignora silenciosamente.
  }
}
