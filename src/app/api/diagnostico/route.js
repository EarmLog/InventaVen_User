import { NextResponse } from "next/server";
import { crearClienteServidor, extraerToken } from "@/lib/supabase/servidor";
import {
  sanearCategoria,
  sanearEntorno,
  sanearEventos,
  sanearTexto,
} from "@/lib/diagnostico/saneamiento";

export const dynamic = "force-dynamic";

const LIMITE_BYTES = 128 * 1024;
const LIMITE_REPORTES = 5;
const VENTANA_MS = 10 * 60 * 1000;

async function obtenerUsuario(request, cliente) {
  const token = extraerToken(request);
  if (!token) return { error: "No hay una sesión activa.", estado: 401 };
  const { data, error } = await cliente.auth.getUser(token);
  if (error || !data?.user) {
    return { error: "La sesión no es válida o expiró.", estado: 401 };
  }
  return { usuario: data.user };
}

export async function POST(request) {
  try {
    const cliente = crearClienteServidor();
    const { usuario, error: errorSesion, estado } = await obtenerUsuario(
      request,
      cliente
    );
    if (errorSesion) {
      return NextResponse.json({ error: errorSesion }, { status: estado });
    }

    const texto = await request.text();
    if (new TextEncoder().encode(texto).length > LIMITE_BYTES) {
      return NextResponse.json(
        { error: "El reporte es demasiado grande. Reduce la descripción e intenta de nuevo." },
        { status: 413 }
      );
    }

    let cuerpo;
    try {
      cuerpo = JSON.parse(texto);
    } catch {
      return NextResponse.json(
        { error: "El reporte enviado no es válido." },
        { status: 400 }
      );
    }
    if (!cuerpo || typeof cuerpo !== "object" || Array.isArray(cuerpo)) {
      return NextResponse.json(
        { error: "El reporte enviado no es válido." },
        { status: 400 }
      );
    }

    const desde = new Date(Date.now() - VENTANA_MS).toISOString();
    const { count, error: errorCuenta } = await cliente
      .from("reportes_diagnostico")
      .select("id", { count: "exact", head: true })
      .eq("usuario_id", usuario.id)
      .gte("creado_en", desde);
    if (errorCuenta) throw errorCuenta;

    if (Number(count || 0) >= LIMITE_REPORTES) {
      return NextResponse.json(
        {
          error:
            "Recibimos varios reportes seguidos. Espera unos minutos antes de enviar otro.",
        },
        {
          status: 429,
          headers: { "Retry-After": "600" },
        }
      );
    }

    const categoria = sanearCategoria(cuerpo.categoria);
    const descripcion = sanearTexto(cuerpo.descripcion, 1800).trim();
    if (!descripcion) {
      return NextResponse.json(
        { error: "Describe brevemente lo que estaba ocurriendo." },
        { status: 400 }
      );
    }

    const eventos = sanearEventos(cuerpo.eventos);
    const entorno = sanearEntorno(cuerpo.entorno);
    const versionApp = sanearTexto(entorno.version || "", 40);

    const { data, error: errorInsercion } = await cliente
      .from("reportes_diagnostico")
      .insert({
        usuario_id: usuario.id,
        categoria,
        descripcion,
        eventos,
        entorno,
        version_app: versionApp || null,
      })
      .select("id")
      .single();
    if (errorInsercion) throw errorInsercion;

    return NextResponse.json({ ok: true, id: data.id }, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: "No se pudo guardar el reporte. Intenta de nuevo más tarde." },
      { status: 500 }
    );
  }
}
