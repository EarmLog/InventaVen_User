import { db } from "./baseDatos";
import {
  SECUENCIAS,
  CLAVES_AJUSTES,
  TIPOS_PAGO,
  TIPOS_ERROR_VENTA,
  ORIGENES_DEUDA,
  PORCENTAJE_IVA,
  UNIDAD_PESO,
} from "@/lib/utilidades/constantes";
import {
  generarId,
  limpiarNumero,
  limpiarTexto,
  redondear,
} from "@/lib/utilidades/formato";
import {
  baseSku,
  construirSkuVariante,
  numeracionCorrelativa,
} from "@/lib/utilidades/sku";
import {
  calcularDescuentoOferta,
  calcularGanancia,
  precioUnitarioVariante,
} from "@/lib/utilidades/precios";
import { construirComprobanteFiscal } from "@/lib/utilidades/fiscalidad";
import { recalcularTotalesVenta } from "@/lib/utilidades/ventas";
import {
  calcularIvaLinea,
  productoAplicaIva,
  resumirIvaLineas,
} from "@/lib/utilidades/iva";

function validarBaseDatos() {
  if (!db) throw new Error("La base de datos no está disponible.");
  return db;
}

const METODOS_CON_CARGO_PUNTO = new Set(["tarjeta", "biopago"]);

function normalizarSku(valor) {
  return String(valor || "")
    .trim()
    .toUpperCase()
    .replace(/\s+/g, "-")
    .slice(0, 60);
}

export async function obtenerAjustes() {
  if (!db) return {};
  const filas = await db.ajustes.toArray();
  return filas.reduce((acumulado, fila) => {
    acumulado[fila.clave] = fila.valor;
    return acumulado;
  }, {});
}

function notificarAjustesLocales(cambios) {
  if (typeof window === "undefined" || !Object.keys(cambios).length) return;
  window.dispatchEvent(
    new CustomEvent("inventaven-configuracion-local", { detail: { cambios } })
  );
}

export async function guardarAjuste(clave, valor) {
  if (!db) return;
  await db.ajustes.put({ clave, valor, actualizadoEn: new Date().toISOString() });
  notificarAjustesLocales({ [clave]: valor });
}

export async function guardarAjustes(objeto) {
  if (!db) return;
  const actualizadoEn = new Date().toISOString();
  const filas = Object.entries(objeto).map(([clave, valor]) => ({
    clave,
    valor,
    actualizadoEn,
  }));
  await db.ajustes.bulkPut(filas);
  notificarAjustesLocales(objeto);
}

async function siguienteSecuenciaEnTransaccion(nombre, longitud) {
  const actual = await db.secuencias.get(nombre);
  const siguiente = Number(actual?.valor || 0) + 1;
  await db.secuencias.put({ nombre, valor: siguiente });
  return { valor: siguiente, codigo: numeracionCorrelativa(siguiente, longitud) };
}

export async function previsualizarSiguienteSku(nombre) {
  const base = db ? await db.secuencias.get(SECUENCIAS.PRODUCTOS) : null;
  const siguiente = Number(base?.valor || 0) + 1;
  return `${baseSku(nombre)}-${numeracionCorrelativa(siguiente, 3)}`;
}

export async function previsualizarSiguienteFactura() {
  const base = db ? await db.secuencias.get(SECUENCIAS.FACTURAS) : null;
  const siguiente = Number(base?.valor || 0) + 1;
  return `FAC-${numeracionCorrelativa(siguiente, 6)}`;
}

export async function listarProductos() {
  if (!db) return [];
  return db.productos.orderBy("creadoEn").reverse().toArray();
}

export async function obtenerProducto(id) {
  if (!db) return null;
  return db.productos.get(id);
}

function normalizarVariantes(producto, existentes) {
  const variantes = Array.isArray(producto.variantes) ? producto.variantes : [];
  const usados = existentes.map((variante) => variante.sku);
  return variantes
    .map((variante) => {
      const nombre = limpiarTexto(variante.nombre, 120);
      if (!nombre) return null;
      const sku = variante.sku || construirSkuVariante(producto.sku, nombre, usados);
      usados.push(sku);
      return {
        id: variante.id || generarId(),
        nombre,
        sku,
        stock: redondear(Math.max(0, limpiarNumero(variante.stock, 0)), 3),
        stockAlmacen: redondear(
          Math.max(0, limpiarNumero(variante.stockAlmacen, 0)),
          3
        ),
        precioVentaUsd: Math.max(0, limpiarNumero(variante.precioVentaUsd, 0)),
        precioVentaVes: Math.max(0, limpiarNumero(variante.precioVentaVes, 0)),
        activo: variante.activo !== false,
        creadoEn: variante.creadoEn || new Date().toISOString(),
        actualizadoEn: new Date().toISOString(),
      };
    })
    .filter(Boolean);
}

export async function guardarProducto(datos) {
  validarBaseDatos();
  const ahora = new Date().toISOString();
  const nombre = limpiarTexto(datos.nombre, 160);
  if (!nombre) throw new Error("El nombre del producto es obligatorio.");

  const productoGuardado = await db.transaction(
    "rw",
    db.productos,
    db.secuencias,
    async () => {
      const existente = datos.id ? await db.productos.get(datos.id) : null;
      const id = datos.id || generarId();
      const skuSolicitado = normalizarSku(datos.sku);
      let sku = existente?.sku;

      if (skuSolicitado && skuSolicitado !== sku) {
        const duplicado = await db.productos.where("sku").equals(skuSolicitado).first();
        if (duplicado && duplicado.id !== id) {
          throw new Error(
            `El código "${skuSolicitado}" ya está registrado en "${duplicado.nombre}".`
          );
        }
        sku = skuSolicitado;
      }

      if (!sku) {
        const { codigo } = await siguienteSecuenciaEnTransaccion(
          SECUENCIAS.PRODUCTOS,
          3
        );
        sku = `${baseSku(nombre)}-${codigo}`;
      }

      const tasaUsd = Math.max(0, limpiarNumero(datos.tasaUsd, 0));
      const ventaPorPeso = Boolean(datos.ventaPorPeso);
      let precioCompraUsd = Math.max(0, limpiarNumero(datos.precioCompraUsd, 0));
      let precioCompraVes = Math.max(0, limpiarNumero(datos.precioCompraVes, 0));
      let precioVentaUsd = Math.max(0, limpiarNumero(datos.precioVentaUsd, 0));
      let precioVentaVes = Math.max(0, limpiarNumero(datos.precioVentaVes, 0));

      if (!precioCompraUsd && precioCompraVes && tasaUsd > 0) {
        precioCompraUsd = redondear(precioCompraVes / tasaUsd, 4);
      }
      if (!precioCompraVes && precioCompraUsd && tasaUsd > 0) {
        precioCompraVes = redondear(precioCompraUsd * tasaUsd);
      }
      if (!precioVentaUsd && precioVentaVes && tasaUsd > 0) {
        precioVentaUsd = redondear(precioVentaVes / tasaUsd, 4);
      }
      if (!precioVentaVes && precioVentaUsd && tasaUsd > 0) {
        precioVentaVes = redondear(precioVentaUsd * tasaUsd);
      }

      if (!precioVentaUsd || !precioVentaVes) {
        throw new Error("Debes indicar un precio de venta válido.");
      }

      const productoBase = {
        ...existente,
        ...datos,
        id,
        sku,
        nombre,
        descripcion: limpiarTexto(datos.descripcion, 500),
        categoria: limpiarTexto(datos.categoria, 80) || "Otros",
        ventaPorPeso,
        tipoEmpaque: ventaPorPeso
          ? "unidad"
          : datos.tipoEmpaque === "bulto"
            ? "bulto"
            : datos.tipoEmpaque === "empaque"
              ? "empaque"
              : "unidad",
        unidadesPorBulto:
          !ventaPorPeso &&
          (datos.tipoEmpaque === "bulto" || datos.tipoEmpaque === "empaque")
            ? Math.max(1, Math.round(limpiarNumero(datos.unidadesPorBulto, 1)))
            : 1,
        precioCompraUsd,
        precioCompraVes,
        precioVentaUsd,
        precioVentaVes,
        tasaUsd,
        stockMinimo: redondear(
          Math.max(0, limpiarNumero(datos.stockMinimo, 0)),
          3
        ),
        activo: datos.activo !== false,
        aplicaIva: datos.aplicaIva !== false,
        visibleTienda: Boolean(datos.visibleTienda),
        imagenRuta: datos.imagenRuta ?? existente?.imagenRuta ?? null,
        imagenToken: datos.imagenToken ?? existente?.imagenToken ?? null,
        ofertaActiva: Boolean(datos.ofertaActiva),
        ofertaCantidad: ventaPorPeso
          ? Math.max(0.001, redondear(limpiarNumero(datos.ofertaCantidad, 1), 3))
          : Math.max(1, Math.round(limpiarNumero(datos.ofertaCantidad, 1))),
        ofertaDescuento: Math.min(
          100,
          Math.max(0, limpiarNumero(datos.ofertaDescuento, 0))
        ),
        creadoEn: existente?.creadoEn || ahora,
        actualizadoEn: ahora,
        fechaRenovacion: existente?.fechaRenovacion || ahora,
        proveedorId: datos.proveedorId || null,
        proveedorNombre: datos.proveedorNombre || null,
      };

      const variantes = normalizarVariantes(productoBase, existente?.variantes || []);
      productoBase.variantes = variantes;
      productoBase.stock =
        variantes.length > 0
          ? redondear(
              variantes.reduce((total, variante) => total + variante.stock, 0),
              3
            )
          : redondear(Math.max(0, limpiarNumero(datos.stock, 0)), 3);
      productoBase.stockAlmacen =
        variantes.length > 0
          ? redondear(
              variantes.reduce(
                (total, variante) => total + (Number(variante.stockAlmacen) || 0),
                0
              ),
              3
            )
          : redondear(
              Math.max(
                0,
                limpiarNumero(datos.stockAlmacen, existente?.stockAlmacen ?? 0)
              ),
              3
            );

      await db.productos.put(productoBase);
      return productoBase;
    }
  );

  await registrarAuditoriaSegura({
    accion: datos.id ? "editar_producto" : "crear_producto",
    entidad: "producto",
    entidadId: productoGuardado.id,
    detalle: `${productoGuardado.nombre} (${productoGuardado.sku}).`,
  });
  return productoGuardado;
}

export async function eliminarProducto(id) {
  validarBaseDatos();
  const producto = await db.productos.get(id);
  await db.productos.delete(id);
  await registrarAuditoriaSegura({
    accion: "eliminar_producto",
    entidad: "producto",
    entidadId: id,
    detalle: producto ? `${producto.nombre} (${producto.sku}).` : "Producto eliminado.",
  });
}

