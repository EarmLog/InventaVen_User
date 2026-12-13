"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { Camera, ImagePlus, Info, Plus, QrCode, Sparkles, Trash2 } from "lucide-react";
import { toast } from "sonner";
import Modal from "@/components/ui/Modal";
import Boton from "@/components/ui/Boton";
import Campo from "@/components/ui/Campo";
import Entrada from "@/components/ui/Entrada";
import Selector from "@/components/ui/Selector";
import Interruptor from "@/components/ui/Interruptor";
import Alerta from "@/components/ui/Alerta";
import Etiqueta from "@/components/ui/Etiqueta";
import ModalEscanerCamara from "@/components/ui/ModalEscanerCamara";
import ModalEmparejamientoQR from "@/components/ui/ModalEmparejamientoQR";
import { guardarProducto } from "@/lib/db/repositorios";
import {
  leerRespuestaAutenticada,
  obtenerEncabezadosAutenticados,
} from "@/lib/api/auth";
import { comprimirImagen } from "@/lib/utilidades/imagenes";
import { db } from "@/lib/db/baseDatos";
import { reproducirPitidoExito } from "@/lib/utilidades/audio";
import {
  CATEGORIAS_SUGERIDAS,
  SECUENCIAS,
  MONEDAS,
  sugerenciasParaCategoria,
  categoriaSugierePeso,
  CLAVES_AJUSTES,
  PORCENTAJE_IVA,
  UNIDAD_PESO,
} from "@/lib/utilidades/constantes";
import { baseSku, numeracionCorrelativa } from "@/lib/utilidades/sku";
import {
  calcularGanancia,
  calcularPrecioDual,
  etiquetaEmpaque,
} from "@/lib/utilidades/precios";
import {
  formatearNumero,
  formatearPeso,
  formatearPorcentaje,
  formatearUsd,
  formatearVes,
  limpiarNumero,
  redondear,
} from "@/lib/utilidades/formato";

function formularioDesdeProducto(producto) {
  if (!producto) {
    return {
      nombre: "",
      sku: "",
      codigoBarra: "",
      descripcion: "",
      categoria: "Otros",
      ventaPorPeso: false,
      tipoEmpaque: "unidad",
      unidadesPorBulto: 12,
      cantidadEmpaques: "0",
      monedaCompra: "VES",
      compraBase: "unidad",
      compraValor: "",
      modoGanancia: "porcentaje",
      gananciaPct: "30",
      monedaVenta: "VES",
      ventaValor: "",
      stock: "0",
      stockMinimo: "0",
      modoVentaBulto: "bulto",
      activo: true,
      aplicaIva: true,
      visibleTienda: false,
      conVariantes: false,
      ofertaActiva: false,
      ofertaCantidad: "3",
      ofertaDescuento: "10",
      variantes: [],
    };
  }
  const tipoEmpaque = producto.tipoEmpaque || "unidad";
  const unidadesPorBulto = Number(producto.unidadesPorBulto || 12);
  const stock = Number(producto.stock || 0);
  const compraVes = Number(producto.precioCompraVes || 0);
  const ventaVes = Number(producto.precioVentaVes || 0);
  const pct = compraVes > 0 ? (((ventaVes - compraVes) / compraVes) * 100) : 30;
  return {
    nombre: producto.nombre || "",
    sku: producto.sku || "",
    codigoBarra: producto.codigoBarra || "",
    descripcion: producto.descripcion || "",
    categoria: producto.categoria || "Otros",
    ventaPorPeso: Boolean(producto.ventaPorPeso),
    tipoEmpaque,
    unidadesPorBulto,
    cantidadEmpaques: tipoEmpaque === "empaque" && unidadesPorBulto > 0 ? String(Math.max(0, Math.round(stock / unidadesPorBulto))) : "0",
    monedaCompra: "VES",
    compraBase: "unidad",
    compraValor: String(producto.precioCompraVes || ""),
    modoGanancia: "porcentaje",
    gananciaPct: String(Math.round(pct * 100) / 100),
    monedaVenta: "VES",
    ventaValor: String(producto.precioVentaVes || ""),
    stock: String(stock),
    stockMinimo: String(producto.stockMinimo || 0),
    modoVentaBulto: "bulto",
    activo: producto.activo !== false,
    aplicaIva: producto.aplicaIva !== false,
    visibleTienda: Boolean(producto.visibleTienda),
    conVariantes: Boolean(producto.variantes?.length),
    ofertaActiva: Boolean(producto.ofertaActiva),
    ofertaCantidad: String(producto.ofertaCantidad || 3),
    ofertaDescuento: String(producto.ofertaDescuento || 10),
    variantes: (producto.variantes || []).map((variante) => ({
      id: variante.id,
      sku: variante.sku,
      nombre: variante.nombre,
      stock: String(variante.stock ?? 0),
      stockAlmacen: String(variante.stockAlmacen ?? 0),
      precioVes: variante.precioVentaVes ? String(variante.precioVentaVes) : "",
      activo: variante.activo !== false,
    })),
  };
}

