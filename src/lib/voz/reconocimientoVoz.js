import { reproducirPitidoInicio } from "@/lib/voz/audioBeep";

const ESTADO_ESCUCHANDO = "escuchando";
const ESTADO_INACTIVO = "inactivo";

function constructorReconocimiento() {
  if (typeof window === "undefined") return null;
  return window.SpeechRecognition || window.webkitSpeechRecognition || null;
}

export function reconocimientoVozDisponible() {
  return Boolean(constructorReconocimiento());
}

export function crearInstanciaReconocimientoVoz({ onResultado, onTranscripcionParcial, onError, onEstado }) {
  const Reconocimiento = constructorReconocimiento();
  if (!Reconocimiento) return null;
  const instancia = new Reconocimiento();
  instancia.lang = "es-VE";
  instancia.continuous = false;
  instancia.interimResults = true;
  instancia.maxAlternatives = 3;

  let temporizadorLimite = null;

  instancia.onstart = () => {
    reproducirPitidoInicio();
    onEstado?.(ESTADO_ESCUCHANDO);
    
    // Límite máximo de tiempo de habla (15 segundos)
    temporizadorLimite = setTimeout(() => {
      try {
        instancia.stop();
      } catch {
        // Ignorar si ya se detuvo
      }
    }, 15000);
  };

  function mejorAlternativa(resultado) {
    let mejor = resultado?.[0] || null;
    for (let indice = 1; indice < (resultado?.length || 0); indice += 1) {
      const actual = resultado[indice];
      if ((Number(actual?.confidence) || 0) > (Number(mejor?.confidence) || 0)) {
        mejor = actual;
      }
    }
    return mejor?.transcript || "";
  }

  instancia.onresult = (evento) => {
    let parcial = "";
    let final = "";
    for (let indice = evento.resultIndex; indice < evento.results.length; indice += 1) {
      const resultado = evento.results[indice];
      const texto = mejorAlternativa(resultado);
      if (resultado.isFinal) {
        final += texto;
      } else {
        parcial += texto;
      }
    }

    const textoParcial = (parcial || final).trim();
    if (textoParcial) {
      onTranscripcionParcial?.(textoParcial);
    }

    const textoFinal = final.trim();
    if (textoFinal) {
      if (temporizadorLimite) clearTimeout(temporizadorLimite);
      onResultado?.(textoFinal);
    }
  };

  instancia.onerror = (evento) => {
    if (temporizadorLimite) clearTimeout(temporizadorLimite);
    onError?.(evento?.error || "error");
  };

  instancia.onend = () => {
    if (temporizadorLimite) clearTimeout(temporizadorLimite);
    onEstado?.(ESTADO_INACTIVO);
  };

  return instancia;
}

export function iniciarReconocimientoVoz({ onResultado, onTranscripcionParcial, onError, onEstado }) {
  if (!reconocimientoVozDisponible()) {
    onError?.("unsupported");
    return null;
  }
  const instancia = crearInstanciaReconocimientoVoz({ onResultado, onTranscripcionParcial, onError, onEstado });
  if (!instancia) return null;
  try {
    instancia.start();
  } catch (error) {
    onError?.(error?.message || "error_inicio");
    return null;
  }
  return instancia;
}

export function detenerReconocimientoVoz(instancia) {
  if (!instancia) return;
  try {
    instancia.stop();
  } catch {
    // Ignorar errores al detener
  }
}
