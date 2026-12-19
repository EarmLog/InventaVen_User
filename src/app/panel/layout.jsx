"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Boxes, Loader2, Lock, MessageCircle, LogOut } from "lucide-react";
import { toast } from "sonner";
import { ProveedorTasa, useTasa } from "@/context/TasaContext";
import { useConfiguracion } from "@/context/ConfiguracionContext";
import { useSesion } from "@/context/SesionContext";
import { solicitarConfiguracion } from "@/lib/api/auth";
import BarraLateral from "@/components/layout/BarraLateral";
import BarraSuperior from "@/components/layout/BarraSuperior";
import IndicadorConexion from "@/components/ui/IndicadorConexion";
import ProveedorDiagnostico from "@/components/proveedores/ProveedorDiagnostico";
import { asegurarDatosIniciales, configurarBaseDatosUsuario } from "@/lib/db/baseDatos";
import { ejecutarCopiaAutomatica } from "@/lib/db/copiaAutomatica";
import { contarDatosNegocio } from "@/lib/db/fusionDatos";
import { leerDatosLocales } from "@/lib/db/respaldo";
import { sincronizarConSupabase } from "@/lib/db/sincronizacion";
import {
  actualizarPreciosPorTasa,
  actualizarSaldosDeudoresPorTasa,
  guardarAjuste,
  guardarAjustes,
  obtenerAjustes,
} from "@/lib/db/repositorios";
import { CLAVES_AJUSTES } from "@/lib/utilidades/constantes";
import { formatearVes } from "@/lib/utilidades/formato";
import { tasaEsValida } from "@/lib/utilidades/tasa";

function PantallaCargando({ texto = "Preparando tu panel..." }) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4">
      <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--primario)] text-white shadow-lg">
        <Boxes className="h-7 w-7" />
      </div>
      <div className="flex items-center gap-2 text-sm text-[var(--texto-suave)]">
        <Loader2 className="h-4 w-4 animate-spin" />
        {texto}
      </div>
    </div>
  );
}

