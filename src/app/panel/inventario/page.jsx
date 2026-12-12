"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useLiveQuery } from "dexie-react-hooks";
import {
  AlertTriangle,
  Archive,
  ArchiveRestore,
  ArrowLeftRight,
  Boxes,
  Camera,
  DollarSign,
  Eye,
  Files,
  PackageOpen,
  PackagePlus,
  Pencil,
  Plus,
  QrCode,
  RefreshCw,
  Search,
  Tag,
  Trash2,
  TrendingUp,
  Warehouse,
} from "lucide-react";
import { db } from "@/lib/db/baseDatos";
import { trasladarTodoStock } from "@/lib/db/repositorios";
import { useTasa } from "@/context/TasaContext";
import { toast } from "sonner";
import Tarjeta from "@/components/ui/Tarjeta";
import Boton from "@/components/ui/Boton";
import Entrada from "@/components/ui/Entrada";
import Selector from "@/components/ui/Selector";
import Etiqueta from "@/components/ui/Etiqueta";
import Alerta from "@/components/ui/Alerta";
import EstadoVacio from "@/components/ui/EstadoVacio";
import ModalDetalleMetrica from "@/components/ui/ModalDetalleMetrica";
import ModalProducto from "@/components/modules/inventario/ModalProducto";
import ModalRenovar from "@/components/modules/inventario/ModalRenovar";
import ModalTraslado from "@/components/modules/inventario/ModalTraslado";
import ModalEliminar from "@/components/modules/inventario/ModalEliminar";
import ModalDetalleProducto from "@/components/modules/inventario/ModalDetalleProducto";
import ModalEscanerCamara from "@/components/ui/ModalEscanerCamara";
import ModalEmparejamientoQR from "@/components/ui/ModalEmparejamientoQR";
import ModalConfigPapeleria from "@/components/modules/inventario/ModalConfigPapeleria";
import ModalDuplicados from "@/components/modules/inventario/ModalDuplicados";
import ModalBuscadorPrecios from "@/components/modules/inventario/ModalBuscadorPrecios";
import ConfiguracionRecargas from "@/components/modules/configuracion/ConfiguracionRecargas";
import Modal from "@/components/ui/Modal";
import {
  calcularGanancia,
  etiquetaEmpaque,
  esVentaPorPeso,
  sufijoPrecioVenta,
} from "@/lib/utilidades/precios";
import { CLAVES_AJUSTES } from "@/lib/utilidades/constantes";
import {
  buscarPorCodigo,
  productoCoincideBusqueda,
} from "@/lib/utilidades/codigos";
import {
  formatearFecha,
  formatearNumero,
  formatearPeso,
  formatearPorcentaje,
  formatearUsd,
  formatearVes,
  redondear,
  resumenVariantes,
} from "@/lib/utilidades/formato";

function tieneStockActivo(producto) {
  if (!producto) return false;
  if ((Number(producto?.stock) || 0) > 0) return true;
  const variantes = Array.isArray(producto?.variantes) ? producto.variantes : [];
  return variantes.some((variante) => (Number(variante?.stock) || 0) > 0);
}

function tieneStockAlmacen(producto) {
  if (!producto) return false;
  if ((Number(producto?.stockAlmacen) || 0) > 0) return true;
  const variantes = Array.isArray(producto?.variantes) ? producto.variantes : [];
  return variantes.some(
    (variante) => (Number(variante?.stockAlmacen) || 0) > 0
  );
}

function Miniatura({ Icono, etiqueta, valor, detalle, tono = "verde", onClick }) {
  const tonos = {
    verde: "bg-[var(--primario-suave)] text-[var(--primario-fuerte)]",
    azul: "bg-[var(--info-suave)] text-[var(--info)]",
    ambar: "bg-[var(--advertencia-suave)] text-[var(--advertencia)]",
    violeta: "bg-violet-50 text-violet-600 dark:bg-violet-950/40 dark:text-violet-300",
  };
  return (
    <Tarjeta
      as={onClick ? "button" : "section"}
      type={onClick ? "button" : undefined}
      onClick={onClick}
      title={onClick ? `Ver detalle de ${etiqueta}` : undefined}
      className={[
        "flex items-center gap-3 p-4 text-left",
        onClick
          ? "cursor-pointer transition hover:-translate-y-0.5 hover:border-[var(--primario)]/40 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primario)]/40"
          : "",
      ].join(" ")}
    >
      <span className={["flex h-10 w-10 shrink-0 items-center justify-center rounded-xl", tonos[tono]].join(" ")}>
        <Icono className="h-5 w-5" />
      </span>
      <div className="min-w-0">
        <p className="text-[10px] font-semibold uppercase tracking-wide text-[var(--texto-suave)]">
          {etiqueta}
        </p>
        <p className="truncate text-lg font-bold tracking-tight">{valor}</p>
        <p className="truncate text-[10px] text-[var(--texto-tenue)]">{detalle}</p>
        {onClick ? (
          <p className="mt-1 text-[10px] font-semibold text-[var(--primario)]">Ver detalle</p>
        ) : null}
      </div>
    </Tarjeta>
  );
}

