import { obtenerClienteSupabase } from "@/lib/supabase/cliente";

export function traducirErrorAuth(error) {
  const mensaje = String(error?.message || "").toLowerCase();
  if (!mensaje) return "Ocurrió un error inesperado. Intenta de nuevo.";
  if (mensaje.includes("invalid login credentials")) {
    return "Correo o contraseña incorrectos.";
  }
  if (mensaje.includes("email not confirmed")) {
    return "Debes confirmar tu correo antes de iniciar sesión.";
  }
  if (mensaje.includes("user already registered")) {
    return "Ya existe una cuenta registrada con este correo.";
  }
  if (mensaje.includes("password should be at least")) {
    return "La contraseña debe tener al menos 6 caracteres.";
  }
  if (mensaje.includes("unable to validate email address") || mensaje.includes("email address") || mensaje.includes("invalid email")) {
    return "El correo electrónico no es válido o está en un formato no permitido.";
  }
  if (mensaje.includes("rate limit") || mensaje.includes("over_email_send_rate_limit")) {
    return "Demasiados intentos. Espera unos minutos e intenta de nuevo.";
  }
  if (mensaje.includes("signups not allowed")) {
    return "El registro de nuevos usuarios está deshabilitado temporalmente.";
  }
  if (mensaje.includes("same password")) {
    return "La nueva contraseña debe ser diferente a la anterior.";
  }
  if (
    mensaje.includes("email link is invalid") ||
    mensaje.includes("email link has expired") ||
    mensaje.includes("confirmation link")
  ) {
    return "El enlace de confirmación es inválido o expiró. Solicita uno nuevo.";
  }
  if (mensaje.includes("email rate limit")) {
    return "Demasiados correos enviados. Espera unos minutos e intenta de nuevo.";
  }
  if (mensaje.includes("new email should be different")) {
    return "El nuevo correo debe ser diferente al actual.";
  }
  return error?.message || "Ocurrió un error inesperado. Intenta de nuevo.";
}

export async function solicitarPerfil(token, metodo = "GET", cuerpo = null) {
  const respuesta = await fetch("/api/auth/perfil", {
    method: metodo,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: cuerpo ? JSON.stringify(cuerpo) : undefined,
    cache: "no-store",
  });
  const datos = await respuesta.json().catch(() => ({}));
  if (!respuesta.ok) {
    throw new Error(datos.error || datos.detalle || "No se pudo cargar el perfil.");
  }
  return datos.perfil;
}

export async function obtenerEncabezadosAutenticados() {
  const supabase = obtenerClienteSupabase();
  const { data, error } = await supabase.auth.getSession();
  if (error || !data?.session?.access_token) {
    throw new Error("Inicia sesión nuevamente para continuar.");
  }
  return {
    "Content-Type": "application/json",
    Authorization: `Bearer ${data.session.access_token}`,
  };
}

export async function leerRespuestaAutenticada(respuesta) {
  const datos = await respuesta.json().catch(() => ({}));
  if (!respuesta.ok) {
    throw new Error(datos.error || "No se pudo completar la solicitud.");
  }
  return datos;
}

export async function solicitarConfiguracion(metodo = "GET", cuerpo = null) {
  const encabezados = await obtenerEncabezadosAutenticados();
  const respuesta = await fetch("/api/configuracion", {
    method: metodo,
    headers: encabezados,
    body: cuerpo ? JSON.stringify(cuerpo) : undefined,
    cache: "no-store",
  });
  return leerRespuestaAutenticada(respuesta);
}

export async function iniciarSesionComoCliente(userId) {
  const supabase = obtenerClienteSupabase();
  const { data, error } = await supabase.auth.getSession();
  if (error || !data?.session?.access_token) {
    throw new Error("Inicia sesión nuevamente para continuar.");
  }
  const respuesta = await fetch("/api/auth/impersonar", {
    method: "POST",
    headers: await obtenerEncabezadosAutenticados(),
    body: JSON.stringify({ userId }),
    cache: "no-store",
  });
  const datos = await respuesta.json().catch(() => ({}));
  if (!respuesta.ok) {
    throw new Error(datos.error || "No se pudo iniciar la sesión como el cliente.");
  }
  const token = datos.token;
  if (!token) {
    throw new Error("No se recibió el token de impersonación.");
  }
  const { error: errorSesion } = await supabase.auth.setSession({
    access_token: token,
    refresh_token: datos.refresh_token || token,
  });
  if (errorSesion) {
    throw new Error("No se pudo establecer la sesión del cliente.");
  }
  return { token, user: datos.user || null };
}