export async function renovarStock({
  productoId,
  varianteId = null,
  cantidad,
  precioCompraUsd = null,
  precioCompraVes = null,
  tasaUsd = 0,
  destino = "activo",
  aplicarIvaCompra = false,
  porcentajeIvaCompra = PORCENTAJE_IVA,
  costoIncluyeIva = false,
}) {
  validarBaseDatos();
  const cantidadNumero = Number(cantidad);
  if (!Number.isFinite(cantidadNumero) || cantidadNumero <= 0) {
    throw new Error("La cantidad a renovar debe ser mayor a cero.");
  }
  const haciaAlmacen = destino === "almacen";
  const ajusteIva = await db.ajustes.get(CLAVES_AJUSTES.IVA_ACTIVO);
  const ivaGlobalActivo = ajusteIva?.valor === true;
  const tasaCompra =
    ivaGlobalActivo && aplicarIvaCompra
      ? Math.min(100, Math.max(0, Number(porcentajeIvaCompra) || 0))
      : 0;
  const factorIva = 1 + tasaCompra / 100;

  const productoRenovado = await db.transaction(
    "rw",
    db.productos,
    db.movimientos,
    db.compras,
    async () => {
      const producto = await db.productos.get(productoId);
      if (!producto) throw new Error("El producto no existe.");
      const ahora = new Date().toISOString();

      if (varianteId) {
        const variantes = (producto.variantes || []).map((variante) =>
          variante.id === varianteId
            ? {
                ...variante,
                [haciaAlmacen ? "stockAlmacen" : "stock"]: redondear(
                  (Number(variante[haciaAlmacen ? "stockAlmacen" : "stock"]) || 0) +
                    cantidadNumero,
                  3
                ),
                actualizadoEn: ahora,
              }
            : variante
        );
        producto.variantes = variantes;
        producto.stock = redondear(
          variantes.reduce((total, variante) => total + (Number(variante.stock) || 0), 0),
          3
        );
        producto.stockAlmacen = redondear(
          variantes.reduce(
            (total, variante) => total + (Number(variante.stockAlmacen) || 0),
            0
          ),
          3
        );
      } else if (haciaAlmacen) {
        producto.stockAlmacen = redondear(
          (Number(producto.stockAlmacen) || 0) + cantidadNumero,
          3
        );
      } else {
        producto.stock = redondear(Number(producto.stock || 0) + cantidadNumero, 3);
      }

      const tasa = Number(tasaUsd) || Number(producto.tasaUsd) || 0;
      const compraUsdIngresada = Number(precioCompraUsd);
      const compraVesIngresada = Number(precioCompraVes);
      const tieneCompraUsd =
        Number.isFinite(compraUsdIngresada) && compraUsdIngresada > 0;
      const tieneCompraVes =
        Number.isFinite(compraVesIngresada) && compraVesIngresada > 0;
      let compraBaseUsd = tieneCompraUsd ? compraUsdIngresada : null;
      let compraBaseVes = tieneCompraVes ? compraVesIngresada : null;

      if (costoIncluyeIva && tasaCompra > 0) {
        if (compraBaseUsd !== null) compraBaseUsd = compraBaseUsd / factorIva;
        if (compraBaseVes !== null) compraBaseVes = compraBaseVes / factorIva;
      }

      if (compraBaseUsd !== null) {
        const costoBaseUsd = redondear(compraBaseUsd, 4);
        producto.precioCompraUsd = costoBaseUsd;
        producto.precioCompraVes =
          tasa > 0
            ? redondear(costoBaseUsd * tasa)
            : compraBaseVes !== null
              ? redondear(compraBaseVes)
              : producto.precioCompraVes;
        compraBaseUsd = costoBaseUsd;
        if (compraBaseVes === null && tasa > 0) {
          compraBaseVes = redondear(costoBaseUsd * tasa);
        }
      } else if (compraBaseVes !== null) {
        const costoBaseVes = redondear(compraBaseVes);
        producto.precioCompraVes = costoBaseVes;
        producto.precioCompraUsd =
          tasa > 0
            ? redondear(costoBaseVes / tasa, 4)
            : producto.precioCompraUsd;
        compraBaseVes = costoBaseVes;
        if (compraBaseUsd === null && tasa > 0) {
          compraBaseUsd = redondear(costoBaseVes / tasa, 4);
        }
      }
      if (tasa > 0) producto.tasaUsd = tasa;
      producto.fechaRenovacion = ahora;
      producto.actualizadoEn = ahora;

      await db.productos.put(producto);
      await db.movimientos.add({
        id: generarId(),
        productoId,
        varianteId,
        tipo: "renovacion",
        destino: haciaAlmacen ? "almacen" : "activo",
        cantidad: cantidadNumero,
        fecha: ahora,
      });

      if (compraBaseUsd !== null || compraBaseVes !== null) {
        const costoUnitarioBaseUsd = redondear(compraBaseUsd ?? 0, 4);
        const costoUnitarioBaseVes = redondear(compraBaseVes ?? 0);
        const baseImponibleUsd = redondear(costoUnitarioBaseUsd * cantidadNumero);
        const baseImponibleVes = redondear(costoUnitarioBaseVes * cantidadNumero);
        const ivaCompraUsd = redondear((baseImponibleUsd * tasaCompra) / 100);
        const ivaCompraVes = redondear((baseImponibleVes * tasaCompra) / 100);
        const totalCompraUsd = redondear(baseImponibleUsd + ivaCompraUsd);
        const totalCompraVes = redondear(baseImponibleVes + ivaCompraVes);
        await db.compras.put({
          id: generarId(),
          fecha: ahora,
          tipo: "compra",
          estado: "registrada",
          productoId,
          varianteId,
          productoNombre: producto.nombre,
          cantidad: cantidadNumero,
          precioCompraUsd: costoUnitarioBaseUsd,
          precioCompraVes: costoUnitarioBaseVes,
          baseImponibleUsd,
          baseImponibleVes,
          ivaUsd: ivaCompraUsd,
          ivaVes: ivaCompraVes,
          totalUsd: totalCompraUsd,
          totalVes: totalCompraVes,
          porcentajeIva: tasaCompra,
          ivaActivo: tasaCompra > 0,
          costoIncluyeIva: Boolean(costoIncluyeIva && tasaCompra > 0),
          igtfUsd: 0,
          igtfVes: 0,
          retencionesUsd: 0,
          retencionesVes: 0,
          proveedorId: producto.proveedorId || null,
          proveedorNombre: producto.proveedorNombre || null,
          creadoEn: ahora,
          updatedAt: ahora,
        });
      }
      return producto;
    }
  );

  await registrarAuditoriaSegura({
    accion: "renovar_stock",
    entidad: "producto",
    entidadId: productoId,
    detalle: `${productoRenovado?.nombre || "Producto"}: +${cantidadNumero}${
      varianteId ? " en variante" : ""
    }${haciaAlmacen ? " (almacén)" : ""}.`,
  });
  return productoRenovado;
}

// Mueve stock entre el área activa (la que vende el POS) y el almacén.
export async function trasladarStock({
  productoId,
  varianteId = null,
  cantidad,
  desde = "almacen",
  hacia = "activo",
}) {
  validarBaseDatos();
  const cantidadNumero = Number(cantidad);
  if (!Number.isFinite(cantidadNumero) || cantidadNumero <= 0) {
    throw new Error("La cantidad a trasladar debe ser mayor a cero.");
  }
  if (desde === hacia) {
    throw new Error("El origen y el destino del traslado deben ser diferentes.");
  }
  const campoDesde = desde === "almacen" ? "stockAlmacen" : "stock";
  const campoHacia = hacia === "almacen" ? "stockAlmacen" : "stock";
  const etiquetaOrigen = desde === "almacen" ? "el almacén" : "el activo";
  const ahora = new Date().toISOString();

  const productoTrasladado = await db.transaction(
    "rw",
    db.productos,
    db.movimientos,
    async () => {
      const producto = await db.productos.get(productoId);
      if (!producto) throw new Error("El producto no existe.");

      if (varianteId) {
        const variantes = (producto.variantes || []).map((variante) => {
          if (variante.id !== varianteId) return variante;
          const disponible = Number(variante[campoDesde]) || 0;
          if (disponible < cantidadNumero) {
            throw new Error(
              `No hay suficiente stock en ${etiquetaOrigen} de la variante "${variante.nombre}".`
            );
          }
          return {
            ...variante,
            [campoDesde]: redondear(disponible - cantidadNumero, 3),
            [campoHacia]:
              (Number(variante[campoHacia]) || 0) + cantidadNumero,
            actualizadoEn: ahora,
          };
        });
        producto.variantes = variantes;
        producto.stock = redondear(
          variantes.reduce((total, variante) => total + (Number(variante.stock) || 0), 0),
          3
        );
        producto.stockAlmacen = redondear(
          variantes.reduce(
            (total, variante) => total + (Number(variante.stockAlmacen) || 0),
            0
          ),
          3
        );
      } else {
        const disponible = Number(producto[campoDesde]) || 0;
        if (disponible < cantidadNumero) {
          throw new Error(`No hay suficiente stock en ${etiquetaOrigen}.`);
        }
        producto[campoDesde] = redondear(disponible - cantidadNumero, 3);
        producto[campoHacia] = redondear(
          (Number(producto[campoHacia]) || 0) + cantidadNumero,
          3
        );
      }

      producto.actualizadoEn = ahora;
      await db.productos.put(producto);
      await db.movimientos.add({
        id: generarId(),
        productoId,
        varianteId,
        tipo: "traslado",
        desde,
        hacia,
        cantidad: cantidadNumero,
        fecha: ahora,
      });
      return producto;
    }
  );

  await registrarAuditoriaSegura({
    accion: "trasladar_stock",
    entidad: "producto",
    entidadId: productoId,
    detalle: `${productoTrasladado?.nombre || "Producto"}: ${cantidadNumero} de ${
      desde === "almacen" ? "almacén" : "activo"
    } a ${hacia === "almacen" ? "almacén" : "activo"}${varianteId ? " (variante)" : ""}.`,
  });
  return productoTrasladado;
}

export async function trasladarTodoStock({
  productoId,
  desde = "almacen",
  hacia = "activo",
}) {
  validarBaseDatos();
  if (desde === hacia) {
    throw new Error("El origen y el destino del traslado deben ser diferentes.");
  }
  const campoDesde = desde === "almacen" ? "stockAlmacen" : "stock";
  const campoHacia = hacia === "almacen" ? "stockAlmacen" : "stock";
  const etiquetaOrigen = desde === "almacen" ? "el almacén" : "el activo";
  const ahora = new Date().toISOString();

  const resultado = await db.transaction(
    "rw",
    db.productos,
    db.movimientos,
    async () => {
      const producto = await db.productos.get(productoId);
      if (!producto) throw new Error("El producto no existe.");

      let cantidadMovida = 0;
      if (producto.variantes?.length) {
        producto.variantes = producto.variantes.map((variante) => {
          const disponible = Number(variante[campoDesde]) || 0;
          if (disponible <= 0) return variante;
          cantidadMovida += disponible;
          return {
            ...variante,
            [campoDesde]: 0,
            [campoHacia]: redondear((Number(variante[campoHacia]) || 0) + disponible, 3),
            actualizadoEn: ahora,
          };
        });
        producto.stock = redondear(
          producto.variantes.reduce(
            (total, variante) => total + (Number(variante.stock) || 0),
            0
          ),
          3
        );
        producto.stockAlmacen = redondear(
          producto.variantes.reduce(
            (total, variante) => total + (Number(variante.stockAlmacen) || 0),
            0
          ),
          3
        );
      } else {
        const disponible = Number(producto[campoDesde]) || 0;
        cantidadMovida = disponible;
        producto[campoDesde] = 0;
        producto[campoHacia] = redondear(disponible, 3);
      }

      if (cantidadMovida <= 0) {
        throw new Error(`No hay unidades disponibles en ${etiquetaOrigen}.`);
      }

      producto.actualizadoEn = ahora;
      await db.productos.put(producto);
      await db.movimientos.add({
        id: generarId(),
        productoId,
        varianteId: null,
        tipo: "traslado",
        desde,
        hacia,
        cantidad: redondear(cantidadMovida, 3),
        todo: true,
        fecha: ahora,
      });
      return { producto, cantidad: redondear(cantidadMovida, 3) };
    }
  );

  await registrarAuditoriaSegura({
    accion: "trasladar_stock_total",
    entidad: "producto",
    entidadId: productoId,
    detalle: `${resultado.producto?.nombre || "Producto"}: ${resultado.cantidad} de ${
      desde === "almacen" ? "almacén" : "activo"
    } a ${hacia === "almacen" ? "almacén" : "activo"}.`,
  });
  return resultado;
}

function construirFacturaFiscalVenta(venta, rifNegocio = "") {
  const comprobante = construirComprobanteFiscal(venta, "venta");
  const ahora = new Date().toISOString();
  return {
    ...comprobante,
    id: venta.id ? `fiscal-${venta.id}` : generarId(),
    nivel: "B",
    estado: "enviada",
    registroMaquina: "MAQ-0001",
    negocioRif: String(rifNegocio || ""),
    createdAt: venta.creadoEn || ahora,
    updatedAt: venta.actualizadoEn || ahora,
  };
}

export async function reconciliarFacturasFiscalesFaltantes() {
  validarBaseDatos();
  const [ventas, facturas, ajustes] = await Promise.all([
    db.ventas.toArray(),
    db.facturasFiscales.toArray(),
    obtenerAjustes(),
  ]);
  const facturasPorVenta = new Set(
    facturas.map((factura) => factura?.ventaId).filter(Boolean)
  );
  const rifNegocio = String(ajustes?.[CLAVES_AJUSTES.RIF_NEGOCIO] || "");
  const faltantes = ventas.filter(
    (venta) =>
      venta?.estado === "completada" &&
      venta?.id &&
      !facturasPorVenta.has(venta.id)
  );
  if (!faltantes.length) return 0;
  await db.transaction("rw", db.facturasFiscales, async () => {
    for (const venta of faltantes) {
      const existente = await db.facturasFiscales
        .where("ventaId")
        .equals(venta.id)
        .first();
      if (existente) continue;
      await db.facturasFiscales.put(construirFacturaFiscalVenta(venta, rifNegocio));
    }
  });
  return faltantes.length;
}

