const TABLAS_NEGOCIO = [
  "productos",
  "ventas",
  "movimientos",
  "facturasFiscales",
  "operacionesEspeciales",
  "proveedores",
  "compras",
  "cajas",
  "clientes",
  "deudas",
  "abonos",
  "imagenesProducto",
  "recargas",
  "impresiones",
];

const NOMBRES_SECUENCIAS = ["productos", "ventas", "facturas", "deudas", "recargas"];

function arreglo(valor) {
  return Array.isArray(valor) ? valor : [];
}

function objeto(valor) {
  return valor && typeof valor === "object" && !Array.isArray(valor) ? valor : {};
}

function fechaMs(valor) {
  if (!valor) return 0;
  if (typeof valor === "number") return Number.isFinite(valor) ? valor : 0;
  const fecha = new Date(valor).getTime();
  return Number.isFinite(fecha) ? fecha : 0;
}

function fechaRegistro(registro, campos) {
  return campos.reduce(
    (maximo, campo) => Math.max(maximo, fechaMs(registro?.[campo])),
    0
  );
}

function redondearStock(valor) {
  return Math.round((Number(valor) + Number.EPSILON) * 1000) / 1000;
}

function normalizarSnapshot(datos) {
  return {
    exportadoEn: datos?.exportadoEn || null,
    productos: arreglo(datos?.productos),
    ventas: arreglo(datos?.ventas),
    ajustes: objeto(datos?.ajustes),
    ajustesMeta: objeto(datos?.ajustesMeta),
    secuencias: arreglo(datos?.secuencias),
    movimientos: arreglo(datos?.movimientos),
    facturasFiscales: arreglo(datos?.facturasFiscales),
    auditorias: arreglo(datos?.auditorias),
    operacionesEspeciales: arreglo(datos?.operacionesEspeciales),
    proveedores: arreglo(datos?.proveedores),
    compras: arreglo(datos?.compras),
    cajas: arreglo(datos?.cajas),
    clientes: arreglo(datos?.clientes),
    deudas: arreglo(datos?.deudas),
    abonos: arreglo(datos?.abonos),
    imagenesProducto: arreglo(datos?.imagenesProducto),
    operadoresRecarga: arreglo(datos?.operadoresRecarga),
    montosRecarga: arreglo(datos?.montosRecarga),
    recargas: arreglo(datos?.recargas),
    impresiones: arreglo(datos?.impresiones),
  };
}

function fusionarRegistros(
  locales,
  remotos,
  { camposFecha = [], idKey = "id", preferirRemoto = false } = {}
) {
  const mapaLocal = new Map(locales.map((registro) => [registro?.[idKey], registro]));
  const mapaRemoto = new Map(remotos.map((registro) => [registro?.[idKey], registro]));
  const ids = new Set([...mapaLocal.keys(), ...mapaRemoto.keys()]);
  const registros = [];
  const resumen = {
    locales: locales.length,
    remotos: remotos.length,
    resultado: 0,
    nuevosDesdeNube: 0,
    actualizadosDesdeNube: 0,
    soloLocales: 0,
    actualizadosEnNube: 0,
    conflictos: 0,
  };

  ids.forEach((id) => {
    if (id === undefined || id === null) return;
    const local = mapaLocal.get(id);
    const remoto = mapaRemoto.get(id);

    if (local && !remoto) {
      registros.push(local);
      resumen.soloLocales += 1;
      return;
    }
    if (remoto && !local) {
      registros.push(remoto);
      resumen.nuevosDesdeNube += 1;
      return;
    }

    if (preferirRemoto) {
      registros.push(remoto);
      resumen.actualizadosDesdeNube += 1;
      return;
    }

    const fechaLocal = fechaRegistro(local, camposFecha);
    const fechaRemota = fechaRegistro(remoto, camposFecha);

    if (fechaRemota > fechaLocal) {
      registros.push(remoto);
      resumen.actualizadosDesdeNube += 1;
      return;
    }
    if (fechaLocal > fechaRemota) {
      registros.push(local);
      resumen.actualizadosEnNube += 1;
      return;
    }

    registros.push(local);
    resumen.conflictos += 1;
  });

  resumen.resultado = registros.length;
  return { registros, resumen };
}