function ContenidoPanel({ children }) {
  const router = useRouter();
  const { sesion, perfil, cargandoPerfil, refrescarPerfil, cerrarSesion } = useSesion();
  const { tasa } = useTasa();
  const { listo, recargar } = useConfiguracion();
  const [menuAbierto, setMenuAbierto] = useState(false);
  const [barraCompacta, setBarraCompacta] = useState(false);
  const [autoPrecios, setAutoPrecios] = useState(false);
  const [ultimaTasaAplicada, setUltimaTasaAplicada] = useState(null);
  const [baseLista, setBaseLista] = useState(false);
  const copiasHabilitadasRef = useRef(false);
  const autoRestaurado = useRef(false);
  const usuarioBaseRef = useRef(null);

  useEffect(() => {
    if (sesion === null) router.replace("/login");
  }, [sesion, router]);

  useEffect(() => {
    if (!baseLista) return undefined;
    let vivo = true;
    void (async () => {
      try {
        const ajustes = await obtenerAjustes();
        if (vivo) {
          setBarraCompacta(ajustes?.[CLAVES_AJUSTES.BARRA_COMPACTA] === true);
        }
      } catch {
        // Sin base local se mantiene la barra completa.
      }
    })();
    return () => {
      vivo = false;
    };
  }, [baseLista]);

  async function alternarBarraCompacta(compacta) {
    setBarraCompacta(compacta);
    try {
      await guardarAjuste(CLAVES_AJUSTES.BARRA_COMPACTA, compacta);
    } catch {
      // Si no se puede persistir, el cambio visual se mantiene en esta sesión.
    }
  }

  useEffect(() => {
    if (!sesion || !listo) return undefined;
    let activo = true;
    let intervalo = null;
    let restauradoAhora = false;
    let manejarOnline = null;
    let manejarVisibilidad = null;
    const userId = sesion.user?.id || "public";

    if (usuarioBaseRef.current !== userId) {
      usuarioBaseRef.current = userId;
      setBaseLista(false);
    }

    (async () => {
      await configurarBaseDatosUsuario(userId);
      if (!activo) return;
      await asegurarDatosIniciales().catch(() => null);
      if (!activo) return;
      setBaseLista(true);
      // Avisa a los componentes de ajustes (ej. modo letras grandes) que ya
      // existe una base de datos activa para este usuario
      window.dispatchEvent(new Event("inventaven-ajustes"));

      if (!autoRestaurado.current) {
        autoRestaurado.current = true;
        try {
          const ajustes = await obtenerAjustes();
          const modoConexion = ajustes[CLAVES_AJUSTES.MODO_CONEXION_ACTIVO] !== false;
          if (modoConexion) {
            sincronizarConSupabase().catch(() => null);
          }
          if (!ajustes[CLAVES_AJUSTES.INICIO_CONFIGURADO]) {
            const datosLocales = await leerDatosLocales().catch(() => null);
            const localVacio =
              !datosLocales || contarDatosNegocio(datosLocales) === 0;
            if (localVacio) {
              const resultado = await sincronizarConSupabase().catch(() => null);
              if (resultado && !resultado.sinDatos) {
                const datosRestaurados = {
                  [CLAVES_AJUSTES.INICIO_CONFIGURADO]: true,
                  [CLAVES_AJUSTES.COPIA_NUBE_ACTIVA]: true,
                  [CLAVES_AJUSTES.COPIA_NUBE_ULTIMO_ERROR]: "",
                };
                restauradoAhora = true;
                await guardarAjustes(datosRestaurados);
                await solicitarConfiguracion("PATCH", datosRestaurados).catch(() => null);
                await recargar();
                window.dispatchEvent(new Event("inventaven-ajustes"));
                toast.success("Importamos tus datos desde la copia más reciente de Supabase.");
              }
            }
          }
        } catch {
          await guardarAjustes({
            [CLAVES_AJUSTES.COPIA_NUBE_ULTIMO_ERROR]:
              "No se pudo importar la copia en la nube.",
          }).catch(() => null);
        }
      }

      if (!activo) return;
      copiasHabilitadasRef.current = true;
      refrescarPerfil();
      if (!restauradoAhora) {
        const ajustesIniciales = await obtenerAjustes();
        if (!ajustesIniciales[CLAVES_AJUSTES.INICIO_CONFIGURADO]) {
          if (sesion.user?.email === "demo.inventaven2026@gmail.com") {
            await import("@/lib/db/demoSemilla").then(({ sembrarDatosDemo }) =>
              sembrarDatosDemo().catch(() => null)
            );
          }
          const datosIniciales = { [CLAVES_AJUSTES.INICIO_CONFIGURADO]: true };
          await guardarAjustes(datosIniciales);
          await solicitarConfiguracion("PATCH", datosIniciales).catch(() => null);
          window.dispatchEvent(new Event("inventaven-ajustes"));
        }
      }

      const ejecutarCopia = () => {
        if (!copiasHabilitadasRef.current) return;
        ejecutarCopiaAutomatica().catch(() => null);
      };
      manejarOnline = ejecutarCopia;
      manejarVisibilidad = () => {
        if (document.visibilityState === "visible") ejecutarCopia();
      };
      window.addEventListener("online", manejarOnline);
      document.addEventListener("visibilitychange", manejarVisibilidad);
      intervalo = window.setInterval(ejecutarCopia, 60 * 60 * 1000);
      ejecutarCopia();
    })();

    return () => {
      activo = false;
      if (manejarOnline) window.removeEventListener("online", manejarOnline);
      if (manejarVisibilidad) {
        document.removeEventListener("visibilitychange", manejarVisibilidad);
      }
      if (intervalo) window.clearInterval(intervalo);
    };
  }, [sesion, listo, refrescarPerfil, recargar]);

  // Sincronización casi inmediata: sube cambios locales agrupados (~4 s) y
  // baja cambios de otras PCs cada minuto y al volver a la ventana.
  useEffect(() => {
    if (!sesion || !listo) return undefined;
    let activo = true;
    let temporizador = null;
    let intervalo = null;
    let ejecutando = false;
    let pendiente = false;

    const hayConexion = async () => {
      if (typeof navigator !== "undefined" && navigator.onLine === false) return false;
      try {
        const ajustes = await obtenerAjustes();
        return ajustes[CLAVES_AJUSTES.MODO_CONEXION_ACTIVO] !== false;
      } catch {
        return false;
      }
    };

    const programar = (retraso = 4000) => {
      if (!activo) return;
      if (temporizador) window.clearTimeout(temporizador);
      temporizador = window.setTimeout(() => {
        temporizador = null;
        ejecutar();
      }, retraso);
    };

    async function ejecutar() {
      if (!activo) return;
      if (ejecutando) {
        pendiente = true;
        return;
      }
      ejecutando = true;
      try {
        if (await hayConexion()) {
          await sincronizarConSupabase().catch(() => null);
        }
      } finally {
        ejecutando = false;
        if (pendiente && activo) {
          pendiente = false;
          programar(1000);
        }
      }
    };

    const alCambiarDatos = () => programar(4000);
    const alVolver = () => {
      if (document.visibilityState === "visible") ejecutar();
    };

    window.addEventListener("inventaven-datos-cambiados", alCambiarDatos);
    window.addEventListener("online", ejecutar);
    window.addEventListener("focus", ejecutar);
    document.addEventListener("visibilitychange", alVolver);
    intervalo = window.setInterval(ejecutar, 60 * 1000);

    return () => {
      activo = false;
      if (temporizador) window.clearTimeout(temporizador);
      if (intervalo) window.clearInterval(intervalo);
      window.removeEventListener("inventaven-datos-cambiados", alCambiarDatos);
      window.removeEventListener("online", ejecutar);
      window.removeEventListener("focus", ejecutar);
      document.removeEventListener("visibilitychange", alVolver);
    };
  }, [sesion, listo]);

  useEffect(() => {
    let activo = true;
    async function leerAjustes() {
      const ajustes = await obtenerAjustes();
      if (activo) {
        setAutoPrecios(Boolean(ajustes[CLAVES_AJUSTES.ACTUALIZAR_PRECIOS_AUTO]));
        setUltimaTasaAplicada(
          ajustes[CLAVES_AJUSTES.TASA_ULTIMA_APLICADA] != null
            ? Number(ajustes[CLAVES_AJUSTES.TASA_ULTIMA_APLICADA])
            : null
        );
      }
    }
    leerAjustes();
    const alCambiar = () => leerAjustes();
    window.addEventListener("inventaven-ajustes", alCambiar);
    return () => {
      activo = false;
      window.removeEventListener("inventaven-ajustes", alCambiar);
    };
  }, [baseLista, listo]);

  useEffect(() => {
    if (!autoPrecios || !tasa || !sesion) return;
    if (!tasaEsValida(tasa)) return;
    if (ultimaTasaAplicada !== null && Math.abs(ultimaTasaAplicada - tasa) < 0.0001) return;
    if (ultimaTasaAplicada !== null && tasa < ultimaTasaAplicada - 0.0001) {
      toast.info(
        "La tasa bajó. Los precios y saldos no se reducen automáticamente; puedes aplicar la bajada desde Configuración."
      );
      return;
    }
    let cancelado = false;
    (async () => {
      try {
        const actualizados = await actualizarPreciosPorTasa(tasa);
        setUltimaTasaAplicada(tasa);
        if (!cancelado && actualizados > 0) {
          toast.info(
            `Precios actualizados en Bs. con la tasa de ${formatearVes(tasa)} (${actualizados} productos).`
          );
        }
      } catch {
        // Si falla, los precios se mantienen tal cual.
      }
    })();
    return () => {
      cancelado = true;
    };
  }, [autoPrecios, tasa, sesion]);

  useEffect(() => {
    if (!sesion || !tasa || Number(tasa) <= 0) return;
    actualizarSaldosDeudoresPorTasa(tasa).catch(() => null);
  }, [tasa, sesion]);

  if (sesion === undefined) return <PantallaCargando />;
  if (sesion === null) return <PantallaCargando texto="Redirigiendo al inicio de sesión..." />;
  if (!perfil && cargandoPerfil) return <PantallaCargando texto="Cargando tu licencia..." />;
  if (!baseLista) return <PantallaCargando texto="Preparando la base de datos local..." />;

  if (perfil?.bloqueado) {
    const telefono = "04243447402";
    const mensajeWa = encodeURIComponent(
      `Hola, mi cuenta de InventaVen (${perfil?.nombreNegocio || "Mi negocio"} - ${perfil?.correo || ""}) ha sido bloqueada y deseo reportar el pago para la reactivación.`
    );
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-md p-4">
        <div className="w-full max-w-md rounded-3xl border border-rose-200 bg-white p-6 shadow-2xl text-center space-y-4">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-rose-100 text-rose-600">
            <Lock className="h-8 w-8" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-slate-900">Cuenta Bloqueada</h2>
            <p className="mt-1 text-xs text-slate-600">
              El acceso a tu sistema ha sido suspendido temporalmente por el administrador debido a días vencidos o falta de reporte de pago.
            </p>
          </div>
          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-left text-xs text-amber-900 space-y-1.5">
            <p className="font-semibold uppercase tracking-wide">¿Cómo reactivar tu cuenta?</p>
            <p>1. Realiza el pago correspondiente.</p>
            <p>2. Envía la captura del pago por WhatsApp al número oficial:</p>
            <p className="font-bold text-sm text-slate-900 mt-1">📱 0424 344 7402</p>
            <p className="text-[11px] text-amber-800 mt-1">
              Incluye en el mensaje el nombre de tu negocio, correo o cédula.
            </p>
          </div>
          <div className="flex flex-col gap-2 pt-2">
            <a
              href={`https://wa.me/58${telefono.slice(1)}?text=${mensajeWa}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-xs font-semibold text-white shadow-sm transition hover:bg-emerald-700"
            >
              <MessageCircle className="h-4 w-4" />
              Reportar pago por WhatsApp (0424 344 7402)
            </a>
            <button
              type="button"
              onClick={async () => {
                await cerrarSesion();
                router.replace("/login");
              }}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100"
            >
              <LogOut className="h-4 w-4" />
              Cerrar sesión
            </button>
          </div>
        </div>
      </div>
    );
  }

  const perfilSeguro =
    perfil || {
      nombreNegocio: "Mi negocio",
      correo: sesion.user?.email || "",
      telefono: "",
      diasLicencia: 0,
    };

  return (
    <div
      className={[
        "min-h-screen transition-[padding] duration-200",
        barraCompacta ? "lg:pl-20" : "lg:pl-64",
      ].join(" ")}
    >
      <ProveedorDiagnostico />
      <BarraLateral
        abierto={menuAbierto}
        onCerrar={() => setMenuAbierto(false)}
        perfil={perfilSeguro}
        compacta={barraCompacta}
        onAlternarCompacta={() => alternarBarraCompacta(!barraCompacta)}
      />
      <div className="flex min-h-screen flex-col">
        <BarraSuperior onAbrirMenu={() => setMenuAbierto(true)} perfil={perfilSeguro} />
        <main className="flex-1 px-3 py-4 sm:px-5 lg:px-7 lg:py-6">
          <div className="mx-auto w-full max-w-[1600px]">{children}</div>
        </main>
        <footer className="px-4 pb-5 pt-2 text-center text-[10px] text-[var(--texto-tenue)]">
          InventaVen · Inventario, POS y análisis · Datos guardados localmente en este
          dispositivo
        </footer>
      </div>
      <IndicadorConexion />
    </div>
  );
}

export default function LayoutPanel({ children }) {
  return (
    <ProveedorTasa>
      <ContenidoPanel>{children}</ContenidoPanel>
    </ProveedorTasa>
  );
}
