import { NextResponse } from "next/server";
import { crearClienteServidor, extraerToken } from "@/lib/supabase/servidor";

export const dynamic = "force-dynamic";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
};

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS });
}

export async function POST(request) {
  try {
    const token = extraerToken(request);
    if (!token) {
      return NextResponse.json({ error: "No hay una sesión activa." }, { status: 401, headers: CORS });
    }
    const cliente = crearClienteServidor();
    const { data: auth, error: errorAuth } = await cliente.auth.getUser(token);
    if (errorAuth || !auth?.user) {
      return NextResponse.json({ error: "La sesión no es válida o expiró." }, { status: 401, headers: CORS });
    }
    const { data: perfil, error: errorPerfil } = await cliente
      .from("perfiles")
      .select("*")
      .eq("id", auth.user.id)
      .maybeSingle();
    const esAdmin =
      perfil?.rol === "administrador" ||
      String(process.env.ADMIN_EMAIL || "").toLowerCase() === String(auth.user.email || "").toLowerCase();
    if (!esAdmin) {
      return NextResponse.json({ error: "Solo administradores pueden impersonar." }, { status: 403, headers: CORS });
    }
    const cuerpo = await request.json().catch(() => ({}));
    const userId = String(cuerpo.userId || "").trim();
    if (!userId) {
      return NextResponse.json({ error: "Se requiere userId." }, { status: 400, headers: CORS });
    }

    const { data: usuarioObjetivo, error: errorUsuario } = await cliente.auth.admin.getUserById(userId);
    const emailObjetivo = usuarioObjetivo?.user?.email;
    if (errorUsuario || !emailObjetivo) {
      return NextResponse.json(
        { error: "No se encontró el usuario a impersonar.", detalle: errorUsuario?.message || null },
        { status: 404, headers: CORS }
      );
    }

    const { data: enlace, error: errorEnlace } = await cliente.auth.admin.generateLink({
      type: "magiclink",
      email: emailObjetivo,
    });
    const tokenHash = enlace?.properties?.hashed_token;
    const actionLink = enlace?.properties?.action_link || null;
    if (errorEnlace || !tokenHash) {
      return NextResponse.json(
        {
          error: "No se pudo generar el acceso de impersonación.",
          detalle: errorEnlace?.message || null,
        },
        { status: 500, headers: CORS }
      );
    }

    return NextResponse.json(
      {
        token_hash: tokenHash,
        type: "magiclink",
        action_link: actionLink,
        email: emailObjetivo,
        user: { id: usuarioObjetivo.user.id, email: emailObjetivo },
      },
      { status: 200, headers: CORS }
    );
  } catch (error) {
    return NextResponse.json({ error: error.message || "No se pudo completar la impersonación." }, { status: 500, headers: CORS });
  }
}