export async function registrarVenta({
  items,
  tipoPago = "efectivo",
  clienteNombre = "",
  clienteDocumento = "",
  notas = "",
  tasaUsd = 0,
  montoRecibidoVes = 0,
  ivaActivo = false,
  porcentajeIva = 0,
  clienteId = null,
  cliente = null,
  esCredito = false,
  origenCredito = "fiado",
  pagos = [],
}) {
  validarBaseDatos();
  if (!Array.isArray(items) || items.length === 0) {
    throw new Error("Agrega al menos un producto a la venta.");
  }
  const tipoValido = TIPOS_PAGO.some(
    (tipo) => tipo.valor === tipoPago && tipo.valor !== "mixto"
  )
    ? tipoPago
    : "efectivo";
  const esDeuda = esCredito || tipoValido === "deuda";
  const origenValido = ORIGENES_DEUDA.some((origen) => origen.valor === origenCredito)
    ? origenCredito
    : "fiado";
  const ajustesVenta = await obtenerAjustes();
  const comisionCasheaPorcentaje = Math.min(
    100,
    Math.max(0, Number(ajustesVenta?.[CLAVES_AJUSTES.COMISION_CASHEA]) || 0)
  );
  const cargoPuntoPorcentajeConfigurado = Math.min(
    100,
    Math.max(0, Number(ajustesVenta?.[CLAVES_AJUSTES.CARGO_PUNTO_PCT]) || 0)
  );
  const rifNegocio = String(ajustesVenta?.[CLAVES_AJUSTES.RIF_NEGOCIO] || "");
  let idClienteDeuda = clienteId || cliente?.id || null;

  const venta = await db.transaction(
    "rw",
    db.productos,
    db.ventas,
    db.secuencias,
    db.movimientos,
    db.clientes,
    db.deudas,
    db.facturasFiscales,
    db.auditorias,
    async () => {
      const ahora = new Date().toISOString();
      const ventaId = generarId();
      const secuenciaVenta = await siguienteSecuenciaEnTransaccion(SECUENCIAS.VENTAS, 6);
      const secuenciaFactura = await siguienteSecuenciaEnTransaccion(
        SECUENCIAS.FACTURAS,
        6
      );
      const tasa = Math.max(0, Number(tasaUsd) || 0);
      if (esDeuda && tasa <= 0) {
        throw new Error("Necesitas una tasa válida para registrar una venta a crédito.");
      }
      const porcentajeIvaAplicado = ivaActivo
        ? Math.min(100, Math.max(0, Number(porcentajeIva) || 0))
        : 0;
      const itemsVenta = [];

      for (const item of items) {
        const producto = await db.productos.get(item.productoId);
        if (!producto || producto.activo === false) {
          throw new Error("Uno de los productos ya no está disponible.");
        }
        const cantidadBruta = Number(item.cantidad);
        if (!Number.isFinite(cantidadBruta) || cantidadBruta <= 0) {
          throw new Error("La cantidad de un producto no es válida.");
        }
        const cantidad = redondear(cantidadBruta, 3);
        const variante = item.varianteId
          ? (producto.variantes || []).find(
              (registro) => registro.id === item.varianteId
            )
          : null;
        if (item.varianteId && !variante) {
          throw new Error("La variante del producto ya no existe.");
        }
        if (!item.varianteId && (producto.variantes || []).length > 0) {
          throw new Error("Debes seleccionar una variante del producto.");
        }
        const stockDisponible = Number(variante ? variante.stock : producto.stock) || 0;
        if (cantidad > stockDisponible + 0.0001) {
          throw new Error(
            `Stock insuficiente de "${producto.nombre}". Disponible: ${stockDisponible}.`
          );
        }

        const precios = precioUnitarioVariante(producto, variante);
        const descuentoPorcentaje = producto.ofertaActiva
          ? calcularDescuentoOferta(
              cantidad,
              producto.ofertaCantidad,
              producto.ofertaDescuento
            )
          : 0;
        const subtotalUsd = redondear(precios.usd * cantidad);
        const subtotalVes = redondear(precios.ves * cantidad);
        const descuentoUsd = redondear((subtotalUsd * descuentoPorcentaje) / 100);
        const descuentoVes = redondear((subtotalVes * descuentoPorcentaje) / 100);
        const totalLineaUsd = redondear(subtotalUsd - descuentoUsd);
        const totalLineaVes = redondear(subtotalVes - descuentoVes);
        const costoUnitarioUsd = Number(producto.precioCompraUsd) || 0;
        const aplicaIvaLinea =
          productoAplicaIva(producto) && porcentajeIvaAplicado > 0;
        const ivaLinea = calcularIvaLinea({
          baseUsd: totalLineaUsd,
          baseVes: totalLineaVes,
          aplicaIva: aplicaIvaLinea,
          porcentajeIva: porcentajeIvaAplicado,
        });

        itemsVenta.push({
          productoId: producto.id,
          varianteId: variante?.id || null,
          nombre: producto.nombre,
          variante: variante?.nombre || null,
          sku: variante?.sku || producto.sku,
          categoria: producto.categoria || "Otros",
          ventaPorPeso: Boolean(producto.ventaPorPeso),
          unidadVenta: producto.ventaPorPeso ? UNIDAD_PESO : "unidad",
          tipoEmpaque: producto.tipoEmpaque,
          unidadesPorBulto: producto.unidadesPorBulto,
          cantidad,
          precioUnitarioUsd: precios.usd,
          precioUnitarioVes: precios.ves,
          costoUnitarioUsd,
          costoTotalUsd: redondear(costoUnitarioUsd * cantidad),
          descuentoPorcentaje,
          subtotalUsd,
          subtotalVes,
          totalLineaUsd,
          totalLineaVes,
          aplicaIva: aplicaIvaLinea,
          porcentajeIva: ivaLinea.porcentajeIva,
          ivaLineaUsd: ivaLinea.ivaUsd,
          ivaLineaVes: ivaLinea.ivaVes,
        });

        if (variante) {
          const variantesActualizadas = producto.variantes.map((registro) =>
            registro.id === variante.id
              ? {
                  ...registro,
                  stock: redondear(registro.stock - cantidad, 3),
                  actualizadoEn: ahora,
                }
              : registro
          );
          producto.variantes = variantesActualizadas;
          producto.stock = redondear(
            variantesActualizadas.reduce(
              (total, registro) => total + registro.stock,
              0
            ),
            3
          );
        } else {
          producto.stock = redondear(Number(producto.stock) - cantidad, 3);
        }
        producto.actualizadoEn = ahora;
        await db.productos.put(producto);
        await db.movimientos.add({
          id: generarId(),
          productoId: producto.id,
          varianteId: variante?.id || null,
          tipo: "venta",
          cantidad: -cantidad,
          ventaId,
          fecha: ahora,
        });
      }

      const subtotalUsd = redondear(
        itemsVenta.reduce((total, item) => total + item.subtotalUsd, 0)
      );
      const subtotalVes = redondear(
        itemsVenta.reduce((total, item) => total + item.subtotalVes, 0)
      );
      const descuentoUsd = redondear(
        itemsVenta.reduce((total, item) => total + item.subtotalUsd - item.totalLineaUsd, 0)
      );
      const descuentoVes = redondear(
        itemsVenta.reduce((total, item) => total + item.subtotalVes - item.totalLineaVes, 0)
      );
      const baseUsd = redondear(
        itemsVenta.reduce((total, item) => total + item.totalLineaUsd, 0)
      );
      const baseVes = redondear(
        itemsVenta.reduce((total, item) => total + item.totalLineaVes, 0)
      );
      const resumenIva = resumirIvaLineas(itemsVenta, {
        porcentajeIva: porcentajeIvaAplicado,
      });
      const ivaUsd = resumenIva.ivaUsd;
      const ivaVes = resumenIva.ivaVes;
      const totalUsd = redondear(baseUsd + ivaUsd);
      const totalVes = redondear(baseVes + ivaVes);
      const costoTotalUsd = redondear(
        itemsVenta.reduce((total, item) => total + item.costoTotalUsd, 0)
      );
      const gananciaUsd = redondear(baseUsd - costoTotalUsd);

      const entradaPagos =
        !esDeuda && Array.isArray(pagos)
          ? pagos.filter((pago) => pago && Number(pago.monto) >= 0)
          : [];

      let pagosVenta = [];
      let vueltoPagosVes = 0;

      if (esDeuda) {
        pagosVenta = [];
      } else if (entradaPagos.length > 0) {
        pagosVenta = entradaPagos
          .map((pago) => {
            const metodo = TIPOS_PAGO.some(
              (tipo) => tipo.valor === pago.metodo && tipo.valor !== "mixto"
            )
              ? pago.metodo
              : "efectivo";
            const moneda = pago.moneda === "USD" ? "USD" : "VES";
            const monto = Math.max(0, Number(pago.monto) || 0);
            const montoVes =
              moneda === "USD" ? redondear(monto * tasa) : redondear(monto);
            const montoUsd =
              moneda === "USD"
                ? redondear(monto)
                : tasa > 0
                  ? redondear(monto / tasa)
                  : 0;
            const aplicaCargo = METODOS_CON_CARGO_PUNTO.has(metodo);
            const cargoPuntoPct = aplicaCargo
              ? cargoPuntoPorcentajeConfigurado
              : 0;
            const cargoPuntoVes = redondear((montoVes * cargoPuntoPct) / 100);
            const cargoPuntoUsd =
              tasa > 0 ? redondear(cargoPuntoVes / tasa) : 0;
            return {
              metodo,
              moneda,
              monto,
              montoVes,
              montoUsd,
              cargoPuntoPct,
              cargoPuntoVes,
              cargoPuntoUsd,
              totalCobradoVes: redondear(montoVes + cargoPuntoVes),
              totalCobradoUsd: redondear(montoUsd + cargoPuntoUsd),
            };
          })
          .filter((pago) => pago.montoVes > 0 || pago.montoUsd > 0);

        const asignadoVes = redondear(
          pagosVenta.reduce((total, pago) => total + pago.montoVes, 0)
        );
        const diferenciaVes = redondear(asignadoVes - totalVes);
        const hayEfectivo = pagosVenta.some(
          (pago) => pago.metodo === "efectivo"
        );
        if (diferenciaVes < -0.02) {
          throw new Error(
            `Faltan ${Math.abs(diferenciaVes).toFixed(2)} Bs por cubrir en el pago.`
          );
        }
        if (diferenciaVes > 0.02 && !hayEfectivo) {
          throw new Error(
            "El monto asignado supera el total y solo se puede dar vuelto en efectivo."
          );
        }
        vueltoPagosVes = diferenciaVes > 0 ? diferenciaVes : 0;
      } else {
        const metodo = tipoValido;
        const aplicaCargo = METODOS_CON_CARGO_PUNTO.has(metodo);
        const cargoPuntoPct = aplicaCargo
          ? cargoPuntoPorcentajeConfigurado
          : 0;
        const cargoPuntoVes = redondear((totalVes * cargoPuntoPct) / 100);
        const cargoPuntoUsd =
          tasa > 0 ? redondear(cargoPuntoVes / tasa) : 0;
        pagosVenta = [
          {
            metodo,
            moneda: "VES",
            monto: redondear(totalVes),
            montoVes: totalVes,
            montoUsd: totalUsd,
            cargoPuntoPct,
            cargoPuntoVes,
            cargoPuntoUsd,
            totalCobradoVes: redondear(totalVes + cargoPuntoVes),
            totalCobradoUsd: redondear(totalUsd + cargoPuntoUsd),
          },
        ];
      }

      const cargoPuntoVes = redondear(
        pagosVenta.reduce((total, pago) => total + pago.cargoPuntoVes, 0)
      );
      const cargoPuntoUsd = redondear(
        pagosVenta.reduce((total, pago) => total + pago.cargoPuntoUsd, 0)
      );
      const cargoPuntoPct = cargoPuntoVes > 0 ? cargoPuntoPorcentajeConfigurado : 0;
      const totalCobradoVes = esDeuda ? 0 : redondear(totalVes + cargoPuntoVes);
      const totalCobradoUsd = esDeuda ? 0 : redondear(totalUsd + cargoPuntoUsd);
      const gananciaNetaUsd = redondear(gananciaUsd - cargoPuntoUsd);
      const gananciaNetaVes = redondear(gananciaNetaUsd * tasa);

      const montoRecibidoBruto = Math.max(0, Number(montoRecibidoVes) || 0);
      let montoRecibidoFinalVes = 0;
      let vueltoVes = 0;
      if (!esDeuda) {
        if (entradaPagos.length > 0) {
          vueltoVes = vueltoPagosVes;
          montoRecibidoFinalVes = redondear(totalCobradoVes + vueltoVes);
        } else {
          montoRecibidoFinalVes =
            montoRecibidoBruto > 0 ? montoRecibidoBruto : totalCobradoVes;
          vueltoVes = Math.max(
            0,
            redondear(montoRecibidoFinalVes - totalCobradoVes)
          );
        }
      }

      const metodosUnicos = [...new Set(pagosVenta.map((pago) => pago.metodo))];
      const tipoPagoFinal = esDeuda
        ? "deuda"
        : pagosVenta.length > 1 || metodosUnicos.length > 1
          ? "mixto"
          : pagosVenta[0]?.metodo || tipoValido;

      const venta = {
        id: ventaId,
        codigo: `VENTA-${secuenciaVenta.codigo}`,
        numeroFactura: `FAC-${secuenciaFactura.codigo}`,
        fecha: ahora,
        estado: "completada",
        tipoPago: tipoPagoFinal,
        pagos: pagosVenta,
        clienteNombre: limpiarTexto(clienteNombre, 160),
        clienteDocumento: limpiarTexto(clienteDocumento, 40),
        notas: limpiarTexto(notas, 500),
        items: itemsVenta,
        subtotalUsd,
        subtotalVes,
        descuentoUsd,
        descuentoVes,
        baseUsd,
        baseVes,
        baseGravadaUsd: resumenIva.baseGravadaUsd,
        baseGravadaVes: resumenIva.baseGravadaVes,
        baseExentaUsd: resumenIva.baseExentaUsd,
        baseExentaVes: resumenIva.baseExentaVes,
        porcentajeIva: porcentajeIvaAplicado,
        ivaUsd,
        ivaVes,
        totalUsd,
        totalVes,
        costoTotalUsd,
        gananciaUsd,
        cargoPuntoPct,
        cargoPuntoUsd,
        cargoPuntoVes,
        totalCobradoUsd,
        totalCobradoVes,
        gananciaNetaUsd,
        gananciaNetaVes,
        tasaUsd: tasa,
        montoRecibidoVes: esDeuda ? 0 : montoRecibidoFinalVes,
        vueltoVes: esDeuda ? 0 : vueltoVes,
        esCredito: esDeuda,
        origenCredito: esDeuda ? origenValido : null,
        clienteId: idClienteDeuda,
        deudaId: null,
        creadoEn: ahora,
        actualizadoEn: ahora,
        historialEdiciones: [],
      };

      if (esDeuda) {
        const datosCliente = cliente || {};
        const nombreCliente =
          limpiarTexto(datosCliente.nombre || clienteNombre, 160) || "Cliente sin nombre";
        idClienteDeuda = idClienteDeuda || generarId();
        const clienteExistente = await db.clientes.get(idClienteDeuda);
        await db.clientes.put({
          ...(clienteExistente || {}),
          id: idClienteDeuda,
          nombre: nombreCliente,
          telefono: limpiarTexto(datosCliente.telefono, 40),
          documento: limpiarTexto(datosCliente.documento || clienteDocumento, 40),
          direccion: limpiarTexto(datosCliente.direccion, 200),
          notas: limpiarTexto(datosCliente.notas, 500),
          creadoEn: clienteExistente?.creadoEn || ahora,
          actualizadoEn: ahora,
        });

        const secuenciaDeuda = await siguienteSecuenciaEnTransaccion(
          SECUENCIAS.DEUDAS,
          6
        );
        const comisionUsd =
          origenValido === "cashea"
            ? redondear((totalUsd * comisionCasheaPorcentaje) / 100)
            : 0;
        const comisionVes =
          origenValido === "cashea"
            ? redondear((totalVes * comisionCasheaPorcentaje) / 100)
            : 0;
        const deudaId = generarId();
        await db.deudas.add({
          id: deudaId,
          codigo: `DEU-${secuenciaDeuda.codigo}`,
          ventaId: venta.id,
          clienteId: idClienteDeuda,
          origen: origenValido,
          estado: "pendiente",
          capitalUsd: totalUsd,
          capitalVes: totalVes,
          saldoUsd: totalUsd,
          saldoVes: totalVes,
          comisionCasheaPorcentaje:
            origenValido === "cashea" ? comisionCasheaPorcentaje : 0,
          comisionCasheaUsd: comisionUsd,
          comisionCasheaVes: comisionVes,
          netoCasheaUsd: redondear(totalUsd - comisionUsd),
          netoCasheaVes: redondear(totalVes - comisionVes),
          tasaUsd: tasa,
          fecha: ahora,
          creadoEn: ahora,
          actualizadoEn: ahora,
        });
        venta.clienteId = idClienteDeuda;
        venta.deudaId = deudaId;
      }

      await db.ventas.add(venta);
      await db.facturasFiscales.put(construirFacturaFiscalVenta(venta, rifNegocio));
      await db.auditorias.add({
        id: generarId(),
        usuarioId: null,
        accion: "registrar_venta",
        entidad: "venta",
        entidadId: venta.id,
        fecha: ahora,
        detalle: `${venta.numeroFactura} por $${Number(venta.totalUsd || 0).toFixed(2)}${
          venta.esCredito ? " (crédito)" : ""
        }.`,
      });
      return venta;
    }
  );

  return venta;
}

