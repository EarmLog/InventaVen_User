export const NOMBRE_APP = "InventaVen";
export const NOMBRE_BASE_DATOS = "InventaVenDB";

export const TIPOS_PAGO = [
  { valor: "efectivo", etiqueta: "Efectivo" },
  { valor: "divisas", etiqueta: "Efectivo USD (Divisas)" },
  { valor: "tarjeta", etiqueta: "Tarjeta / Punto" },
  { valor: "biopago", etiqueta: "Biopago" },
  { valor: "pagomovil", etiqueta: "Pago Móvil" },
  { valor: "transferencia", etiqueta: "Transferencia" },
  { valor: "deuda", etiqueta: "Deuda", oculto: true },
  { valor: "mixto", etiqueta: "Pago mixto", oculto: true },
];

export const ORIGENES_DEUDA = [
  { valor: "fiado", etiqueta: "Fiado" },
  { valor: "cashea", etiqueta: "Cashea" },
];

export const ESTADOS_DEUDA = [
  { valor: "pendiente", etiqueta: "Pendiente" },
  { valor: "parcial", etiqueta: "Parcial" },
  { valor: "pagada", etiqueta: "Pagada" },
];

export const PORCENTAJE_IVA = 16;
export const PORCENTAJE_IGTF = 3;

export const BASES_RESERVA_FISCAL = [
  { valor: "iva_neto", etiqueta: "IVA neto del período" },
  { valor: "ventas", etiqueta: "Ventas cobradas del período" },
  { valor: "ganancia", etiqueta: "Ganancia bruta del período" },
];

export const TIPOS_EMPAQUE = [
  { valor: "unidad", etiqueta: "Unidad / Detal" },
  { valor: "empaque", etiqueta: "Empaque (comprar por paquete, vender por unidad)" },
  { valor: "bulto", etiqueta: "Bulto / Paquete / Caja" },
];

export const MONEDAS = [
  { valor: "VES", etiqueta: "Bolívares (VES)" },
  { valor: "USD", etiqueta: "Dólares (USD)" },
];

export const TIPOS_ERROR_VENTA = [
  { valor: "producto_equivocado", etiqueta: "Producto equivocado" },
  { valor: "precio_incorrecto", etiqueta: "Precio incorrecto" },
  { valor: "pago_no_recibido", etiqueta: "Pago no recibido" },
  { valor: "factura_duplicada", etiqueta: "Factura duplicada" },
  { valor: "cliente_arrepentido", etiqueta: "Cliente arrepentido" },
  { valor: "otro", etiqueta: "Otro error" },
];

export const CATEGORIAS_SUGERIDAS = [
  "Alimentos",
  "Carnicería",
  "Charcutería",
  "Pescadería",
  "Pollería",
  "Fiambrería",
  "Embutidos",
  "Bebidas",
  "Confitería",
  "Limpieza",
  "Cuidado personal",
  "Papelería",
  "Ferretería",
  "Ropa",
  "Tecnología",
  "Otros",
];

export const UNIDAD_PESO = "kg";

const PALABRAS_CLAVE_PESO = [
  "carniceria",
  "charcuteria",
  "pescaderia",
  "polleria",
  "fiambreria",
  "embutido",
];

