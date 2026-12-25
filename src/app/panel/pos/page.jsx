"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import {
  AlertTriangle,
  Boxes,
  Camera,
  CircleDollarSign,
  FileSearch,
  PackageOpen,
  Printer,
  QrCode,
  Search,
  ShoppingCart,
  Tag,
  Wallet,
} from "lucide-react";
import { toast } from "sonner";
import { db } from "@/lib/db/baseDatos";
import { registrarVenta } from "@/lib/db/repositorios";
import { useTasa } from "@/context/TasaContext";
import { useSesion } from "@/context/SesionContext";
import Tarjeta from "@/components/ui/Tarjeta";
import Boton from "@/components/ui/Boton";
import Entrada from "@/components/ui/Entrada";
import Selector from "@/components/ui/Selector";
import Etiqueta from "@/components/ui/Etiqueta";
import EstadoVacio from "@/components/ui/EstadoVacio";
import Modal from "@/components/ui/Modal";
import ModalEscanerCamara from "@/components/ui/ModalEscanerCamara";
import ModalEmparejamientoQR from "@/components/ui/ModalEmparejamientoQR";
import PanelCarrito from "@/components/modules/pos/PanelCarrito";
import ModalCobro from "@/components/modules/pos/ModalCobro";
import ModalFactura from "@/components/modules/pos/ModalFactura";
import ModalRecargas from "@/components/modules/pos/ModalRecargas";
import ModalImpresionesCopias from "@/components/modules/pos/ModalImpresionesCopias";
import ModalEscaneoTicket from "@/components/modules/pos/ModalEscaneoTicket";
import ModalVentaPeso from "@/components/modules/pos/ModalVentaPeso";
import ModalBuscadorPrecios from "@/components/modules/inventario/ModalBuscadorPrecios";
import AsistenteVozPOS from "@/components/modules/pos/AsistenteVozPOS";
import ModalCobrarDeuda from "@/components/modules/pos/ModalCobrarDeuda";
import { CLAVES_AJUSTES, PORCENTAJE_IVA } from "@/lib/utilidades/constantes";
import {
  calcularIvaLinea,
  productoAplicaIva,
  resumirIvaLineas,
} from "@/lib/utilidades/iva";
import {
  calcularDescuentoOferta,
  etiquetaEmpaque,
  esVentaPorPeso,
  precioUnitarioVariante,
} from "@/lib/utilidades/precios";
import {
  formatearNumero,
  formatearPeso,
  formatearPorcentaje,
  formatearUsd,
  formatearVes,
  redondear,
  resumenVariantes,
} from "@/lib/utilidades/formato";
import {
  buscarPorCodigo,
  productoCoincideBusqueda,
} from "@/lib/utilidades/codigos";