function obtenerEliminaciones(auditorias) {
  const eliminaciones = new Map();
  auditorias.forEach((auditoria) => {
    const coleccion =
      auditoria?.accion === "eliminar_producto"
        ? "productos"
        : auditoria?.accion === "eliminar_caja"
          ? "cajas"
          : null;
    if (!coleccion || !auditoria?.entidadId) return;
    const clave = `${coleccion}:${auditoria.entidadId}`;
    const fecha = fechaRegistro(auditoria, ["fecha", "creadoEn"]);
    eliminaciones.set(clave, Math.max(eliminaciones.get(clave) || 0, fecha));
  });
  return eliminaciones;
}

function filtrarEliminados(registros, coleccion, eliminaciones, camposFecha) {
  return registros.filter((registro) => {
    const fechaEliminacion = eliminaciones.get(`${coleccion}:${registro.id}`) || 0;
    if (!fechaEliminacion) return true;
    return fechaRegistro(registro, camposFecha) > fechaEliminacion;
  });
}

function aplicarMovimiento(producto, movimiento) {
  const cantidad = Number(movimiento?.cantidad) || 0;
  if (!cantidad) return false;

  const esTraslado = movimiento?.tipo === "traslado";
  const haciaAlmacen = esTraslado
    ? movimiento?.hacia === "almacen" ||
      (!movimiento?.hacia && movimiento?.desde === "activo")
    : movimiento?.destino === "almacen";

  let deltaActivo;
  let deltaAlmacen;
  if (esTraslado) {
    deltaActivo = haciaAlmacen ? -cantidad : cantidad;
    deltaAlmacen = haciaAlmacen ? cantidad : -cantidad;
  } else {
    deltaActivo = haciaAlmacen ? 0 : cantidad;
    deltaAlmacen = haciaAlmacen ? cantidad : 0;
  }

  const aplicar = (registro) => {
    if (deltaActivo) {
      registro.stock = redondearStock((Number(registro.stock) || 0) + deltaActivo);
    }
    if (deltaAlmacen) {
      registro.stockAlmacen = redondearStock(
        (Number(registro.stockAlmacen) || 0) + deltaAlmacen
      );
    }
  };

  const variantes = Array.isArray(producto.variantes)
    ? producto.variantes.map((variante) => ({ ...variante }))
    : [];

  if (movimiento?.varianteId) {
    const indice = variantes.findIndex(
      (variante) => variante.id === movimiento.varianteId
    );
    if (indice >= 0) {
      aplicar(variantes[indice]);
      variantes[indice].actualizadoEn = new Date(
        Math.max(
          fechaMs(variantes[indice].actualizadoEn),
          fechaMs(movimiento.fecha)
        )
      ).toISOString();
      producto.variantes = variantes;
      producto.stock = redondearStock(
        variantes.reduce((total, variante) => total + (Number(variante.stock) || 0), 0)
      );
      producto.stockAlmacen = redondearStock(
        variantes.reduce(
          (total, variante) => total + (Number(variante.stockAlmacen) || 0),
          0
        )
      );
      return true;
    }
  }

  aplicar(producto);
  if (variantes.length) {
    producto.variantes = variantes;
  }
  return true;
}