function validarTipoError(tipo) {
  const valido = TIPOS_ERROR_VENTA.some((registro) => registro.valor === tipo);
  if (!valido) throw new Error("Selecciona un tipo de error válido.");
  return tipo;
}

export async function reportarErrorVenta(id, { tipo, nota = "" } = {}) {
  validarBaseDatos();
  const tipoValido = validarTipoError(tipo);

  return db.transaction("rw", db.ventas, async () => {
    const venta = await db.ventas.get(id);
    if (!venta) throw new Error("La venta no existe.");
    if (venta.estado === "reportada") {
      throw new Error("Esta venta ya fue reportada anteriormente.");
    }
    if (venta.estado === "cancelada") {
      throw new Error("No se puede reportar una venta cancelada.");
    }

    const ahora = new Date().toISOString();
    const actualizada = {
      ...venta,
      estado: "reportada",
      reporte: {
        tipo: tipoValido,
        nota: limpiarTexto(nota, 500),
        reportadaEn: ahora,
      },
      actualizadoEn: ahora,
    };
    await db.ventas.put(actualizada);
    return actualizada;
  });
}

export async function actualizarVentaReportada(id, cambios = {}) {
  validarBaseDatos();
  return db.transaction("rw", db.ventas, async () => {
    const venta = await db.ventas.get(id);
    if (!venta) throw new Error("La venta no existe.");
    if (venta.estado !== "reportada") {
      throw new Error("La venta ya no se encuentra en pendientes.");
    }

    const ahora = new Date().toISOString();
    const tipoPagoValido = TIPOS_PAGO.some((tipo) => tipo.valor === cambios.tipoPago)
      ? cambios.tipoPago
      : venta.tipoPago;
    const tipoError = TIPOS_ERROR_VENTA.some(
      (registro) => registro.valor === cambios.tipoError
    )
      ? cambios.tipoError
      : venta.reporte?.tipo || "otro";

    const actualizada = {
      ...venta,
      clienteNombre: limpiarTexto(cambios.clienteNombre, 160),
      clienteDocumento: limpiarTexto(cambios.clienteDocumento, 40),
      notas: limpiarTexto(cambios.notas, 500),
      tipoPago: tipoPagoValido,
      reporte: {
        ...venta.reporte,
        tipo: tipoError,
        nota: limpiarTexto(cambios.notaError, 500),
        actualizadoEn: ahora,
      },
      actualizadoEn: ahora,
      historialEdiciones: [
        ...(venta.historialEdiciones || []),
        { fecha: ahora, campos: ["cliente", "pago", "notas", "reporte"] },
      ],
    };
    await db.ventas.put(actualizada);
    return actualizada;
  });
}

function archivarReporte(venta, accion, ahora, extra = {}) {
  return [
    ...(venta.historialReportes || []),
    {
      ...(venta.reporte || {}),
      accion,
      fechaAccion: ahora,
      ...extra,
    },
  ];
}

export async function restablecerVentaReportada(id) {
  validarBaseDatos();
  return db.transaction("rw", db.ventas, async () => {
    const venta = await db.ventas.get(id);
    if (!venta) throw new Error("La venta no existe.");
    if (venta.estado !== "reportada") {
      throw new Error("La venta ya no se encuentra en pendientes.");
    }

    const ahora = new Date().toISOString();
    const actualizada = {
      ...venta,
      estado: "completada",
      reporte: null,
      restablecidaEn: ahora,
      actualizadoEn: ahora,
      historialReportes: archivarReporte(venta, "restablecida", ahora),
    };
    await db.ventas.put(actualizada);
    return actualizada;
  });
}

export async function renovarVentaReportada(id) {
  validarBaseDatos();
  return db.transaction("rw", db.ventas, db.secuencias, async () => {
    const venta = await db.ventas.get(id);
    if (!venta) throw new Error("La venta no existe.");
    if (venta.estado !== "reportada") {
      throw new Error("La venta ya no se encuentra en pendientes.");
    }

    const ahora = new Date().toISOString();
    const secuencia = await siguienteSecuenciaEnTransaccion(SECUENCIAS.FACTURAS, 6);
    const numeroAnterior = venta.numeroFactura;
    const actualizada = {
      ...venta,
      estado: "completada",
      numeroFactura: `FAC-${secuencia.codigo}`,
      numeroFacturaAnterior: numeroAnterior,
      reporte: null,
      renovadaEn: ahora,
      actualizadoEn: ahora,
      historialReportes: archivarReporte(venta, "renovada", ahora, {
        numeroFacturaAnterior: numeroAnterior,
        numeroFacturaNueva: `FAC-${secuencia.codigo}`,
      }),
    };
    await db.ventas.put(actualizada);
    return actualizada;
  });
}

export async function eliminarVentaReportada(id) {
  validarBaseDatos();
  return db.transaction(
    "rw",
    db.ventas,
    db.facturasFiscales,
    db.deudas,
    db.abonos,
    async () => {
      const venta = await db.ventas.get(id);
      if (!venta) throw new Error("La venta no existe.");
      if (venta.estado !== "reportada") {
        throw new Error("Solo se pueden eliminar ventas reportadas.");
      }
      const deuda = await validarDeudaSinAbonosEnTransaccion(venta);
      if (deuda) {
        await db.deudas.delete(deuda.id);
      }
      await db.facturasFiscales.where("ventaId").equals(venta.id).delete();
      await db.ventas.delete(id);
      return venta;
    }
  );
}

export async function actualizarVenta(id, cambios) {
  validarBaseDatos();
  return db.transaction("rw", db.ventas, async () => {
    const venta = await db.ventas.get(id);
    if (!venta) throw new Error("La venta no existe.");
    if (venta.estado === "cancelada") {
      throw new Error("No se puede editar una venta cancelada.");
    }
    const ahora = new Date().toISOString();
    const tipoPagoValido = TIPOS_PAGO.some((tipo) => tipo.valor === cambios.tipoPago)
      ? cambios.tipoPago
      : venta.tipoPago;
    const actualizada = {
      ...venta,
      clienteNombre: limpiarTexto(cambios.clienteNombre, 160),
      clienteDocumento: limpiarTexto(cambios.clienteDocumento, 40),
      notas: limpiarTexto(cambios.notas, 500),
      tipoPago: tipoPagoValido,
      actualizadoEn: ahora,
      historialEdiciones: [
        ...(venta.historialEdiciones || []),
        { fecha: ahora, campos: ["cliente", "pago", "notas"] },
      ],
    };
    await db.ventas.put(actualizada);
    return actualizada;
  });
}

async function reponerStockVentaEnTransaccion(venta, tipoMovimiento, ahora) {
  const items = Array.isArray(venta.items) ? venta.items : [];
  for (const item of items) {
    const cantidad = Number(item.cantidad) || 0;
    if (cantidad <= 0) continue;
    const producto = await db.productos.get(item.productoId);
    if (producto) {
      if (item.varianteId) {
        const variantes = (producto.variantes || []).map((variante) =>
          variante.id === item.varianteId
            ? {
                ...variante,
                stock: redondear((Number(variante.stock) || 0) + cantidad, 3),
                actualizadoEn: ahora,
              }
            : variante
        );
        producto.variantes = variantes;
        producto.stock = redondear(
          variantes.reduce(
            (total, variante) => total + (Number(variante.stock) || 0),
            0
          ),
          3
        );
      } else {
        producto.stock = redondear(
          (Number(producto.stock) || 0) + cantidad,
          3
        );
      }
      producto.actualizadoEn = ahora;
      await db.productos.put(producto);
    }
    await db.movimientos.add({
      id: generarId(),
      productoId: item.productoId,
      varianteId: item.varianteId || null,
      tipo: tipoMovimiento,
      cantidad,
      ventaId: venta.id,
      fecha: ahora,
    });
  }
}

async function validarDeudaSinAbonosEnTransaccion(venta) {
  if (!venta.deudaId) return null;
  const deuda = await db.deudas.get(venta.deudaId);
  if (!deuda) return null;
  const abonos = await db.abonos.where("deudaId").equals(deuda.id).count();
  if (abonos > 0) {
    throw new Error(
      "La deuda asociada tiene abonos registrados. Resuélvela desde Deudores antes de cancelar o eliminar el ticket."
    );
  }
  return deuda;
}

