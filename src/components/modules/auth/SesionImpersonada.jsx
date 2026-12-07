"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { obtenerClienteSupabase } from "@/lib/supabase/cliente";

export default function SesionImpersonada() {
  const router = useRouter();

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const token = params.get("token");
    const usuarioId = params.get("usuario");
    if (!token || !usuarioId) return;
    let activo = true;

    const adoptar = async () => {
      try {
        const supabase = obtenerClienteSupabase();
        const { data, error } = await supabase.auth.getSession();
        const tokenAdmin = data?.session?.access_token || null;
        const respuesta = await fetch("/api/auth/impersonar", {
          method: "POST",
          headers: {
            ...(tokenAdmin ? { Authorization: `Bearer ${tokenAdmin}` } : {}),
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ userId: usuarioId }),
          cache: "no-store",
        });
        const datos = await respuesta.json().catch(() => ({}));
        if (!respuesta.ok) return;
        const { error: errorSesion } = await supabase.auth.setSession({
          access_token: token,
          refresh_token: datos.refresh_token || token,
        });
        if (errorSesion) return;
        if (activo) router.replace("/panel");
      } catch (e) {
        // noop
      }
    };

    adoptar();
    return () => {
      activo = false;
    };
  }, [router]);

  return null;
}