function reconciliarStock({
  productos,
  movimientos,
  movimientosLocales,
  movimientosRemotos,
  productosLocales,
  productosRemotos,
  ahora,
}) {
  const idsMovimientosLocales = new Set(movimientosLocales.map((registro) => registro.id));
  const idsMovimientosRemotos = new Set(movimientosRemotos.map((registro) => registro.id));
  const mapaProductosLocales = new Map(
    productosLocales.map((registro) => [registro.id, registro])
  );
  const mapaProductosRemotos = new Map(
    productosRemotos.map((registro) => [registro.id, registro])
  );
  const faltantesLocales = movimientosLocales.filter(
    (registro) => !idsMovimientosRemotos.has(registro.id)
  );
  const faltantesRemotos = movimientosRemotos.filter(
    (registro) => !idsMovimientosLocales.has(registro.id)
  );
  let ajustados = 0;

  const resultado = productos.map((producto) => {
    const local = mapaProductosLocales.get(producto.id);
    const remoto = mapaProductosRemotos.get(producto.id);
    const baseLocal =
      Boolean(local) &&
      (!remoto ||
        fechaRegistro(local, ["actualizadoEn", "creadoEn"]) >=
          fechaRegistro(remoto, ["actualizadoEn", "creadoEn"]));
    const movimientosFaltantes = (baseLocal ? faltantesRemotos : faltantesLocales).filter(
      (movimiento) => movimiento.productoId === producto.id
    );

    if (!movimientosFaltantes.length) return producto;

    const actualizado = {
      ...producto,
      variantes: Array.isArray(producto.variantes)
        ? producto.variantes.map((variante) => ({ ...variante }))
        : producto.variantes,
    };
    let aplicado = false;
    let ultimaFecha = fechaRegistro(actualizado, ["actualizadoEn", "creadoEn"]);

    movimientosFaltantes.forEach((movimiento) => {
      if (aplicarMovimiento(actualizado, movimiento)) {
        aplicado = true;
        ultimaFecha = Math.max(ultimaFecha, fechaMs(movimiento.fecha));
      }
    });

    if (!aplicado) return producto;
    ajustados += 1;
    actualizado.actualizadoEn = new Date(
      Math.max(ultimaFecha, fechaMs(ahora))
    ).toISOString();
    return actualizado;
  });

  return { productos: resultado, ajustados };
}

function maximaSecuenciaProductos(productos) {
  return productos.reduce((maximo, producto) => {
    const coincidencia = String(producto.sku || "").match(/-(\d{3,})(?:-|$)/);
    return Math.max(maximo, coincidencia ? Number(coincidencia[1]) : 0);
  }, 0);
}

function maximaSecuenciaCodigo(registros, campo) {
  return registros.reduce((maximo, registro) => {
    const coincidencia = String(registro?.[campo] || "").match(/(\d+)$/);
    return Math.max(maximo, coincidencia ? Number(coincidencia[1]) : 0);
  }, 0);
}

function maximaSecuenciaFactura(ventas) {
  return ventas.reduce((maximo, venta) => {
    const coincidencia = String(venta.numeroFactura || "").match(/(\d+)$/);
    return Math.max(maximo, coincidencia ? Number(coincidencia[1]) : 0);
  }, 0);
}

function calcularSecuencias({ datos, secuenciasLocales, secuenciasRemotas }) {
  const guardadas = new Map();
  [...secuenciasLocales, ...secuenciasRemotas].forEach((secuencia) => {
    if (!secuencia?.nombre) return;
    guardadas.set(
      secuencia.nombre,
      Math.max(guardadas.get(secuencia.nombre) || 0, Number(secuencia.valor) || 0)
    );
  });

  const calculadas = {
    productos: maximaSecuenciaProductos(datos.productos),
    ventas: maximaSecuenciaCodigo(datos.ventas, "codigo"),
    facturas: maximaSecuenciaFactura(datos.ventas),
    deudas: maximaSecuenciaCodigo(datos.deudas, "codigo"),
    recargas: maximaSecuenciaCodigo(datos.recargas, "codigo"),
  };

  return NOMBRES_SECUENCIAS.map((nombre) => ({
    nombre,
    valor: Math.max(guardadas.get(nombre) || 0, calculadas[nombre] || 0),
  }));
}

function correlativo(valor, longitud) {
  return String(valor).padStart(longitud, "0");
}