export async function cancelarVentaTicket(ventaId, { motivo = "" } = {}) {
  validarBaseDatos();
  if (!ventaId) throw new Error("La venta no es válida.");

  const actualizada = await db.transaction(
    "rw",
    db.ventas,
    db.productos,
    db.movimientos,
    db.deudas,
    db.abonos,
    db.facturasFiscales,
    async () => {
      const venta = await db.ventas.get(ventaId);
      if (!venta) throw new Error("La venta no existe.");
      if (venta.estado === "cancelada") {
        throw new Error("Esta venta ya está cancelada.");
      }
      if (venta.estado === "eliminada") {
        throw new Error("Esta venta ya fue eliminada.");
      }

      const deuda = await validarDeudaSinAbonosEnTransaccion(venta);
      const ahora = new Date().toISOString();
      const motivoTexto = limpiarTexto(motivo, 500);

      await reponerStockVentaEnTransaccion(venta, "cancelacion", ahora);

      if (deuda) {
        await db.deudas.delete(deuda.id);
      }

      const facturas = await db.facturasFiscales
        .where("ventaId")
        .equals(venta.id)
        .toArray();
      for (const factura of facturas) {
        await db.facturasFiscales.put({
          ...factura,
          estado: "anulada",
          anuladaEn: ahora,
          motivoAnulacion: motivoTexto,
          actualizadoEn: ahora,
        });
      }

      const registro = {
        ...venta,
        estado: "cancelada",
        deudaId: null,
        deudaCanceladaId: deuda?.id || venta.deudaId || null,
        canceladaEn: ahora,
        motivoCancelacion: motivoTexto,
        actualizadoEn: ahora,
        historialEdiciones: [
          ...(venta.historialEdiciones || []),
          { fecha: ahora, campos: ["estado"], detalle: "Ticket cancelado" },
        ],
      };
      await db.ventas.put(registro);
      return registro;
    }
  );

  await registrarAuditoriaSegura({
    accion: "cancelar_ticket",
    entidad: "venta",
    entidadId: actualizada.id,
    detalle: `${actualizada.numeroFactura || actualizada.codigo} cancelada por ${Number(actualizada.totalUsd || 0).toFixed(2)} USD.`,
  });
  return actualizada;
}

export async function eliminarVentaTicket(ventaId, { motivo = "" } = {}) {
  validarBaseDatos();
  if (!ventaId) throw new Error("La venta no es válida.");

  const eliminada = await db.transaction(
    "rw",
    db.ventas,
    db.productos,
    db.movimientos,
    db.deudas,
    db.abonos,
    db.facturasFiscales,
    async () => {
      const venta = await db.ventas.get(ventaId);
      if (!venta) throw new Error("La venta no existe.");
      if (venta.estado === "eliminada") {
        throw new Error("Esta venta ya fue eliminada.");
      }

      const deuda = await validarDeudaSinAbonosEnTransaccion(venta);
      const ahora = new Date().toISOString();

      await reponerStockVentaEnTransaccion(venta, "eliminacion", ahora);

      if (deuda) {
        await db.deudas.delete(deuda.id);
      }

      await db.facturasFiscales
        .where("ventaId")
        .equals(venta.id)
        .delete();
      await db.ventas.delete(venta.id);
      return { ...venta, motivoEliminacion: limpiarTexto(motivo, 500) };
    }
  );

  await registrarAuditoriaSegura({
    accion: "eliminar_ticket",
    entidad: "venta",
    entidadId: eliminada.id,
    detalle: `${eliminada.numeroFactura || eliminada.codigo} eliminada permanentemente por ${Number(eliminada.totalUsd || 0).toFixed(2)} USD.`,
  });
  return eliminada;
}

export async function marcarVentaPendiente(
  ventaId,
  { tipo = "otro", nota = "" } = {}
) {
  validarBaseDatos();
  if (!ventaId) throw new Error("La venta no es válida.");
  const tipoValido = TIPOS_ERROR_VENTA.some(
    (registro) => registro.valor === tipo
  )
    ? tipo
    : "otro";

  const actualizada = await db.transaction("rw", db.ventas, async () => {
    const venta = await db.ventas.get(ventaId);
    if (!venta) throw new Error("La venta no existe.");
    if (venta.estado === "reportada") {
      throw new Error("Esta venta ya se encuentra pendiente.");
    }
    if (venta.estado !== "completada") {
      throw new Error("Solo se pueden marcar como pendientes las ventas completadas.");
    }
    if (venta.deudaId) {
      throw new Error(
        "Esta venta ya tiene una deuda asociada. Gestiona la deuda desde Deudores."
      );
    }

    const ahora = new Date().toISOString();
    const registro = {
      ...venta,
      estado: "reportada",
      reporte: {
        tipo: tipoValido,
        nota: limpiarTexto(nota, 500),
        origen: "facturacion",
        reportadaEn: ahora,
      },
      actualizadoEn: ahora,
      historialEdiciones: [
        ...(venta.historialEdiciones || []),
        { fecha: ahora, campos: ["estado"], detalle: "Enviada a pendientes" },
      ],
    };
    await db.ventas.put(registro);
    return registro;
  });

  await registrarAuditoriaSegura({
    accion: "marcar_venta_pendiente",
    entidad: "venta",
    entidadId: actualizada.id,
    detalle: `${actualizada.numeroFactura || actualizada.codigo} enviada a pendientes.`,
  });
  return actualizada;
}

export async function convertirVentaEnDeuda(
  ventaId,
  {
    clienteId = null,
    clienteNuevo = null,
    origen = "fiado",
    nota = "",
  } = {}
) {
  validarBaseDatos();
  if (!ventaId) throw new Error("La venta no es válida.");
  const origenValido = ORIGENES_DEUDA.some(
    (registro) => registro.valor === origen
  )
    ? origen
    : "fiado";
  const ajustes = await obtenerAjustes();
  const comisionCasheaPorcentaje = Math.min(
    100,
    Math.max(0, Number(ajustes?.[CLAVES_AJUSTES.COMISION_CASHEA]) || 0)
  );

  const resultado = await db.transaction(
    "rw",
    db.clientes,
    db.deudas,
    db.ventas,
    db.secuencias,
    async () => {
      const venta = await db.ventas.get(ventaId);
      if (!venta) throw new Error("La venta no existe.");
      if (venta.estado !== "completada") {
        throw new Error("Solo se pueden convertir ventas completadas en deuda.");
      }
      if (venta.deudaId) {
        throw new Error("Esta venta ya tiene una deuda asociada.");
      }
      const deudaExistente = await db.deudas
        .where("ventaId")
        .equals(venta.id)
        .first();
      if (deudaExistente) {
        throw new Error("Esta venta ya está vinculada a una deuda.");
      }

      const capitalUsd = redondear(Number(venta.totalUsd) || 0, 4);
      const capitalVes = redondear(Number(venta.totalVes) || 0);
      if (capitalUsd <= 0 || capitalVes <= 0) {
        throw new Error("El total de la venta no es válido para registrar la deuda.");
      }
      const tasa = Number(venta.tasaUsd) || 0;
      if (tasa <= 0) {
        throw new Error("La venta no tiene una tasa de cambio válida.");
      }

      const ahora = new Date().toISOString();
      let idCliente = clienteId || venta.clienteId || null;
      const datosCliente =
        clienteNuevo ||
        (!idCliente && venta.clienteNombre
          ? {
              nombre: venta.clienteNombre,
              documento: venta.clienteDocumento,
            }
          : null);
      const existente = idCliente ? await db.clientes.get(idCliente) : null;
      const nombre = limpiarTexto(datosCliente?.nombre || existente?.nombre, 160);
      if (!nombre) {
        throw new Error("Selecciona o registra un cliente para la deuda.");
      }
      if (!idCliente) idCliente = generarId();

      await db.clientes.put({
        ...(existente || {}),
        id: idCliente,
        nombre,
        telefono: limpiarTexto(
          datosCliente?.telefono ?? existente?.telefono,
          40
        ),
        documento: limpiarTexto(
          datosCliente?.documento ?? existente?.documento ?? venta.clienteDocumento,
          40
        ),
        direccion: limpiarTexto(
          datosCliente?.direccion ?? existente?.direccion,
          200
        ),
        notas: existente?.notas || "",
        creadoEn: existente?.creadoEn || ahora,
        actualizadoEn: ahora,
      });

      const secuencia = await siguienteSecuenciaEnTransaccion(
        SECUENCIAS.DEUDAS,
        6
      );
      const comisionUsd =
        origenValido === "cashea"
          ? redondear((capitalUsd * comisionCasheaPorcentaje) / 100)
          : 0;
      const comisionVes =
        origenValido === "cashea"
          ? redondear((capitalVes * comisionCasheaPorcentaje) / 100)
          : 0;
      const deuda = {
        id: generarId(),
        codigo: `DEU-${secuencia.codigo}`,
        ventaId: venta.id,
        clienteId: idCliente,
        origen: origenValido,
        estado: "pendiente",
        capitalUsd,
        capitalVes,
        saldoUsd: capitalUsd,
        saldoVes: capitalVes,
        comisionCasheaPorcentaje:
          origenValido === "cashea" ? comisionCasheaPorcentaje : 0,
        comisionCasheaUsd: comisionUsd,
        comisionCasheaVes: comisionVes,
        netoCasheaUsd: redondear(capitalUsd - comisionUsd),
        netoCasheaVes: redondear(capitalVes - comisionVes),
        tasaUsd: tasa,
        fecha: venta.fecha || ahora,
        nota: limpiarTexto(nota, 500),
        creadoEn: ahora,
        actualizadoEn: ahora,
      };
      await db.deudas.add(deuda);

      const ventaActualizada = {
        ...venta,
        tipoPagoAnterior: venta.tipoPago,
        tipoPago: "deuda",
        esCredito: true,
        origenCredito: origenValido,
        clienteId: idCliente,
        clienteNombre: nombre,
        clienteDocumento: limpiarTexto(
          datosCliente?.documento ?? existente?.documento ?? venta.clienteDocumento,
          40
        ),
        deudaId: deuda.id,
        pagos: [],
        totalCobradoUsd: 0,
        totalCobradoVes: 0,
        montoRecibidoVes: 0,
        vueltoVes: 0,
        actualizadoEn: ahora,
        historialEdiciones: [
          ...(venta.historialEdiciones || []),
          { fecha: ahora, campos: ["tipoPago", "deudaId"], detalle: "Venta convertida en deuda" },
        ],
      };
      await db.ventas.put(ventaActualizada);
      return { venta: ventaActualizada, deuda };
    }
  );

  await registrarAuditoriaSegura({
    accion: "convertir_venta_en_deuda",
    entidad: "venta",
    entidadId: resultado.venta.id,
    detalle: `${resultado.venta.numeroFactura || resultado.venta.codigo} convertida en deuda ${resultado.deuda.codigo}.`,
  });
  return resultado;
}

