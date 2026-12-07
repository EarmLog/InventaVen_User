"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { obtenerClienteSupabase } from "@/lib/supabase/cliente";

export default function SesionImpersonada() {
  const router = useRouter();

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const tokenHash = params.get("token_hash");
    const tipo = params.get("type") || "magiclink";
    const token = params.get("token");
    const usuarioId = params.get("usuario");
    if (!tokenHash && !token) return;
    let activo = true;

    const adoptar = async () => {
      try {
        const supabase = obtenerClienteSupabase();

        if (tokenHash) {
          const { error: errorOtp } = await supabase.auth.verifyOtp({
            token_hash: tokenHash,
            type: tipo,
          });
          if (errorOtp) return;
          if (activo) {
            const limpio = new URL(window.location.href);
            limpio.searchParams.delete("token_hash");
            limpio.searchParams.delete("type");
            limpio.searchParams.delete("usuario");
            window.history.replaceState({}, "", limpio.pathname + limpio.search);
            router.replace("/panel");
          }
          return;
        }

        if (token && usuarioId) {
          const { data } = await supabase.auth.getSession();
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
        }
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
