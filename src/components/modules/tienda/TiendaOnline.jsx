"use client";

import { useEffect, useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import {
  Clock3,
  Copy,
  ExternalLink,
  Globe,
  Link2,
  MessageCircle,
  PackageOpen,
  RefreshCw,
  Search,
  Send,
  Share2,
  Store,
} from "lucide-react";
import { toast } from "sonner";
import { db } from "@/lib/db/baseDatos";
import { guardarAjustes } from "@/lib/db/repositorios";
import { useSesion } from "@/context/SesionContext";
import {
  leerRespuestaAutenticada,
  obtenerEncabezadosAutenticados,
  solicitarConfiguracion,
} from "@/lib/api/auth";
import { useTasa } from "@/context/TasaContext";
import Tarjeta from "@/components/ui/Tarjeta";
import Boton from "@/components/ui/Boton";
import Campo from "@/components/ui/Campo";
import Entrada from "@/components/ui/Entrada";
import Selector from "@/components/ui/Selector";
import Etiqueta from "@/components/ui/Etiqueta";
import Interruptor from "@/components/ui/Interruptor";
import Alerta from "@/components/ui/Alerta";
import EstadoVacio from "@/components/ui/EstadoVacio";
import { normalizarSlug, telefonoWhatsapp, urlTienda as construirUrlTienda } from "@/lib/tiendaPublica";
import {
  limpiarTelefono,
  validarTelefonoVe,
} from "@/lib/seguridad/validaciones";
import { CLAVES_AJUSTES } from "@/lib/utilidades/constantes";
import {
  formatearFechaHora,
  formatearNumero,
  formatearUsd,
  formatearVes,
} from "@/lib/utilidades/formato";
import VistaPreviaTienda from "./VistaPreviaTienda";

function imagenParaVista(producto) {
  const token = String(producto?.imagenToken || "");
  if (!/^[0-9a-f]{48}$/i.test(token)) return "";
  return `/api/imagenes/ver/${token}`;
}

function textoBusqueda(producto) {
  const variantes = Array.isArray(producto?.variantes)
    ? producto.variantes.map((variante) => variante?.sku || variante?.codigo || "")
    : [];
  return [
    producto?.nombre,
    producto?.sku,
    producto?.codigoBarra,
    producto?.codigo,
    ...variantes,
  ]
    .join(" ")
    .toLowerCase();
}

function separarHorario(horario) {
  const coincidencia = /Todos los días (\d{2}:\d{2})-(\d{2}:\d{2})/.exec(
    String(horario || "")
  );
  return {
    apertura: coincidencia?.[1] || "",
    cierre: coincidencia?.[2] || "",
  };
}

function construirHorario(apertura, cierre) {
  if (!apertura || !cierre) return "";
  return `Todos los días ${apertura}-${cierre}`;
}

function booleanoDeAjuste(valor) {
  return valor === true || valor === "true" || valor === 1 || valor === "1";
}

function Miniatura({ imagenUrl }) {
  if (imagenUrl) {
    return (
      <img
        src={imagenUrl}
        alt="Imagen del producto"
        className="h-10 w-10 shrink-0 rounded-lg object-cover"
        onError={(evento) => {
          evento.currentTarget.style.display = "none";
        }}
      />
    );
  }
  return (
    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[var(--superficie-3)] text-[var(--texto-tenue)]">
      <PackageOpen className="h-4 w-4" />
    </div>
  );
}

export default function TiendaOnline() {
  const { perfil } = useSesion();
  const { tasa } = useTasa();

  const ajustes =
    useLiveQuery(
      async () => {
        if (!db) return {};
        const filas = await db.ajustes.toArray();
        return filas.reduce((acumulado, fila) => {
          acumulado[fila.clave] = fila.valor;
          return acumulado;
        }, {});
      },
      [],
      {}
    ) || {};
  const productos =
    useLiveQuery(() => (db ? db.productos.toArray() : []), [], []) || [];
  const slugTienda = normalizarSlug(String(ajustes[CLAVES_AJUSTES.TIENDA_SLUG] || ""));
  const tokenTienda = String(ajustes[CLAVES_AJUSTES.TIENDA_TOKEN] || "");
  const horarioGuardado = separarHorario(ajustes[CLAVES_AJUSTES.TIENDA_HORARIO]);
  const aperturaGuardada =
    String(ajustes[CLAVES_AJUSTES.TIENDA_HORA_APERTURA] || "") ||
    horarioGuardado.apertura;
  const cierreGuardado =
    String(ajustes[CLAVES_AJUSTES.TIENDA_HORA_CIERRE] || "") || horarioGuardado.cierre;
  const [slugEditable, setSlugEditable] = useState(slugTienda);
  const [telefonoEditable, setTelefonoEditable] = useState(
    String(ajustes[CLAVES_AJUSTES.TIENDA_TELEFONO] || "")
  );
  const [telegramEditable, setTelegramEditable] = useState(
    String(ajustes[CLAVES_AJUSTES.TIENDA_TELEGRAM] || "")
  );
  const [instagramEditable, setInstagramEditable] = useState(
    String(ajustes[CLAVES_AJUSTES.TIENDA_INSTAGRAM] || "")
  );
  const [correoEditable, setCorreoEditable] = useState(
    String(ajustes[CLAVES_AJUSTES.TIENDA_CORREO_CONTACTO] ?? perfil?.correo ?? "")
  );
  const [horaApertura, setHoraApertura] = useState(aperturaGuardada);
  const [horaCierre, setHoraCierre] = useState(cierreGuardado);
  const [mostrarStock, setMostrarStock] = useState(
    booleanoDeAjuste(ajustes[CLAVES_AJUSTES.TIENDA_MOSTRAR_STOCK])
  );
  const [guardandoConfiguracion, setGuardandoConfiguracion] = useState(false);
  const [renovandoEnlace, setRenovandoEnlace] = useState(false);
  const [publicandoTienda, setPublicandoTienda] = useState(false);
  const [catalogoPublico, setCatalogoPublico] = useState(null);
  const [cargandoCatalogo, setCargandoCatalogo] = useState(false);
  const [errorCatalogo, setErrorCatalogo] = useState("");
  const [enlaceInvalido, setEnlaceInvalido] = useState(false);
  const [versionCatalogo, setVersionCatalogo] = useState(0);
  const [busqueda, setBusqueda] = useState("");
  const [categoria, setCategoria] = useState("");
  const [estado, setEstado] = useState("todos");
  const [guardandoId, setGuardandoId] = useState("");
  const categorias = useMemo(
    () =>
      Array.from(
        new Set(productos.map((producto) => String(producto.categoria || "Otros")))
      ).sort((a, b) => a.localeCompare(b, "es")),
    [productos]
  );
  const productosFiltrados = useMemo(() => {
    const texto = busqueda.trim().toLowerCase();
    return productos.filter((producto) => {
      const coincideTexto = !texto || textoBusqueda(producto).includes(texto);
      const coincideCategoria =
        !categoria || String(producto.categoria || "Otros") === categoria;
      const coincideEstado =
        estado === "todos" ||
        (estado === "visibles"
          ? producto.visibleTienda === true
          : producto.visibleTienda !== true);
      return coincideTexto && coincideCategoria && coincideEstado;
    });
  }, [productos, busqueda, categoria, estado]);

  const cantidadVisibles = productos.filter(
    (producto) => producto.visibleTienda === true
  ).length;
  const fechaPublicacionTienda = ajustes[CLAVES_AJUSTES.TIENDA_PUBLICADA_EN];
  const urlVisible =
    slugTienda && tokenTienda ? construirUrlTienda(slugTienda, tokenTienda) : "";
  const slugPublicado = slugTienda;

  useEffect(() => {
    const horario = separarHorario(ajustes[CLAVES_AJUSTES.TIENDA_HORARIO]);
    setSlugEditable(slugTienda);
    setTelefonoEditable(String(ajustes[CLAVES_AJUSTES.TIENDA_TELEFONO] || ""));
    setTelegramEditable(String(ajustes[CLAVES_AJUSTES.TIENDA_TELEGRAM] || ""));
    setInstagramEditable(String(ajustes[CLAVES_AJUSTES.TIENDA_INSTAGRAM] || ""));
    setCorreoEditable(
      String(ajustes[CLAVES_AJUSTES.TIENDA_CORREO_CONTACTO] ?? perfil?.correo ?? "")
    );
    setHoraApertura(
      String(ajustes[CLAVES_AJUSTES.TIENDA_HORA_APERTURA] || "") || horario.apertura
    );
    setHoraCierre(
      String(ajustes[CLAVES_AJUSTES.TIENDA_HORA_CIERRE] || "") || horario.cierre
    );
    setMostrarStock(
      booleanoDeAjuste(ajustes[CLAVES_AJUSTES.TIENDA_MOSTRAR_STOCK])
    );
  }, [ajustes, perfil?.correo, slugTienda]);

  useEffect(() => {
    if (!slugPublicado || !tokenTienda) {
      setCatalogoPublico(null);
      setEnlaceInvalido(false);
      setErrorCatalogo("");
      setCargandoCatalogo(false);
      return undefined;
    }

    const control = new AbortController();
    let activo = true;
    setCargandoCatalogo(true);
    setErrorCatalogo("");

    fetch(
      `/api/tienda/${encodeURIComponent(slugPublicado)}/${encodeURIComponent(tokenTienda)}`,
      { cache: "no-store", signal: control.signal }
    )
      .then(async (respuesta) => {
        const contenido = await respuesta.json().catch(() => ({}));
        if (respuesta.status === 404) return { invalido: true };
        if (!respuesta.ok) {
          throw new Error(contenido.error || "No se pudo cargar el catálogo publicado.");
        }
        return { datos: contenido };
      })
      .then((resultado) => {
        if (!activo) return;
        if (resultado.invalido) {
          setEnlaceInvalido(true);
          setCatalogoPublico(null);
          setErrorCatalogo(
            "El enlace guardado ya no está disponible. Renueva el link o publica la tienda de nuevo."
          );
          return;
        }
        setEnlaceInvalido(false);
        setCatalogoPublico(resultado.datos);
      })
      .catch((error) => {
        if (error?.name === "AbortError" || !activo) return;
        setCatalogoPublico(null);
        setErrorCatalogo(error.message || "No se pudo cargar el catálogo publicado.");
      })
      .finally(() => {
        if (activo) setCargandoCatalogo(false);
      });

    return () => {
      activo = false;
      control.abort();
    };
  }, [slugPublicado, tokenTienda, versionCatalogo]);

  async function guardarRespuestaTienda(datos, slug) {
    const slugFinal = datos?.slug || slug;
    const token = datos?.token || tokenTienda;
    await guardarAjustes({
      [CLAVES_AJUSTES.TIENDA_SLUG]: slugFinal,
      [CLAVES_AJUSTES.TIENDA_TOKEN]: token,
      [CLAVES_AJUSTES.TIENDA_ACTIVA]: true,
      [CLAVES_AJUSTES.TIENDA_PUBLICADA_EN]:
        datos?.publicadaEn || new Date().toISOString(),
    });
    setVersionCatalogo((valor) => valor + 1);
    window.dispatchEvent(new Event("inventaven-ajustes"));
  }

  function obtenerDatosConfiguracion(slug = slugEditable) {
    return {
      [CLAVES_AJUSTES.TIENDA_SLUG]: normalizarSlug(slug),
      [CLAVES_AJUSTES.TIENDA_TELEFONO]: limpiarTelefono(telefonoEditable),
      [CLAVES_AJUSTES.TIENDA_TELEGRAM]: telegramEditable.trim(),
      [CLAVES_AJUSTES.TIENDA_INSTAGRAM]: instagramEditable.trim(),
      [CLAVES_AJUSTES.TIENDA_CORREO_CONTACTO]: correoEditable.trim(),
      [CLAVES_AJUSTES.TIENDA_HORARIO]: construirHorario(horaApertura, horaCierre),
      [CLAVES_AJUSTES.TIENDA_HORA_APERTURA]: horaApertura,
      [CLAVES_AJUSTES.TIENDA_HORA_CIERRE]: horaCierre,
      [CLAVES_AJUSTES.TIENDA_MOSTRAR_STOCK]: mostrarStock,
    };
  }

  async function guardarEnlaceTienda(rotarToken = false) {
    const slug = normalizarSlug(slugEditable);
    if (!slug) {
      toast.error("Escribe un nombre válido para el enlace de la tienda.");
      return;
    }
    if (rotarToken && !tokenTienda) {
      toast.error("Primero guarda la configuración para generar el enlace.");
      return;
    }
    const errorTelefono = validarTelefonoVe(telefonoEditable, {
      obligatorio: false,
    });
    if (errorTelefono) {
      toast.error(errorTelefono);
      return;
    }
    if (horaApertura && horaCierre && horaCierre <= horaApertura) {
      toast.error("La hora de cierre debe ser mayor que la de apertura.");
      return;
    }

    if (rotarToken) setRenovandoEnlace(true);
    else setGuardandoConfiguracion(true);

    try {
      const datosConfiguracion = obtenerDatosConfiguracion(slug);
      await guardarAjustes(datosConfiguracion);
      await solicitarConfiguracion("PATCH", datosConfiguracion).catch(() => null);

      const encabezados = await obtenerEncabezadosAutenticados();
      const respuesta = await fetch("/api/tienda/enlace", {
        method: "PATCH",
        headers: encabezados,
        body: JSON.stringify({ slug, rotarToken }),
      });
      const datos = await leerRespuestaAutenticada(respuesta);
      await guardarRespuestaTienda(datos, slug);
      setSlugEditable(datos.slug || slug);
      setTelefonoEditable(String(datosConfiguracion[CLAVES_AJUSTES.TIENDA_TELEFONO] || ""));
      toast.success(
        rotarToken
          ? "Enlace renovado: el anterior ya no será válido."
          : "Configuración y enlace guardados."
      );
    } catch (error) {
      toast.error(error.message || "No se pudo guardar la configuración.");
    } finally {
      setGuardandoConfiguracion(false);
      setRenovandoEnlace(false);
    }
  }

  async function copiarEnlaceTienda() {
    if (!urlVisible) {
      toast.error("Aún no hay un enlace público.");
      return;
    }
    try {
      await navigator.clipboard.writeText(urlVisible);
      toast.success("Enlace copiado al portapapeles.");
    } catch {
      toast.error("No se pudo copiar el enlace.");
    }
  }

  function abrirEnlaceTienda() {
    if (!urlVisible) {
      toast.error("Aún no hay un enlace público.");
      return;
    }
    window.open(urlVisible, "_blank", "noopener,noreferrer");
  }

  async function publicarTienda() {
    const slug = slugTienda;
    if (!slug) {
      toast.error("Configura el enlace de la tienda antes de publicar.");
      return;
    }
    if (!productos.length) {
      toast.error("No hay productos en el catálogo local para publicar.");
      return;
    }
    if (!(Number(tasa) > 0)) {
      toast.error("No hay una tasa de cambio disponible para publicar la tienda.");
      return;
    }

    setPublicandoTienda(true);
    try {
      const productosPublicar = productos
        .filter((producto) => producto.visibleTienda === true)
        .map((producto) => ({
          id: producto.id,
          nombre: producto.nombre,
          descripcion: producto.descripcion || "",
          categoria: producto.categoria || "Otros",
          precioUsd: Number(producto.precioVentaUsd) || 0,
          precioVes: Number(producto.precioVentaVes) || 0,
          imagenToken: producto.imagenToken || null,
          sku: producto.sku || "",
          stock: Number(producto.stock) || 0,
          variantes: Array.isArray(producto.variantes)
            ? producto.variantes
                .filter((variante) => variante?.activo !== false)
                .map((variante) => ({
                  id: variante.id,
                  nombre: variante.nombre || "",
                  sku: variante.sku || variante.codigo || "",
                  stock: Number(variante.stock) || 0,
                  precioUsd: Number(variante.precioVentaUsd) || 0,
                  precioVes: Number(variante.precioVentaVes) || 0,
                  activo: variante.activo !== false,
                }))
            : [],
        }));
      const encabezados = await obtenerEncabezadosAutenticados();
      const respuesta = await fetch("/api/tienda/publicar", {
        method: "POST",
        headers: encabezados,
        body: JSON.stringify({
          slug,
          nombreNegocio:
            perfil?.nombreNegocio ||
            ajustes[CLAVES_AJUSTES.NOMBRE_NEGOCIO] ||
            "Mi negocio",
          telefono: String(ajustes[CLAVES_AJUSTES.TIENDA_TELEFONO] || ""),
          telegram: String(ajustes[CLAVES_AJUSTES.TIENDA_TELEGRAM] || "").trim(),
          instagram: String(ajustes[CLAVES_AJUSTES.TIENDA_INSTAGRAM] || "").trim(),
          correoContacto: String(ajustes[CLAVES_AJUSTES.TIENDA_CORREO_CONTACTO] || "").trim(),
          horario: String(ajustes[CLAVES_AJUSTES.TIENDA_HORARIO] || "").trim(),
          horaApertura:
            String(ajustes[CLAVES_AJUSTES.TIENDA_HORA_APERTURA] || "") ||
            separarHorario(ajustes[CLAVES_AJUSTES.TIENDA_HORARIO]).apertura,
          horaCierre:
            String(ajustes[CLAVES_AJUSTES.TIENDA_HORA_CIERRE] || "") ||
            separarHorario(ajustes[CLAVES_AJUSTES.TIENDA_HORARIO]).cierre,
          mostrarStock: booleanoDeAjuste(
            ajustes[CLAVES_AJUSTES.TIENDA_MOSTRAR_STOCK]
          ),
          tasa: Number(tasa),
          productos: productosPublicar,
        }),
      });
      const datos = await leerRespuestaAutenticada(respuesta);
      await guardarRespuestaTienda(datos, slug);
      toast.success(
        `Tienda publicada con ${formatearNumero(
          Number.isFinite(datos.productos) ? datos.productos : productosPublicar.length
        )} productos.`
      );
    } catch (error) {
      toast.error(error.message || "No se pudo publicar la tienda.");
    } finally {
      setPublicandoTienda(false);
    }
  }

  function compartirTienda(red) {
    if (!urlVisible) {
      toast.error("Publica la tienda para poder compartirla.");
      return;
    }
    const texto = `Mira los productos de ${
      perfil?.nombreNegocio || "mi negocio"
    }: ${urlVisible}`;
    const telefono = telefonoWhatsapp(ajustes[CLAVES_AJUSTES.TIENDA_TELEFONO]);
    let destino = "";
    if (red === "whatsapp") {
      destino = telefono
        ? `https://wa.me/${telefono}?text=${encodeURIComponent(texto)}`
        : `https://wa.me/?text=${encodeURIComponent(texto)}`;
    } else if (red === "facebook") {
      destino = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(urlVisible)}`;
    } else {
      destino = `https://twitter.com/intent/tweet?url=${encodeURIComponent(urlVisible)}&text=${encodeURIComponent(texto)}`;
    }
    window.open(destino, "_blank", "noopener,noreferrer");
  }

  async function cambiarVisibleProducto(producto, activo) {
    if (!db) {
      toast.error("La base de datos local no está disponible.");
      return;
    }
    setGuardandoId(producto.id);
    try {
      await db.productos.update(producto.id, {
        visibleTienda: activo,
        actualizadoEn: new Date().toISOString(),
      });
      toast.success(
        activo
          ? `${producto.nombre} ahora aparece en la tienda online.`
          : `${producto.nombre} ya no aparece en la tienda online.`
      );
    } catch (error) {
      toast.error(
        error.message || "No se pudo actualizar la visibilidad del producto."
      );
    } finally {
      setGuardandoId("");
    }
  }

  const usarVistaLocal = !catalogoPublico || enlaceInvalido;
  const nombreNegocioVista =
    catalogoPublico?.nombreNegocio ||
    perfil?.nombreNegocio ||
    ajustes[CLAVES_AJUSTES.NOMBRE_NEGOCIO] ||
    "Mi negocio";
  const telefonoVista = usarVistaLocal
    ? String(ajustes[CLAVES_AJUSTES.TIENDA_TELEFONO] || "")
    : catalogoPublico?.telefono || String(ajustes[CLAVES_AJUSTES.TIENDA_TELEFONO] || "");
  const telegramVista = usarVistaLocal
    ? String(ajustes[CLAVES_AJUSTES.TIENDA_TELEGRAM] || "").trim()
    : catalogoPublico?.telegram ||
      String(ajustes[CLAVES_AJUSTES.TIENDA_TELEGRAM] || "").trim();
  const instagramVista = usarVistaLocal
    ? String(ajustes[CLAVES_AJUSTES.TIENDA_INSTAGRAM] || "").trim()
    : catalogoPublico?.instagram ||
      String(ajustes[CLAVES_AJUSTES.TIENDA_INSTAGRAM] || "").trim();
  const correoContactoVista = usarVistaLocal
    ? String(ajustes[CLAVES_AJUSTES.TIENDA_CORREO_CONTACTO] || "").trim()
    : catalogoPublico?.correoContacto ||
      String(ajustes[CLAVES_AJUSTES.TIENDA_CORREO_CONTACTO] || "").trim();
  const horarioVista = usarVistaLocal
    ? String(ajustes[CLAVES_AJUSTES.TIENDA_HORARIO] || "").trim()
    : catalogoPublico?.horario ||
      String(ajustes[CLAVES_AJUSTES.TIENDA_HORARIO] || "").trim();
  const mostrarStockVista = usarVistaLocal
    ? booleanoDeAjuste(ajustes[CLAVES_AJUSTES.TIENDA_MOSTRAR_STOCK])
    : catalogoPublico?.mostrarStock !== undefined
      ? booleanoDeAjuste(catalogoPublico.mostrarStock)
      : booleanoDeAjuste(ajustes[CLAVES_AJUSTES.TIENDA_MOSTRAR_STOCK]);
  const tasaVista = Number(catalogoPublico?.tasa) > 0 ? catalogoPublico.tasa : tasa;
  const publicadaEnVista =
    catalogoPublico?.publicadaEn || fechaPublicacionTienda;
  const productosVista = usarVistaLocal
    ? productos
        .filter((producto) => producto.visibleTienda === true)
        .map((producto) => ({
          id: producto.id,
          nombre: producto.nombre,
          descripcion: producto.descripcion || "",
          categoria: producto.categoria || "Otros",
          precioUsd: Number(producto.precioVentaUsd) || 0,
          precioVes: Number(producto.precioVentaVes) || 0,
          imagenUrl: imagenParaVista(producto),
          stock: Number(producto.stock) || 0,
          variantes: Array.isArray(producto.variantes)
            ? producto.variantes.filter((variante) => variante?.activo !== false)
            : [],
        }))
    : Array.isArray(catalogoPublico?.productos)
      ? catalogoPublico.productos
      : [];

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Tienda online</h1>
        <p className="mt-1 text-sm text-[var(--texto-suave)]">
          Publica tu catálogo, comparte el enlace y revisa lo que ven tus clientes.
        </p>
      </div>

      <Tarjeta className="p-4 sm:p-5">
        <div className="mb-4 flex items-center gap-2">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--primario-suave)] text-[var(--primario-fuerte)]">
            <Store className="h-4 w-4" />
          </span>
          <div>
            <h2 className="text-sm font-bold">Publicación de la tienda</h2>
            <p className="text-[11px] text-[var(--texto-suave)]">
              Configura el enlace, publica el catálogo y comparte la tienda.
            </p>
          </div>
        </div>

        {enlaceInvalido ? (
          <Alerta tipo="error" titulo="El enlace guardado fue invalidado" className="mb-4">
            El enlace público ya no está disponible. Renueva el link aquí
            o publica la tienda de nuevo para generar un acceso válido.
          </Alerta>
        ) : null}

        <div className="grid gap-4 lg:grid-cols-2">
          <div className="space-y-3">
            <Boton onClick={publicarTienda} cargando={publicandoTienda} disabled={!slugTienda || !productos.length}>
              <Store className="h-4 w-4" />
              Publicar cambios
            </Boton>
            <p className="text-[11px] text-[var(--texto-suave)]">
              Configura el enlace, el teléfono, las redes, el horario y el stock en esta
              sección. Publicar actualiza lo que ven tus clientes.
            </p>
          </div>

          <div className="space-y-3">
            <div className="space-y-1 rounded-xl border border-[var(--borde)] bg-[var(--superficie-2)] px-3 py-2.5">
              <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide text-[var(--texto-suave)]">
                <Link2 className="h-3 w-3" />
                Enlace público
              </p>
              <p className="break-all font-mono text-[11px]">
                {urlVisible || "Todavía no publicaste la tienda."}
              </p>
              <p className="text-[10px] text-[var(--texto-tenue)]">
                Última publicación:{" "}
                <strong>
                  {fechaPublicacionTienda
                    ? formatearFechaHora(fechaPublicacionTienda)
                    : "todavía no"}
                </strong>
              </p>
            </div>
            <div className="rounded-xl border border-[var(--borde)] px-3 py-2.5">
              <p className="mb-2 text-[10px] font-semibold uppercase tracking-wide text-[var(--texto-suave)]">
                Compartir
              </p>
              <div className="flex flex-wrap gap-2">
                <Boton
                  variante="secundario"
                  tamano="sm"
                  onClick={() => compartirTienda("whatsapp")}
                  disabled={!urlVisible}
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  WhatsApp
                </Boton>
                <Boton
                  variante="secundario"
                  tamano="sm"
                  onClick={() => compartirTienda("facebook")}
                  disabled={!urlVisible}
                >
                  <Globe className="h-3.5 w-3.5" />
                  Facebook
                </Boton>
                <Boton
                  variante="secundario"
                  tamano="sm"
                  onClick={() => compartirTienda("x")}
                  disabled={!urlVisible}
                >
                  <Send className="h-3.5 w-3.5" />
                  X
                </Boton>
              </div>
            </div>
          </div>
        </div>
      </Tarjeta>

      <Tarjeta className="p-4 sm:p-5">
        <div className="mb-4 flex items-center gap-2">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--primario-suave)] text-[var(--primario-fuerte)]">
            <Share2 className="h-4 w-4" />
          </span>
          <div>
            <h2 className="text-sm font-bold">Configuración de la tienda online</h2>
            <p className="text-[11px] text-[var(--texto-suave)]">
              Datos de contacto, horario, enlace y visualización del stock.
            </p>
          </div>
        </div>

        <div className="grid gap-4 xl:grid-cols-2">
          <div className="space-y-3">
            <Campo
              etiqueta="Slug de la tienda"
              ayuda="Solo letras, números y guiones. Cambia la dirección pública al guardar."
            >
              <Entrada
                value={slugEditable}
                onChange={(evento) => setSlugEditable(normalizarSlug(evento.target.value))}
                maxLength={60}
                placeholder="mi-tienda"
              />
            </Campo>
            <div className="flex flex-wrap gap-2">
              <Boton
                onClick={() => guardarEnlaceTienda(false)}
                cargando={guardandoConfiguracion}
                disabled={!slugEditable || renovandoEnlace}
              >
                <Link2 className="h-4 w-4" />
                Guardar configuración
              </Boton>
              <Boton
                variante="secundario"
                onClick={() => guardarEnlaceTienda(true)}
                cargando={renovandoEnlace}
                disabled={!slugEditable || !tokenTienda || guardandoConfiguracion}
              >
                <RefreshCw className="h-4 w-4" />
                Renovar link
              </Boton>
              <Boton
                variante="secundario"
                onClick={copiarEnlaceTienda}
                disabled={!urlVisible}
              >
                <Copy className="h-4 w-4" />
                Copiar link
              </Boton>
              <Boton
                variante="secundario"
                onClick={abrirEnlaceTienda}
                disabled={!urlVisible}
              >
                <ExternalLink className="h-4 w-4" />
                Abrir tienda
              </Boton>
            </div>
            <div className="space-y-1 rounded-xl border border-[var(--borde)] bg-[var(--superficie-2)] px-3 py-2.5">
              <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide text-[var(--texto-suave)]">
                <Link2 className="h-3 w-3" />
                Enlace público
              </p>
              <p className="break-all font-mono text-[11px]">
                {urlVisible || "Guarda la configuración para generar el enlace."}
              </p>
              <p className="text-[10px] text-[var(--texto-tenue)]">
                Renovar link cambia el token: el enlace anterior dejará de funcionar.
              </p>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <Campo etiqueta="Telegram" ayuda="Usuario o enlace, por ejemplo @minegocio">
              <Entrada
                value={telegramEditable}
                onChange={(evento) => setTelegramEditable(evento.target.value)}
                maxLength={32}
                placeholder="@minegocio o https://t.me/minegocio"
              />
            </Campo>
            <Campo etiqueta="Instagram" ayuda="Usuario o enlace, por ejemplo @minegocio">
              <Entrada
                value={instagramEditable}
                onChange={(evento) => setInstagramEditable(evento.target.value)}
                maxLength={60}
                placeholder="@minegocio o https://instagram.com/minegocio"
              />
            </Campo>
            <Campo
              etiqueta="Correo de contacto"
              ayuda="Se muestra como botón Correo en el detalle del producto"
            >
              <Entrada
                type="email"
                value={correoEditable}
                onChange={(evento) => setCorreoEditable(evento.target.value)}
                maxLength={120}
                placeholder="contacto@minegocio.com"
              />
            </Campo>
            <Campo etiqueta="WhatsApp de la tienda" ayuda="Solo números, sin espacios ni guiones.">
              <Entrada
                value={telefonoEditable}
                onChange={(evento) =>
                  setTelefonoEditable(limpiarTelefono(evento.target.value))
                }
                maxLength={13}
                inputMode="numeric"
                placeholder="04121234567"
              />
            </Campo>
            <Campo etiqueta="Hora de apertura">
              <Entrada
                type="time"
                value={horaApertura}
                onChange={(evento) => setHoraApertura(evento.target.value)}
              />
            </Campo>
            <Campo etiqueta="Hora de cierre">
              <Entrada
                type="time"
                value={horaCierre}
                onChange={(evento) => setHoraCierre(evento.target.value)}
              />
            </Campo>
            <div className="sm:col-span-2 rounded-xl border border-[var(--borde)] bg-[var(--superficie-2)] px-3 py-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="flex items-center gap-1.5 text-sm font-bold">
                    <Clock3 className="h-3.5 w-3.5" />
                    Mostrar número de stock
                  </p>
                  <p className="mt-0.5 text-[11px] text-[var(--texto-suave)]">
                    Al activarlo, tus clientes verán la cantidad exacta disponible.
                  </p>
                </div>
                <Interruptor
                  activo={mostrarStock}
                  onCambio={setMostrarStock}
                  etiqueta="Mostrar número de stock"
                />
              </div>
            </div>
          </div>
        </div>
      </Tarjeta>

      <Tarjeta className="p-4 sm:p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--info-suave)] text-[var(--info)]">
              <PackageOpen className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-sm font-bold">Productos en la tienda online</h2>
              <p className="text-[11px] text-[var(--texto-suave)]">
                Elige qué productos aparecen en el catálogo y publica los cambios.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Etiqueta variante="exito">
              {formatearNumero(cantidadVisibles)} visibles
            </Etiqueta>
            <Boton
              onClick={publicarTienda}
              cargando={publicandoTienda}
              disabled={!slugTienda || !productos.length}
            >
              <Store className="h-4 w-4" />
              Publicar cambios
            </Boton>
          </div>
        </div>

        <div className="mb-4 grid gap-3 sm:grid-cols-3">
          <Campo etiqueta="Buscar">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--texto-tenue)]" />
              <Entrada
                value={busqueda}
                onChange={(evento) => setBusqueda(evento.target.value)}
                placeholder="Nombre, SKU o código"
                className="pl-9"
              />
            </div>
          </Campo>
          <Campo etiqueta="Categoría">
            <Selector value={categoria} onChange={(evento) => setCategoria(evento.target.value)}>
              <option value="">Todas las categorías</option>
              {categorias.map((nombre) => (
                <option key={nombre} value={nombre}>
                  {nombre}
                </option>
              ))}
            </Selector>
          </Campo>
          <Campo etiqueta="Estado">
            <Selector value={estado} onChange={(evento) => setEstado(evento.target.value)}>
              <option value="todos">Todos</option>
              <option value="visibles">Visibles</option>
              <option value="no-visibles">No visibles</option>
            </Selector>
          </Campo>
        </div>

        {productosFiltrados.length === 0 ? (
          <EstadoVacio
            icono={PackageOpen}
            titulo="No hay productos para mostrar"
            descripcion="Ajusta los filtros o marca productos como visibles desde el inventario."
          />
        ) : (
          <>
            <div className="hidden overflow-x-auto rounded-2xl border border-[var(--borde)] bg-[var(--superficie)] md:block">
              <table className="w-full min-w-[800px] text-left text-sm">
                <thead className="bg-[var(--superficie-2)] text-[11px] font-semibold uppercase tracking-wide text-[var(--texto-suave)]">
                  <tr>
                    <th className="px-4 py-3">Producto</th>
                    <th className="px-4 py-3">Categoría</th>
                    <th className="px-4 py-3">Precio</th>
                    <th className="px-4 py-3">Estado</th>
                    <th className="px-4 py-3">En tienda</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--borde)]">
                  {productosFiltrados.map((producto) => {
                    const imagenUrl = imagenParaVista(producto);
                    const visible = producto.visibleTienda === true;
                    return (
                      <tr key={producto.id} className="transition hover:bg-[var(--superficie-2)]">
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-3">
                            <Miniatura imagenUrl={imagenUrl} />
                            <div className="min-w-0">
                              <p className="truncate font-semibold">{producto.nombre}</p>
                              <p className="text-[11px] text-[var(--texto-suave)]">
                                {producto.sku || "Sin SKU"}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3">{producto.categoria || "Otros"}</td>
                        <td className="px-4 py-3">
                          <p className="font-semibold">
                            {formatearUsd(producto.precioVentaUsd)}
                          </p>
                          <p className="text-[11px] text-[var(--texto-suave)]">
                            {formatearVes(producto.precioVentaVes)}
                          </p>
                        </td>
                        <td className="px-4 py-3">
                          <Etiqueta variante={visible ? "exito" : "neutra"}>
                            {visible ? "Visible" : "No visible"}
                          </Etiqueta>
                        </td>
                        <td className="px-4 py-3">
                          <div className="w-40">
                            <Interruptor
                              activo={visible}
                              onCambio={(activo) => cambiarVisibleProducto(producto, activo)}
                              disabled={guardandoId === producto.id}
                              etiqueta="Visible"
                            />
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="grid min-w-0 gap-3 md:hidden">
              {productosFiltrados.map((producto) => {
                const imagenUrl = imagenParaVista(producto);
                const visible = producto.visibleTienda === true;
                return (
                  <Tarjeta key={producto.id} className="min-w-0 overflow-hidden p-3">
                    <div className="flex items-start gap-3">
                      <Miniatura imagenUrl={imagenUrl} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-bold">{producto.nombre}</p>
                        <p className="truncate text-[11px] text-[var(--texto-suave)]">
                          {producto.sku || "Sin SKU"} · {producto.categoria || "Otros"}
                        </p>
                      </div>
                      <Etiqueta variante={visible ? "exito" : "neutra"}>
                        {visible ? "Visible" : "No visible"}
                      </Etiqueta>
                    </div>
                    <div className="mt-3 grid min-w-0 grid-cols-2 gap-2">
                      <div className="rounded-lg bg-[var(--superficie-2)] px-2.5 py-2">
                        <p className="text-[10px] uppercase tracking-wide text-[var(--texto-suave)]">
                          USD
                        </p>
                        <p className="text-xs font-semibold">
                          {formatearUsd(producto.precioVentaUsd)}
                        </p>
                      </div>
                      <div className="rounded-lg bg-[var(--superficie-2)] px-2.5 py-2">
                        <p className="text-[10px] uppercase tracking-wide text-[var(--texto-suave)]">
                          Bs.
                        </p>
                        <p className="text-xs font-semibold">
                          {formatearVes(producto.precioVentaVes)}
                        </p>
                      </div>
                    </div>
                    <div className="mt-3 border-t border-[var(--borde)] pt-3">
                      <Interruptor
                        activo={visible}
                        onCambio={(activo) => cambiarVisibleProducto(producto, activo)}
                        disabled={guardandoId === producto.id}
                        etiqueta="Mostrar en la tienda online"
                      />
                    </div>
                  </Tarjeta>
                );
              })}
            </div>
          </>
        )}
      </Tarjeta>

      <Tarjeta className="p-4 sm:p-5">
        <div className="mb-4 flex items-center gap-2">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--info-suave)] text-[var(--info)]">
            <Store className="h-4 w-4" />
          </span>
          <div>
            <h2 className="text-sm font-bold">Vista previa para clientes</h2>
            <p className="text-[11px] text-[var(--texto-suave)]">
              Así se ve tu catálogo desde un teléfono.
            </p>
          </div>
        </div>

        {usarVistaLocal ? (
          <Alerta tipo={enlaceInvalido ? "error" : "info"} titulo="Vista local">
            {enlaceInvalido
              ? "El enlace guardado ya no está disponible. Se muestran los productos visibles de este dispositivo mientras renuevas o publicas de nuevo."
              : "Todavía no hay un enlace publicado. Se muestran los productos visibles guardados en este dispositivo. Publica la tienda para ver el catálogo real de tus clientes."}
          </Alerta>
        ) : (
          <Alerta tipo="exito" titulo="Catálogo publicado">
            Este catálogo fue cargado desde el enlace público de tu tienda.
          </Alerta>
        )}
        {errorCatalogo && !enlaceInvalido ? (
          <Alerta tipo="advertencia" className="mt-2">
            {errorCatalogo}
          </Alerta>
        ) : null}

        <div className="mt-4 flex justify-center">
          <VistaPreviaTienda
            nombreNegocio={nombreNegocioVista}
            telefono={telefonoVista}
            telegram={telegramVista}
            instagram={instagramVista}
            correoContacto={correoContactoVista}
            horario={horarioVista}
            mostrarStock={mostrarStockVista}
            tasa={tasaVista}
            publicadaEn={publicadaEnVista}
            productos={productosVista}
          />
        </div>
        {cargandoCatalogo ? (
          <p className="mt-3 text-center text-[10px] text-[var(--texto-tenue)]">
            Actualizando el catálogo publicado…
          </p>
        ) : null}
      </Tarjeta>
    </div>
  );
}