function resolverColisionesVentas({ ventas, ventasLocales, secuencias, ahora }) {
  const localIds = new Set(ventasLocales.map((venta) => venta.id));
  const usadosCodigo = new Set(ventas.map((venta) => venta.codigo).filter(Boolean));
  const usadosFactura = new Set(
    ventas.map((venta) => venta.numeroFactura).filter(Boolean)
  );
  const vistosCodigo = new Set();
  const vistosFactura = new Set();
  const contadores = new Map(
    secuencias.map((secuencia) => [secuencia.nombre, Number(secuencia.valor) || 0])
  );
  const renumeradas = [];
  const ventasOrdenadas = [...ventas].sort((a, b) => {
    const fechaA = fechaRegistro(a, ["fecha", "creadoEn"]);
    const fechaB = fechaRegistro(b, ["fecha", "creadoEn"]);
    if (fechaA !== fechaB) return fechaA - fechaB;
    const localA = localIds.has(a.id);
    const localB = localIds.has(b.id);
    if (localA === localB) return 0;
    return localA ? 1 : -1;
  });

  function siguiente(nombre, prefijo, longitud) {
    let valor = (contadores.get(nombre) || 0) + 1;
    contadores.set(nombre, valor);
    let codigo = `${prefijo}-${correlativo(valor, longitud)}`;
    while (nombre === "ventas" ? usadosCodigo.has(codigo) : usadosFactura.has(codigo)) {
      valor += 1;
      contadores.set(nombre, valor);
      codigo = `${prefijo}-${correlativo(valor, longitud)}`;
    }
    if (nombre === "ventas") usadosCodigo.add(codigo);
    else usadosFactura.add(codigo);
    return codigo;
  }

  const resultado = ventasOrdenadas.map((venta) => {
    const duplicadoCodigo = Boolean(venta.codigo) && vistosCodigo.has(venta.codigo);
    const duplicadoFactura =
      Boolean(venta.numeroFactura) && vistosFactura.has(venta.numeroFactura);

    if (!duplicadoCodigo && !duplicadoFactura) {
      if (venta.codigo) vistosCodigo.add(venta.codigo);
      if (venta.numeroFactura) vistosFactura.add(venta.numeroFactura);
      return venta;
    }

    const actualizada = { ...venta };
    if (duplicadoCodigo) {
      actualizada.codigoAnterior = venta.codigo;
      actualizada.codigo = siguiente("ventas", "VENTA", 4);
    }
    if (duplicadoFactura) {
      actualizada.numeroFacturaAnterior = venta.numeroFactura;
      actualizada.numeroFactura = siguiente("facturas", "FAC", 6);
    }
    actualizada.renumeradaEnSincronizacion = ahora;
    actualizada.actualizadoEn = ahora;
    vistosCodigo.add(actualizada.codigo);
    vistosFactura.add(actualizada.numeroFactura);
    renumeradas.push({
      id: venta.id,
      codigoAnterior: venta.codigo,
      numeroFacturaAnterior: venta.numeroFactura,
      codigo: actualizada.codigo,
      numeroFactura: actualizada.numeroFactura,
    });
    return actualizada;
  });

  return { ventas: resultado, renumeradas };
}

function resolverColisionesCodigo({
  registros,
  registrosLocales,
  campo,
  prefijo,
  longitud,
  nombreSecuencia,
  secuencias,
  ahora,
}) {
  const localIds = new Set(registrosLocales.map((registro) => registro.id));
  const usados = new Set(registros.map((registro) => registro[campo]).filter(Boolean));
  const vistos = new Set();
  const contadores = new Map(
    secuencias.map((secuencia) => [secuencia.nombre, Number(secuencia.valor) || 0])
  );
  const renumerados = [];
  const registrosOrdenados = [...registros].sort((a, b) => {
    const fechaA = fechaRegistro(a, ["fecha", "creadoEn", "actualizadoEn"]);
    const fechaB = fechaRegistro(b, ["fecha", "creadoEn", "actualizadoEn"]);
    if (fechaA !== fechaB) return fechaA - fechaB;
    const localA = localIds.has(a.id);
    const localB = localIds.has(b.id);
    if (localA === localB) return 0;
    return localA ? 1 : -1;
  });

  const resultado = registrosOrdenados.map((registro) => {
    const duplicado = Boolean(registro[campo]) && vistos.has(registro[campo]);

    if (!duplicado) {
      if (registro[campo]) vistos.add(registro[campo]);
      return registro;
    }

    let valor = (contadores.get(nombreSecuencia) || 0) + 1;
    contadores.set(nombreSecuencia, valor);
    let codigo = `${prefijo}-${correlativo(valor, longitud)}`;
    while (usados.has(codigo)) {
      valor += 1;
      contadores.set(nombreSecuencia, valor);
      codigo = `${prefijo}-${correlativo(valor, longitud)}`;
    }
    usados.add(codigo);
    vistos.add(codigo);
    const actualizado = {
      ...registro,
      codigoAnterior: registro[campo],
      [campo]: codigo,
      renumeradaEnSincronizacion: ahora,
      actualizadoEn: ahora,
    };
    renumerados.push({
      id: registro.id,
      anterior: registro[campo],
      codigo,
    });
    return actualizado;
  });

  return { registros: resultado, renumerados };
}