export async function registrarDevolucionVenta({
  ventaId,
  items = [],
  motivo = "",
} = {}) {
  validarBaseDatos();
  if (!ventaId) throw new Error("La venta no es válida.");
  const solicitudes = Array.isArray(items) ? items : [];
  if (!solicitudes.length) {
    throw new Error("Selecciona al menos un producto a devolver.");
  }

  return db.transaction(
    "rw",
    db.ventas,
    db.productos,
    db.movimientos,
    db.deudas,
    db.abonos,
    db.facturasFiscales,
    async () => {
      const venta = await db.ventas.get(ventaId);
      if (!venta) throw new Error("La venta no existe.");
      if (venta.estado === "cancelada") {
        throw new Error("No se puede devolver una venta cancelada.");
      }
      const itemsVenta = Array.isArray(venta.items)
        ? venta.items.map((item) => ({ ...item }))
        : [];
      if (!itemsVenta.length) {
        throw new Error("La venta no tiene productos para devolver.");
      }

      const ahora = new Date().toISOString();
      const detalleDevolucion = [];

      for (const solicitud of solicitudes) {
        const cantidad = Math.max(0, Number(solicitud?.cantidad) || 0);
        if (cantidad <= 0) continue;
        const indice = itemsVenta.findIndex(
          (item) =>
            item.productoId === solicitud.productoId &&
            (item.varianteId || null) === (solicitud.varianteId || null)
        );
        if (indice === -1) {
          throw new Error("Uno de los productos no pertenece a esta venta.");
        }
        const item = itemsVenta[indice];
        const disponible = Number(item.cantidad) || 0;
        if (cantidad > disponible + 0.0001) {
          throw new Error(
            `No puedes devolver más de ${disponible} unidad(es) de "${item.nombre}".`
          );
        }

        const descuento = Number(item.descuentoPorcentaje) || 0;
        const totalLineaUsd = redondear(
          (Number(item.precioUnitarioUsd) || 0) * cantidad * (1 - descuento / 100)
        );
        const totalLineaVes = redondear(
          (Number(item.precioUnitarioVes) || 0) * cantidad * (1 - descuento / 100)
        );
        const costoLineaUsd = redondear(
          (Number(item.costoUnitarioUsd) || 0) * cantidad
        );
        const porcentajeVenta = Number(venta.porcentajeIva) || 0;
        const aplicaIvaLinea =
          typeof item.aplicaIva === "boolean"
            ? item.aplicaIva
            : porcentajeVenta > 0;
        const porcentajeIvaLinea = Number(
          item.porcentajeIva ?? porcentajeVenta
        ) || 0;
        const ivaLinea = calcularIvaLinea({
          baseUsd: totalLineaUsd,
          baseVes: totalLineaVes,
          aplicaIva: aplicaIvaLinea,
          porcentajeIva: porcentajeIvaLinea,
        });

        const nuevaCantidad = redondear(disponible - cantidad, 3);
        if (nuevaCantidad <= 0) {
          itemsVenta.splice(indice, 1);
        } else {
          item.cantidad = nuevaCantidad;
          item.subtotalUsd = redondear(
            (Number(item.precioUnitarioUsd) || 0) * nuevaCantidad
          );
          item.subtotalVes = redondear(
            (Number(item.precioUnitarioVes) || 0) * nuevaCantidad
          );
          item.totalLineaUsd = redondear(
            item.subtotalUsd * (1 - descuento / 100)
          );
          item.totalLineaVes = redondear(
            item.subtotalVes * (1 - descuento / 100)
          );
          item.costoTotalUsd = redondear(
            (Number(item.costoUnitarioUsd) || 0) * nuevaCantidad
          );
          const ivaRestante = calcularIvaLinea({
            baseUsd: item.totalLineaUsd,
            baseVes: item.totalLineaVes,
            aplicaIva: aplicaIvaLinea,
            porcentajeIva: porcentajeIvaLinea,
          });
          item.aplicaIva = aplicaIvaLinea;
          item.porcentajeIva = ivaRestante.porcentajeIva;
          item.ivaLineaUsd = ivaRestante.ivaUsd;
          item.ivaLineaVes = ivaRestante.ivaVes;
        }

        const producto = await db.productos.get(item.productoId);
        if (producto) {
          if (item.varianteId) {
            const variantes = (producto.variantes || []).map((variante) =>
              variante.id === item.varianteId
                ? {
                    ...variante,
                    stock: redondear(
                      (Number(variante.stock) || 0) + cantidad,
                      3
                    ),
                    actualizadoEn: ahora,
                  }
                : variante
            );
            producto.variantes = variantes;
            producto.stock = redondear(
              variantes.reduce(
                (total, variante) => total + (Number(variante.stock) || 0),
                0
              ),
              3
            );
          } else {
            producto.stock = redondear(
              (Number(producto.stock) || 0) + cantidad,
              3
            );
          }
          producto.actualizadoEn = ahora;
          await db.productos.put(producto);
        }

        await db.movimientos.add({
          id: generarId(),
          productoId: item.productoId,
          varianteId: item.varianteId || null,
          tipo: "devolucion",
          cantidad,
          ventaId,
          fecha: ahora,
        });

        detalleDevolucion.push({
          productoId: item.productoId,
          varianteId: item.varianteId || null,
          nombre: item.nombre,
          variante: item.variante || null,
          sku: item.sku,
          cantidad,
          precioUnitarioUsd: Number(item.precioUnitarioUsd) || 0,
          precioUnitarioVes: Number(item.precioUnitarioVes) || 0,
          descuentoPorcentaje: descuento,
          totalLineaUsd,
          totalLineaVes,
          aplicaIva: aplicaIvaLinea,
          porcentajeIva: ivaLinea.porcentajeIva,
          ivaLineaUsd: ivaLinea.ivaUsd,
          ivaLineaVes: ivaLinea.ivaVes,
          costoTotalUsd: costoLineaUsd,
        });
      }

      if (!detalleDevolucion.length) {
        throw new Error("Indica al menos una cantidad mayor a cero para devolver.");
      }

      const totales = recalcularTotalesVenta(itemsVenta, venta);
      const baseDevolucionUsd = redondear(
        detalleDevolucion.reduce(
          (total, linea) => total + linea.totalLineaUsd,
          0
        )
      );
      const baseDevolucionVes = redondear(
        detalleDevolucion.reduce(
          (total, linea) => total + linea.totalLineaVes,
          0
        )
      );
      const resumenIvaDevolucion = resumirIvaLineas(
        detalleDevolucion,
        venta
      );

      const devolucion = {
        id: generarId(),
        fecha: ahora,
        motivo: limpiarTexto(motivo, 500),
        items: detalleDevolucion,
        baseUsd: baseDevolucionUsd,
        baseVes: baseDevolucionVes,
        baseGravadaUsd: resumenIvaDevolucion.baseGravadaUsd,
        baseGravadaVes: resumenIvaDevolucion.baseGravadaVes,
        baseExentaUsd: resumenIvaDevolucion.baseExentaUsd,
        baseExentaVes: resumenIvaDevolucion.baseExentaVes,
        ivaUsd: resumenIvaDevolucion.ivaUsd,
        ivaVes: resumenIvaDevolucion.ivaVes,
        totalUsd: redondear(baseDevolucionUsd + resumenIvaDevolucion.ivaUsd),
        totalVes: redondear(baseDevolucionVes + resumenIvaDevolucion.ivaVes),
      };

      const actualizada = {
        ...venta,
        ...totales,
        items: itemsVenta,
        devoluciones: [...(venta.devoluciones || []), devolucion],
        actualizadoEn: ahora,
        historialEdiciones: [
          ...(venta.historialEdiciones || []),
          {
            fecha: ahora,
            campos: ["devolucion"],
            detalle: `Devolución ${devolucion.id}`,
          },
        ],
      };

      if (venta.deudaId) {
        const deuda = await db.deudas.get(venta.deudaId);
        if (deuda) {
          const abonos = await db.abonos
            .where("deudaId")
            .equals(deuda.id)
            .toArray();
          const abonadoUsd = redondear(
            abonos.reduce(
              (total, abono) => total + (Number(abono.montoUsd) || 0),
              0
            )
          );
          const abonadoVes = redondear(
            abonos.reduce(
              (total, abono) => total + (Number(abono.montoVes) || 0),
              0
            )
          );
          const capitalUsd = totales.totalUsd;
          const capitalVes = totales.totalVes;
          const saldoUsd = Math.max(0, redondear(capitalUsd - abonadoUsd, 4));
          const saldoVes = Math.max(0, redondear(capitalVes - abonadoVes));
          const porcentajeComision =
            Number(deuda.comisionCasheaPorcentaje) || 0;
          const comisionUsd =
            deuda.origen === "cashea"
              ? redondear((capitalUsd * porcentajeComision) / 100)
              : 0;
          const comisionVes =
            deuda.origen === "cashea"
              ? redondear((capitalVes * porcentajeComision) / 100)
              : 0;
          await db.deudas.put({
            ...deuda,
            capitalUsd,
            capitalVes,
            saldoUsd,
            saldoVes,
            comisionCasheaUsd: comisionUsd,
            comisionCasheaVes: comisionVes,
            netoCasheaUsd: redondear(capitalUsd - comisionUsd),
            netoCasheaVes: redondear(capitalVes - comisionVes),
            estado:
              saldoUsd <= 0.0001 && saldoVes <= 0.01
                ? "pagada"
                : abonadoUsd > 0 || abonadoVes > 0
                  ? "parcial"
                  : "pendiente",
            actualizadoEn: ahora,
          });
        }
      }

      const facturas = await db.facturasFiscales
        .where("ventaId")
        .equals(venta.id)
        .toArray();
      if (facturas.length) {
        const comprobante = construirComprobanteFiscal(actualizada, "venta");
        for (const factura of facturas) {
          if (factura.tipo && factura.tipo !== "venta") continue;
          await db.facturasFiscales.put({
            ...factura,
            baseImponibleUsd: comprobante.baseImponibleUsd,
            baseImponibleVes: comprobante.baseImponibleVes,
            ivaUsd: comprobante.ivaUsd,
            ivaVes: comprobante.ivaVes,
            igtfUsd: comprobante.igtfUsd,
            igtfVes: comprobante.igtfVes,
            cargoPuntoPct: comprobante.cargoPuntoPct,
            cargoPuntoUsd: comprobante.cargoPuntoUsd,
            cargoPuntoVes: comprobante.cargoPuntoVes,
            totalUsd: comprobante.totalUsd,
            totalVes: comprobante.totalVes,
            totalCobradoUsd: comprobante.totalCobradoUsd,
            totalCobradoVes: comprobante.totalCobradoVes,
            tasaBcv: comprobante.tasaBcv,
            actualizadoEn: ahora,
          });
        }
      }

      await db.ventas.put(actualizada);
      return { venta: actualizada, devolucion };
    }
  );
}

function resumirCambioPrecio(anterior, nuevo) {
  const diferencia = redondear(nuevo - anterior);
  return {
    anterior: redondear(anterior),
    nuevo: redondear(nuevo),
    diferencia,
    porcentaje: anterior > 0 ? redondear((diferencia / anterior) * 100, 2) : null,
  };
}

function construirCambioPrecios({
  producto,
  compraAnterior,
  compraNueva,
  ventaAnterior,
  ventaNueva,
  variantes,
}) {
  const cambioCompra = resumirCambioPrecio(compraAnterior, compraNueva);
  const cambioVenta = resumirCambioPrecio(ventaAnterior, ventaNueva);
  const cambioBase = cambioCompra.diferencia !== 0 || cambioVenta.diferencia !== 0;
  if (!cambioBase && !variantes.length) return null;

  return {
    productoId: producto.id,
    nombre: producto.nombre || "Producto sin nombre",
    sku: producto.sku || "",
    precioCompraVesAnterior: cambioCompra.anterior,
    precioCompraVesNuevo: cambioCompra.nuevo,
    diferenciaCompraVes: cambioCompra.diferencia,
    porcentajeCompra: cambioCompra.porcentaje,
    precioVentaVesAnterior: cambioVenta.anterior,
    precioVentaVesNuevo: cambioVenta.nuevo,
    diferenciaVentaVes: cambioVenta.diferencia,
    porcentajeVenta: cambioVenta.porcentaje,
    variantes,
  };
}

async function registrarAuditoriaPrecios({
  origen,
  tasaAnterior,
  tasaNueva,
  productos,
}) {
  if (!productos.length) return;
  await registrarAuditoriaSegura({
    accion: "actualizar_precios_tasa",
    entidad: "producto",
    detalle: `Actualización ${origen.toLowerCase()} de precios con la tasa de Bs. ${tasaNueva.toFixed(
      2
    )}: ${productos.length} producto${productos.length === 1 ? "" : "s"} con cambios.`,
    datos: {
      origen,
      tasaAnterior,
      tasaNueva,
      productos,
    },
  });
}

export async function actualizarPreciosPorTasa(nuevaTasa) {
  validarBaseDatos();
  const tasa = Number(nuevaTasa);
  if (!Number.isFinite(tasa) || tasa <= 0) {
    throw new Error("La tasa del dólar no es válida.");
  }
  let actualizados = 0;
  const cambios = [];
  const ajusteTasa = await db.ajustes.get(CLAVES_AJUSTES.TASA_ULTIMA_APLICADA);
  const tasaAnterior = Number(ajusteTasa?.valor) || null;

  await db.transaction("rw", db.productos, db.ajustes, async () => {
    const productos = await db.productos.toArray();
    const ahora = new Date().toISOString();
    for (const producto of productos) {
      const precioCompraUsd = Number(producto.precioCompraUsd) || 0;
      const precioVentaUsd = Number(producto.precioVentaUsd) || 0;
      if (precioCompraUsd <= 0 && precioVentaUsd <= 0) continue;
      const compraAnterior = Number(producto.precioCompraVes) || 0;
      const ventaAnterior = Number(producto.precioVentaVes) || 0;
      const compraNueva = redondear(Math.max(compraAnterior, precioCompraUsd * tasa));
      const ventaNueva = redondear(Math.max(ventaAnterior, precioVentaUsd * tasa));
      const variantesCambiadas = [];
      const variantes = (producto.variantes || []).map((variante) => {
        const ventaUsd = Number(variante.precioVentaUsd) || 0;
        if (ventaUsd <= 0) return variante;
        const anterior = Number(variante.precioVentaVes) || 0;
        const nuevo = redondear(Math.max(anterior, ventaUsd * tasa));
        if (nuevo !== anterior) {
          const cambio = resumirCambioPrecio(anterior, nuevo);
          variantesCambiadas.push({
            varianteId: variante.id,
            nombre: variante.nombre || variante.nombreVariante || "Variante",
            precioVentaVesAnterior: cambio.anterior,
            precioVentaVesNuevo: cambio.nuevo,
            diferenciaVentaVes: cambio.diferencia,
            porcentajeVenta: cambio.porcentaje,
          });
        }
        return {
          ...variante,
          precioVentaVes: nuevo,
          actualizadoEn: ahora,
        };
      });

      const cambio = construirCambioPrecios({
        producto,
        compraAnterior,
        compraNueva,
        ventaAnterior,
        ventaNueva,
        variantes: variantesCambiadas,
      });
      if (cambio) {
        cambios.push(cambio);
        actualizados += 1;
      }

      await db.productos.put({
        ...producto,
        precioCompraVes: compraNueva,
        precioVentaVes: ventaNueva,
        variantes,
        tasaUsd: tasa,
        actualizadoEn: ahora,
      });
    }
    await db.ajustes.put({
      clave: CLAVES_AJUSTES.ULTIMA_ACTUALIZACION_PRECIOS,
      valor: ahora,
      actualizadoEn: ahora,
    });
    await db.ajustes.put({
      clave: CLAVES_AJUSTES.TASA_ULTIMA_APLICADA,
      valor: tasa,
      actualizadoEn: ahora,
    });
  });

  await registrarAuditoriaPrecios({
    origen: "Automática",
    tasaAnterior,
    tasaNueva: tasa,
    productos: cambios,
  });
  return actualizados;
}