function ContenidoInventario() {
  const { tasa } = useTasa();
  const router = useRouter();
  const searchParams = useSearchParams();
  const pestanaInicial = searchParams.get("pestana") === "almacen" ? "almacen" : "activo";
  const [pestana, setPestana] = useState(pestanaInicial);
  const esAlmacen = pestana === "almacen";

  // Leemos todos los productos y ordenamos en memoria: así aparecen también
  // los registros antiguos sin "creadoEn" (el índice antes los ocultaba).
  const productos =
    useLiveQuery(
      async () => {
        if (!db || !db.productos) return [];
        try {
          const registros = await db.productos.toArray();
          if (!Array.isArray(registros)) return [];
          return registros.sort(
            (a, b) =>
              new Date(b.creadoEn || b.actualizadoEn || 0) -
              new Date(a.creadoEn || a.actualizadoEn || 0)
          );
        } catch {
          return [];
        }
      },
      [],
      []
    ) || [];
  const [busqueda, setBusqueda] = useState("");
  const [categoria, setCategoria] = useState("todas");
  const [filtro, setFiltro] = useState("todos");
  const [modalProducto, setModalProducto] = useState(false);
  const [productoEditar, setProductoEditar] = useState(null);
  const [productoRenovar, setProductoRenovar] = useState(null);
  const [productoTraslado, setProductoTraslado] = useState(null);
  const [productoEliminar, setProductoEliminar] = useState(null);
  const [productoDetalle, setProductoDetalle] = useState(null);
  const [escanerAbierto, setEscanerAbierto] = useState(false);
  const [qrAbierto, setQrAbierto] = useState(false);
  const [detalleMetrica, setDetalleMetrica] = useState(null);
  const [modalPapeleria, setModalPapeleria] = useState(false);
  const [modalPrecios, setModalPrecios] = useState(false);
  const ajusteIva = useLiveQuery(
    () => (db ? db.ajustes.get(CLAVES_AJUSTES.IVA_ACTIVO) : null),
    [],
    null
  );
  const ivaActivo = ajusteIva ? ajusteIva.valor === true : false;
  const [modalRecargasConfig, setModalRecargasConfig] = useState(false);
  const [modalDuplicados, setModalDuplicados] = useState(false);
  const [confirmarTodo, setConfirmarTodo] = useState(null);
  const [moviendoTodo, setMoviendoTodo] = useState(false);

  useEffect(() => {
    setPestana(searchParams.get("pestana") === "almacen" ? "almacen" : "activo");
  }, [searchParams]);

  function cambiarPestana(valor) {
    setPestana(valor);
    router.replace(
      valor === "almacen" ? "/panel/inventario?pestana=almacen" : "/panel/inventario",
      { scroll: false }
    );
  }

  const stockDe = (producto) =>
    esAlmacen ? Number(producto.stockAlmacen || 0) : Number(producto.stock || 0);

  const categorias = useMemo(
    () => [...new Set((Array.isArray(productos) ? productos : []).map((producto) => producto?.categoria).filter(Boolean))].sort(),
    [productos]
  );

  const filtrados = useMemo(() => {
    const lista = Array.isArray(productos) ? productos : [];
    const termino = busqueda.trim();
    return lista.filter((producto) => {
      if (!producto) return false;
      const enUbicacion = esAlmacen
        ? tieneStockAlmacen(producto)
        : tieneStockActivo(producto) || !tieneStockAlmacen(producto);
      if (!enUbicacion) return false;
      const coincideCategoria = categoria === "todas" || producto.categoria === categoria;
      let coincideFiltro = true;
      if (filtro === "bajo") {
        coincideFiltro = stockDe(producto) <= Number(producto.stockMinimo || 0);
      } else if (filtro === "agotado") {
        coincideFiltro = stockDe(producto) <= 0;
      } else if (filtro === "oferta") {
        coincideFiltro = Boolean(producto.ofertaActiva);
      } else if (filtro === "inactivos") {
        coincideFiltro = producto.activo === false;
      }
      return (
        productoCoincideBusqueda(producto, termino) &&
        coincideCategoria &&
        coincideFiltro
      );
    });
  }, [productos, busqueda, categoria, filtro, esAlmacen]);

  const valorInventarioVes = redondear(
    productos.reduce(
      (total, producto) =>
        total +
        (Number(producto.stock || 0) + Number(producto.stockAlmacen || 0)) *
          Number(producto.precioCompraVes || 0),
      0
    )
  );
  const valorInventarioUsd = redondear(
    productos.reduce(
      (total, producto) =>
        total +
        (Number(producto.stock || 0) + Number(producto.stockAlmacen || 0)) *
          Number(producto.precioCompraUsd || 0),
      0
    )
  );
  // Valor total de inventario = costo de compra + ganancia de venta (precio de venta)
  const valorVentaVes = redondear(
    productos.reduce(
      (total, producto) =>
        total +
        (Number(producto.stock || 0) + Number(producto.stockAlmacen || 0)) *
          Number(producto.precioVentaVes || 0),
      0
    )
  );
  const valorVentaUsd = redondear(
    productos.reduce(
      (total, producto) =>
        total +
        (Number(producto.stock || 0) + Number(producto.stockAlmacen || 0)) *
          Number(producto.precioVentaUsd || 0),
      0
    )
  );
  const stockBajo = productos.filter(
    (producto) => stockDe(producto) <= Number(producto.stockMinimo || 0)
  ).length;
  const productosConAlmacen = productos.filter(
    (producto) => Number(producto.stockAlmacen || 0) > 0
  ).length;
  const variantes = productos.reduce(
    (total, producto) => total + (producto.variantes?.length || 0),
    0
  );

  function abrirNuevo() {
    setProductoEditar(null);
    setModalProducto(true);
  }

  function abrirEditar(producto) {
    setProductoDetalle(null);
    setProductoEditar(producto);
    setModalProducto(true);
  }

  function abrirRenovar(producto) {
    setProductoDetalle(null);
    setProductoRenovar(producto);
  }

  function abrirTraslado(producto) {
    setProductoDetalle(null);
    setProductoTraslado(producto);
  }

  function solicitarPasarTodo(producto) {
    setProductoDetalle(null);
    setConfirmarTodo({
      producto,
      desde: esAlmacen ? "almacen" : "activo",
      hacia: esAlmacen ? "activo" : "almacen",
    });
  }

  async function confirmarPasarTodo() {
    if (!confirmarTodo?.producto) return;
    setMoviendoTodo(true);
    try {
      const resultado = await trasladarTodoStock({
        productoId: confirmarTodo.producto.id,
        desde: confirmarTodo.desde,
        hacia: confirmarTodo.hacia,
      });
      toast.success(
        `${confirmarTodo.producto.nombre}: ${formatearNumero(resultado.cantidad)} unidades movidas a ${
          confirmarTodo.hacia === "almacen" ? "almacén" : "activo"
        }.`
      );
      setConfirmarTodo(null);
    } catch (error) {
      toast.error(error?.message || "No se pudo completar el traslado.");
    } finally {
      setMoviendoTodo(false);
    }
  }

  function procesarCodigoEscaneado(codigo) {
    const limpio = String(codigo || "").trim();
    if (!limpio) return;
    setBusqueda(limpio);
    const encontrado = buscarPorCodigo(productos, limpio);
    if (!encontrado) {
      toast.warning(`El código ${limpio} no está registrado en el inventario.`);
      return;
    }
    const { producto, variante } = encontrado;
    const nombre = variante
      ? `${producto.nombre} · ${variante.nombre}`
      : producto.nombre;
    toast.success(`Producto encontrado: ${nombre}`);
  }

  function alPresionarTecla(evento) {
    if (evento.key !== "Enter") return;
    evento.preventDefault();
    const codigo = busqueda.trim();
    if (!codigo) return;
    const encontrado = buscarPorCodigo(productos, codigo);
    if (encontrado) {
      procesarCodigoEscaneado(codigo);
      return;
    }
    if (filtrados.length === 1) {
      setProductoDetalle(filtrados[0]);
      return;
    }
    if (filtrados.length > 1) {
      toast.info("Hay varios productos con esa búsqueda. Selecciona uno.");
      return;
    }
    toast.warning(`El código ${codigo} no está registrado en el inventario.`);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Inventario</h1>
          <p className="mt-1 text-sm text-[var(--texto-suave)]">
            Productos, variantes, bultos, ofertas y stock en un solo lugar.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Boton variante="secundario" onClick={() => setModalPrecios(true)}>
            <Tag className="h-4 w-4 text-[var(--primario)]" />
            Buscar precios
          </Boton>
          <Boton variante="secundario" onClick={() => setModalPapeleria(true)}>
            <PackageOpen className="h-4 w-4" />
            Papelería/Impresiones
          </Boton>
          <Boton variante="secundario" onClick={() => setModalRecargasConfig(true)}>
            <RefreshCw className="h-4 w-4" />
            Recargas
          </Boton>
          <Boton variante="secundario" onClick={() => setModalDuplicados(true)}>
            <Files className="h-4 w-4" />
            Duplicados
          </Boton>
          <Boton onClick={abrirNuevo}>
            <Plus className="h-4 w-4" />
            Registrar producto
          </Boton>
        </div>
      </div>

      <div
        role="tablist"
        aria-label="Ubicaciones del inventario"
        className="flex gap-2 overflow-x-auto rounded-2xl border border-[var(--borde)] bg-[var(--superficie-2)] p-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={!esAlmacen}
          onClick={() => cambiarPestana("activo")}
          className={[
            "flex flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-xl px-4 py-2.5 text-xs font-bold transition sm:text-sm",
            !esAlmacen
              ? "bg-[var(--superficie)] text-[var(--texto)] shadow-sm"
              : "text-[var(--texto-suave)] hover:text-[var(--texto)]",
          ].join(" ")}
        >
          <Boxes className="h-4 w-4" />
          Activo
          <span className="rounded-full bg-[var(--primario-suave)] px-1.5 py-0.5 text-[10px] text-[var(--primario-fuerte)]">
            {formatearNumero(productos.length)}
          </span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={esAlmacen}
          onClick={() => cambiarPestana("almacen")}
          className={[
            "flex flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-xl px-4 py-2.5 text-xs font-bold transition sm:text-sm",
            esAlmacen
              ? "bg-[var(--superficie)] text-[var(--texto)] shadow-sm"
              : "text-[var(--texto-suave)] hover:text-[var(--texto)]",
          ].join(" ")}
        >
          <Warehouse className="h-4 w-4" />
          Almacén
          {productosConAlmacen > 0 ? (
            <span className="rounded-full bg-[var(--info-suave)] px-1.5 py-0.5 text-[10px] text-[var(--info)]">
              {formatearNumero(productosConAlmacen)}
            </span>
          ) : null}
        </button>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Miniatura
          Icono={Boxes}
          etiqueta="Productos"
          valor={formatearNumero(productos.length)}
          detalle={`${variantes} variantes registradas`}
          onClick={() =>
            setDetalleMetrica({
              titulo: "Productos registrados",
              descripcion: "Productos y variantes disponibles en tu inventario local.",
              resumen: [
                { etiqueta: "Productos", valor: formatearNumero(productos.length) },
                { etiqueta: "Variantes", valor: formatearNumero(variantes) },
                { etiqueta: "Categorías", valor: formatearNumero(categorias.length) },
              ],
            })
          }
        />
        <Miniatura
          Icono={DollarSign}
          etiqueta="Valor costo total de inventario"
          valor={formatearVes(valorInventarioVes)}
          detalle={formatearUsd(valorInventarioUsd)}
          tono="azul"
          onClick={() =>
            setDetalleMetrica({
              titulo: "Valor costo total de inventario",
              descripcion: "Valor del stock según el costo de compra registrado.",
              resumen: [
                { etiqueta: "Valor en Bs", valor: formatearVes(valorInventarioVes) },
                { etiqueta: "Valor en USD", valor: formatearUsd(valorInventarioUsd) },
                {
                  etiqueta: "Unidades en stock",
                  valor: formatearNumero(
                    productos.reduce((total, producto) => total + Number(producto.stock || 0), 0)
                  ),
                },
              ],
            })
          }
        />
        <Miniatura
          Icono={TrendingUp}
          etiqueta="Valor total inventario"
          valor={formatearVes(valorVentaVes)}
          detalle={formatearUsd(valorVentaUsd)}
          tono="verde"
          onClick={() =>
            setDetalleMetrica({
              titulo: "Valor total inventario",
              descripcion:
                "Costo de compra más la ganancia que se obtiene al vender el stock actual.",
              resumen: [
                { etiqueta: "Valor en Bs", valor: formatearVes(valorVentaVes) },
                { etiqueta: "Valor en USD", valor: formatearUsd(valorVentaUsd) },
                {
                  etiqueta: "Ganancia estimada en Bs",
                  valor: formatearVes(redondear(valorVentaVes - valorInventarioVes)),
                },
              ],
            })
          }
        />
        <Miniatura
          Icono={AlertTriangle}
          etiqueta="Bajo/Agotados"
          valor={formatearNumero(stockBajo)}
          detalle="Según el stock mínimo configurado"
          tono={stockBajo ? "ambar" : "verde"}
          onClick={() =>
            setDetalleMetrica({
              titulo: "Bajo/Agotados",
              descripcion: "Productos que alcanzaron o están por debajo de su stock mínimo.",
              resumen: [
                { etiqueta: "Productos en alerta", valor: formatearNumero(stockBajo) },
                { etiqueta: "Productos totales", valor: formatearNumero(productos.length) },
              ],
              detalles: productos
                .filter(
                  (producto) => Number(producto.stock) <= Number(producto.stockMinimo || 0)
                )
                .slice(0, 10)
                .map((producto) => ({
                  etiqueta: producto.nombre,
                  valor: `${formatearNumero(producto.stock || 0)} und. · mínimo ${formatearNumero(
                    producto.stockMinimo || 0
                  )}`,
                })),
            })
          }
        />
      </div>

      <Tarjeta className="p-3 sm:p-4">
        <div className="grid gap-2 sm:grid-cols-[1.4fr_0.8fr_0.8fr]">
          <div>
            <Entrada
              value={busqueda}
              onChange={(evento) => setBusqueda(evento.target.value)}
              onKeyDown={alPresionarTecla}
              placeholder="Buscar o escanear código, SKU, categoría o variante..."
              autoFocus
            />
          </div>
          <Selector value={categoria} onChange={(evento) => setCategoria(evento.target.value)}>
            <option value="todas">Todas las categorías</option>
            {categorias.map((registro) => (
              <option key={registro} value={registro}>
                {registro}
              </option>
            ))}
          </Selector>
          <Selector value={filtro} onChange={(evento) => setFiltro(evento.target.value)}>
            <option value="todos">Todo el stock</option>
            <option value="bajo">Stock bajo</option>
            <option value="agotado">Agotados</option>
            <option value="oferta">Con oferta</option>
            <option value="inactivos">Inactivos</option>
          </Selector>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--borde)] pt-3">
          <p className="text-[11px] text-[var(--texto-suave)]">
            {filtrados.length} de {productos.length} producto
            {productos.length === 1 ? "" : "s"}
          </p>
          <div className="flex items-center gap-2">
            <Boton variante="secundario" tamano="sm" onClick={() => setEscanerAbierto(true)}>
              <Camera className="h-3.5 w-3.5" />
              Escanear
            </Boton>
            <Boton variante="secundario" tamano="sm" onClick={() => setQrAbierto(true)}>
              <QrCode className="h-3.5 w-3.5 text-[var(--primario)]" />
              QR Móvil
            </Boton>
            <Boton variante="fantasma" tamano="sm" onClick={abrirNuevo}>
              <PackagePlus className="h-3.5 w-3.5" />
              Nuevo
            </Boton>
          </div>
        </div>

        <ModalEscanerCamara
          abierto={escanerAbierto}
          onCerrar={() => setEscanerAbierto(false)}
          onScan={procesarCodigoEscaneado}
        />

        <ModalEmparejamientoQR
          abierto={qrAbierto}
          onCerrar={() => setQrAbierto(false)}
          onScan={procesarCodigoEscaneado}
          modo="inventario"
        />
      </Tarjeta>

      {productos.length === 0 ? (
        <Tarjeta>
          <EstadoVacio
            icono={PackageOpen}
            titulo="Tu inventario está vacío"
            descripcion="Registra tu primer producto o bulto para empezar a vender y controlar tu stock."
            accion={
              <Boton onClick={abrirNuevo}>
                <Plus className="h-4 w-4" />
                Registrar primer producto
              </Boton>
            }
          />
        </Tarjeta>
      ) : filtrados.length === 0 ? (
        <Tarjeta>
          <EstadoVacio
            icono={Search}
            titulo="No encontramos productos"
            descripcion="Prueba con otro nombre, SKU o cambia los filtros de búsqueda."
          />
        </Tarjeta>
      ) : (
        <>
          <Tarjeta className="hidden overflow-hidden p-0 md:block">
            <div className="overflow-x-auto">
              <table className="tabla-base min-w-[1050px]">
                <thead>
                  <tr>
                    <th>Producto</th>
                    <th>Stock</th>
                    <th>Compra</th>
                    <th>Venta</th>
                    <th>Ganancia</th>
                    <th>Oferta</th>
                    <th>Renovado / editado</th>
                    <th className="text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {filtrados.map((producto) => {
                    const ganancia = calcularGanancia(
                      producto.precioCompraUsd,
                      producto.precioVentaUsd,
                      producto.tasaUsd,
                      producto.precioCompraVes,
                      producto.precioVentaVes
                    );
                    const bajoStock =
                      stockDe(producto) <= Number(producto.stockMinimo || 0);
                    const stockMostrado = stockDe(producto);
                    const stockOtro = esAlmacen
                      ? Number(producto.stock || 0)
                      : Number(producto.stockAlmacen || 0);
                    return (
                      <tr key={producto.id}>
                        <td>
                          <div className="flex items-start gap-2.5">
                            {producto.imagenToken && `/api/imagenes/ver/${producto.imagenToken}` ? (
                              <img
                                src={producto.imagenToken && `/api/imagenes/ver/${producto.imagenToken}`}
                                alt={`Foto de ${producto.nombre}`}
                                className="mt-0.5 h-9 w-9 shrink-0 rounded-xl border border-[var(--borde)] object-cover"
                              />
                            ) : (
                              <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--primario-suave)] text-[var(--primario-fuerte)]">
                                <Boxes className="h-4 w-4" />
                              </span>
                            )}
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <p className="max-w-[260px] truncate text-xs font-semibold">
                                  {producto.nombre}
                                </p>
                                {producto.activo === false ? (
                                  <Etiqueta variante="peligro">Inactivo</Etiqueta>
                                ) : null}
                                {producto.visibleTienda ? (
                                  <Etiqueta variante="exito">En tienda</Etiqueta>
                                ) : null}
                              </div>
                              <p className="font-mono text-[10px] text-[var(--texto-suave)]">
                                {producto.sku}
                              </p>
                              <p className="text-[10px] text-[var(--texto-tenue)]">
                                {producto.categoria} · {etiquetaEmpaque(producto)}
                                {producto.variantes?.length
                                  ? ` · ${producto.variantes.length} variantes`
                                  : ""}
                              </p>
                              {producto.variantes?.length ? (
                                <p className="max-w-[260px] truncate text-[10px] text-[var(--texto-suave)]">
                                  {resumenVariantes(producto)}
                                </p>
                              ) : null}
                            </div>
                          </div>
                        </td>
                        <td>
                          <p className={["text-xs font-bold", bajoStock ? "text-[var(--peligro)]" : ""].join(" ")}>
                            {esVentaPorPeso(producto)
                              ? formatearPeso(stockMostrado)
                              : `${formatearNumero(stockMostrado)} ${producto.tipoEmpaque === "bulto" ? "bultos" : "uds."}`}
                          </p>
                          <p className="text-[10px] text-[var(--texto-tenue)]">
                            {esAlmacen ? "activo" : "almacén"}: {esVentaPorPeso(producto) ? formatearPeso(stockOtro) : formatearNumero(stockOtro)} · mín.{" "}
                            {esVentaPorPeso(producto) ? formatearPeso(producto.stockMinimo) : formatearNumero(producto.stockMinimo)}
                          </p>
                        </td>
                        <td>
                          <p className="text-xs font-semibold">
                            {formatearVes(producto.precioCompraVes)}
                            {sufijoPrecioVenta(producto)}
                          </p>
                          <p className="text-[10px] text-[var(--texto-tenue)]">
                            {formatearUsd(producto.precioCompraUsd)}
                            {sufijoPrecioVenta(producto)}
                          </p>
                        </td>
                        <td>
                          <p className="text-xs font-semibold">
                            {formatearVes(producto.precioVentaVes)}
                            {sufijoPrecioVenta(producto)}
                          </p>
                          <p className="text-[10px] text-[var(--texto-tenue)]">
                            {formatearUsd(producto.precioVentaUsd)}
                            {sufijoPrecioVenta(producto)}
                          </p>
                        </td>
                        <td>
                          <p
                            className={[
                              "text-xs font-bold",
                              ganancia.gananciaUsd >= 0
                                ? "text-[var(--primario-fuerte)]"
                                : "text-[var(--peligro)]",
                            ].join(" ")}
                          >
                            {formatearVes(ganancia.gananciaVes)}
                          </p>
                          <p className="text-[10px] text-[var(--texto-tenue)]">
                            {formatearPorcentaje(ganancia.margenPorcentaje)}
                          </p>
                        </td>
                        <td>
                          {producto.ofertaActiva ? (
                            <Etiqueta variante="advertencia">
                              -{formatearPorcentaje(producto.ofertaDescuento)} desde{" "}
                              {esVentaPorPeso(producto) ? formatearPeso(producto.ofertaCantidad) : formatearNumero(producto.ofertaCantidad)}
                            </Etiqueta>
                          ) : (
                            <span className="text-[10px] text-[var(--texto-tenue)]">Sin oferta</span>
                          )}
                        </td>
                        <td>
                          <p className="text-[10px] text-[var(--texto-suave)]">
                            {formatearFecha(producto.fechaRenovacion || producto.actualizadoEn)}
                          </p>
                          <p className="text-[10px] text-[var(--texto-tenue)]">
                            alta {formatearFecha(producto.creadoEn)}
                          </p>
                        </td>
                        <td>
                          <div className="flex items-center justify-end gap-1">
                            <Boton
                              variante="fantasma"
                              tamano="icono"
                              title="Ver detalle"
                              onClick={() => setProductoDetalle(producto)}
                            >
                              <Eye className="h-4 w-4" />
                            </Boton>
                            <Boton
                              variante="fantasma"
                              tamano="icono"
                              title="Renovar stock"
                              onClick={() => abrirRenovar(producto)}
                            >
                              <RefreshCw className="h-4 w-4 text-[var(--primario)]" />
                            </Boton>
                            <Boton
                              variante="fantasma"
                              tamano="icono"
                              title={
                                esAlmacen
                                  ? "Pasar todo el producto al inventario activo"
                                  : "Pasar todo el producto al almacén"
                              }
                              onClick={() => solicitarPasarTodo(producto)}
                            >
                              {esAlmacen ? (
                                <ArchiveRestore className="h-4 w-4 text-[var(--advertencia)]" />
                              ) : (
                                <Archive className="h-4 w-4 text-[var(--advertencia)]" />
                              )}
                            </Boton>
                            <Boton
                              variante="fantasma"
                              tamano="icono"
                              title={
                                esAlmacen
                                  ? "Pasar unidades dictadas al inventario activo"
                                  : "Pasar unidades dictadas al almacén"
                              }
                              onClick={() => abrirTraslado(producto)}
                            >
                              <ArrowLeftRight className="h-4 w-4 text-[var(--info)]" />
                            </Boton>
                            <Boton
                              variante="fantasma"
                              tamano="icono"
                              title="Editar producto"
                              onClick={() => abrirEditar(producto)}
                            >
                              <Pencil className="h-4 w-4" />
                            </Boton>
                            <Boton
                              variante="fantasma"
                              tamano="icono"
                              title="Eliminar producto"
                              onClick={() => setProductoEliminar(producto)}
                            >
                              <Trash2 className="h-4 w-4 text-[var(--peligro)]" />
                            </Boton>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Tarjeta>

          <div className="space-y-2 md:hidden">
            {filtrados.map((producto) => {
              const ganancia = calcularGanancia(
                producto.precioCompraUsd,
                producto.precioVentaUsd,
                producto.tasaUsd,
                producto.precioCompraVes,
                producto.precioVentaVes
              );
              const bajoStock =
                stockDe(producto) <= Number(producto.stockMinimo || 0);
              const stockMostrado = stockDe(producto);
              const stockOtro = esAlmacen
                ? Number(producto.stock || 0)
                : Number(producto.stockAlmacen || 0);
              return (
                <Tarjeta key={producto.id} className="p-3.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-start gap-2.5">
                      {producto.imagenToken && `/api/imagenes/ver/${producto.imagenToken}` ? (
                        <img
                          src={producto.imagenToken && `/api/imagenes/ver/${producto.imagenToken}`}
                          alt={`Foto de ${producto.nombre}`}
                          className="h-11 w-11 shrink-0 rounded-xl border border-[var(--borde)] object-cover"
                        />
                      ) : (
                        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--primario-suave)] text-[var(--primario-fuerte)]">
                          <Boxes className="h-4 w-4" />
                        </span>
                      )}
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold">{producto.nombre}</p>
                        <p className="font-mono text-[10px] text-[var(--texto-suave)]">
                          {producto.sku}
                        </p>
                        {producto.variantes?.length ? (
                          <p className="mt-0.5 truncate text-[10px] text-[var(--texto-suave)]">
                            {resumenVariantes(producto)}
                          </p>
                        ) : null}
                      </div>
                    </div>
                    <div className="flex shrink-0 gap-1">
                      <Boton
                        variante="fantasma"
                        tamano="icono"
                        onClick={() => setProductoDetalle(producto)}
                        title="Ver"
                      >
                        <Eye className="h-4 w-4" />
                      </Boton>
                      <Boton
                        variante="fantasma"
                        tamano="icono"
                        onClick={() => abrirEditar(producto)}
                        title="Editar"
                      >
                        <Pencil className="h-4 w-4" />
                      </Boton>
                    </div>
                  </div>

                  <div className="mt-2 flex flex-wrap gap-1.5">
                    <Etiqueta variante={bajoStock ? "peligro" : "neutra"}>
                      {esVentaPorPeso(producto)
                        ? formatearPeso(stockMostrado)
                        : `${formatearNumero(stockMostrado)} ${producto.tipoEmpaque === "bulto" ? "bultos" : "uds."}`}
                    </Etiqueta>
                    <Etiqueta variante="neutra">
                      {esAlmacen ? "activo" : "almacén"}: {esVentaPorPeso(producto) ? formatearPeso(stockOtro) : formatearNumero(stockOtro)}
                    </Etiqueta>
                    <Etiqueta variante="info">{etiquetaEmpaque(producto)}</Etiqueta>
                    {producto.visibleTienda ? (
                      <Etiqueta variante="exito">En tienda</Etiqueta>
                    ) : null}
                    {producto.ofertaActiva ? (
                      <Etiqueta variante="advertencia">
                        -{formatearPorcentaje(producto.ofertaDescuento)} desde{" "}
                        {esVentaPorPeso(producto) ? formatearPeso(producto.ofertaCantidad) : formatearNumero(producto.ofertaCantidad)}
                      </Etiqueta>
                    ) : null}
                    {producto.variantes?.length ? (
                      <Etiqueta variante="neutra">{producto.variantes.length} variantes</Etiqueta>
                    ) : null}
                  </div>

                  <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                    <div className="rounded-lg bg-[var(--superficie-2)] py-1.5">
                      <p className="text-[9px] uppercase text-[var(--texto-tenue)]">Compra{sufijoPrecioVenta(producto)}</p>
                      <p className="text-[11px] font-semibold">{formatearVes(producto.precioCompraVes)}</p>
                    </div>
                    <div className="rounded-lg bg-[var(--superficie-2)] py-1.5">
                      <p className="text-[9px] uppercase text-[var(--texto-tenue)]">Venta{sufijoPrecioVenta(producto)}</p>
                      <p className="text-[11px] font-semibold">{formatearVes(producto.precioVentaVes)}</p>
                    </div>
                    <div className="rounded-lg bg-[var(--primario-suave)] py-1.5">
                      <p className="text-[9px] uppercase text-[var(--primario-fuerte)]/70">Ganancia</p>
                      <p className="text-[11px] font-semibold text-[var(--primario-fuerte)]">
                        {formatearVes(ganancia.gananciaVes)}
                      </p>
                    </div>
                  </div>

                  <div className="mt-3 flex items-center justify-between gap-2">
                    <p className="text-[10px] text-[var(--texto-tenue)]">
                      Ref. {formatearUsd(producto.precioVentaUsd)}
                    </p>
                    <div className="flex gap-1">
                      <Boton
                        variante="exitoSuave"
                        tamano="sm"
                        onClick={() => abrirRenovar(producto)}
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        Renovar
                      </Boton>
                      <Boton
                        variante="secundario"
                        tamano="icono"
                        onClick={() => solicitarPasarTodo(producto)}
                        title={esAlmacen ? "Pasar todo a activo" : "Pasar todo a almacén"}
                      >
                        {esAlmacen ? (
                          <ArchiveRestore className="h-4 w-4" />
                        ) : (
                          <Archive className="h-4 w-4" />
                        )}
                      </Boton>
                      <Boton
                        variante="secundario"
                        tamano="icono"
                        onClick={() => abrirTraslado(producto)}
                        title="Pasar unidades indicadas"
                      >
                        <ArrowLeftRight className="h-4 w-4" />
                      </Boton>
                      <Boton
                        variante="peligroSuave"
                        tamano="icono"
                        onClick={() => setProductoEliminar(producto)}
                        title="Eliminar"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Boton>
                    </div>
                  </div>
                </Tarjeta>
              );
            })}
          </div>
        </>
      )}

      <ModalProducto
        abierto={modalProducto}
        producto={productoEditar}
        tasa={tasa}
        onCerrar={() => {
          setModalProducto(false);
          setProductoEditar(null);
        }}
      />
      <ModalRenovar
        abierto={Boolean(productoRenovar)}
        producto={productoRenovar}
        tasa={tasa}
        destinoInicial={pestana}
        onCerrar={() => setProductoRenovar(null)}
      />
      <ModalTraslado
        abierto={Boolean(productoTraslado)}
        producto={productoTraslado}
        desdeInicial={esAlmacen ? "almacen" : "activo"}
        direccionFija
        onCerrar={() => setProductoTraslado(null)}
      />
      <ModalDuplicados
        abierto={modalDuplicados}
        onCerrar={() => setModalDuplicados(false)}
      />
      <Modal
        abierto={Boolean(confirmarTodo)}
        onCerrar={() => (!moviendoTodo ? setConfirmarTodo(null) : null)}
        titulo={
          confirmarTodo?.hacia === "almacen"
            ? "Pasar todo al almacén"
            : "Pasar todo al inventario activo"
        }
        descripcion={confirmarTodo?.producto?.nombre || ""}
        ancho="sm"
        bloqueado={moviendoTodo}
        pie={
          <>
            <Boton
              variante="secundario"
              onClick={() => setConfirmarTodo(null)}
              disabled={moviendoTodo}
            >
              Cancelar
            </Boton>
            <Boton
              variante={confirmarTodo?.hacia === "almacen" ? "peligro" : "exitoSuave"}
              onClick={confirmarPasarTodo}
              cargando={moviendoTodo}
            >
              <Archive className="h-4 w-4" />
              Pasar todo
            </Boton>
          </>
        }
      >
        <div className="space-y-3 text-sm text-[var(--texto-suave)]">
          <p>
            Se moverán <strong>TODAS las unidades</strong> de este producto a{" "}
            {confirmarTodo?.hacia === "almacen" ? "el almacén" : "el inventario activo"},
            incluidas sus variantes.
          </p>
          <Alerta tipo="advertencia">
            Esta acción mueve el stock total; si solo quieres mover una parte, usa
            “Pasar unidades”.
          </Alerta>
        </div>
      </Modal>
      <ModalEliminar
        abierto={Boolean(productoEliminar)}
        producto={productoEliminar}
        onCerrar={() => setProductoEliminar(null)}
      />
      <ModalDetalleProducto
        abierto={Boolean(productoDetalle)}
        producto={productoDetalle}
        onCerrar={() => setProductoDetalle(null)}
        onEditar={abrirEditar}
        onRenovar={abrirRenovar}
      />
      <ModalDetalleMetrica
        abierto={Boolean(detalleMetrica)}
        onCerrar={() => setDetalleMetrica(null)}
        titulo={detalleMetrica?.titulo}
        descripcion={detalleMetrica?.descripcion}
        resumen={detalleMetrica?.resumen || []}
        detalles={detalleMetrica?.detalles || []}
      />
      <ModalConfigPapeleria abierto={modalPapeleria} onCerrar={() => setModalPapeleria(false)} />
      <ModalBuscadorPrecios
        abierto={modalPrecios}
        productos={productos}
        ivaActivo={ivaActivo}
        onCerrar={() => setModalPrecios(false)}
      />
      <Modal abierto={modalRecargasConfig} onCerrar={() => setModalRecargasConfig(false)} titulo="Configuración de recargas" descripcion="Configura operadores, montos y comisión. Se guarda localmente y se sincroniza." ancho="lg">
        <ConfiguracionRecargas />
      </Modal>
    </div>
  );
}

export default function PaginaInventario() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[40vh] items-center justify-center">
          <RefreshCw className="h-5 w-5 animate-spin text-[var(--primario)]" />
        </div>
      }
    >
      <ContenidoInventario />
    </Suspense>
  );
}