export default function ModalProducto({ abierto, producto, tasa, onCerrar, onGuardado }) {
  const [formulario, setFormulario] = useState(() => formularioDesdeProducto(producto));
  const [pesoManual, setPesoManual] = useState(Boolean(producto?.ventaPorPeso));
  const [siguienteNumero, setSiguienteNumero] = useState(1);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");
  const [escanerAbierto, setEscanerAbierto] = useState(false);
  const [qrAbierto, setQrAbierto] = useState(false);
  const [foto, setFoto] = useState(null);
  const [fotoInfo, setFotoInfo] = useState(null);
  const [fotoPendiente, setFotoPendiente] = useState(false);
  const [procesandoFoto, setProcesandoFoto] = useState(false);
  const [avanzadasAbiertas, setAvanzadasAbiertas] = useState(false);
  const entradaCamara = useRef(null);
  const entradaGaleria = useRef(null);
  const guardandoRef = useRef(false);

  const esEdicion = Boolean(producto?.id);
  const tasaUsada = Number(tasa) || Number(producto?.tasaUsd) || 0;
  const ajusteIva = useLiveQuery(
    () => (db ? db.ajustes.get(CLAVES_AJUSTES.IVA_ACTIVO) : null),
    [],
    null
  );
  const ivaActivo = ajusteIva?.valor === true;
  const porcentajeIva = Number(PORCENTAJE_IVA) || 0;

  useEffect(() => {
    if (!abierto) return;
    const base = formularioDesdeProducto(producto);
    setFormulario(base);
    setPesoManual(Boolean(base.ventaPorPeso));
    setError("");
    setFoto(null);
    setFotoInfo(null);
    setFotoPendiente(false);
    setAvanzadasAbiertas(Boolean(producto?.variantes?.length || producto?.descripcion || producto?.sku));
    if (producto?.id) {
      setFoto(producto.imagenToken ? `/api/imagenes/ver/${producto.imagenToken}` : null);
      setFotoInfo(null);
    } else {
      (async () => {
        const secuencia = db ? await db.secuencias.get(SECUENCIAS.PRODUCTOS) : null;
        setSiguienteNumero(Number(secuencia?.valor || 0) + 1);
      })();
    }
  }, [abierto, producto]);

  function cambiar(campo, valor) {
    setFormulario((anterior) => ({ ...anterior, [campo]: valor }));
  }

  function cambiarCategoria(valor) {
    setFormulario((anterior) => {
      const sugerir = categoriaSugierePeso(valor);
      const activarPeso = sugerir && !pesoManual;
      const ventaPorPeso = activarPeso ? true : anterior.ventaPorPeso;
      return {
        ...anterior,
        categoria: valor,
        ventaPorPeso,
        ...(ventaPorPeso
          ? { tipoEmpaque: "unidad", unidadesPorBulto: 1, compraBase: "unidad" }
          : {}),
      };
    });
  }

  function cambiarVentaPorPeso(valor) {
    setPesoManual(true);
    setFormulario((anterior) => ({
      ...anterior,
      ventaPorPeso: valor,
      ...(valor
        ? { tipoEmpaque: "unidad", unidadesPorBulto: 1, compraBase: "unidad" }
        : {}),
    }));
  }

  const tipoEmpaque = formulario.ventaPorPeso
    ? "unidad"
    : formulario.tipoEmpaque || "unidad";
  const sugierePeso = categoriaSugierePeso(formulario.categoria);
  const esEmpaque = tipoEmpaque === "empaque" || tipoEmpaque === "bulto";
  const unidadesPorEmpaque = Math.max(1, Math.round(limpiarNumero(formulario.unidadesPorBulto, 1) || 1));
  const cantidadEmpaques = Math.max(0, Math.round(limpiarNumero(formulario.cantidadEmpaques, 0) || 0));
  const totalUnidadesInventario = esEmpaque
    ? (tipoEmpaque === "empaque" ? cantidadEmpaques * unidadesPorEmpaque : Math.round(limpiarNumero(formulario.stock, 0)) * unidadesPorEmpaque)
    : Math.max(0, limpiarNumero(formulario.stock, 0));

  const compraBase = esEmpaque ? (formulario.compraBase || "paquete") : "unidad";
  const compraInput = calcularPrecioDual(formulario.compraValor, formulario.monedaCompra, tasaUsada);
  const costoUnitarioVes = compraBase === "paquete" && unidadesPorEmpaque > 0
    ? redondear(compraInput.ves / unidadesPorEmpaque, 4)
    : compraInput.ves;
  const costoUnitarioUsd = compraBase === "paquete" && unidadesPorEmpaque > 0
    ? redondear(compraInput.usd / unidadesPorEmpaque, 4)
    : compraInput.usd;
  const compra = { ves: costoUnitarioVes, usd: costoUnitarioUsd };

  const modoGanancia = formulario.modoGanancia || "porcentaje";
  const pctActual = limpiarNumero(formulario.gananciaPct, 0);
  const ventaManual = calcularPrecioDual(formulario.ventaValor, formulario.monedaVenta, tasaUsada);
  const pctDerivado = compra.usd > 0 ? ((ventaManual.usd - compra.usd) / compra.usd) * 100 : (compra.ves > 0 ? ((ventaManual.ves - compra.ves) / compra.ves) * 100 : 0);
  const pctEfectivo = modoGanancia === "porcentaje" ? pctActual : pctDerivado;

  const ventaCalculadaVes = redondear(compra.ves * (1 + (limpiarNumero(formulario.gananciaPct, 0) / 100)), 2);
  const ventaCalculadaUsd = tasaUsada > 0 ? redondear(ventaCalculadaVes / tasaUsada, 4) : redondear(compra.usd * (1 + (limpiarNumero(formulario.gananciaPct, 0) / 100)), 4);

  const venta = modoGanancia === "porcentaje"
    ? { ves: ventaCalculadaVes, usd: ventaCalculadaUsd }
    : ventaManual;

  const ganancia = calcularGanancia(compra.usd, venta.usd, tasaUsada, compra.ves, venta.ves);
  const totalAVenderVes = redondear(Number(venta.ves) || 0, 2);
  const ivaProductoActivo = ivaActivo && formulario.aplicaIva !== false;
  const totalConIVAVes = ivaProductoActivo
    ? redondear((totalAVenderVes * (Number(PORCENTAJE_IVA) || 0)) / 100, 2)
    : 0;
  const totalAVenderFinalVes = redondear(totalAVenderVes + totalConIVAVes, 2);
  const totalAVenderFinalUsd = tasaUsada > 0 ? redondear(totalAVenderFinalVes / tasaUsada, 4) : redondear(totalAVenderFinalVes / (tasaUsada || 1), 4);

  function cambiarGananciaPct(valor) {
    const pct = valor;
    const pctNum = limpiarNumero(pct, 0);
    const nVes = redondear(compra.ves * (1 + pctNum / 100), 2);
    const nUsd = tasaUsada > 0 ? redondear(nVes / tasaUsada, 4) : redondear(compra.usd * (1 + pctNum / 100), 4);
    setFormulario((anterior) => ({
      ...anterior,
      gananciaPct: pct,
      ventaValor: String(anterior.monedaVenta === "USD" ? nUsd : nVes),
    }));
  }

  function cambiarVentaValor(valor) {
    const next = { ...formulario, ventaValor: valor };
    const v = calcularPrecioDual(valor, next.monedaVenta, tasaUsada);
    const pct = compra.usd > 0 ? ((v.usd - compra.usd) / compra.usd) * 100 : (compra.ves > 0 ? ((v.ves - compra.ves) / compra.ves) * 100 : 0);
    next.gananciaPct = String(redondear(pct, 2));
    setFormulario(next);
  }

  function cambiarCompraValor(valor) {
    setFormulario((anterior) => {
      const next = { ...anterior, compraValor: valor };
      if ((next.modoGanancia || "porcentaje") === "porcentaje") {
        const baseIn = calcularPrecioDual(valor, next.monedaCompra, tasaUsada);
        const baseUnitVes = (esEmpaque && (next.compraBase || "paquete") === "paquete" && unidadesPorEmpaque > 0) ? (baseIn.ves / unidadesPorEmpaque) : baseIn.ves;
        const nVes = redondear(baseUnitVes * (1 + limpiarNumero(next.gananciaPct, 0) / 100), 2);
        const nUsd = tasaUsada > 0 ? redondear(nVes / tasaUsada, 4) : 0;
        next.ventaValor = String(next.monedaVenta === "USD" ? nUsd : nVes);
      } else {
        const baseIn = calcularPrecioDual(valor, next.monedaCompra, tasaUsada);
        const baseUnitVes = (esEmpaque && (next.compraBase || "paquete") === "paquete" && unidadesPorEmpaque > 0) ? (baseIn.ves / unidadesPorEmpaque) : baseIn.ves;
        const baseUnitUsd = (esEmpaque && (next.compraBase || "paquete") === "paquete" && unidadesPorEmpaque > 0) ? (baseIn.usd / unidadesPorEmpaque) : baseIn.usd;
        const v = calcularPrecioDual(next.ventaValor, next.monedaVenta, tasaUsada);
        const pct = baseUnitUsd > 0 ? ((v.usd - baseUnitUsd) / baseUnitUsd) * 100 : (baseUnitVes > 0 ? ((v.ves - baseUnitVes) / baseUnitVes) * 100 : 0);
        next.gananciaPct = String(redondear(pct, 2));
      }
      return next;
    });
  }

  function cambiarModoGanancia(modo) {
    setFormulario((anterior) => {
      const next = { ...anterior, modoGanancia: modo };
      if (modo === "porcentaje") {
        const v = calcularPrecioDual(anterior.ventaValor, anterior.monedaVenta, tasaUsada);
        const pct = compra.usd > 0 ? ((v.usd - compra.usd) / compra.usd) * 100 : (compra.ves > 0 ? ((v.ves - compra.ves) / compra.ves) * 100 : 0);
        next.gananciaPct = String(redondear(pct, 2));
      }
      return next;
    });
  }

  const skuPreview = esEdicion
    ? producto.sku
    : `${baseSku(formulario.nombre)}-${numeracionCorrelativa(siguienteNumero, 3)}`;
  const stockVariantes = useMemo(
    () => redondear(formulario.variantes.reduce((total, variante) => total + limpiarNumero(variante.stock, 0), 0), 3),
    [formulario.variantes]
  );
  const sugerencias = useMemo(() => sugerenciasParaCategoria(formulario.categoria), [formulario.categoria]);

  function agregarVariante() {
    setFormulario((anterior) => ({
      ...anterior,
      conVariantes: true,
      variantes: [...anterior.variantes, { id: null, nombre: sugerencias[0] || "", stock: "0", stockAlmacen: "0", precioVes: "", activo: true }],
    }));
  }
  function actualizarVariante(indice, campo, valor) {
    setFormulario((anterior) => {
      const variantes = [...anterior.variantes];
      variantes[indice] = { ...variantes[indice], [campo]: valor };
      return { ...anterior, variantes };
    });
  }
  function eliminarVariante(indice) {
    setFormulario((anterior) => ({ ...anterior, variantes: anterior.variantes.filter((_, posicion) => posicion !== indice) }));
  }
  function aplicarCodigoEscaneado(codigo) {
    const limpio = String(codigo || "").trim();
    if (!limpio) return;
    cambiar("codigoBarra", limpio);
    reproducirPitidoExito();
    toast.success(`Código de barra capturado: ${limpio}`);
  }
  async function procesarFoto(evento) {
    const archivo = evento.target.files?.[0];
    if (!archivo) return;
    setProcesandoFoto(true);
    setError("");
    try {
      const comprimida = await comprimirImagen(archivo, { ladoMaximo: 1200, calidad: 0.78 });
      setFoto(comprimida.datos);
      setFotoInfo({ mime: comprimida.mime, ancho: comprimida.ancho, alto: comprimida.alto });
      setFotoPendiente(true);
      toast.success("Foto procesada correctamente.");
    } catch (err) {
      setError(err.message);
      toast.error(err.message);
    } finally {
      setProcesandoFoto(false);
      evento.target.value = "";
    }
  }
  async function quitarFoto() {
    setError("");
    try {
      if (producto?.id) {
        const encabezados = await obtenerEncabezadosAutenticados();
        const respuesta = await fetch("/api/imagenes/producto", {
          method: "DELETE",
          headers: encabezados,
          body: JSON.stringify({ productoId: producto.id }),
        });
        await leerRespuestaAutenticada(respuesta);
        await guardarProducto({ ...producto, imagenToken: null, imagenRuta: null });
      }
      setFoto(null);
      setFotoInfo(null);
      setFotoPendiente(false);
      toast.success("La foto del producto se quitó correctamente.");
    } catch (err) {
      setError(err.message);
      toast.error(err.message);
    }
  }

  async function guardar(evento, destino = "activo") {
    evento?.preventDefault();
    setError("");
    if (guardandoRef.current) return;
    if (!formulario.nombre.trim()) { setError("Escribe el nombre del producto."); return; }
    if (tasaUsada <= 0) { setError("No hay tasa del dólar disponible. Actualiza la tasa desde la barra superior e intenta de nuevo."); return; }
    if (compra.usd <= 0) { setError("El precio de compra debe ser mayor a cero."); return; }
    if (venta.usd <= 0) { setError("El precio de venta debe ser mayor a cero."); return; }
    if (esEmpaque && unidadesPorEmpaque <= 0) { setError("Indica cuántas unidades trae cada empaque/bulto."); return; }
    if (formulario.conVariantes) {
      if (!formulario.variantes.length) { setError("Agrega al menos una variante o desactiva la opción de variantes."); return; }
      const nombres = new Set();
      for (const variante of formulario.variantes) {
        const nombre = variante.nombre.trim().toLowerCase();
        if (!nombre) { setError("Cada variante debe tener un nombre."); return; }
        if (nombres.has(nombre)) { setError(`La variante "${variante.nombre}" está repetida.`); return; }
        nombres.add(nombre);
      }
    }
    guardandoRef.current = true;
    setGuardando(true);
    try {
      const variantes = formulario.conVariantes
        ? formulario.variantes.map((variante) => {
            const precioVes = Math.max(0, limpiarNumero(variante.precioVes, 0));
            return {
              id: variante.id || undefined,
              nombre: variante.nombre.trim(),
              sku: variante.sku || undefined,
              stock: Math.max(0, limpiarNumero(variante.stock, 0)),
              stockAlmacen: Math.max(0, limpiarNumero(variante.stockAlmacen, 0)),
              precioVentaVes: precioVes,
              precioVentaUsd: precioVes > 0 && tasaUsada > 0 ? redondear(precioVes / tasaUsada, 4) : 0,
              activo: variante.activo !== false,
            };
          })
        : [];
      const stockFinal = formulario.conVariantes
        ? stockVariantes
        : (tipoEmpaque === "empaque" ? (cantidadEmpaques * unidadesPorEmpaque) : (tipoEmpaque === "bulto" ? limpiarNumero(formulario.stock, 0) : limpiarNumero(formulario.stock, 0)));
      const haciaAlmacen = !esEdicion && destino === "almacen";

      const guardado = await guardarProducto({
        id: producto?.id,
        nombre: formulario.nombre.trim(),
        sku: formulario.sku,
        codigoBarra: formulario.codigoBarra.trim(),
        descripcion: formulario.descripcion,
        categoria: formulario.categoria,
        ventaPorPeso: formulario.ventaPorPeso,
        tipoEmpaque: tipoEmpaque,
        unidadesPorBulto: unidadesPorEmpaque,
        precioCompraUsd: compra.usd,
        precioCompraVes: compra.ves,
        precioVentaUsd: venta.usd,
        precioVentaVes: venta.ves,
        tasaUsd: tasaUsada,
        stock: haciaAlmacen ? 0 : stockFinal,
        stockAlmacen: haciaAlmacen ? stockFinal : undefined,
        stockMinimo: limpiarNumero(formulario.stockMinimo, 0),
        activo: formulario.activo,
        aplicaIva: formulario.aplicaIva !== false,
        visibleTienda: formulario.visibleTienda,
        imagenToken: foto ? producto?.imagenToken || null : null,
        imagenRuta: null,
        ofertaActiva: formulario.ofertaActiva,
        ofertaCantidad: formulario.ofertaCantidad,
        ofertaDescuento: formulario.ofertaDescuento,
        variantes,
      });
      if (foto && fotoPendiente && guardado?.id) {
        try {
          const encabezados = await obtenerEncabezadosAutenticados();
          const respuesta = await fetch("/api/imagenes/producto", { method: "POST", headers: encabezados, body: JSON.stringify({ productoId: guardado.id, imagenBase64: foto }) });
          const datos = await leerRespuestaAutenticada(respuesta);
          await guardarProducto({ ...guardado, imagenToken: datos.token, imagenRuta: null });
        } catch (err) {
          toast.error(`Producto guardado, pero la foto no pudo subir: ${err.message}`);
        }
      }
      toast.success(esEdicion ? "Producto actualizado correctamente." : `Producto registrado con SKU ${guardado.sku}.`);
      onGuardado?.(guardado);
      onCerrar?.();
    } catch (err) {
      setError(err.message);
      toast.error(err.message);
    } finally {
      guardandoRef.current = false;
      setGuardando(false);
    }
  }

  const etiquetaStock = tipoEmpaque === "bulto" ? "bultos" : "unidades";
  const totalParaMostrar = formulario.conVariantes ? stockVariantes : (tipoEmpaque === "empaque" ? cantidadEmpaques * unidadesPorEmpaque : (tipoEmpaque === "bulto" ? Math.round(limpiarNumero(formulario.stock,0)) * unidadesPorEmpaque : Math.round(limpiarNumero(formulario.stock,0))));

  return (
    <>
      <Modal
        abierto={abierto}
        onCerrar={onCerrar}
        titulo={esEdicion ? "Editar producto" : "Registrar producto"}
        descripcion="Completa los pasos. Los cambios se guardan en este dispositivo."
        ancho="xl"
        bloqueado={guardando}
        pie={
          <>
            <Boton variante="secundario" onClick={onCerrar} disabled={guardando}>Cancelar</Boton>
            {esEdicion ? (
              <Boton onClick={(evento) => guardar(evento, "activo")} cargando={guardando}>Guardar cambios</Boton>
            ) : (
              <>
                <Boton variante="secundario" onClick={() => guardar(null, "almacen")} disabled={guardando}>Registrar en almacén</Boton>
                <Boton onClick={() => guardar(null, "activo")} cargando={guardando}>Registrar en activo</Boton>
              </>
            )}
          </>
        }
      >
        <form onSubmit={guardar} className="space-y-4">
          {error ? <Alerta tipo="error">{error}</Alerta> : null}
          {tasaUsada <= 0 ? (
            <Alerta tipo="advertencia" titulo="Tasa del dólar no disponible">
              Sin la tasa actual no se pueden convertir los precios a bolívares. Actualiza la tasa desde la barra superior.
            </Alerta>
          ) : null}

          <section className="rounded-2xl border border-[var(--borde)] bg-[var(--superficie)] p-4">
            <div className="mb-3 flex items-start gap-3">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--primario-suave)] text-xs font-bold text-[var(--primario-fuerte)]">1</span>
              <div>
                <h3 className="text-sm font-bold">Datos básicos</h3>
                <p className="text-[11px] text-[var(--texto-suave)]">Lo esencial para identificar el producto.</p>
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Campo etiqueta="Nombre del producto" requerido className="sm:col-span-2">
                <Entrada value={formulario.nombre} onChange={(e) => cambiar("nombre", e.target.value)} placeholder="Ej. Pan, Harina de maíz..." maxLength={160} autoFocus required />
              </Campo>
               <Campo etiqueta="Categoría">
                 <Selector value={formulario.categoria} onChange={(e) => cambiarCategoria(e.target.value)}>
                   {CATEGORIAS_SUGERIDAS.map((c) => <option key={c} value={c}>{c}</option>)}
                 </Selector>
                 <p className="mt-1 flex items-center gap-1 text-[10px] text-[var(--texto-suave)]">
                   <Info className="h-3 w-3 text-[var(--primario)] shrink-0" />
                   <span>Las categorías sugieren pesos y variantes, pero tú tienes el control total.</span>
                 </p>
               </Campo>
              <Campo etiqueta="Código de barras (Escáner / POS)" ayuda="Opcional. Escanéalo con cámara o con QR.">
                <div className="flex gap-2">
                  <Entrada value={formulario.codigoBarra} onChange={(e) => cambiar("codigoBarra", e.target.value)} placeholder="Ej. 7591234567890" maxLength={60} className="flex-1 font-mono" />
                  <Boton variante="secundario" onClick={() => setEscanerAbierto(true)} title="Escanear con cámara" className="shrink-0"><Camera className="h-4 w-4" /><span className="hidden sm:inline">Cámara</span></Boton>
                  <Boton variante="secundario" onClick={() => setQrAbierto(true)} title="Conectar escáner móvil (QR)" className="shrink-0"><QrCode className="h-4 w-4 text-[var(--primario)]" /><span className="hidden sm:inline">QR</span></Boton>
                </div>
              </Campo>
              <div className="sm:col-span-2">
                <div className="rounded-xl border border-[var(--borde)] bg-[var(--superficie-2)] p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-semibold">Foto del producto <span className="font-normal text-[var(--texto-suave)]">(opcional)</span></p>
                    {foto ? <Etiqueta variante="exito">Foto lista</Etiqueta> : null}
                  </div>
                  <div className="mt-2 flex flex-col gap-3 sm:flex-row sm:items-center">
                    <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-[var(--borde)] bg-[var(--superficie)]">
                      {foto ? <img src={foto} alt={`Foto de ${formulario.nombre || "producto"}`} className="h-full w-full object-cover" /> : <Camera className="h-6 w-6 text-[var(--texto-tenue)]" />}
                    </div>
                    <div className="flex flex-1 flex-wrap items-start gap-2">
                      <Boton variante="secundario" tamano="sm" disabled={procesandoFoto || guardando} onClick={() => entradaCamara.current?.click()}><Camera className="h-3.5 w-3.5" />Tomar foto</Boton>
                      <Boton variante="secundario" tamano="sm" disabled={procesandoFoto || guardando} onClick={() => entradaGaleria.current?.click()}><ImagePlus className="h-3.5 w-3.5" />Subir</Boton>
                      {foto ? <Boton variante="peligroSuave" tamano="sm" disabled={guardando} onClick={quitarFoto}><Trash2 className="h-3.5 w-3.5" />Quitar</Boton> : null}
                    </div>
                  </div>
                  <p className="mt-2 text-[10px] text-[var(--texto-tenue)]">Se comprime antes de guardarse y se usa en la tienda online.</p>
                  <input ref={entradaCamara} type="file" accept="image/*" capture="environment" className="hidden" onChange={procesarFoto} />
                  <input ref={entradaGaleria} type="file" accept="image/*" className="hidden" onChange={procesarFoto} />
                </div>
              </div>
            </div>

            <div className="mt-4 rounded-2xl border border-[var(--borde)] bg-[var(--superficie-2)] p-4 space-y-3">
              <div className="flex items-start gap-2">
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-[var(--primario)]" />
                <div>
                  <h4 className="text-xs font-bold text-[var(--texto)]">Opcional: SKU, Descripción y Variantes</h4>
                  <p className="text-[11px] text-[var(--texto-suave)]">Define un código interno, notas del producto o activa variantes (ej. tallas, presentaciones, sabores).</p>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <Campo etiqueta="SKU Interno" ayuda="Código único. Se genera automático si lo dejas vacío.">
                  <Entrada value={formulario.sku} onChange={(e) => cambiar("sku", e.target.value)} placeholder={skuPreview} maxLength={60} className="font-mono uppercase" />
                </Campo>
                <Campo etiqueta="Descripción / Notas (opcional)">
                  <Entrada value={formulario.descripcion} onChange={(e) => cambiar("descripcion", e.target.value)} placeholder="Detalles, color, presentación..." maxLength={500} />
                </Campo>
              </div>

              <div className="rounded-xl border border-[var(--borde)] bg-[var(--superficie)] p-3">
                <Interruptor activo={formulario.conVariantes} onCambio={(valor) => setFormulario((anterior) => ({ ...anterior, conVariantes: valor, variantes: valor ? anterior.variantes : [] }))} etiqueta="Este producto tiene variantes" descripcion="Cada variante tendrá su propio SKU, stock y opcionalmente su propio precio de venta." />
                {formulario.conVariantes ? (
                  <div className="mt-3 space-y-2">
                    <p className="text-[10px] text-[var(--texto-tenue)]">Elige una sugerencia según la categoría o crea una variante personalizada.</p>
                    {formulario.variantes.map((variante, indice) => (
                      <div key={variante.id || `nueva-${indice}`} className="grid gap-2 rounded-xl border border-[var(--borde)] bg-[var(--superficie-2)] p-3 sm:grid-cols-[1.3fr_0.7fr_0.8fr_auto]">
                        <div className="space-y-1.5">
                          <Selector value={sugerencias.includes(variante.nombre) ? variante.nombre : "__otro__"} onChange={(e) => { const v = e.target.value; actualizarVariante(indice, "nombre", v === "__otro__" ? "" : v); }}>
                            <optgroup label="Sugerencias">{sugerencias.map((sug) => <option key={sug} value={sug}>{sug}</option>)}</optgroup>
                            <option value="__otro__">Otro (personalizado)</option>
                          </Selector>
                          {!sugerencias.includes(variante.nombre) ? <Entrada value={variante.nombre} onChange={(e) => actualizarVariante(indice, "nombre", e.target.value)} placeholder="Escribe la variante personalizada" maxLength={120} /> : null}
                        </div>
                        <Entrada type="number" min="0" step={formulario.ventaPorPeso ? "0.001" : "1"} value={variante.stock} onChange={(e) => actualizarVariante(indice, "stock", e.target.value)} placeholder={formulario.ventaPorPeso ? `Stock (${UNIDAD_PESO})` : "Stock"} />
                        <Entrada type="number" min="0" step="0.01" value={variante.precioVes} onChange={(e) => actualizarVariante(indice, "precioVes", e.target.value)} placeholder={`Precio Bs.${formulario.ventaPorPeso ? `/${UNIDAD_PESO}` : ""} (opc.)`} />
                        <Boton variante="fantasma" tamano="icono" onClick={() => eliminarVariante(indice)} title="Eliminar variante"><Trash2 className="h-4 w-4 text-[var(--peligro)]" /></Boton>
                        <div className="sm:col-span-4 flex flex-wrap items-center gap-2 text-[10px] text-[var(--texto-tenue)]">
                          <Etiqueta variante="neutra">{variante.sku || "SKU automático"}</Etiqueta>
                          <span>Precio sin override: {formatearVes(venta.ves)} · {formatearUsd(venta.usd)}</span>
                        </div>
                      </div>
                    ))}
                    <Boton variante="secundario" tamano="sm" onClick={agregarVariante}><Plus className="h-3.5 w-3.5" />Agregar variante</Boton>
                  </div>
                ) : null}
              </div>
            </div>
          </section>

          <section className="rounded-2xl border border-[var(--borde)] bg-[var(--superficie)] p-4">
            <div className="mb-3 flex items-start gap-3">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--primario-suave)] text-xs font-bold text-[var(--primario-fuerte)]">2</span>
              <div>
                <h3 className="text-sm font-bold">Presentación e inventario</h3>
                <p className="text-[11px] text-[var(--texto-suave)]">Cómo lo compras y cómo lo vendes. Aquí mismo defines el stock.</p>
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2 rounded-xl border border-[var(--borde)] bg-[var(--superficie-2)] p-3">
                <Interruptor
                  activo={formulario.ventaPorPeso}
                  onCambio={cambiarVentaPorPeso}
                  etiqueta="Se vende por peso (kg)"
                  descripcion={
                    sugierePeso && !formulario.ventaPorPeso
                      ? "Esta categoría suele venderse por peso. Actívalo para vender en gramos o kilogramos."
                      : "El stock y los precios se manejan por kilogramo. El POS permitirá vender gramos o kilos."
                  }
                />
              </div>
              <Campo etiqueta="Presentación" ayuda="Elige cómo manejas este producto.">
                {formulario.ventaPorPeso ? (
                  <div className="rounded-xl border border-[var(--primario)]/25 bg-[var(--primario-suave)] px-3 py-2 text-xs font-semibold text-[var(--primario-fuerte)]">
                    Venta por peso ({UNIDAD_PESO}). Empaques y bultos no aplican.
                  </div>
                ) : (
                  <Selector value={formulario.tipoEmpaque} onChange={(e) => {
                    const v = e.target.value;
                    setFormulario((a) => ({
                      ...a,
                      tipoEmpaque: v,
                      compraBase: (v === "empaque" || v === "bulto") ? "paquete" : "unidad",
                      cantidadEmpaques: v === "empaque" ? (a.cantidadEmpaques || "0") : a.cantidadEmpaques,
                    }));
                  }}>
                    <option value="unidad">Unidad / Detal</option>
                    <option value="empaque">Empaque (compras por paquete, vendes por unidad)</option>
                    <option value="bulto">Bulto / Paquete / Caja (vendes por bulto)</option>
                  </Selector>
                )}
              </Campo>

              {formulario.ventaPorPeso ? (
                <Campo etiqueta={`Stock disponible (${UNIDAD_PESO})`} ayuda="Peso total disponible para vender. Puedes usar decimales.">
                  <Entrada type="number" min="0" step="0.001" value={formulario.conVariantes ? stockVariantes : formulario.stock} onChange={(e) => cambiar("stock", e.target.value)} disabled={formulario.conVariantes} />
                </Campo>
              ) : tipoEmpaque === "unidad" ? (
                <div className="rounded-xl border border-[var(--borde)] bg-[var(--superficie-2)] px-3 py-2.5 text-xs text-[var(--texto-suave)]">Se vende y controla por unidad.</div>
              ) : (
                <Campo etiqueta="Unidades que trae cada paquete/empaque" ayuda="Ej.: un combo de pan trae 12 unidades.">
                  <Entrada type="number" min="1" step="1" value={formulario.unidadesPorBulto} onChange={(e) => cambiar("unidadesPorBulto", e.target.value)} />
                </Campo>
              )}

              {tipoEmpaque === "empaque" ? (
                <Campo etiqueta="Cantidad de empaques/combos que tienes" ayuda="Cuántos paquetes compraste.">
                  <Entrada type="number" min="0" step="1" value={formulario.cantidadEmpaques} onChange={(e) => cambiar("cantidadEmpaques", e.target.value)} />
                </Campo>
              ) : tipoEmpaque === "bulto" ? (
                <Campo etiqueta="Cantidad de bultos/paquetes en stock">
                  <Entrada type="number" min="0" step="1" value={formulario.stock} onChange={(e) => cambiar("stock", e.target.value)} disabled={formulario.conVariantes} />
                </Campo>
              ) : (
                <Campo etiqueta="Stock disponible (unidades)" ayuda="Cuántas unidades tienes para vender.">
                  <Entrada type="number" min="0" step="1" value={formulario.conVariantes ? stockVariantes : formulario.stock} onChange={(e) => cambiar("stock", e.target.value)} disabled={formulario.conVariantes} />
                </Campo>
              )}

              <Campo
                etiqueta={`Stock mínimo para alerta (${formulario.ventaPorPeso ? UNIDAD_PESO : "unidades"})`}
                ayuda={formulario.ventaPorPeso ? "Te avisamos cuando el peso disponible baje de este valor." : "Te avisamos cuando baje de este número (en unidades)."}
              >
                <Entrada type="number" min="0" step={formulario.ventaPorPeso ? "0.001" : "1"} value={formulario.stockMinimo} onChange={(e) => cambiar("stockMinimo", e.target.value)} />
              </Campo>

              {formulario.ventaPorPeso && formulario.conVariantes ? (
                <div className="sm:col-span-2 rounded-xl border border-[var(--primario)]/25 bg-[var(--primario-suave)] px-3 py-2.5 text-xs text-[var(--primario-fuerte)]">
                  El stock por variante se escribe en {UNIDAD_PESO} y puede usar decimales.
                </div>
              ) : null}

              {tipoEmpaque === "bulto" ? (
                <Campo etiqueta="¿Cómo lo vendes?">
                  <Selector value={formulario.modoVentaBulto} onChange={(e) => cambiar("modoVentaBulto", e.target.value)}>
                    <option value="bulto">Por paquete/bulto completo</option>
                    <option value="unidad">Por unidad suelta</option>
                  </Selector>
                </Campo>
              ) : null}
            </div>

            {esEmpaque ? (
              <div className="mt-3 rounded-xl border border-[var(--primario)]/25 bg-[var(--primario-suave)] px-3 py-2.5 text-xs text-[var(--primario-fuerte)]">
                <span className="font-semibold">Total en inventario: {formatearNumero(totalUnidadesInventario)} unidades</span> disponibles para vender
                {tipoEmpaque === "empaque" ? ` (${formatearNumero(cantidadEmpaques)} empaque(s) × ${formatearNumero(unidadesPorEmpaque)} uds.)` : ` (${formatearNumero(limpiarNumero(formulario.stock,0))} bulto(s) × ${formatearNumero(unidadesPorEmpaque)} uds.)`}.
                {tipoEmpaque === "empaque" ? " Se venderá por unidad." : (formulario.modoVentaBulto === "unidad" ? " Se venderá por unidad suelta." : " Se venderá por paquete completo.")}
              </div>
            ) : (
              <div className="mt-3 rounded-xl border border-[var(--borde)] bg-[var(--superficie-2)] px-3 py-2.5 text-xs text-[var(--texto-suave)]">
                <span className="font-semibold text-[var(--texto)]">Total en inventario: {formatearNumero(totalParaMostrar)} unidades</span> disponibles para vender.
              </div>
            )}
          </section>

          <section className="rounded-2xl border border-[var(--borde)] bg-[var(--superficie)] p-4">
            <div className="mb-3 flex items-start gap-3">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--primario-suave)] text-xs font-bold text-[var(--primario-fuerte)]">3</span>
              <div>
                <h3 className="text-sm font-bold">Precios y ganancia</h3>
                <p className="text-[11px] text-[var(--texto-suave)]">Calcula cuánto ganaste. Puedes ajustar por % o por precio final.</p>
              </div>
            </div>

            <div className="grid gap-4 lg:grid-cols-2">
              <div className="rounded-2xl border border-[var(--borde)] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-xs font-bold uppercase tracking-wide text-[var(--texto-suave)]">Costo de compra</h4>
                  <div className="flex items-center gap-2">
            {formulario.ventaPorPeso ? (
              <div className="mt-3 rounded-xl border border-[var(--primario)]/25 bg-[var(--primario-suave)] px-3 py-2.5 text-xs text-[var(--primario-fuerte)]">
                <span className="font-semibold">Total en inventario: {formatearPeso(totalUnidadesInventario)}</span> disponibles para vender por peso.
                {formulario.conVariantes ? " La suma incluye todas las variantes." : ""}
              </div>
            ) : esEmpaque ? (
                      <Selector className="w-auto py-1 text-xs" value={formulario.compraBase} onChange={(e) => {
                        const base = e.target.value;
                        setFormulario((a) => {
                          const next = { ...a, compraBase: base };
                          // recalcular venta si modo %
                          if ((next.modoGanancia||'porcentaje')==='porcentaje') {
                            const baseIn = calcularPrecioDual(next.compraValor, next.monedaCompra, tasaUsada);
                            const unitVes = (esEmpaque && base==='paquete' && unidadesPorEmpaque>0) ? (baseIn.ves/unidadesPorEmpaque) : baseIn.ves;
                            const nVes = redondear(unitVes * (1 + limpiarNumero(next.gananciaPct,0)/100), 2);
                            const nUsd = tasaUsada>0 ? redondear(nVes/tasaUsada,4) : 0;
                            next.ventaValor = String(next.monedaVenta==='USD'?nUsd:nVes);
                          }
                          return next;
                        });
                      }}>
                        <option value="paquete">Por paquete completo</option>
                        <option value="unidad">Por unidad</option>
                      </Selector>
                    ) : null}
                    <Selector className="w-auto py-1 text-xs" value={formulario.monedaCompra} onChange={(e) => cambiar("monedaCompra", e.target.value)}>
                      {MONEDAS.map((m) => <option key={m.valor} value={m.valor}>{m.valor}</option>)}
                    </Selector>
                  </div>
                </div>
                <p className="mt-1 text-[10px] text-[var(--texto-tenue)]">{esEmpaque && formulario.compraBase === 'paquete' ? 'Escribe lo que pagaste por el paquete completo (ej. 300 por 12 panes).' : formulario.ventaPorPeso ? `Escribe lo que pagaste por cada ${UNIDAD_PESO}.` : 'Escribe lo que pagaste por cada unidad.'}</p>
                <div className="mt-3">
                  <Entrada type="number" min="0" step="0.01" value={formulario.compraValor} onChange={(e) => cambiarCompraValor(e.target.value)} placeholder="0.00" />
                </div>
                <div className="mt-2 space-y-1 rounded-lg bg-[var(--superficie-2)] px-3 py-2 text-xs">
                  <div className="flex items-center justify-between"><span className="text-[var(--texto-suave)]">Costo unitario real</span><span className="font-semibold">{formatearVes(compra.ves)} · {formatearUsd(compra.usd)}</span></div>
                  {esEmpaque && formulario.compraBase === 'paquete' ? <p className="text-[10px] text-[var(--texto-tenue)]">Se dividió el costo del paquete entre {unidadesPorEmpaque} unidades.</p> : null}
                </div>
              </div>

              <div className="rounded-2xl border border-[var(--borde)] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-xs font-bold uppercase tracking-wide text-[var(--texto-suave)]">Ganancia y precio de venta</h4>
                  <Selector className="w-auto py-1 text-xs" value={formulario.monedaVenta} onChange={(e) => cambiar("monedaVenta", e.target.value)}>
                    {MONEDAS.map((m) => <option key={m.valor} value={m.valor}>{m.valor}</option>)}
                  </Selector>
                </div>

                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <Campo etiqueta="Ganancia" ayuda="Elige % o monto fijo.">
                    <div className="flex gap-2">
                      <Entrada type="number" min="0" step="0.01" value={modoGanancia === 'porcentaje' ? formulario.gananciaPct : String(redondear((venta.ves - compra.ves),2))} onChange={(e) => {
                        if (modoGanancia === 'porcentaje') { cambiarGananciaPct(e.target.value); }
                        else {
                          const monto = limpiarNumero(e.target.value, 0);
                          const nVes = redondear(compra.ves + monto, 2);
                          const nUsd = tasaUsada>0 ? redondear(nVes/tasaUsada,4): redondear(compra.usd + (monto/(tasaUsada||1)),4);
                          const vStr = String(formulario.monedaVenta === 'USD' ? nUsd : nVes);
                          const pct = compra.usd>0 ? ((nUsd-compra.usd)/compra.usd)*100 : (compra.ves>0?((nVes-compra.ves)/compra.ves)*100:0);
                          setFormulario((a)=>({...a, ventaValor: vStr, gananciaPct: String(redondear(pct,2))}));
                        }
                      }} placeholder={modoGanancia==='porcentaje' ? '30' : '0.00'} />
                      <Selector className="w-28 py-1 text-xs" value={modoGanancia} onChange={(e)=>cambiarModoGanancia(e.target.value)}>
                        <option value="porcentaje">%</option>
                        <option value="manual">Bs. fijo</option>
                      </Selector>
                    </div>
                  </Campo>
                  <Campo etiqueta={`Precio de venta (${formulario.ventaPorPeso ? `por ${UNIDAD_PESO}` : "por unidad"})`} ayuda="Si lo editas, se recalcula la ganancia.">
                    <Entrada type="number" min="0" step="0.01" value={modoGanancia === 'porcentaje' ? String(formulario.monedaVenta === 'USD' ? ventaCalculadaUsd : ventaCalculadaVes) : formulario.ventaValor} onChange={(e) => { if (modoGanancia === 'porcentaje') { setFormulario((a)=>({...a, modoGanancia:'manual', ventaValor: e.target.value, gananciaPct: String(redondear(((calcularPrecioDual(e.target.value,a.monedaVenta,tasaUsada).usd - compra.usd)/(compra.usd||1))*100,2))})); } else { cambiarVentaValor(e.target.value); } }} placeholder="0.00" />
                  </Campo>
                </div>

                <div className="mt-3">
                  <p className="mb-1 text-[11px] font-semibold text-[var(--texto-suave)]">Ganancia rápida %:</p>
                  <div className="flex flex-wrap gap-1.5">
                    {[5, 10, 15, 20, 25, 30, 35, 40, 50].map((pct) => {
                      const esSeleccionado = modoGanancia === "porcentaje" && Number(formulario.gananciaPct) === pct;
                      return (
                        <button
                          key={pct}
                          type="button"
                          onClick={() => {
                            if (modoGanancia !== "porcentaje") {
                              setFormulario((prev) => ({ ...prev, modoGanancia: "porcentaje" }));
                            }
                            cambiarGananciaPct(String(pct));
                          }}
                          className={[
                            "rounded-lg px-2.5 py-1 text-xs font-semibold transition border",
                            esSeleccionado
                              ? "border-[var(--primario)] bg-[var(--primario)] text-white shadow-sm"
                              : "border-[var(--borde)] bg-[var(--superficie-2)] text-[var(--texto)] hover:border-[var(--primario)]/50 hover:bg-[var(--primario-suave)] hover:text-[var(--primario)]",
                          ].join(" ")}
                        >
                          +{pct}%
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="mt-2 flex items-center justify-between rounded-lg bg-[var(--superficie-2)] px-3 py-2 text-xs">
                  <span className="text-[var(--texto-suave)]">Equivalente venta</span>
                  <span className="font-semibold">{formatearVes(venta.ves)} · {formatearUsd(venta.usd)}</span>
                </div>
              </div>
            </div>

            <div className="mt-3 grid gap-3 rounded-2xl border border-[var(--primario)]/25 bg-[var(--primario-suave)] p-4 sm:grid-cols-3">
              <div>
                <p className="text-[10px] uppercase tracking-wide text-[var(--primario-fuerte)]/70">Ganancia por {formulario.ventaPorPeso ? UNIDAD_PESO : "unidad"}</p>
                <p className="mt-0.5 text-lg font-bold text-[var(--primario-fuerte)]">{formatearVes(ganancia.gananciaVes)}</p>
                <p className="text-[11px] text-[var(--primario-fuerte)]/70">{formatearUsd(ganancia.gananciaUsd)}</p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-wide text-[var(--primario-fuerte)]/70">Margen</p>
                <p className="mt-0.5 text-lg font-bold text-[var(--primario-fuerte)]">{formatearPorcentaje(modoGanancia === 'porcentaje' ? limpiarNumero(formulario.gananciaPct,0) : pctDerivado)}</p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-wide text-[var(--primario-fuerte)]/70">Tasa de seguridad</p>
                <p className="mt-0.5 text-sm font-bold text-[var(--primario-fuerte)]">{tasaUsada > 0 ? formatearVes(tasaUsada) : "No disponible"}</p>
              </div>
            </div>

            <div className="mt-3 rounded-2xl border border-[var(--primario)]/25 bg-[var(--primario-suave)] p-4">
              <p className="text-[10px] uppercase tracking-wide text-[var(--primario-fuerte)]/70">Precio final al cliente</p>
              <p className="mt-0.5 text-lg font-bold text-[var(--primario-fuerte)]">{formatearVes(totalAVenderFinalVes)}</p>
              <p className="text-[11px] text-[var(--primario-fuerte)]/70">{formatearUsd(totalAVenderFinalUsd)}</p>
              {ivaProductoActivo ? (
                <p className="mt-2 text-[11px] font-semibold text-[var(--primario-fuerte)]">
                  Base {formatearVes(totalAVenderVes)} + IVA {porcentajeIva}% (Bs. {formatearVes(totalConIVAVes)}).
                </p>
              ) : (
                <p className="mt-2 text-[11px] text-[var(--primario-fuerte)]/70">
                  {ivaActivo ? "Producto exento: no se suma IVA." : "El IVA global está desactivado."}
                </p>
              )}
            </div>
          </section>

          <section className="rounded-2xl border border-[var(--borde)] bg-[var(--superficie)] p-4">
            <div className="mb-3 flex items-start gap-3">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--primario-suave)] text-xs font-bold text-[var(--primario-fuerte)]">4</span>
              <div>
                <h3 className="text-sm font-bold">Configuración de venta</h3>
                <p className="text-[11px] text-[var(--texto-suave)]">Define cómo se muestra y se vende este producto.</p>
              </div>
            </div>
            <div className="space-y-3">
              <div className="rounded-xl border border-[var(--borde)] p-3">
                <Interruptor activo={formulario.activo} onCambio={(valor) => cambiar("activo", valor)} etiqueta="Producto activo" descripcion="Los productos inactivos no aparecen en el punto de venta." />
              </div>
              <div className="rounded-xl border border-[var(--borde)] p-3">
                <Interruptor activo={formulario.visibleTienda} onCambio={(valor) => cambiar("visibleTienda", valor)} etiqueta="Mostrar en tienda online" descripcion="Permite que este producto sea visible en la tienda online." />
              </div>
              {ivaActivo ? (
                <div className="rounded-xl border border-[var(--borde)] p-3">
                  <Interruptor
                    activo={formulario.aplicaIva !== false}
                    onCambio={(valor) => cambiar("aplicaIva", valor)}
                    etiqueta={`Producto gravado con IVA (${porcentajeIva}%)`}
                    descripcion="Si lo desactivas, este producto se venderá como exento y no sumará IVA al cobrar."
                  />
                </div>
              ) : null}
              <div className="rounded-xl border border-[var(--borde)] p-3">
                <Interruptor activo={formulario.ofertaActiva} onCambio={(valor) => cambiar("ofertaActiva", valor)} etiqueta="Activar oferta por cantidad" descripcion="Si el cliente compra cierta cantidad, se aplica un descuento automático en el POS." />
                {formulario.ofertaActiva ? (
                  <div className="mt-4 grid gap-3 sm:grid-cols-2">
                    <Campo etiqueta={`A partir de (${formulario.ventaPorPeso ? UNIDAD_PESO : "cantidad"})`}>
                      <Entrada type="number" min={formulario.ventaPorPeso ? "0.001" : "1"} step={formulario.ventaPorPeso ? "0.001" : "1"} value={formulario.ofertaCantidad} onChange={(e) => cambiar("ofertaCantidad", e.target.value)} />
                    </Campo>
                    <Campo etiqueta="Descuento (%)">
                      <Entrada type="number" min="1" max="100" step="1" value={formulario.ofertaDescuento} onChange={(e) => cambiar("ofertaDescuento", e.target.value)} />
                    </Campo>
                    <p className="text-[11px] text-[var(--texto-suave)] sm:col-span-2">Ejemplo: a partir de {formulario.ofertaCantidad || 0} {formulario.ventaPorPeso ? UNIDAD_PESO : tipoEmpaque === "bulto" ? "bultos" : "unidades"}, se descuenta {formulario.ofertaDescuento || 0}%.</p>
                  </div>
                ) : null}
              </div>
            </div>
          </section>
        </form>
      </Modal>

      <ModalEscanerCamara abierto={escanerAbierto} onCerrar={() => setEscanerAbierto(false)} onScan={(codigo) => { aplicarCodigoEscaneado(codigo); setEscanerAbierto(false); }} />
      <ModalEmparejamientoQR abierto={qrAbierto} onCerrar={() => setQrAbierto(false)} onScan={aplicarCodigoEscaneado} cerrarAlEscanear={false} modo="inventario" />
    </>
  );
}
