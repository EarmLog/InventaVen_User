import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const TAMANO_MAXIMO_BYTES = 8 * 1024 * 1024;

function sanitizarFila(fila) {
  const descripcion = String(fila?.descripcion || "").trim();
  if (!descripcion) return null;
  if (descripcion.length > 200) return null;
  const cantidad = Number.isFinite(Number(fila?.cantidad)) ? Math.max(0.001, Number(fila.cantidad)) : 1;
  const unidad = String(fila?.unidad || "").trim().slice(0, 20) || null;
  const precioUnitario = Number.isFinite(Number(fila?.precioUnitario)) ? Math.max(0, Number(fila.precioUnitario)) : null;
  const totalLinea = Number.isFinite(Number(fila?.totalLinea)) ? Math.max(0, Number(fila.totalLinea)) : null;
  const moneda = ["VES", "USD"].includes(String(fila?.moneda || "").toUpperCase())
    ? String(fila.moneda).toUpperCase()
    : null;
  return { descripcion, cantidad, unidad, precioUnitario, totalLinea, moneda };
}

function extraerJson(respuesta) {
  const texto = String(respuesta || "").trim();
  let contenido = texto;
  if (contenido.includes("```json")) {
    contenido = contenido.split("```json")[1].split("```")[0].trim();
  } else if (contenido.includes("```")) {
    contenido = contenido.split("```")[1].split("```")[0].trim();
  }
  try {
    return JSON.parse(contenido);
  } catch {
    return null;
  }
}

export async function POST(request) {
  try {
    const baseUrl = String(process.env.IA_OCR_BASE_URL || "").trim() || "https://api.openai.com/v1";
    const apiKey = String(process.env.IA_OCR_API_KEY || "").trim();
    const modelo = String(process.env.IA_OCR_MODEL || "").trim() || "gpt-4o";
    if (!apiKey) {
      return NextResponse.json(
        { error: "La lectura con IA no está configurada. Agrega IA_OCR_API_KEY en las variables de entorno." },
        { status: 503 }
      );
    }

    const cuerpo = await request.json().catch(() => null);
    if (!cuerpo || typeof cuerpo !== "object" || Array.isArray(cuerpo)) {
      return NextResponse.json({ error: "El cuerpo de la solicitud no es válido." }, { status: 400 });
    }

    const imagen = String(cuerpo.imagen || "").trim();
    if (!imagen) {
      return NextResponse.json({ error: "La imagen es obligatoria." }, { status: 400 });
    }
    if (imagen.length > TAMANO_MAXIMO_BYTES) {
      return NextResponse.json({ error: "La imagen es demasiado grande (máximo 8 MB)." }, { status: 413 });
    }

    const prompt = `Eres un extractor de tickets de venta venezolanos. Devuelve SOLO JSON válido con la forma {"productos":[{"descripcion":"...","cantidad":1,"unidad":null,"precioUnitario":null,"totalLinea":null,"moneda":null}]}. Extrae únicamente líneas de productos con su cantidad y precios si están visibles. No incluyas totales, subtotales, IVA, pagos, encabezados ni datos del negocio. Si un campo no se ve, usa null. La moneda debe ser "VES" o "USD" o null. No inventes datos.`;

    const controlador = new AbortController();
    const temporizador = setTimeout(() => controlador.abort(), 45000);

    let respuesta;
    try {
      respuesta = await fetch(`${baseUrl.replace(/\/$/, "")}/chat/completions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model: modelo,
          messages: [
            { role: "system", content: prompt },
            {
              role: "user",
              content: [
                { type: "text", text: "Extrae los productos de este ticket:" },
                { type: "image_url", image_url: { url: imagen } },
              ],
            },
          ],
          temperature: 0,
          max_tokens: 2048,
        }),
        signal: controlador.signal,
      });
    } finally {
      clearTimeout(temporizador);
    }

    if (!respuesta.ok) {
      let detalle = "";
      try {
        const errorBody = await respuesta.json();
        detalle = errorBody?.error?.message || "";
      } catch {}
      return NextResponse.json(
        { error: `La API de IA respondió con error (${respuesta.status}): ${detalle}` },
        { status: 502 }
      );
    }

    const datos = await respuesta.json();
    const contenido = datos?.choices?.[0]?.message?.content;
    if (!contenido) {
      return NextResponse.json(
        { error: "La API de IA no devolvió contenido." },
        { status: 502 }
      );
    }

    const json = extraerJson(contenido);
    if (!json) {
      return NextResponse.json(
        { error: "La respuesta de la IA no tiene un JSON válido." },
        { status: 502 }
      );
    }

    const rawProductos = Array.isArray(json?.productos) ? json.productos : Array.isArray(json) ? json : [];
    const filas = rawProductos.map(sanitizarFila).filter(Boolean);
    if (!filas.length) {
      return NextResponse.json(
        { error: "No se pudieron extraer productos de la imagen." },
        { status: 422 }
      );
    }

    return NextResponse.json({ filas });
  } catch (error) {
    const mensaje = String(error?.message || error || "");
    if (error?.name === "AbortError") {
      return NextResponse.json(
        { error: "La lectura con IA tardó demasiado. Intenta con una imagen más pequeña." },
        { status: 504 }
      );
    }
    return NextResponse.json(
      { error: "Error al comunicarse con la IA. Revisa la configuración." },
      { status: 500 }
    );
  }
}