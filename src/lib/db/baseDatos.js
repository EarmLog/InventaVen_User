import Dexie from "dexie";
import { NOMBRE_BASE_DATOS, CLAVES_AJUSTES, SECUENCIAS } from "@/lib/utilidades/constantes";
import {
  MONTOS_RECARGA_INICIALES,
  OPERADORES_RECARGA_INICIALES,
} from "@/lib/utilidades/recargas";

class BaseDatosInventaVen extends Dexie {
  constructor(sufijo = "public") {
    super(`${NOMBRE_BASE_DATOS}_${sufijo}`);
    this.version(2).stores({
      productos:
        "id, sku, nombre, categoria, activo, creadoEn, actualizadoEn, fechaRenovacion",
      ventas: "id, codigo, numeroFactura, fecha, estado, tipoPago, creadoEn",
      ajustes: "clave",
      secuencias: "nombre",
      movimientos: "id, productoId, varianteId, tipo, fecha",
      facturasFiscales:
        "id, ventaId, tipo, estado, fecha, totalUsd, createdAt, updatedAt",
      auditorias:
        "id, usuarioId, accion, entidad, entidadId, fecha, detalle",
      operacionesEspeciales:
        "id, tipo, entidadId, entidadTipo, fecha, detalle, estado",
    });
    this.version(3).stores({
      productos:
        "id, sku, nombre, categoria, activo, creadoEn, actualizadoEn, fechaRenovacion",
      ventas: "id, codigo, numeroFactura, fecha, estado, tipoPago, creadoEn",
      ajustes: "clave",
      secuencias: "nombre",
      movimientos: "id, productoId, varianteId, tipo, fecha",
      facturasFiscales:
        "id, ventaId, tipo, estado, fecha, totalUsd, createdAt, updatedAt",
      auditorias:
        "id, usuarioId, accion, entidad, entidadId, fecha, detalle",
      operacionesEspeciales:
        "id, tipo, entidadId, entidadTipo, fecha, detalle, estado",
      proveedores: "id, nombre, rif, telefono, email, creadoEn",
    });
    this.version(4).stores({
      productos:
        "id, sku, nombre, categoria, activo, creadoEn, actualizadoEn, fechaRenovacion",
      ventas: "id, codigo, numeroFactura, fecha, estado, tipoPago, creadoEn",
      ajustes: "clave",
      secuencias: "nombre",
      movimientos: "id, productoId, varianteId, tipo, fecha",
      facturasFiscales:
        "id, ventaId, tipo, estado, fecha, totalUsd, createdAt, updatedAt",
      auditorias:
        "id, usuarioId, accion, entidad, entidadId, fecha, detalle",
      operacionesEspeciales:
        "id, tipo, entidadId, entidadTipo, fecha, detalle, estado",
      proveedores: "id, nombre, rif, telefono, email, creadoEn",
      compras: "id, fecha, tipo, estado, totalUsd, createdAt, updatedAt",
    });
    this.version(5).stores({
      productos:
        "id, sku, nombre, categoria, activo, creadoEn, actualizadoEn, fechaRenovacion",
      ventas: "id, codigo, numeroFactura, fecha, estado, tipoPago, creadoEn",
      ajustes: "clave",
      secuencias: "nombre",
      movimientos: "id, productoId, varianteId, tipo, fecha",
      facturasFiscales:
        "id, ventaId, tipo, estado, fecha, totalUsd, createdAt, updatedAt",
      auditorias:
        "id, usuarioId, accion, entidad, entidadId, fecha, detalle",
      operacionesEspeciales:
        "id, tipo, entidadId, entidadTipo, fecha, detalle, estado",
      proveedores: "id, nombre, rif, telefono, email, creadoEn",
      compras: "id, fecha, tipo, estado, totalUsd, createdAt, updatedAt",
      cajas: "id, nombre, codigo, estado, creador, fechaCreacion, fechaCierre",
    });
    this.version(6).stores({
      productos:
        "id, sku, nombre, categoria, activo, creadoEn, actualizadoEn, fechaRenovacion, visibleTienda",
      ventas:
        "id, codigo, numeroFactura, fecha, estado, tipoPago, creadoEn, esCredito, deudaId",
      ajustes: "clave",
      secuencias: "nombre",
      movimientos: "id, productoId, varianteId, tipo, fecha",
      facturasFiscales:
        "id, ventaId, tipo, estado, fecha, totalUsd, createdAt, updatedAt",
      auditorias:
        "id, usuarioId, accion, entidad, entidadId, fecha, detalle",
      operacionesEspeciales:
        "id, tipo, entidadId, entidadTipo, fecha, detalle, estado",
      proveedores: "id, nombre, rif, telefono, email, creadoEn",
      compras: "id, fecha, tipo, estado, totalUsd, createdAt, updatedAt",
      cajas: "id, nombre, codigo, estado, creador, fechaCreacion, fechaCierre",
      clientes: "id, nombre, telefono, documento, creadoEn, actualizadoEn",
      deudas:
        "id, ventaId, clienteId, origen, estado, fecha, saldoUsd, saldoVes, creadoEn, actualizadoEn",
      abonos:
        "id, deudaId, clienteId, ventaId, fecha, montoUsd, montoVes, metodoPago",
      imagenesProducto: "id, productoId, creadoEn, actualizadoEn",
    });
    this.version(7)
      .stores({
        productos:
          "id, sku, nombre, categoria, activo, creadoEn, actualizadoEn, fechaRenovacion, visibleTienda",
        ventas:
          "id, codigo, numeroFactura, fecha, estado, tipoPago, creadoEn, esCredito, deudaId",
        ajustes: "clave",
        secuencias: "nombre",
        movimientos: "id, productoId, varianteId, tipo, fecha",
        facturasFiscales:
          "id, ventaId, tipo, estado, fecha, totalUsd, createdAt, updatedAt",
        auditorias:
          "id, usuarioId, accion, entidad, entidadId, fecha, detalle",
        operacionesEspeciales:
          "id, tipo, entidadId, entidadTipo, fecha, detalle, estado",
        proveedores: "id, nombre, rif, telefono, email, creadoEn",
        compras: "id, fecha, tipo, estado, totalUsd, createdAt, updatedAt",
        cajas: "id, nombre, codigo, estado, creador, fechaCreacion, fechaCierre",
        clientes: "id, nombre, telefono, documento, creadoEn, actualizadoEn",
        deudas:
          "id, ventaId, clienteId, origen, estado, fecha, saldoUsd, saldoVes, creadoEn, actualizadoEn",
        abonos:
          "id, deudaId, clienteId, ventaId, fecha, montoUsd, montoVes, metodoPago",
        imagenesProducto: "id, productoId, creadoEn, actualizadoEn",
      })
      .upgrade(async (transaccion) => {
        await transaccion.table("imagenesProducto").clear();
      });
    this.version(8).upgrade(async (transaccion) => {
      const ajustes = transaccion.table("ajustes");
      const anterior = await ajustes.get("onboardingVisto");
      if (!anterior) return;
      const actual = await ajustes.get("inicioConfigurado");
      if (!actual) {
        await ajustes.put({
          clave: "inicioConfigurado",
          valor: anterior.valor === true || anterior.valor === "true",
        });
      }
      await ajustes.delete("onboardingVisto");
    });
    this.version(9).stores({
      productos:
        "id, sku, nombre, categoria, activo, creadoEn, actualizadoEn, fechaRenovacion, visibleTienda",
      ventas:
        "id, codigo, numeroFactura, fecha, estado, tipoPago, creadoEn, esCredito, deudaId",
      ajustes: "clave",
      secuencias: "nombre",
      movimientos: "id, productoId, varianteId, tipo, fecha",
      facturasFiscales:
        "id, ventaId, tipo, estado, fecha, totalUsd, createdAt, updatedAt",
      auditorias:
        "id, usuarioId, accion, entidad, entidadId, fecha, detalle",
      operacionesEspeciales:
        "id, tipo, entidadId, entidadTipo, fecha, detalle, estado",
      proveedores: "id, nombre, rif, telefono, email, creadoEn",
      compras: "id, fecha, tipo, estado, totalUsd, createdAt, updatedAt",
      cajas: "id, nombre, codigo, estado, creador, fechaCreacion, fechaCierre",
      clientes: "id, nombre, telefono, documento, creadoEn, actualizadoEn",
      deudas:
        "id, ventaId, clienteId, origen, estado, fecha, saldoUsd, saldoVes, creadoEn, actualizadoEn",
      abonos:
        "id, deudaId, clienteId, ventaId, fecha, montoUsd, montoVes, metodoPago",
      imagenesProducto: "id, productoId, creadoEn, actualizadoEn",
      diagnosticos: "id, creadoEn, estado, categoria, enviadoEn",
    });
    this.version(10).stores({
      productos:
        "id, sku, nombre, categoria, activo, creadoEn, actualizadoEn, fechaRenovacion, visibleTienda",
      ventas:
        "id, codigo, numeroFactura, fecha, estado, tipoPago, creadoEn, esCredito, deudaId",
      ajustes: "clave",
      secuencias: "nombre",
      movimientos: "id, productoId, varianteId, tipo, fecha",
      facturasFiscales:
        "id, ventaId, tipo, estado, fecha, totalUsd, createdAt, updatedAt",
      auditorias:
        "id, usuarioId, accion, entidad, entidadId, fecha, detalle",
      operacionesEspeciales:
        "id, tipo, entidadId, entidadTipo, fecha, detalle, estado",
      proveedores: "id, nombre, rif, telefono, email, creadoEn",
      compras: "id, fecha, tipo, estado, totalUsd, createdAt, updatedAt",
      cajas: "id, nombre, codigo, estado, creador, fechaCreacion, fechaCierre",
      clientes: "id, nombre, telefono, documento, creadoEn, actualizadoEn",
      deudas:
        "id, ventaId, clienteId, origen, estado, fecha, saldoUsd, saldoVes, creadoEn, actualizadoEn",
      abonos:
        "id, deudaId, clienteId, ventaId, fecha, montoUsd, montoVes, metodoPago",
      imagenesProducto: "id, productoId, creadoEn, actualizadoEn",
      diagnosticos: "id, creadoEn, estado, categoria, enviadoEn",
      operadoresRecarga: "id, nombre, activo, orden, creadoEn, actualizadoEn",
      montosRecarga: "id, operadorId, monto, activo, orden",
      recargas:
        "id, codigo, fecha, operadorId, estado, metodoPago, creadoEn, anuladaEn",
    });
    this.version(11).stores({
      productos:
        "id, sku, nombre, categoria, activo, creadoEn, actualizadoEn, fechaRenovacion, visibleTienda",
      ventas:
        "id, codigo, numeroFactura, fecha, estado, tipoPago, creadoEn, esCredito, deudaId",
      ajustes: "clave",
      secuencias: "nombre",
      movimientos: "id, productoId, varianteId, tipo, fecha",
      facturasFiscales:
        "id, ventaId, tipo, estado, fecha, totalUsd, createdAt, updatedAt",
      auditorias:
        "id, usuarioId, accion, entidad, entidadId, fecha, detalle",
      operacionesEspeciales:
        "id, tipo, entidadId, entidadTipo, fecha, detalle, estado",
      proveedores: "id, nombre, rif, telefono, email, creadoEn",
      compras: "id, fecha, tipo, estado, totalUsd, createdAt, updatedAt",
      cajas: "id, nombre, codigo, estado, creador, fechaCreacion, fechaCierre",
      clientes: "id, nombre, telefono, documento, creadoEn, actualizadoEn",
      deudas:
        "id, ventaId, clienteId, origen, estado, fecha, saldoUsd, saldoVes, creadoEn, actualizadoEn",
      abonos:
        "id, deudaId, clienteId, ventaId, fecha, montoUsd, montoVes, metodoPago",
      imagenesProducto: "id, productoId, creadoEn, actualizadoEn",
      diagnosticos: "id, creadoEn, estado, categoria, enviadoEn",
      operadoresRecarga: "id, nombre, activo, orden, creadoEn, actualizadoEn",
      montosRecarga: "id, operadorId, monto, activo, orden",
      recargas:
        "id, codigo, fecha, operadorId, estado, metodoPago, creadoEn, anuladaEn",
      impresiones:
        "id, fecha, tipo, modo, cantidad, totalUsd, totalVes, creadoEn",
    });
  }
}