function fusionarAjustes({
  ajustesLocales,
  ajustesRemotos,
  metaLocales,
  metaRemotos,
  clavesSoloLocales,
  localVacio,
}) {
  const locales = objeto(ajustesLocales);
  const remotos = objeto(ajustesRemotos);
  const metaLocal = objeto(metaLocales);
  const metaRemota = objeto(metaRemotos);
  const clavesLocalesSolo = new Set(clavesSoloLocales);
  const claves = new Set([...Object.keys(locales), ...Object.keys(remotos)]);
  const ajustes = {};
  const ajustesMeta = {};
  const resumen = {
    locales: Object.keys(locales).length,
    remotos: Object.keys(remotos).length,
    resultado: 0,
    nuevosDesdeNube: 0,
    actualizadosDesdeNube: 0,
    soloLocales: 0,
    actualizadosEnNube: 0,
    conflictos: 0,
  };

  claves.forEach((clave) => {
    const tieneLocal = Object.prototype.hasOwnProperty.call(locales, clave);
    const tieneRemoto = Object.prototype.hasOwnProperty.call(remotos, clave);

    if (clavesLocalesSolo.has(clave)) {
      if (tieneLocal) {
        ajustes[clave] = locales[clave];
        if (metaLocal[clave]) ajustesMeta[clave] = metaLocal[clave];
      }
      return;
    }

    if (tieneLocal && !tieneRemoto) {
      ajustes[clave] = locales[clave];
      if (metaLocal[clave]) ajustesMeta[clave] = metaLocal[clave];
      resumen.soloLocales += 1;
      return;
    }
    if (tieneRemoto && !tieneLocal) {
      ajustes[clave] = remotos[clave];
      if (metaRemota[clave]) ajustesMeta[clave] = metaRemota[clave];
      resumen.nuevosDesdeNube += 1;
      return;
    }

    const fechaLocal = fechaMs(metaLocal[clave]);
    const fechaRemota = fechaMs(metaRemota[clave]);
    let elegirRemoto = false;

    if (fechaLocal && fechaRemota) elegirRemoto = fechaRemota > fechaLocal;
    else if (!fechaLocal && fechaRemota) elegirRemoto = true;
    else if (fechaLocal && !fechaRemota) elegirRemoto = false;
    else elegirRemoto = Boolean(localVacio);

    if (elegirRemoto) {
      ajustes[clave] = remotos[clave];
      if (metaRemota[clave]) ajustesMeta[clave] = metaRemota[clave];
      resumen.actualizadosDesdeNube += 1;
    } else {
      ajustes[clave] = locales[clave];
      if (metaLocal[clave]) ajustesMeta[clave] = metaLocal[clave];
      if (fechaLocal > fechaRemota) resumen.actualizadosEnNube += 1;
      if (!fechaLocal && !fechaRemota) resumen.conflictos += 1;
    }
  });

  resumen.resultado = Object.keys(ajustes).length;
  return { ajustes, ajustesMeta, resumen };
}

export function contarDatosNegocio(datos = {}) {
  return TABLAS_NEGOCIO.reduce(
    (total, tabla) => total + arreglo(datos[tabla]).length,
    0
  );
}

