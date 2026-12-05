import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const raiz = process.cwd();
const rutaPaquete = join(raiz, "package.json");
const rutaBloqueo = join(raiz, "package-lock.json");

function calcularSiguienteVersion(version) {
  const partes = String(version || "0.1.0")
    .replace(/^v/i, "")
    .split(".")
    .map((parte) => Number.parseInt(parte, 10));

  const mayor = Number.isFinite(partes[0]) ? partes[0] : 0;
  const menor = Number.isFinite(partes[1]) ? partes[1] : 1;
  const parche = Number.isFinite(partes[2]) ? partes[2] : 0;

  return `${mayor}.${menor}.${parche + 1}`;
}

function escribirJson(ruta, datos) {
  writeFileSync(ruta, `${JSON.stringify(datos, null, 2)}\n`, "utf8");
}

const paquete = JSON.parse(readFileSync(rutaPaquete, "utf8"));
const versionNueva = calcularSiguienteVersion(paquete.version);
paquete.version = versionNueva;
escribirJson(rutaPaquete, paquete);

try {
  const bloqueo = JSON.parse(readFileSync(rutaBloqueo, "utf8"));
  bloqueo.version = versionNueva;
  if (bloqueo.packages?.[""]) {
    bloqueo.packages[""].version = versionNueva;
  }
  escribirJson(rutaBloqueo, bloqueo);
} catch {
  // El archivo de bloqueo es opcional; la versión principal ya quedó actualizada.
}

console.log(`InventaVen: versión actualizada a ${versionNueva}.`);
