const ESTADO_ESCUCHANDO = "escuchando";
const ESTADO_INACTIVO = "inactivo";

function constructorReconocimiento() {
  if (typeof window === "undefined") return null;
  return window.SpeechRecognition || window.webkitSpeechRecognition || null;
}

export function reconocimientoVozDisponible() {
  return Boolean(constructorReconocimiento());
}

export function crearInstanciaReconocimientoVoz({ onResultado, onError, onEstado }) {
  const Reconocimiento = constructorReconocimiento();
  const instancia = new Reconocimiento();
  instancia.lang = "es-VE";
  instancia.continuous = false;
  instancia.interimResults = false;
  instancia.maxAlternatives = 1;
  instancia.onstart = () => onEstado?.(ESTADO_ESCUCHANDO);
  instancia.onresult = (evento) => {
    let final = "";
    for (let indice = evento.resultIndex; indice < evento.results.length; indice += 1) {
      const resultado = evento.results[indice];
      const texto = resultado?.[0]?.transcript || "";
      if (resultado.isFinal) final += texto;
    }
    const textoFinal = final.trim();
    if (textoFinal) onResultado?.(textoFinal);
  };
  instancia.onerror = (evento) => onError?.(evento?.error || "error");
  instancia.onend = () => onEstado?.(ESTADO_INACTIVO);
  return instancia;
}

export function iniciarReconocimientoVoz({ onResultado, onError, onEstado }) {
  if (!reconocimientoVozDisponible()) {
    onError?.("unsupported");
    return null;
  }
  const instancia = crearInstanciaReconocimientoVoz({ onResultado, onError, onEstado });
  instancia.start();
  return instancia;
}

export function detenerReconocimientoVoz(instancia) {
  if (!instancia) return;
  try {
    instancia.stop();
  } catch (error) {
    return;
  }
}