export function fusionarDatos({
  local = {},
  remoto = {},
  localVacio = false,
  clavesSoloLocales = [],
  ahora = new Date().toISOString(),
} = {}) {
  const datosLocal = normalizarSnapshot(local);
  const datosRemoto = normalizarSnapshot(remoto);
  const resumenTablas = {};
  const totales = {};

  function fusionarTabla(nombre, camposFecha, opciones = {}) {
    const { registros, resumen } = fusionarRegistros(
      datosLocal[nombre],
      datosRemoto[nombre],
      { camposFecha, preferirRemoto: localVacio, ...opciones }
    );
    resumenTablas[nombre] = resumen;
    totales[nombre] = registros.length;
    return registros;
  }

  const auditorias = fusionarTabla("auditorias", ["fecha"]);
  const operacionesEspeciales = fusionarTabla("operacionesEspeciales", ["fecha"]);
  const proveedores = fusionarTabla("proveedores", [
    "actualizadoEn",
    "creadoEn",
    "fecha",
  ]);
  const compras = fusionarTabla("compras", ["updatedAt", "createdAt", "fecha"]);
  const clientes = fusionarTabla("clientes", ["actualizadoEn", "creadoEn"]);
  const abonos = fusionarTabla("abonos", ["fecha"]);
  const imagenesProducto = fusionarTabla("imagenesProducto", [
    "actualizadoEn",
    "creadoEn",
  ]);
  const operadoresRecarga = fusionarTabla("operadoresRecarga", [
    "actualizadoEn",
    "creadoEn",
  ]);
  const montosRecarga = fusionarTabla("montosRecarga", ["actualizadoEn"]);
  const impresiones = fusionarTabla("impresiones", ["creadoEn", "fecha"]);
  const deudasBase = fusionarTabla("deudas", [
    "actualizadoEn",
    "creadoEn",
    "fecha",
  ]);
  const recargasBase = fusionarTabla("recargas", [
    "actualizadoEn",
    "anuladaEn",
    "creadoEn",
    "fecha",
  ]);
  const productosBase = fusionarTabla("productos", ["actualizadoEn", "creadoEn"]);
  const cajasBase = fusionarTabla("cajas", ["fechaCierre", "fechaCreacion"]);
  const ventasBase = fusionarTabla("ventas", [
    "actualizadoEn",
    "creadoEn",
    "fecha",
  ]);
  const movimientos = fusionarTabla("movimientos", ["fecha"]);
  const facturasFiscales = fusionarTabla("facturasFiscales", [
    "updatedAt",
    "createdAt",
    "fecha",
  ]);

  const eliminaciones = obtenerEliminaciones(auditorias);
  const productosFiltrados = filtrarEliminados(
    productosBase,
    "productos",
    eliminaciones,
    ["actualizadoEn", "creadoEn"]
  );
  const cajas = filtrarEliminados(cajasBase, "cajas", eliminaciones, [
    "fechaCierre",
    "fechaCreacion",
  ]);
  resumenTablas.productos.eliminados = productosBase.length - productosFiltrados.length;
  resumenTablas.productos.resultado = productosFiltrados.length;
  resumenTablas.cajas.eliminados = cajasBase.length - cajas.length;
  resumenTablas.cajas.resultado = cajas.length;
  totales.productos = productosFiltrados.length;
  totales.cajas = cajas.length;

  const stock = reconciliarStock({
    productos: productosFiltrados,
    movimientos,
    movimientosLocales: datosLocal.movimientos,
    movimientosRemotos: datosRemoto.movimientos,
    productosLocales: datosLocal.productos,
    productosRemotos: datosRemoto.productos,
    ahora,
  });

  let secuencias = calcularSecuencias({
    datos: {
      productos: stock.productos,
      ventas: ventasBase,
      deudas: deudasBase,
      recargas: recargasBase,
    },
    secuenciasLocales: datosLocal.secuencias,
    secuenciasRemotas: datosRemoto.secuencias,
  });

  const ventasConCodigos = resolverColisionesVentas({
    ventas: ventasBase,
    ventasLocales: datosLocal.ventas,
    secuencias,
    ahora,
  });
  const deudasConCodigos = resolverColisionesCodigo({
    registros: deudasBase,
    registrosLocales: datosLocal.deudas,
    campo: "codigo",
    prefijo: "DEU",
    longitud: 6,
    nombreSecuencia: "deudas",
    secuencias,
    ahora,
  });
  const recargasConCodigos = resolverColisionesCodigo({
    registros: recargasBase,
    registrosLocales: datosLocal.recargas,
    campo: "codigo",
    prefijo: "REC",
    longitud: 6,
    nombreSecuencia: "recargas",
    secuencias,
    ahora,
  });

  const ventas = ventasConCodigos.ventas;
  const deudas = deudasConCodigos.registros;
  const recargas = recargasConCodigos.registros;

  const facturasPorVenta = new Map(
    ventas.map((venta) => [venta.id, venta.numeroFactura])
  );
  const facturasActualizadas = facturasFiscales.map((factura) => {
    const numeroActual = facturasPorVenta.get(factura.ventaId);
    if (!numeroActual || numeroActual === factura.numeroFactura) return factura;
    return {
      ...factura,
      numeroFacturaAnterior: factura.numeroFactura,
      numeroFactura: numeroActual,
      actualizadoEn: ahora,
    };
  });

  secuencias = calcularSecuencias({
    datos: {
      productos: stock.productos,
      ventas,
      deudas,
      recargas,
    },
    secuenciasLocales: datosLocal.secuencias,
    secuenciasRemotas: datosRemoto.secuencias,
  });

  const ajustes = fusionarAjustes({
    ajustesLocales: datosLocal.ajustes,
    ajustesRemotos: datosRemoto.ajustes,
    metaLocales: datosLocal.ajustesMeta,
    metaRemotos: datosRemoto.ajustesMeta,
    clavesSoloLocales,
    localVacio,
  });

  const datos = {
    app: "InventaVen",
    version: 3,
    exportadoEn: ahora,
    sincronizadoEn: ahora,
    productos: stock.productos,
    ventas,
    ajustes: ajustes.ajustes,
    ajustesMeta: ajustes.ajustesMeta,
    secuencias,
    movimientos,
    facturasFiscales: facturasActualizadas,
    auditorias,
    operacionesEspeciales,
    proveedores,
    compras,
    cajas,
    clientes,
    deudas,
    abonos,
    imagenesProducto,
    operadoresRecarga,
    montosRecarga,
    recargas,
    impresiones,
  };

  resumenTablas.ajustes = ajustes.resumen;
  resumenTablas.facturasFiscales.resultado = facturasActualizadas.length;
  totales.ajustes = ajustes.resumen.resultado;
  totales.facturasFiscales = facturasActualizadas.length;
  totales.movimientos = movimientos.length;
  totales.operacionesEspeciales = operacionesEspeciales.length;
  totales.proveedores = proveedores.length;
  totales.compras = compras.length;
  totales.clientes = clientes.length;
  totales.deudas = deudas.length;
  totales.abonos = abonos.length;
  totales.imagenesProducto = imagenesProducto.length;
  totales.operadoresRecarga = operadoresRecarga.length;
  totales.montosRecarga = montosRecarga.length;
  totales.recargas = recargas.length;
  totales.impresiones = impresiones.length;
  totales.ventas = ventas.length;

  const tablas = Object.values(resumenTablas);
  const cambiosLocales =
    tablas.reduce(
      (total, tabla) => total + tabla.soloLocales + tabla.actualizadosEnNube,
      0
    ) +
    stock.ajustados +
    ventasConCodigos.renumeradas.length +
    deudasConCodigos.renumerados.length +
    recargasConCodigos.renumerados.length;
  const cambiosRemotos = tablas.reduce(
    (total, tabla) =>
      total + tabla.nuevosDesdeNube + tabla.actualizadosDesdeNube,
    0
  );

  return {
    datos,
    resumen: {
      modo: localVacio ? "importacion" : "fusion",
      localVacio,
      totales,
      tablas: resumenTablas,
      cambiosLocales,
      cambiosRemotos,
      stockAjustado: stock.ajustados,
      ventasRenumeradas: ventasConCodigos.renumeradas,
      deudasRenumeradas: deudasConCodigos.renumerados,
      recargasRenumeradas: recargasConCodigos.renumerados,
    },
  };
}
