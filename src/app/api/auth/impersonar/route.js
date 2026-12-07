import { NextResponse } from "next/server";
import { crearClienteServidor, extraerToken } from "@/lib/supabase/servidor";

export const dynamic = "force-dynamic";

export async function POST(request) {
  try {
    const token = extraerToken(request);
    if (!token) {
      return NextResponse.json({ error: "No hay una sesión activa." }, { status: 401 });
    }
    const cliente = crearClienteServidor();
    const { data: auth, error: errorAuth } = await cliente.auth.getUser(token);
    if (errorAuth || !auth?.user) {
      return NextResponse.json({ error: "La sesión no es válida o expiró." }, { status: 401 });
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
      return NextResponse.json({ error: "Solo administradores pueden impersonar." }, { status: 403 });
    }
    const cuerpo = await request.json().catch(() => ({}));
    const userId = String(cuerpo.userId || "").trim();
    if (!userId) {
      return NextResponse.json({ error: "Se requiere userId." }, { status: 400 });
    }

    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    const respuesta = await fetch(`${url}/auth/v1/admin/users/${userId}/impersonate`, {
      method: "POST",
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({}),
    });
    const datos = await respuesta.json().catch(() => ({}));
    if (!respuesta.ok) {
      return NextResponse.json(
        { error: datos?.error_description || datos?.error || "No se pudo generar el token de impersonación." },
        { status: 500 }
      );
    }
    return NextResponse.json({
      token: datos?.impersonation?.token || datos?.token || null,
      user: datos?.impersonation?.user || datos?.user || null,
    });
  } catch (error) {
    return NextResponse.json({ error: error.message || "No se pudo completar la impersonación." }, { status: 500 });
  }
}