export function categoriaSugierePeso(categoria) {
  const texto = String(categoria || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
  return PALABRAS_CLAVE_PESO.some((palabra) => texto.includes(palabra));
}

export const TIPOS_CUENTA = [
  {
    valor: "personal",
    etiqueta: "Personal",
    descripcion: "Uso personal, sin datos fiscales.",
  },
  {
    valor: "micronegocio",
    etiqueta: "Micro negocio",
    descripcion: "Emprendimiento, venta informal o desde casa.",
  },
  {
    valor: "negocio",
    etiqueta: "Negocio / Mercado",
    descripcion: "Local, mercado, abasto o negocio establecido.",
  },
  {
    valor: "empresa",
    etiqueta: "Empresa",
    descripcion: "Empresa constituida legalmente en Venezuela.",
  },
];

export const SUFIJOS_LEGALES_VE = [
  { valor: "C.A.", etiqueta: "C.A. — Compañía Anónima" },
  { valor: "S.A.", etiqueta: "S.A. — Sociedad Anónima" },
  {
    valor: "S.R.L.",
    etiqueta: "S.R.L. — Sociedad de Responsabilidad Limitada",
  },
  { valor: "C.A.S.A.", etiqueta: "C.A.S.A. — Compañía Anónima S.A." },
  { valor: "S.C.", etiqueta: "S.C. — Sociedad Civil" },
  { valor: "Cooperativa", etiqueta: "Cooperativa" },
];

export const SUGERENCIAS_VARIANTES = {
  Alimentos: [
    "Tamaño personal",
    "Tamaño familiar",
    "Paquete",
    "Caja",
    "Unidad",
    "Granel",
  ],
  Carnicería: [
    "Kilo",
    "Medio kilo",
    "Cuarto de kilo",
    "Corte",
    "Pieza",
    "Entero",
  ],
  Charcutería: [
    "Kilo",
    "Medio kilo",
    "Cuarto de kilo",
    "Lonja",
    "Unidad",
  ],
  Pescadería: [
    "Kilo",
    "Medio kilo",
    "Pieza",
    "Filete",
    "Entero",
  ],
  Pollería: [
    "Kilo",
    "Pieza",
    "Entero",
    "Medio",
    "Ala",
    "Muslo",
  ],
  Fiambrería: [
    "Kilo",
    "Medio kilo",
    "Cuarto de kilo",
    "Lonja",
    "Unidad",
  ],
  Embutidos: [
    "Kilo",
    "Medio kilo",
    "Cuarto de kilo",
    "Unidad",
    "Paquete",
  ],
  Bebidas: [
    "Lata",
    "Botella 350 ml",
    "Botella 1 L",
    "Botella 2 L",
    "Pack",
    "Caja",
  ],
  Confitería: [
    "Unidad",
    "Paquete",
    "Bolsa",
    "Caja",
    "Display",
    "Granel",
  ],
  Limpieza: ["Pequeño", "Mediano", "Grande", "Galón", "Pack", "Recarga"],
  "Cuidado personal": [
    "Pequeño",
    "Mediano",
    "Grande",
    "Pack",
    "Recarga",
    "Unidad",
  ],
  Papelería: ["Unidad", "Paquete", "Caja", "Resma", "Bloc"],
  Ferretería: ["Unidad", "Metro", "Kilo", "Caja", "Paquete"],
  Ropa: ["Talla S", "Talla M", "Talla L", "Talla XL", "Color", "Pack"],
  Tecnología: [
    "Modelo básico",
    "Modelo estándar",
    "Modelo premium",
    "Color",
    "Capacidad",
  ],
  Otros: ["Pequeño", "Mediano", "Grande", "Unidad", "Pack"],
};

export function sugerenciasParaCategoria(categoria) {
  return SUGERENCIAS_VARIANTES[categoria] || SUGERENCIAS_VARIANTES.Otros;
}

export const CLAVES_AJUSTES = {
  TEMA: "tema",
  VOZ_ACTIVA: "vozActiva",
  VOZ_NARRAR_ACCIONES: "vozNarrarAcciones",
  VOZ_NARRAR_PANTALLA: "vozNarrarPantalla",
  VOZ_VELOCIDAD: "vozVelocidad",
  VOZ_VOLUMEN: "vozVolumen",
  VOZ_CLIENTE: "vozCliente",
  VOZ_OFFLINE: "vozOffline",
  VOZ_OFFLINE_ID: "vozOfflineId",
  VOZ_MOTOR: "vozMotor",
  VOZ_NAVEGADOR_URI: "vozNavegadorUri",
  BARRA_COMPACTA: "barraCompacta",
  ACTUALIZAR_PRECIOS_AUTO: "actualizarPreciosAuto",
  TASA_USD: "tasaUsd",
  TASA_ACTUALIZADA_EN: "tasaActualizadaEn",
  ULTIMA_ACTUALIZACION_PRECIOS: "ultimaActualizacionPrecios",
  TASA_ULTIMA_APLICADA: "tasaUltimaAplicada",
  NOMBRE_NEGOCIO: "nombreNegocio",
  RIF_NEGOCIO: "rifNegocio",
  INICIO_CONFIGURADO: "inicioConfigurado",
  SINC_NUBE: "sincronizacionNube",
  ULTIMA_SINCRO_FECHA: "ultimaSincronizacionFecha",
  ULTIMA_SINCRO_COPIA: "ultimaSincronizacionCopia",
  ULTIMA_SINCRO_RESUMEN: "ultimaSincronizacionResumen",
  SINCRONIZACION_EN_CURSO: "sincronizacionEnCurso",
  COPIA_NUBE_ACTIVA: "copiaNubeActiva",
  COPIA_NUBE_ULTIMA: "copiaNubeUltima",
  COPIA_NUBE_ULTIMA_FECHA: "copiaNubeUltimaFecha",
  COPIA_NUBE_ULTIMO_ERROR: "copiaNubeUltimoError",
  COPIA_NUBE_EN_CURSO: "copiaNubeEnCurso",
  GOOGLE_DRIVE_ACTIVO: "googleDriveActivo",
  GOOGLE_DRIVE_CUENTA: "googleDriveCuenta",
  GOOGLE_DRIVE_ULTIMA: "googleDriveUltima",
  MODO_CONEXION_ACTIVO: "modoConexionActivo",
  TASA_MANUAL: "tasaManual",
  TASA_MANUAL_VALOR: "tasaManualValor",
  METODO_DEUDA_ACTIVO: "metodoDeudaActivo",
  ACTUALIZAR_SALDOS_DEUDOR_DOLAR: "actualizarSaldosDeudorDolar",
  COMISION_CASHEA: "comisionCashea",
  COMISION_RECARGAS_PCT: "comisionRecargasPct",
  CARGO_PUNTO_PCT: "cargoPuntoPct",
  MONTOS_RAPIDOS_RECARGA: "montosRapidosRecarga",
  MONTOS_RAPIDOS_RECARGA_POR_OPERADOR: "montosRapidosRecargaPorOperador",
  IVA_ACTIVO: "ivaActivo",
  RESERVA_IVA_ACTIVA: "reservaFiscalIvaActiva",
  RESERVA_IVA_PORCENTAJE: "reservaFiscalIvaPorcentaje",
  RESERVA_IVA_BASE: "reservaFiscalIvaBase",
  RESERVA_ISLR_ACTIVA: "reservaFiscalIslrActiva",
  RESERVA_ISLR_PORCENTAJE: "reservaFiscalIslrPorcentaje",
  RESERVA_ISLR_BASE: "reservaFiscalIslrBase",
  RESERVA_MUNICIPAL_ACTIVA: "reservaFiscalMunicipalActiva",
  RESERVA_MUNICIPAL_PORCENTAJE: "reservaFiscalMunicipalPorcentaje",
  RESERVA_MUNICIPAL_BASE: "reservaFiscalMunicipalBase",
  TIENDA_SLUG: "tiendaSlug",
  TIENDA_TOKEN: "tiendaToken",
  TIENDA_ACTIVA: "tiendaActiva",
  TIENDA_TELEFONO: "tiendaTelefono",
  TIENDA_PUBLICADA_EN: "tiendaPublicadaEn",
  TIENDA_HORARIO: "tiendaHorario",
  TIENDA_TELEGRAM: "tiendaTelegram",
  TIENDA_INSTAGRAM: "tiendaInstagram",
  TIENDA_CORREO_CONTACTO: "tiendaCorreoContacto",
  TIENDA_HORA_APERTURA: "tiendaHoraApertura",
  TIENDA_HORA_CIERRE: "tiendaHoraCierre",
   TIENDA_MOSTRAR_STOCK: "tiendaMostrarStock",
   MODO_ACCESIBLE: "modoAccesible",
   MOSTRAR_USD_TICKET: "mostrarUsdTicket",
 };

// Nivel de aumento de letra (%) aplicado cuando el modo letras grandes está ON.
export const NIVEL_AUMENTO_MODO_ACCESIBLE = 115;

export const CLAVES_CONFIGURACION_NUBE = [
  CLAVES_AJUSTES.TEMA,
  CLAVES_AJUSTES.ACTUALIZAR_PRECIOS_AUTO,
  CLAVES_AJUSTES.TASA_USD,
  CLAVES_AJUSTES.TASA_ACTUALIZADA_EN,
  CLAVES_AJUSTES.ULTIMA_ACTUALIZACION_PRECIOS,
  CLAVES_AJUSTES.TASA_ULTIMA_APLICADA,
  CLAVES_AJUSTES.TASA_MANUAL,
  CLAVES_AJUSTES.TASA_MANUAL_VALOR,
  CLAVES_AJUSTES.NOMBRE_NEGOCIO,
  CLAVES_AJUSTES.RIF_NEGOCIO,
  CLAVES_AJUSTES.INICIO_CONFIGURADO,
  CLAVES_AJUSTES.COPIA_NUBE_ACTIVA,
  CLAVES_AJUSTES.COPIA_NUBE_ULTIMA,
  CLAVES_AJUSTES.COPIA_NUBE_ULTIMA_FECHA,
  CLAVES_AJUSTES.METODO_DEUDA_ACTIVO,
  CLAVES_AJUSTES.ACTUALIZAR_SALDOS_DEUDOR_DOLAR,
  CLAVES_AJUSTES.COMISION_CASHEA,
  CLAVES_AJUSTES.COMISION_RECARGAS_PCT,
  CLAVES_AJUSTES.CARGO_PUNTO_PCT,
  CLAVES_AJUSTES.IVA_ACTIVO,
  CLAVES_AJUSTES.RESERVA_IVA_ACTIVA,
  CLAVES_AJUSTES.RESERVA_IVA_PORCENTAJE,
  CLAVES_AJUSTES.RESERVA_IVA_BASE,
  CLAVES_AJUSTES.RESERVA_ISLR_ACTIVA,
  CLAVES_AJUSTES.RESERVA_ISLR_PORCENTAJE,
  CLAVES_AJUSTES.RESERVA_ISLR_BASE,
  CLAVES_AJUSTES.RESERVA_MUNICIPAL_ACTIVA,
  CLAVES_AJUSTES.RESERVA_MUNICIPAL_PORCENTAJE,
  CLAVES_AJUSTES.RESERVA_MUNICIPAL_BASE,
  CLAVES_AJUSTES.MONTOS_RAPIDOS_RECARGA_POR_OPERADOR,
  CLAVES_AJUSTES.TIENDA_SLUG,
  CLAVES_AJUSTES.TIENDA_TOKEN,
  CLAVES_AJUSTES.TIENDA_ACTIVA,
  CLAVES_AJUSTES.TIENDA_TELEFONO,
  CLAVES_AJUSTES.TIENDA_PUBLICADA_EN,
  CLAVES_AJUSTES.TIENDA_HORARIO,
  CLAVES_AJUSTES.TIENDA_TELEGRAM,
  CLAVES_AJUSTES.TIENDA_INSTAGRAM,
  CLAVES_AJUSTES.TIENDA_CORREO_CONTACTO,
  CLAVES_AJUSTES.TIENDA_HORA_APERTURA,
  CLAVES_AJUSTES.TIENDA_HORA_CIERRE,
   CLAVES_AJUSTES.TIENDA_MOSTRAR_STOCK,
   CLAVES_AJUSTES.MOSTRAR_USD_TICKET,
 ];


export const CLAVES_AJUSTES_SOLO_LOCALES = [
  CLAVES_AJUSTES.SINC_NUBE,
  CLAVES_AJUSTES.ULTIMA_SINCRO_FECHA,
  CLAVES_AJUSTES.ULTIMA_SINCRO_COPIA,
  CLAVES_AJUSTES.ULTIMA_SINCRO_RESUMEN,
  CLAVES_AJUSTES.SINCRONIZACION_EN_CURSO,
  CLAVES_AJUSTES.COPIA_NUBE_ACTIVA,
  CLAVES_AJUSTES.COPIA_NUBE_ULTIMA,
  CLAVES_AJUSTES.COPIA_NUBE_ULTIMA_FECHA,
  CLAVES_AJUSTES.COPIA_NUBE_ULTIMO_ERROR,
  CLAVES_AJUSTES.COPIA_NUBE_EN_CURSO,
  CLAVES_AJUSTES.GOOGLE_DRIVE_ACTIVO,
  CLAVES_AJUSTES.GOOGLE_DRIVE_CUENTA,
  CLAVES_AJUSTES.GOOGLE_DRIVE_ULTIMA,
  CLAVES_AJUSTES.MODO_CONEXION_ACTIVO,
];

export const CONFIGURACION_NUBE_POR_DEFECTO = {
  [CLAVES_AJUSTES.TEMA]: "claro",
  [CLAVES_AJUSTES.ACTUALIZAR_PRECIOS_AUTO]: false,
  [CLAVES_AJUSTES.TASA_USD]: 0,
  [CLAVES_AJUSTES.TASA_ACTUALIZADA_EN]: null,
  [CLAVES_AJUSTES.ULTIMA_ACTUALIZACION_PRECIOS]: null,
  [CLAVES_AJUSTES.TASA_ULTIMA_APLICADA]: null,
  [CLAVES_AJUSTES.TASA_MANUAL]: false,
  [CLAVES_AJUSTES.TASA_MANUAL_VALOR]: 0,
  [CLAVES_AJUSTES.NOMBRE_NEGOCIO]: "",
  [CLAVES_AJUSTES.RIF_NEGOCIO]: "",
  [CLAVES_AJUSTES.INICIO_CONFIGURADO]: false,
  [CLAVES_AJUSTES.COPIA_NUBE_ACTIVA]: false,
  [CLAVES_AJUSTES.COPIA_NUBE_ULTIMA]: null,
  [CLAVES_AJUSTES.COPIA_NUBE_ULTIMA_FECHA]: null,
  [CLAVES_AJUSTES.METODO_DEUDA_ACTIVO]: false,
  [CLAVES_AJUSTES.ACTUALIZAR_SALDOS_DEUDOR_DOLAR]: false,
  [CLAVES_AJUSTES.COMISION_CASHEA]: 0,
  [CLAVES_AJUSTES.COMISION_RECARGAS_PCT]: 20,
  [CLAVES_AJUSTES.CARGO_PUNTO_PCT]: 0,
  [CLAVES_AJUSTES.IVA_ACTIVO]: false,
  [CLAVES_AJUSTES.RESERVA_IVA_ACTIVA]: false,
  [CLAVES_AJUSTES.RESERVA_IVA_PORCENTAJE]: 100,
  [CLAVES_AJUSTES.RESERVA_IVA_BASE]: "iva_neto",
  [CLAVES_AJUSTES.RESERVA_ISLR_ACTIVA]: false,
  [CLAVES_AJUSTES.RESERVA_ISLR_PORCENTAJE]: 0,
  [CLAVES_AJUSTES.RESERVA_ISLR_BASE]: "ganancia",
  [CLAVES_AJUSTES.RESERVA_MUNICIPAL_ACTIVA]: false,
  [CLAVES_AJUSTES.RESERVA_MUNICIPAL_PORCENTAJE]: 0,
  [CLAVES_AJUSTES.RESERVA_MUNICIPAL_BASE]: "ventas",
  [CLAVES_AJUSTES.MONTOS_RAPIDOS_RECARGA_POR_OPERADOR]: {},
  [CLAVES_AJUSTES.TIENDA_SLUG]: "",
  [CLAVES_AJUSTES.TIENDA_TOKEN]: "",
  [CLAVES_AJUSTES.TIENDA_ACTIVA]: false,
  [CLAVES_AJUSTES.TIENDA_TELEFONO]: "",
  [CLAVES_AJUSTES.TIENDA_PUBLICADA_EN]: null,
  [CLAVES_AJUSTES.TIENDA_HORARIO]: "",
  [CLAVES_AJUSTES.TIENDA_TELEGRAM]: "",
  [CLAVES_AJUSTES.TIENDA_INSTAGRAM]: "",
  [CLAVES_AJUSTES.TIENDA_CORREO_CONTACTO]: "",
  [CLAVES_AJUSTES.TIENDA_HORA_APERTURA]: "",
  [CLAVES_AJUSTES.TIENDA_HORA_CIERRE]: "",
   [CLAVES_AJUSTES.TIENDA_MOSTRAR_STOCK]: false,
   [CLAVES_AJUSTES.MOSTRAR_USD_TICKET]: false,
 };

export const SECUENCIAS = {
  PRODUCTOS: "productos",
  VENTAS: "ventas",
  FACTURAS: "facturas",
  DEUDAS: "deudas",
  RECARGAS: "recargas",
};