export let db = typeof window !== "undefined" ? new BaseDatosInventaVen("public") : null;

export async function configurarBaseDatosUsuario(userId) {
  if (typeof window === "undefined") return;
  const sufijo = userId ? userId.replace(/[^a-zA-Z0-9_-]/g, "_") : "public";
  const nombre = `${NOMBRE_BASE_DATOS}_${sufijo}`;
  if (db && db.name === nombre) {
    if (!db.isOpen()) await db.open();
    return db;
  }
  // No cerramos la instancia anterior: algún proveedor puede tener consultas
  // en curso con la base pública mientras se configura la base del usuario.
  db = new BaseDatosInventaVen(sufijo);
  if (!db.isOpen()) {
    await db.open();
  }
  return db;
}

export function obtenerDb() {
  if (!db) {
    throw new Error("La base de datos local solo está disponible en el navegador.");
  }
  return db;
}

export async function asegurarDatosIniciales() {
  if (!db) return;
  const ajustesIniciales = [
    { clave: CLAVES_AJUSTES.TEMA, valor: "claro" },
    { clave: CLAVES_AJUSTES.ACTUALIZAR_PRECIOS_AUTO, valor: false },
    { clave: CLAVES_AJUSTES.TASA_USD, valor: 0 },
    { clave: CLAVES_AJUSTES.TASA_ACTUALIZADA_EN, valor: null },
    { clave: CLAVES_AJUSTES.ULTIMA_ACTUALIZACION_PRECIOS, valor: null },
    { clave: CLAVES_AJUSTES.TASA_MANUAL, valor: false },
    { clave: CLAVES_AJUSTES.TASA_MANUAL_VALOR, valor: 0 },
    { clave: CLAVES_AJUSTES.INICIO_CONFIGURADO, valor: false },
    { clave: CLAVES_AJUSTES.NOMBRE_NEGOCIO, valor: "" },
    { clave: CLAVES_AJUSTES.RIF_NEGOCIO, valor: "" },
    { clave: CLAVES_AJUSTES.COPIA_NUBE_ACTIVA, valor: false },
    { clave: CLAVES_AJUSTES.TIENDA_SLUG, valor: "" },
    { clave: CLAVES_AJUSTES.TIENDA_TOKEN, valor: "" },
    { clave: CLAVES_AJUSTES.METODO_DEUDA_ACTIVO, valor: false },
    { clave: CLAVES_AJUSTES.ACTUALIZAR_SALDOS_DEUDOR_DOLAR, valor: false },
    { clave: CLAVES_AJUSTES.COMISION_CASHEA, valor: 0 },
    { clave: CLAVES_AJUSTES.COMISION_RECARGAS_PCT, valor: 20 },
    { clave: CLAVES_AJUSTES.CARGO_PUNTO_PCT, valor: 0 },
    { clave: CLAVES_AJUSTES.IVA_ACTIVO, valor: false },
    { clave: CLAVES_AJUSTES.TIENDA_ACTIVA, valor: false },
    { clave: CLAVES_AJUSTES.TIENDA_PUBLICADA_EN, valor: null },
    { clave: CLAVES_AJUSTES.TIENDA_TELEFONO, valor: "" },
    { clave: CLAVES_AJUSTES.TIENDA_HORARIO, valor: "" },
    { clave: CLAVES_AJUSTES.TIENDA_TELEGRAM, valor: "" },
    { clave: CLAVES_AJUSTES.TIENDA_INSTAGRAM, valor: "" },
    { clave: CLAVES_AJUSTES.TIENDA_CORREO_CONTACTO, valor: "" },
    { clave: CLAVES_AJUSTES.TIENDA_HORA_APERTURA, valor: "" },
    { clave: CLAVES_AJUSTES.TIENDA_HORA_CIERRE, valor: "" },
    { clave: CLAVES_AJUSTES.TIENDA_MOSTRAR_STOCK, valor: false },
    { clave: CLAVES_AJUSTES.MODO_CONEXION_ACTIVO, valor: true },
  ];
  const secuenciasIniciales = [
    { nombre: SECUENCIAS.PRODUCTOS, valor: 0 },
    { nombre: SECUENCIAS.VENTAS, valor: 0 },
    { nombre: SECUENCIAS.FACTURAS, valor: 0 },
    { nombre: SECUENCIAS.DEUDAS, valor: 0 },
    { nombre: SECUENCIAS.RECARGAS, valor: 0 },
  ];
  await db.transaction(
    "rw",
    db.ajustes,
    db.secuencias,
    db.operadoresRecarga,
    db.montosRecarga,
    async () => {
      const ahora = new Date().toISOString();
      for (const ajuste of ajustesIniciales) {
        const existente = await db.ajustes.get(ajuste.clave);
        if (!existente) await db.ajustes.put(ajuste);
      }
      for (const secuencia of secuenciasIniciales) {
        const existente = await db.secuencias.get(secuencia.nombre);
        if (!existente) await db.secuencias.put(secuencia);
      }
      const operadoresExistentes = await db.operadoresRecarga.toArray();
      if (!operadoresExistentes.length) {
        await db.operadoresRecarga.bulkPut(
          OPERADORES_RECARGA_INICIALES.map((operador) => ({
            ...operador,
            creadoEn: ahora,
            actualizadoEn: ahora,
          }))
        );
        const montos = Object.entries(MONTOS_RECARGA_INICIALES).flatMap(
          ([operadorId, valores]) =>
            valores.map((monto, indice) => ({
              id: `${operadorId}-${monto}`,
              operadorId,
              monto,
              activo: true,
              orden: indice + 1,
            }))
        );
        await db.montosRecarga.bulkPut(montos);
      } else {
        const ids = new Set(operadoresExistentes.map((o) => o.id));
        const faltantes = OPERADORES_RECARGA_INICIALES.filter((o) => !ids.has(o.id));
        if (faltantes.length) {
          await db.operadoresRecarga.bulkPut(
            faltantes.map((operador) => ({
              ...operador,
              creadoEn: ahora,
              actualizadoEn: ahora,
            }))
          );
        }
        const montosExistentes = await db.montosRecarga.toArray();
        const claveMonto = (m) => `${m.operadorId}::${Number(m.monto)}`;
        const existentesSet = new Set(montosExistentes.map(claveMonto));
        const montosFaltantes = Object.entries(MONTOS_RECARGA_INICIALES).flatMap(
          ([operadorId, valores]) =>
            valores
              .filter((monto) => !existentesSet.has(`${operadorId}::${Number(monto)}`))
              .map((monto, indice) => ({
                id: `${operadorId}-${monto}`,
                operadorId,
                monto,
                activo: true,
                orden: (montosExistentes.filter((x) => x.operadorId === operadorId).length || 0) + indice + 1,
              }))
        );
        if (montosFaltantes.length) {
          await db.montosRecarga.bulkPut(montosFaltantes);
        }
      }
    }
  );
}