export function calcularResumenGanancia(producto, tasaUsd = 0) {
  return calcularGanancia(
    producto?.precioCompraUsd,
    producto?.precioVentaUsd,
    tasaUsd || producto?.tasaUsd,
    producto?.precioCompraVes,
    producto?.precioVentaVes
  );
}

export async function guardarFacturaFiscal(fiscal) {
  validarBaseDatos();
  if (!fiscal) throw new Error("La factura fiscal no es válida.");
  const registro = { ...fiscal, id: fiscal.id || generarId() };
  return db.facturasFiscales.put(registro);
}

export async function listarFacturasFiscales() {
  validarBaseDatos();
  return db.facturasFiscales.orderBy("fecha").reverse().toArray();
}

export async function guardarCompraFiscal(compra) {
  validarBaseDatos();
  if (!compra) throw new Error("La compra fiscal no es válida.");
  const registro = { ...compra, id: compra.id || generarId() };
  return db.compras.put(registro);
}

export async function listarComprasFiscales() {
  validarBaseDatos();
  return db.compras.orderBy("fecha").reverse().toArray();
}

export async function eliminarCompra(id) {
  validarBaseDatos();
  if (!id) throw new Error("La compra no es válida.");
  return db.compras.delete(id);
}

export async function registrarCaja({
  nombre,
  codigo,
  contrasena,
  estado = "activa",
  creador = "local",
} = {}) {
  validarBaseDatos();
  if (!nombre) throw new Error("El nombre de la caja es obligatorio.");
  const registro = {
    id: generarId(),
    nombre,
    codigo,
    contrasena,
    estado,
    creador,
    fechaCreacion: new Date().toISOString(),
  };
  const id = await db.cajas.add(registro);
  await registrarAuditoriaSegura({
    accion: "crear_caja",
    entidad: "caja",
    entidadId: id,
    detalle: `${nombre} creada.`,
  });
  return id;
}

export async function listarCajas() {
  validarBaseDatos();
  return db.cajas.orderBy("nombre").toArray();
}

export async function sellarCaja(id) {
  validarBaseDatos();
  if (!id) throw new Error("La caja no es válida.");
  const caja = await db.cajas.get(id);
  if (!caja) throw new Error("La caja no existe.");
  const ahora = new Date().toISOString();
  await db.cajas.put({ ...caja, estado: "cerrada", fechaCierre: ahora });
  await registrarAuditoriaSegura({
    accion: "sellar_caja",
    entidad: "caja",
    entidadId: id,
    detalle: `${caja.nombre} sellada.`,
  });
  return { ...caja, estado: "cerrada", fechaCierre: ahora };
}

export async function eliminarCaja(id) {
  validarBaseDatos();
  if (!id) throw new Error("La caja no es válida.");
  const caja = await db.cajas.get(id);
  await db.cajas.delete(id);
  await registrarAuditoriaSegura({
    accion: "eliminar_caja",
    entidad: "caja",
    entidadId: id,
    detalle: caja ? `${caja.nombre} eliminada.` : "Caja eliminada.",
  });
}

export async function listarMovimientosPorCaja(cajaId) {
  validarBaseDatos();
  const movimientos = await db.movimientos.toArray();
  return movimientos
    .filter((m) => m.cajaId === cajaId)
    .sort((a, b) => String(b.fecha || "").localeCompare(String(a.fecha || "")));
}

export async function registrarAuditoria({
  usuarioId = "local",
  accion,
  entidad,
  entidadId = null,
  detalle = "",
  datos = null,
}) {
  validarBaseDatos();
  if (!accion || !entidad) throw new Error("La auditoría requiere acción y entidad.");
  const ahora = new Date().toISOString();
  const registro = {
    id: generarId(),
    usuarioId,
    accion,
    entidad,
    entidadId,
    fecha: ahora,
    detalle: detalle || "",
    ...(datos && typeof datos === "object" ? { datos } : {}),
  };
  await db.auditorias.add(registro);
  return registro;
}

export async function listarAuditorias({ usuarioId = null } = {}) {
  validarBaseDatos();
  const coleccion = db.auditorias;
  const registros = await (usuarioId
    ? coleccion.where("usuarioId").equals(usuarioId).toArray()
    : coleccion.toArray());
  return registros.sort((a, b) => String(b.fecha || "").localeCompare(String(a.fecha || "")));
}

async function registrarAuditoriaSegura(datos) {
  try {
    return await registrarAuditoria(datos);
  } catch (error) {
    console.warn("No se pudo registrar la auditoría:", error?.message || error);
    return null;
  }
}

export async function registrarOperacionEspeciale({
  tipo,
  entidadId = null,
  entidadTipo = null,
  detalle = "",
}) {
  validarBaseDatos();
  if (!tipo) throw new Error("La operación especial requiere un tipo.");
  const ahora = new Date().toISOString();
  const registro = {
    id: generarId(),
    tipo,
    entidadId,
    entidadTipo,
    fecha: ahora,
    detalle: detalle || "",
    estado: "registrada",
  };
  await db.operacionesEspeciales.add(registro);
  return registro;
}

export async function listarOperacionesEspeciales() {
  validarBaseDatos();
  return db.operacionesEspeciales.orderBy("fecha").reverse().toArray();
}

export async function guardarCliente(datos) {
  validarBaseDatos();
  const nombre = limpiarTexto(datos?.nombre, 160);
  if (!nombre) throw new Error("El nombre del cliente es obligatorio.");
  const ahora = new Date().toISOString();
  const id = datos.id || generarId();
  const existente = await db.clientes.get(id);
  const registro = {
    ...(existente || {}),
    id,
    nombre,
    telefono: limpiarTexto(datos.telefono, 40),
    documento: limpiarTexto(datos.documento, 40),
    direccion: limpiarTexto(datos.direccion, 200),
    notas: limpiarTexto(datos.notas, 500),
    creadoEn: existente?.creadoEn || ahora,
    actualizadoEn: ahora,
  };
  await db.clientes.put(registro);
  return registro;
}

export async function listarClientes() {
  if (!db) return [];
  return db.clientes.orderBy("nombre").toArray();
}

export async function obtenerCliente(id) {
  if (!db) return null;
  return db.clientes.get(id);
}

export async function listarDeudas() {
  if (!db) return [];
  return db.deudas.orderBy("creadoEn").reverse().toArray();
}

export async function obtenerDeuda(id) {
  if (!db) return null;
  return db.deudas.get(id);
}

export async function listarAbonos(deudaId = null) {
  if (!db) return [];
  const registros = deudaId
    ? await db.abonos.where("deudaId").equals(deudaId).toArray()
    : await db.abonos.toArray();
  return registros.sort((a, b) => String(b.fecha || "").localeCompare(String(a.fecha || "")));
}

export async function obtenerContextoAbono(abonoId) {
  if (!db || !abonoId) return null;
  const abono = await db.abonos.get(abonoId);
  if (!abono) return null;
  const [deuda, cliente] = await Promise.all([
    abono.deudaId ? db.deudas.get(abono.deudaId) : null,
    abono.clienteId ? db.clientes.get(abono.clienteId) : null,
  ]);
  return { abono, deuda, cliente };
}

export async function listarAbonosConContexto() {
  if (!db) return [];
  const [abonos, deudas, clientes] = await Promise.all([
    db.abonos.toArray(),
    db.deudas.toArray(),
    db.clientes.toArray(),
  ]);
  const mapaDeudas = deudas.reduce((acc, deuda) => {
    acc[deuda.id] = deuda;
    return acc;
  }, {});
  const mapaClientes = clientes.reduce((acc, cliente) => {
    acc[cliente.id] = cliente;
    return acc;
  }, {});
  return abonos
    .map((abono) => {
      const deuda = abono.deudaId ? mapaDeudas[abono.deudaId] || null : null;
      const clienteId = abono.clienteId || deuda?.clienteId || null;
      return {
        ...abono,
        deuda,
        cliente: clienteId ? mapaClientes[clienteId] || null : null,
      };
    })
    .sort((a, b) => String(b.fecha || "").localeCompare(String(a.fecha || "")));
}

export async function registrarDeudaManual({
  clienteId = null,
  clienteNuevo = null,
  monto,
  moneda = "VES",
  origen = "fiado",
  fecha = null,
  nota = "",
  tasaUsd = 0,
} = {}) {
  validarBaseDatos();
  const montoNumero = Math.max(0, Number(monto) || 0);
  if (montoNumero <= 0) {
    throw new Error("El monto de la deuda debe ser mayor a cero.");
  }
  const tasa = Math.max(0, Number(tasaUsd) || 0);
  if (tasa <= 0) {
    throw new Error("Necesitas una tasa válida para registrar la deuda.");
  }
  const monedaValida = moneda === "USD" ? "USD" : "VES";
  const origenValido = ORIGENES_DEUDA.some((registro) => registro.valor === origen)
    ? origen
    : "fiado";
  const capitalUsd = redondear(
    monedaValida === "USD" ? montoNumero : montoNumero / tasa,
    4
  );
  const capitalVes = redondear(
    monedaValida === "VES" ? montoNumero : montoNumero * tasa
  );
  if (capitalUsd <= 0 || capitalVes <= 0) {
    throw new Error("El monto de la deuda no es válido.");
  }

  const ajustes = await obtenerAjustes();
  const comisionCasheaPorcentaje = Math.min(
    100,
    Math.max(0, Number(ajustes?.[CLAVES_AJUSTES.COMISION_CASHEA]) || 0)
  );

  const ahora = new Date().toISOString();
  const fechaDeuda = fecha ? new Date(fecha).toISOString() : ahora;

  return db.transaction(
    "rw",
    db.clientes,
    db.deudas,
    db.secuencias,
    async () => {
      let idCliente = clienteId || clienteNuevo?.id || null;
      if (!idCliente && clienteNuevo?.nombre) {
        idCliente = generarId();
      }
      if (!idCliente) {
        throw new Error("Selecciona o registra un cliente para la deuda.");
      }
      const existente = await db.clientes.get(idCliente);
      const nombre = limpiarTexto(clienteNuevo?.nombre || existente?.nombre, 160);
      if (!nombre) {
        throw new Error("El nombre del cliente es obligatorio.");
      }
      await db.clientes.put({
        ...(existente || {}),
        id: idCliente,
        nombre,
        telefono: limpiarTexto(
          clienteNuevo?.telefono ?? existente?.telefono,
          40
        ),
        documento: limpiarTexto(
          clienteNuevo?.documento ?? existente?.documento,
          40
        ),
        direccion: limpiarTexto(
          clienteNuevo?.direccion ?? existente?.direccion,
          200
        ),
        notas: existente?.notas || "",
        creadoEn: existente?.creadoEn || ahora,
        actualizadoEn: ahora,
      });

      const secuencia = await siguienteSecuenciaEnTransaccion(
        SECUENCIAS.DEUDAS,
        6
      );
      const comisionUsd =
        origenValido === "cashea"
          ? redondear((capitalUsd * comisionCasheaPorcentaje) / 100)
          : 0;
      const comisionVes =
        origenValido === "cashea"
          ? redondear((capitalVes * comisionCasheaPorcentaje) / 100)
          : 0;
      const registro = {
        id: generarId(),
        codigo: `DEU-${secuencia.codigo}`,
        ventaId: null,
        clienteId: idCliente,
        origen: origenValido,
        estado: "pendiente",
        capitalUsd,
        capitalVes,
        saldoUsd: capitalUsd,
        saldoVes: capitalVes,
        comisionCasheaPorcentaje:
          origenValido === "cashea" ? comisionCasheaPorcentaje : 0,
        comisionCasheaUsd: comisionUsd,
        comisionCasheaVes: comisionVes,
        netoCasheaUsd: redondear(capitalUsd - comisionUsd),
        netoCasheaVes: redondear(capitalVes - comisionVes),
        tasaUsd: tasa,
        fecha: fechaDeuda,
        nota: limpiarTexto(nota, 500),
        creadoEn: ahora,
        actualizadoEn: ahora,
      };
      await db.deudas.add(registro);
      return registro;
    }
  );
}