export default function PaginaPOS() {
  const { tasa } = useTasa();
  const { perfil } = useSesion();
  const productos =
    useLiveQuery(() => (db ? db.productos.toArray() : []), [], []) || [];
  const [busqueda, setBusqueda] = useState("");
  const [categoria, setCategoria] = useState("todas");
  const [carrito, setCarrito] = useState([]);
  const [productoVariante, setProductoVariante] = useState(null);
  const [productoPeso, setProductoPeso] = useState(null);
  const [cobrando, setCobrando] = useState(false);
  const [carritoMovil, setCarritoMovil] = useState(false);
  const [factura, setFactura] = useState(null);
  const ajusteIva = useLiveQuery(() => (db ? db.ajustes.get(CLAVES_AJUSTES.IVA_ACTIVO) : null), [], null);
  const ivaActivo = ajusteIva ? ajusteIva.valor === true : false;
  const [escanerAbierto, setEscanerAbierto] = useState(false);
  const [qrAbierto, setQrAbierto] = useState(false);
  const [recargasAbierto, setRecargasAbierto] = useState(false);
  const [modalPrecios, setModalPrecios] = useState(false);
  const [modalCobrarDeuda, setModalCobrarDeuda] = useState(false);
  const [modalImpresion, setModalImpresion] = useState({ abierto: false, tipo: "impresion" });
  const [ticketAbierto, setTicketAbierto] = useState(false);

  const activos = useMemo(
    () =>
      productos.filter((producto) => {
        if (producto.activo === false) return false;
        const stockActivo =
          Number(producto.stock) ||
          (producto.variantes || []).reduce(
            (total, variante) => total + (Number(variante.stock) || 0),
            0
          );
        return stockActivo > 0;
      }),
    [productos]
  );
  const categorias = useMemo(
    () => [...new Set(activos.map((producto) => producto.categoria).filter(Boolean))].sort(),
    [activos]
  );
  const filtrados = useMemo(() => {
    const termino = busqueda.trim();
    return activos.filter((producto) => {
      const coincideCategoria =
        categoria === "todas" || producto.categoria === categoria;
      return productoCoincideBusqueda(producto, termino) && coincideCategoria;
    });
  }, [activos, busqueda, categoria]);

  const lineas = useMemo(() => {
    return carrito
      .map((item) => {
        const producto = productos.find((registro) => registro.id === item.productoId);
        if (!producto || producto.activo === false) return null;
        const variante = item.varianteId
          ? (producto.variantes || []).find((registro) => registro.id === item.varianteId)
          : null;
        if (item.varianteId && !variante) return null;
        if (!item.varianteId && (producto.variantes || []).length > 0) return null;
        const precios = precioUnitarioVariante(producto, variante);
        const descuentoPct = producto.ofertaActiva
          ? calcularDescuentoOferta(
              item.cantidad,
              producto.ofertaCantidad,
              producto.ofertaDescuento
            )
          : 0;
        const subtotalUsd = redondear(precios.usd * item.cantidad);
        const subtotalVes = redondear(precios.ves * item.cantidad);
        const descuentoUsd = redondear((subtotalUsd * descuentoPct) / 100);
        const descuentoVes = redondear((subtotalVes * descuentoPct) / 100);
        const totalUsd = redondear(subtotalUsd - descuentoUsd);
        const totalVes = redondear(subtotalVes - descuentoVes);
        const aplicaIva = ivaActivo && productoAplicaIva(producto);
        const ivaLinea = calcularIvaLinea({
          baseUsd: totalUsd,
          baseVes: totalVes,
          aplicaIva,
          porcentajeIva: PORCENTAJE_IVA,
        });
        return {
          clave: item.clave,
          productoId: producto.id,
          varianteId: variante?.id || null,
          nombre: producto.nombre,
          variante: variante?.nombre || null,
          sku: variante?.sku || producto.sku,
          cantidad: item.cantidad,
          ventaPorPeso: Boolean(producto.ventaPorPeso),
          precioUsd: precios.usd,
          precioVes: precios.ves,
          descuentoPct,
          subtotalUsd,
          subtotalVes,
          descuentoUsd,
          descuentoVes,
          totalUsd,
          totalVes,
          aplicaIva,
          porcentajeIva: ivaLinea.porcentajeIva,
          ivaUsd: ivaLinea.ivaUsd,
          ivaVes: ivaLinea.ivaVes,
          stockDisponible: Number(variante ? variante.stock : producto.stock) || 0,
        };
      })
      .filter(Boolean);
  }, [carrito, productos, ivaActivo]);

  const totales = useMemo(() => {
    const baseUsd = redondear(
      lineas.reduce((total, linea) => total + linea.totalUsd, 0)
    );
    const baseVes = redondear(
      lineas.reduce((total, linea) => total + linea.totalVes, 0)
    );
    const resumenIva = resumirIvaLineas(
      lineas.map((linea) => ({
        totalLineaUsd: linea.totalUsd,
        totalLineaVes: linea.totalVes,
        aplicaIva: linea.aplicaIva,
        porcentajeIva: linea.porcentajeIva,
      }))
    );

    return {
      subtotalUsd: redondear(lineas.reduce((total, linea) => total + linea.subtotalUsd, 0)),
      subtotalVes: redondear(lineas.reduce((total, linea) => total + linea.subtotalVes, 0)),
      descuentoUsd: redondear(lineas.reduce((total, linea) => total + linea.descuentoUsd, 0)),
      descuentoVes: redondear(lineas.reduce((total, linea) => total + linea.descuentoVes, 0)),
      baseUsd,
      baseVes,
      baseGravadaUsd: resumenIva.baseGravadaUsd,
      baseGravadaVes: resumenIva.baseGravadaVes,
      baseExentaUsd: resumenIva.baseExentaUsd,
      baseExentaVes: resumenIva.baseExentaVes,
      ivaUsd: resumenIva.ivaUsd,
      ivaVes: resumenIva.ivaVes,
      porcentajeIva: ivaActivo ? PORCENTAJE_IVA : 0,
      totalUsd: redondear(baseUsd + resumenIva.ivaUsd),
      totalVes: redondear(baseVes + resumenIva.ivaVes),
    };
  }, [lineas, ivaActivo]);

  const unidades = lineas.reduce(
    (total, linea) => total + (linea.ventaPorPeso ? 1 : linea.cantidad),
    0
  );

  function agregar(producto, variante = null) {
    const stock = Number(variante ? variante.stock : producto.stock) || 0;
    if (stock <= 0) {
      toast.error("Este producto no tiene stock disponible.");
      return;
    }
    const clave = `${producto.id}::${variante?.id || "base"}`;
    const existente = carrito.find((item) => item.clave === clave);
    const cantidadActual = existente?.cantidad || 0;
    if (cantidadActual + 1 > stock) {
      toast.error(`Solo hay ${formatearNumero(stock)} disponibles de ${producto.nombre}.`);
      return;
    }
    setCarrito((anterior) => {
      if (existente) {
        return anterior.map((item) =>
          item.clave === clave ? { ...item, cantidad: item.cantidad + 1 } : item
        );
      }
      return [
        ...anterior,
        { clave, productoId: producto.id, varianteId: variante?.id || null, cantidad: 1 },
      ];
    });
    setProductoVariante(null);
    toast.success(`${producto.nombre} agregado al carrito.`, { duration: 1200 });
  }

  function agregarPorPeso(producto, variante, cantidad) {
    const stock = Number(variante ? variante.stock : producto.stock) || 0;
    if (cantidad <= 0) {
      toast.error("El peso seleccionado debe ser mayor a cero.");
      return;
    }
    if (cantidad > stock + 0.0001) {
      toast.error(`Solo hay ${formatearPeso(stock)} disponibles de ${producto.nombre}.`);
      return;
    }
    const clave = `${producto.id}::${variante?.id || "base"}`;
    const existente = carrito.find((item) => item.clave === clave);
    if (existente) {
      setCarrito((anterior) =>
        anterior.map((item) =>
          item.clave === clave ? { ...item, cantidad: redondear(item.cantidad + cantidad, 3) } : item
        )
      );
    } else {
      setCarrito((anterior) => [
        ...anterior,
        { clave, productoId: producto.id, varianteId: variante?.id || null, cantidad: redondear(cantidad, 3) },
      ]);
    }
    setProductoPeso(null);
    toast.success(`${producto.nombre} agregado por peso.`, { duration: 1200 });
  }

  function agregarLineasDesdeTicket(lineasTicket) {
    setCarrito((anterior) => {
      const siguiente = [...anterior];
      for (const item of lineasTicket || []) {
        const producto = item.producto;
        if (!producto) continue;
        const variante = (producto.variantes || []).find((v) => v.id === item.varianteId) || null;
        const stock = Number(variante ? variante.stock : producto.stock) || 0;
        const cantidadSolicitada = Math.max(1, Math.floor(Number(item.cantidad) || 1));
        const clave = `${producto.id}::${variante?.id || "base"}`;
        const idx = siguiente.findIndex((l) => l.clave === clave);
        const actual = idx >= 0 ? siguiente[idx].cantidad : 0;
        const disponible = Math.max(0, stock - actual);
        const cantidadFinal = Math.min(cantidadSolicitada, disponible);
        if (cantidadFinal <= 0) continue;
        if (idx >= 0) siguiente[idx] = { ...siguiente[idx], cantidad: actual + cantidadFinal };
        else siguiente.push({ clave, productoId: producto.id, varianteId: variante?.id || null, cantidad: cantidadFinal });
      }
      return siguiente;
    });
  }

  function procesarCodigoEscaneado(codigo) {
    const limpio = String(codigo || "").trim();
    if (!limpio) return;
    const encontrado = buscarPorCodigo(activos, limpio);
    if (!encontrado) {
      setBusqueda(limpio);
      toast.warning(`El código ${limpio} no está registrado en el inventario.`);
      return;
    }
    const { producto, variante } = encontrado;
    setBusqueda("");
    if (variante) {
      agregar(producto, variante);
      return;
    }
    if ((producto.variantes || []).length > 0) {
      setProductoVariante(producto);
      return;
    }
    agregar(producto);
  }

  function alPresionarTecla(evento) {
    if (evento.key !== "Enter") return;
    evento.preventDefault();
    const codigo = busqueda.trim();
    if (!codigo) return;
    if (buscarPorCodigo(activos, codigo)) {
      procesarCodigoEscaneado(codigo);
      return;
    }
    if (filtrados.length === 1) {
      alTocarProducto(filtrados[0]);
      setBusqueda("");
      return;
    }
    if (filtrados.length > 1) {
      toast.info("Hay varios productos con esa búsqueda. Selecciona uno.");
      return;
    }
    toast.warning(`El código ${codigo} no está registrado en el inventario.`);
  }

  function alTocarProducto(producto) {
    if (esVentaPorPeso(producto)) {
      if ((producto.variantes || []).length > 0) {
        setProductoVariante(producto);
        return;
      }
      setProductoPeso({ producto, variante: null });
      return;
    }
    if ((producto.variantes || []).length > 0) {
      setProductoVariante(producto);
      return;
    }
    agregar(producto);
  }

  function cambiarCantidad(clave, nuevaCantidad) {
    if (nuevaCantidad <= 0) {
      quitar(clave);
      return;
    }
    const linea = lineas.find((registro) => registro.clave === clave);
    if (!linea) return;
    if (nuevaCantidad > linea.stockDisponible) {
      toast.error(`Solo hay ${formatearNumero(linea.stockDisponible)} disponibles.`);
      return;
    }
    setCarrito((anterior) =>
      anterior.map((item) =>
        item.clave === clave ? { ...item, cantidad: nuevaCantidad } : item
      )
    );
  }

  function quitar(clave) {
    setCarrito((anterior) => anterior.filter((item) => item.clave !== clave));
  }

  function vaciar() {
    setCarrito([]);
    toast.success("Carrito vaciado.");
  }

  function alCobrar() {
    if (!lineas.length) {
      toast.error("Agrega al menos un producto al carrito.");
      return;
    }
    setCarritoMovil(false);
    setCobrando(true);
  }

  function alRegistrarVenta(venta) {
    setCarrito([]);
    setCobrando(false);
    setFactura(venta);
  }

  async function alConfirmarVentaPorVoz(solicitud) {
    const product = solicitud?.product;
    const quantity = Number(solicitud?.quantity) || 1;
    const variante = solicitud?.variante || null;
    const total = Number(solicitud?.total) || 0;
    const tipoPago = solicitud?.tipoPago || "efectivo";
    const montoRecibidoVes =
      Number(solicitud?.montoRecibidoVes) > 0
        ? Number(solicitud.montoRecibidoVes)
        : total;
    if (!product) return { ok: false, error: "No se indicó el producto." };
    try {
      const venta = await registrarVenta({
        items: [
          {
            productoId: product.id,
            varianteId: variante?.id || null,
            cantidad: quantity,
          },
        ],
        tipoPago,
        tasaUsd: Number(tasa) || 0,
        montoRecibidoVes,
        ivaActivo,
        porcentajeIva: PORCENTAJE_IVA,
      });
      toast.success(`Venta ${venta.numeroFactura} registrada.`);
      setCobrando(false);
      setFactura(venta);
      return {
        ok: true,
        numeroFactura: venta.numeroFactura,
        totalCobradoVes: venta.totalCobradoVes,
        vueltoVes: venta.vueltoVes,
      };
    } catch (error) {
      const mensaje = error?.message || "No se pudo registrar la venta.";
      toast.error(mensaje);
      return { ok: false, error: mensaje };
    }
  }

  const contenidoCarrito = (
    <PanelCarrito
      lineas={lineas}
      totales={totales}
      onCambiarCantidad={cambiarCantidad}
      onQuitar={quitar}
      onVaciar={vaciar}
      onCobrar={alCobrar}
      mostrarCerrar={carritoMovil}
      onCerrar={() => setCarritoMovil(false)}
    />
  );

  return (
    <div className="space-y-4 pb-20 lg:pb-0">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Punto de venta</h1>
          <p className="mt-1 text-sm text-[var(--texto-suave)]">
            Selecciona productos, cobra y genera la factura al instante.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Etiqueta variante={Number(tasa) > 0 ? "exito" : "advertencia"}>
            {Number(tasa) > 0 ? `Tasa: ${formatearVes(tasa)}` : "Tasa no disponible"}
          </Etiqueta>
          <Boton
            variante="secundario"
            onClick={() => setModalPrecios(true)}
            title="Consultar precios de productos"
          >
            <Tag className="h-4 w-4 text-[var(--primario)]" />
            Buscar precios
          </Boton>
          <Boton
            variante="secundario"
            onClick={() => setRecargasAbierto(true)}
            title="Vender recargas"
          >
            <Wallet className="h-4 w-4 text-[var(--primario)]" />
            Recargas
          </Boton>
          <Boton
            variante="secundario"
            onClick={() => setModalImpresion({ abierto: true, tipo: "impresion" })}
            title="Registrar impresiones o copias"
          >
            <Printer className="h-4 w-4 text-[var(--primario)]" />
            Impresiones/Copias
          </Boton>
          <Boton
            variante="secundario"
            onClick={() => setModalCobrarDeuda(true)}
            title="Cobrar fiados, Cashea y deudas registradas (total o por partes)"
          >
            <CircleDollarSign className="h-4 w-4 text-[var(--primario)]" />
            Cobrar Deuda
          </Boton>
          <Link
            href="/panel/deudas-pendientes?pestana=pendientes"
            className="inline-flex items-center gap-2 rounded-xl border border-[var(--borde)] bg-[var(--superficie)] px-3 py-2 text-xs font-semibold transition hover:bg-[var(--superficie-2)]"
            title="Ver ventas reportadas con error (no son deudas)"
          >
            <AlertTriangle className="h-4 w-4 text-[var(--advertencia)]" />
            Ver pendientes
          </Link>
          <Link
            href="/panel/inventario"
            className="inline-flex items-center gap-2 rounded-xl border border-[var(--borde)] bg-[var(--superficie)] px-3 py-2 text-xs font-semibold transition hover:bg-[var(--superficie-2)]"
          >
            <Boxes className="h-4 w-4" />
            Inventario
          </Link>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px] xl:grid-cols-[minmax(0,1fr)_390px]">
        <div className="min-w-0 space-y-3">
          <Tarjeta className="p-3">
            <div className="space-y-2.5">
              <div className="grid gap-2 sm:grid-cols-[1.6fr_1fr]">
                <Entrada
                  value={busqueda}
                  onChange={(evento) => setBusqueda(evento.target.value)}
                  onKeyDown={alPresionarTecla}
                  placeholder="Buscar o escanear código, SKU o variante..."
                  autoFocus
                />
                <Selector
                  value={categoria}
                  onChange={(evento) => setCategoria(evento.target.value)}
                >
                  <option value="todas">Todas las categorías</option>
                  {categorias.map((registro) => (
                    <option key={registro} value={registro}>
                      {registro}
                    </option>
                  ))}
                </Selector>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 sm:grid sm:grid-cols-4 sm:gap-2">
                <div className="w-full sm:w-auto [&>button]:w-full">
                  <AsistenteVozPOS
                    productos={activos}
                    ivaActivo={ivaActivo}
                    porcentajeIva={PORCENTAJE_IVA}
                    onConfirmSale={alConfirmarVentaPorVoz}
                  />
                </div>
                <Boton
                  variante="secundario"
                  onClick={() => setEscanerAbierto(true)}
                  title="Escanear con cámara"
                  className="flex-1 sm:flex-none"
                  tamano="sm"
                >
                  <Camera className="h-4 w-4" />
                  <span>Cámara</span>
                </Boton>
                <Boton
                  variante="secundario"
                  onClick={() => setTicketAbierto(true)}
                  title="Escanear ticket físico"
                  className="flex-1 sm:flex-none"
                  tamano="sm"
                >
                  <FileSearch className="h-4 w-4 text-[var(--primario)]" />
                  <span>Ticket</span>
                </Boton>
                <Boton
                  variante="secundario"
                  onClick={() => setQrAbierto(true)}
                  title="Conectar escáner móvil (QR)"
                  className="flex-1 sm:flex-none"
                  tamano="sm"
                >
                  <QrCode className="h-4 w-4 text-[var(--primario)]" />
                  <span>QR Móvil</span>
                </Boton>
              </div>
            </div>
          </Tarjeta>

          <ModalEscanerCamara
            abierto={escanerAbierto}
            onCerrar={() => setEscanerAbierto(false)}
            onScan={procesarCodigoEscaneado}
          />

          <ModalEmparejamientoQR
            abierto={qrAbierto}
            onCerrar={() => setQrAbierto(false)}
            onScan={procesarCodigoEscaneado}
            cerrarAlEscanear={false}
            modo="pos"
          />

          {activos.length === 0 ? (
            <Tarjeta>
              <EstadoVacio
                icono={PackageOpen}
                titulo="No hay productos para vender"
                descripcion="Registra productos en el inventario para empezar a cobrar."
                accion={
                  <Link
                    href="/panel/inventario"
                    className="inline-flex items-center gap-2 rounded-xl bg-[var(--primario)] px-4 py-2.5 text-xs font-semibold text-white"
                  >
                    <Boxes className="h-4 w-4" />
                    Ir al inventario
                  </Link>
                }
              />
            </Tarjeta>
          ) : filtrados.length === 0 ? (
            <Tarjeta>
              <EstadoVacio
                icono={Search}
                titulo="Sin resultados"
                descripcion="Prueba con otro nombre o SKU."
              />
            </Tarjeta>
          ) : (
            <div className="pos-grid-productos grid grid-cols-2 gap-2.5 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-3 2xl:grid-cols-4">
              {filtrados.map((producto) => {
                const stock = Number(producto.stock) || 0;
                const agotado = stock <= 0;
                const bajoStock = stock <= Number(producto.stockMinimo || 0);
                const variantes = producto.variantes?.length || 0;
                const precio = precioUnitarioVariante(producto);
                return (
                  <button
                    key={producto.id}
                    type="button"
                    onClick={() => alTocarProducto(producto)}
                    disabled={agotado}
                    className={[
                      "group flex flex-col rounded-2xl border bg-[var(--superficie)] p-3 text-left transition",
                      "hover:-translate-y-0.5 hover:border-[var(--primario)]/50 hover:shadow-md",
                      "disabled:cursor-not-allowed disabled:opacity-55 disabled:hover:translate-y-0 disabled:hover:shadow-none",
                      bajoStock && !agotado
                        ? "border-[var(--advertencia)]/40"
                        : "border-[var(--borde)]",
                    ].join(" ")}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="dato-producto line-clamp-2 text-xs font-bold leading-snug">
                          {producto.nombre}
                        </p>
                        <p className="mt-0.5 truncate font-mono text-[10px] text-[var(--texto-tenue)]">
                          {producto.sku}
                        </p>
                        {producto.variantes?.length ? (
                          <p className="mt-0.5 truncate text-[10px] text-[var(--texto-suave)]">
                            {resumenVariantes(producto)}
                          </p>
                        ) : null}
                      </div>
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--primario-suave)] text-[var(--primario-fuerte)] transition group-hover:bg-[var(--primario)] group-hover:text-white">
                        <ShoppingCart className="h-4 w-4" />
                      </span>
                    </div>

                    <div className="mt-2 flex flex-wrap gap-1">
                      <Etiqueta variante={agotado ? "peligro" : bajoStock ? "advertencia" : "neutra"}>
                        {agotado
                          ? "Agotado"
                          : esVentaPorPeso(producto)
                            ? formatearPeso(stock)
                            : `${formatearNumero(stock)} ${producto.tipoEmpaque === "bulto" ? "bultos" : "uds."}`}
                      </Etiqueta>
                      {variantes ? (
                        <Etiqueta variante="info">{variantes} var.</Etiqueta>
                      ) : null}
                      {producto.ofertaActiva ? (
                        <Etiqueta variante="advertencia">
                          <Tag className="h-3 w-3" />
                          -{formatearPorcentaje(producto.ofertaDescuento)}
                        </Etiqueta>
                      ) : null}
                    </div>

                    <div className="mt-auto pt-2.5">
                      <p className="dato-precio text-base font-bold tracking-tight">
                        {formatearVes(precio.ves)}
                        {esVentaPorPeso(producto) ? <span className="text-xs font-normal"> / kg</span> : null}
                      </p>
                      <div className="flex items-center justify-between gap-1">
                        <p className="text-[10px] text-[var(--texto-tenue)]">
                          {formatearUsd(precio.usd)}
                          {esVentaPorPeso(producto) ? " / kg" : ""}
                        </p>
                        <span className="text-[9px] uppercase tracking-wide text-[var(--texto-tenue)]">
                          {etiquetaEmpaque(producto)}
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <aside className="hidden lg:block">
          <Tarjeta className="sticky top-4 flex h-[calc(100vh-6.5rem)] flex-col overflow-hidden p-0">
            {contenidoCarrito}
          </Tarjeta>
        </aside>
      </div>

      {lineas.length > 0 ? (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-[var(--borde)] bg-[var(--superficie)]/95 px-3 py-2.5 backdrop-blur-md lg:hidden">
          <button
            type="button"
            onClick={() => setCarritoMovil(true)}
            className="flex w-full items-center justify-between gap-3 rounded-xl bg-[var(--primario)] px-4 py-3 text-white shadow-lg"
          >
            <span className="flex items-center gap-2 text-xs font-semibold">
              <ShoppingCart className="h-4 w-4" />
              {formatearNumero(unidades)} artículo{unidades === 1 ? "" : "s"}
            </span>
            <span className="text-sm font-bold">{formatearVes(totales.totalVes)}</span>
          </button>
        </div>
      ) : null}

      <Modal
        abierto={carritoMovil}
        onCerrar={() => setCarritoMovil(false)}
        titulo="Tu carrito"
        descripcion={`${formatearNumero(unidades)} artículo${unidades === 1 ? "" : "s"} · ${formatearVes(totales.totalVes)}`}
        ancho="md"
        claseContenido="flex max-h-[88vh] flex-col overflow-hidden"
      >
        <div className="-mx-5 -my-5 flex min-h-0 flex-1 flex-col">{contenidoCarrito}</div>
      </Modal>

      <Modal
        abierto={Boolean(productoVariante)}
        onCerrar={() => setProductoVariante(null)}
        titulo="Selecciona una variante"
        descripcion={productoVariante?.nombre}
        ancho="md"
        pie={
          <Boton variante="secundario" onClick={() => setProductoVariante(null)}>
            Cancelar
          </Boton>
        }
      >
        <div className="grid gap-2 sm:grid-cols-2">
          {(productoVariante?.variantes || []).map((variante) => {
            const stock = Number(variante.stock) || 0;
            const precios = precioUnitarioVariante(productoVariante, variante);
            return (
              <button
                key={variante.id}
                type="button"
                disabled={stock <= 0}
                onClick={() => {
                  if (esVentaPorPeso(productoVariante)) {
                    setProductoPeso({ producto: productoVariante, variante });
                    return;
                  }
                  agregar(productoVariante, variante);
                }}
                className="rounded-xl border border-[var(--borde)] p-3 text-left transition hover:border-[var(--primario)]/50 hover:bg-[var(--superficie-2)] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-bold">{variante.nombre}</p>
                  {stock <= 0 ? (
                    <Etiqueta variante="peligro">Agotado</Etiqueta>
                  ) : (
                    <Etiqueta variante="neutra">{formatearNumero(stock)} disp.</Etiqueta>
                  )}
                </div>
                <p className="mt-1 font-mono text-[10px] text-[var(--texto-tenue)]">
                  {variante.sku}
                </p>
                <p className="mt-1.5 text-sm font-bold">{formatearVes(precios.ves)}</p>
                <p className="text-[10px] text-[var(--texto-tenue)]">
                  {formatearUsd(precios.usd)}
                </p>
              </button>
            );
          })}
        </div>
        {(productoVariante?.variantes || []).length === 0 ? (
          <div className="flex items-center gap-2 text-xs text-[var(--texto-suave)]">
            <AlertTriangle className="h-4 w-4 text-[var(--advertencia)]" />
            Este producto no tiene variantes con stock.
          </div>
        ) : null}
      </Modal>

      <ModalVentaPeso
        abierto={Boolean(productoPeso)}
        producto={productoPeso?.producto || null}
        variante={productoPeso?.variante || null}
        onCerrar={() => setProductoPeso(null)}
        onAgregar={agregarPorPeso}
      />

      <ModalBuscadorPrecios
        abierto={modalPrecios}
        productos={productos}
        ivaActivo={ivaActivo}
        onCerrar={() => setModalPrecios(false)}
      />

      <ModalCobro
        abierto={cobrando}
        items={lineas.map((linea) => ({
          productoId: linea.productoId,
          varianteId: linea.varianteId,
          cantidad: linea.cantidad,
        }))}
        totales={totales}
        tasa={tasa}
        ivaActivo={ivaActivo}
        porcentajeIva={PORCENTAJE_IVA}
        onCerrar={() => setCobrando(false)}
        onVenta={alRegistrarVenta}
      />

      <ModalFactura
        abierto={Boolean(factura)}
        venta={factura}
        perfil={perfil}
        onCerrar={() => setFactura(null)}
      />

      <ModalRecargas
        abierto={recargasAbierto}
        onCerrar={() => setRecargasAbierto(false)}
        tasa={tasa}
        perfil={perfil}
      />

      <ModalImpresionesCopias
        abierto={modalImpresion.abierto}
        tipo={modalImpresion.tipo}
        onCerrar={() => setModalImpresion((prev) => ({ ...prev, abierto: false }))}
      />

      <ModalCobrarDeuda
        abierto={mostrarCobrarDeuda}
        onCerrar={() => setMostrarCobrarDeuda(false)}
        perfil={perfil}
      />

      <ModalEscaneoTicket
        abierto={ticketAbierto}
        onCerrar={() => setTicketAbierto(false)}
        productos={activos}
        onAgregarLineas={agregarLineasDesdeTicket}
        tasa={tasa}
      />

      <ModalCobrarDeuda
        abierto={modalCobrarDeuda}
        onCerrar={() => setModalCobrarDeuda(false)}
        tasa={tasa}
      />
    </div>
  );
}
