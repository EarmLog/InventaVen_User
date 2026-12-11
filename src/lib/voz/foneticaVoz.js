import { normalizarTextoVoz } from "@/lib/voz/comandosVenta";

export function claveFonetica(valor) {
  let texto = normalizarTextoVoz(valor).replace(/[^a-z0-9]/g, "");
  if (!texto) return "";
  texto = texto
    .replace(/ch/g, "x")
    .replace(/qu/g, "k")
    .replace(/ll/g, "y")
    .replace(/c(?=[ei])/g, "s")
    .replace(/z/g, "s")
    .replace(/c/g, "k")
    .replace(/v/g, "b")
    .replace(/g(?=[ei])/g, "j")
    .replace(/h/g, "")
    .replace(/x/g, "ks")
    .replace(/(.)\1+/g, "$1");
  return texto;
}

export function distanciaLevenshtein(a, b) {
  const uno = String(a || "");
  const dos = String(b || "");
  if (uno === dos) return 0;
  if (!uno.length) return dos.length;
  if (!dos.length) return uno.length;

  let anterior = Array.from({ length: dos.length + 1 }, (_, indice) => indice);
  for (let i = 1; i <= uno.length; i += 1) {
    const actual = [i];
    for (let j = 1; j <= dos.length; j += 1) {
      const costo = uno[i - 1] === dos[j - 1] ? 0 : 1;
      actual[j] = Math.min(
        anterior[j] + 1,
        actual[j - 1] + 1,
        anterior[j - 1] + costo
      );
    }
    anterior = actual;
  }
  return anterior[dos.length];
}

export function similitudTexto(a, b) {
  const uno = String(a || "");
  const dos = String(b || "");
  const mayor = Math.max(uno.length, dos.length);
  if (mayor === 0) return 1;
  return 1 - distanciaLevenshtein(uno, dos) / mayor;
}

export function similitudFonetica(a, b) {
  const fa = claveFonetica(a);
  const fb = claveFonetica(b);
  if (!fa || !fb) return 0;
  if (fa === fb) return 1;
  return similitudTexto(fa, fb);
}
