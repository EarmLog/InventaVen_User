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

    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || serviceKey;
    const respuesta = await fetch(`${url}/auth/v1/admin/users/${userId}/impersonate`, {
      method: "POST",
      headers: {
        apikey: anonKey,
        Authorization: `Bearer ${serviceKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({}),
    });
    const datos = await respuesta.json().catch(() => ({}));
    if (!respuesta.ok) {
      return NextResponse.json(
        {
          error: datos?.error_description || datos?.error || "No se pudo generar el token de impersonación.",
          status: respuesta.status,
          detalle: datos,
        },
        { status: 500, headers: CORS }
      );
    }
    return NextResponse.json(
      {
        token: datos?.impersonation?.token || datos?.token || null,
        user: datos?.impersonation?.user || datos?.user || null,
      },
      { status: 200, headers: CORS }
    );
  } catch (error) {
    return NextResponse.json({ error: error.message || "No se pudo completar la impersonación." }, { status: 500, headers: CORS });
  }
}
