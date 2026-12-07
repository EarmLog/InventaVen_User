import { NIVEL_AUMENTO_MODO_ACCESIBLE } from "./constantes";

// Interpreta el valor guardado del modo letras grandes.
// Admite booleano (actual), número de zoom antiguo (>100 = ON) y `true` previo.
export function modoAccesibleActivo(valor) {
  if (typeof valor === "number") return valor > 100;
  return Boolean(valor);
}

// Aplica o quita el aumento de letra sobre el documento.
export function aplicarModoAccesible(activo) {
  if (typeof document === "undefined") return;
  const raiz = document.documentElement;
  raiz.classList.toggle("modo-accesible", Boolean(activo));
  if (activo) {
    raiz.style.fontSize = `${NIVEL_AUMENTO_MODO_ACCESIBLE}%`;
  } else {
    raiz.style.removeProperty("font-size");
  }
}