export async function registrarAbono({
  deudaId,
  monto,
  moneda = "VES",
  metodoPago = "efectivo",
  tasaUsd = 0,
  fecha = null,
  nota = "",
  saldar = false,
}) {
  validarBaseDatos();
  if (!deudaId) throw new Error("La deuda no es válida.");
  const montoNumero = Math.max(0, Number(monto) || 0);
  if (montoNumero <= 0 && !saldar) {
    throw new Error("El abono debe ser mayor a cero.");
  }
  const tasa = Math.max(0, Number(tasaUsd) || 0);
  if (tasa <= 0) {
    throw new Error("Necesitas una tasa válida para registrar el abono.");
  }
  const monedaValida = moneda === "USD" ? "USD" : "VES";
  const montoUsd = redondear(
    monedaValida === "USD" ? montoNumero : montoNumero / tasa,
    4
  );
  const montoVes = redondear(monedaValida === "VES" ? montoNumero : montoNumero * tasa);

  const resultado = await db.transaction(
    "rw",
    db.deudas,
    db.abonos,
    db.clientes,
    db.ajustes,
    async () => {
      const deuda = await db.deudas.get(deudaId);
      if (!deuda) throw new Error("La deuda no existe.");
      if (deuda.estado === "pagada") {
        throw new Error("Esta deuda ya está saldada.");
      }
      const ajusteDolar = await db.ajustes.get(
        CLAVES_AJUSTES.ACTUALIZAR_SALDOS_DEUDOR_DOLAR
      );
      const actualizarPorDolar = Boolean(ajusteDolar?.valor);
      const saldoUsdAnterior = Math.max(0, redondear(Number(deuda.saldoUsd) || 0, 4));
      const saldoVesAnterior = Math.max(0, redondear(Number(deuda.saldoVes) || 0));
      const saldoVesReferencia = redondear(saldoUsdAnterior * tasa);

      if (
        !saldar &&
        (montoUsd > saldoUsdAnterior + 0.0001 ||
          montoVes > saldoVesReferencia + 0.01)
      ) {
        throw new Error("El abono no puede superar el saldo pendiente.");
      }

      const montoUsdAplicado = saldar ? saldoUsdAnterior : montoUsd;
      const montoVesAplicado = saldar
        ? saldoVesAnterior || redondear(saldoUsdAnterior * tasa)
        : montoVes;

      let saldoUsd = Math.max(
        0,
        redondear(saldoUsdAnterior - montoUsdAplicado, 4)
      );
      let saldoVes = saldar
        ? 0
        : actualizarPorDolar
          ? redondear(saldoUsd * tasa)
          : Math.max(0, redondear(saldoVesReferencia - montoVesAplicado));
      if (saldar || (saldoUsd <= 0.0001 && saldoVes <= 0.01)) {
        saldoUsd = 0;
        saldoVes = 0;
      }
      const capitalUsd = Math.max(0, Number(deuda.capitalUsd) || 0);
      const capitalVes = Math.max(0, Number(deuda.capitalVes) || 0);
      const liquidada = saldoUsd <= 0.0001 && saldoVes <= 0.01;
      const huboAbonoPrevio = capitalUsd - saldoUsdAnterior > 0.0001 || capitalVes - saldoVesAnterior > 0.01;
      const estado = liquidada
        ? "pagada"
        : saldoUsd < capitalUsd - 0.0001 || huboAbonoPrevio
          ? "parcial"
          : "pendiente";
      const ahora = new Date().toISOString();
      const deudaActualizada = {
        ...deuda,
        saldoUsd,
        saldoVes,
        estado,
        tasaUsd: actualizarPorDolar ? tasa : deuda.tasaUsd,
        fechaUltimoAbono: ahora,
        actualizadoEn: ahora,
      };
      await db.deudas.put(deudaActualizada);

      const abono = {
        id: generarId(),
        deudaId,
        clienteId: deuda.clienteId,
        ventaId: deuda.ventaId,
        monto: monedaValida === "USD" ? montoUsdAplicado : montoVesAplicado,
        moneda: monedaValida,
        montoUsd: montoUsdAplicado,
        montoVes: montoVesAplicado,
        metodoPago,
        tasaUsd: tasa,
        fecha: fecha || ahora,
        nota: limpiarTexto(nota, 300),
        esIngreso: true,
        creadoEn: ahora,
      };
      await db.abonos.add(abono);

      const cliente = await db.clientes.get(deuda.clienteId);
      if (cliente) {
        await db.clientes.put({ ...cliente, actualizadoEn: ahora });
      }

      return { abono, deuda: deudaActualizada };
    }
  );

  await registrarAuditoriaSegura({
    accion: saldar ? "saldar_deuda" : "registrar_abono",
    entidad: "deuda",
    entidadId: deudaId,
    detalle: `${saldar ? "Deuda saldada" : "Abono registrado"} por ${formatearMontoAbono(
      resultado?.abono
    )}.`,
  });

  return resultado;
}

function formatearMontoAbono(abono) {
  if (!abono) return "monto no disponible";
  const monto = Number(abono.monto) || 0;
  return `${abono.moneda === "USD" ? "$" : "Bs."} ${monto.toFixed(2)}`;
}


export async function actualizarSaldosDeudoresPorTasa(nuevaTasa) {
  validarBaseDatos();
  const tasa = Math.max(0, Number(nuevaTasa) || 0);
  if (tasa <= 0) return { actualizados: 0 };
  const ajuste = await db.ajustes.get(CLAVES_AJUSTES.ACTUALIZAR_SALDOS_DEUDOR_DOLAR);
  if (!Boolean(ajuste?.valor)) return { actualizados: 0 };

  return db.transaction("rw", db.deudas, async () => {
    const deudas = await db.deudas.toArray();
    const ahora = new Date().toISOString();
    let actualizados = 0;
    for (const deuda of deudas) {
      if (deuda.estado === "pagada") continue;
      await db.deudas.put({
        ...deuda,
        saldoVes: redondear(
          Math.max(Number(deuda.saldoVes) || 0, Number(deuda.saldoUsd) * tasa)
        ),
        tasaUsd: tasa,
        actualizadoEn: ahora,
      });
      actualizados += 1;
    }
    return { actualizados };
  });
}

export async function recalcularPreciosYSaldosForzados(nuevaTasa) {
  validarBaseDatos();
  const tasa = Number(nuevaTasa);
  if (!Number.isFinite(tasa) || tasa <= 0) {
    throw new Error("La tasa del dólar no es válida.");
  }
  const ahora = new Date().toISOString();
  const ajusteTasa = await db.ajustes.get(CLAVES_AJUSTES.TASA_ULTIMA_APLICADA);
  const tasaAnterior = Number(ajusteTasa?.valor) || null;
  const cambios = [];
  let productos = 0;
  let deudas = 0;

  await db.transaction("rw", db.productos, db.deudas, db.ajustes, async () => {
    const listaProductos = await db.productos.toArray();
    for (const producto of listaProductos) {
      const precioCompraUsd = Number(producto.precioCompraUsd) || 0;
      const precioVentaUsd = Number(producto.precioVentaUsd) || 0;
      if (precioCompraUsd <= 0 && precioVentaUsd <= 0) continue;
      const compraAnterior = Number(producto.precioCompraVes) || 0;
      const ventaAnterior = Number(producto.precioVentaVes) || 0;
      const compraNueva = redondear(precioCompraUsd * tasa);
      const ventaNueva = redondear(precioVentaUsd * tasa);
      const variantesCambiadas = [];
      const variantes = (producto.variantes || []).map((variante) => {
        const ventaUsd = Number(variante.precioVentaUsd) || 0;
        if (ventaUsd <= 0) return variante;
        const anterior = Number(variante.precioVentaVes) || 0;
        const nuevo = redondear(ventaUsd * tasa);
        if (nuevo !== anterior) {
          const cambio = resumirCambioPrecio(anterior, nuevo);
          variantesCambiadas.push({
            varianteId: variante.id,
            nombre: variante.nombre || variante.nombreVariante || "Variante",
            precioVentaVesAnterior: cambio.anterior,
            precioVentaVesNuevo: cambio.nuevo,
            diferenciaVentaVes: cambio.diferencia,
            porcentajeVenta: cambio.porcentaje,
          });
        }
        return {
          ...variante,
          precioVentaVes: nuevo,
          actualizadoEn: ahora,
        };
      });

      const cambio = construirCambioPrecios({
        producto,
        compraAnterior,
        compraNueva,
        ventaAnterior,
        ventaNueva,
        variantes: variantesCambiadas,
      });
      if (cambio) cambios.push(cambio);

      await db.productos.put({
        ...producto,
        precioCompraVes: compraNueva,
        precioVentaVes: ventaNueva,
        variantes,
        tasaUsd: tasa,
        actualizadoEn: ahora,
      });
      productos += 1;
    }

    const listaDeudas = await db.deudas.toArray();
    for (const deuda of listaDeudas) {
      if (deuda.estado === "pagada") continue;
      await db.deudas.put({
        ...deuda,
        saldoVes: redondear(Number(deuda.saldoUsd) * tasa),
        tasaUsd: tasa,
        actualizadoEn: ahora,
      });
      deudas += 1;
    }

    await db.ajustes.bulkPut([
      {
        clave: CLAVES_AJUSTES.ULTIMA_ACTUALIZACION_PRECIOS,
        valor: ahora,
        actualizadoEn: ahora,
      },
      {
        clave: CLAVES_AJUSTES.TASA_ULTIMA_APLICADA,
        valor: tasa,
        actualizadoEn: ahora,
      },
    ]);
  });

  await registrarAuditoriaPrecios({
    origen: "Forzada",
    tasaAnterior,
    tasaNueva: tasa,
    productos: cambios,
  });
  return { productos, deudas };
}

export async function obtenerResumenDeudores() {
  if (!db) return [];
  const [clientes, deudas, abonos] = await Promise.all([
    db.clientes.toArray(),
    db.deudas.toArray(),
    db.abonos.toArray(),
  ]);
  const ahora = Date.now();
  return clientes
    .map((cliente) => {
      const deudasCliente = deudas.filter((deuda) => deuda.clienteId === cliente.id);
      const abonosCliente = abonos.filter((abono) => abono.clienteId === cliente.id);
      const activas = deudasCliente.filter((deuda) => deuda.estado !== "pagada");
      return {
        ...cliente,
        totalDeudas: deudasCliente.length,
        deudasActivas: activas.length,
        deudasPagadas: deudasCliente.length - activas.length,
        saldoUsd: redondear(activas.reduce((total, deuda) => total + (Number(deuda.saldoUsd) || 0), 0)),
        saldoVes: redondear(activas.reduce((total, deuda) => total + (Number(deuda.saldoVes) || 0), 0)),
        totalAbonadoUsd: redondear(abonosCliente.reduce((total, abono) => total + (Number(abono.montoUsd) || 0), 0)),
        totalAbonadoVes: redondear(abonosCliente.reduce((total, abono) => total + (Number(abono.montoVes) || 0), 0)),
        ultimaActividad:
          [...deudasCliente, ...abonosCliente]
            .map((registro) => registro.fechaUltimoAbono || registro.fecha || registro.creadoEn || "")
            .filter(Boolean)
            .sort((a, b) => String(b).localeCompare(String(a)))[0] || null,
        vencida: activas.some((deuda) => {
          if (!deuda.fechaVencimiento) return false;
          return new Date(deuda.fechaVencimiento).getTime() < ahora;
        }),
      };
    })
    .sort((a, b) => b.saldoUsd - a.saldoUsd);
}

export async function guardarImagenProducto({ productoId, datos, mime, ancho, alto }) {
  validarBaseDatos();
  if (!productoId || !datos) throw new Error("La imagen del producto no es válida.");
  return db.transaction("rw", db.imagenesProducto, async () => {
    const existentes = await db.imagenesProducto
      .where("productoId")
      .equals(productoId)
      .toArray();
    for (const registro of existentes) {
      await db.imagenesProducto.delete(registro.id);
    }
    const ahora = new Date().toISOString();
    const registro = {
      id: generarId(),
      productoId,
      datos,
      mime: mime || "image/jpeg",
      ancho: Number(ancho) || 0,
      alto: Number(alto) || 0,
      creadoEn: existentes[0]?.creadoEn || ahora,
      actualizadoEn: ahora,
    };
    await db.imagenesProducto.put(registro);
    return registro;
  });
}

export async function obtenerImagenProducto(productoId) {
  if (!db || !productoId) return null;
  return db.imagenesProducto.where("productoId").equals(productoId).first() || null;
}

export async function listarImagenesProductos() {
  if (!db) return [];
  return db.imagenesProducto.toArray();
}

export async function eliminarImagenProducto(productoId) {
  validarBaseDatos();
  const registros = await db.imagenesProducto.where("productoId").equals(productoId).toArray();
  await Promise.all(registros.map((registro) => db.imagenesProducto.delete(registro.id)));
}
