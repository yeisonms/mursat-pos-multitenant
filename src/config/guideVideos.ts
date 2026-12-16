import { TRANSFERYA_VIDEO_ID, extractYouTubeVideoId } from "./transferya";

export type GuideVideoTopicId =
  | "configuracion"
  | "excel-maestro"
  | "productos"
  | "caja-pos"
  | "mesas"
  | "domicilios-web"
  | "ventas-arqueos"
  | "transferya"
  | "gastos-rentabilidad"
  | "clientes-creditos"
  | "proveedores"
  | "insumos-recetas";

export type GuideAudienceRole = "admin" | "cajero" | "mesero" | "domiciliario";

export interface GuideVideoConfig {
  id: GuideVideoTopicId;
  title: string;
  durationLabel: string;
  roles: GuideAudienceRole[];
  /**
   * Pega aquí el enlace completo de YouTube (ej: "https://youtu.be/...") o el ID de 11 caracteres.
   * Déjalo vacío ("") mientras grabas el video: la app mostrará el resumen paso a paso sin romperse.
   */
  youtubeId: string;
  summary: string;
  quickSteps: string[];
  guideAnchor: string;
}

/**
 * Configuración centralizada de las 12 cápsulas de capacitación de Muvendi POS.
 * Sube cada video a YouTube como "Oculto" (Unlisted) y pega su enlace aquí.
 */
export const GUIDE_VIDEOS: Record<GuideVideoTopicId, GuideVideoConfig> = {
  configuracion: {
    id: "configuracion",
    title: "1. Configuración inicial, equipo e impresora 80mm",
    durationLabel: "3:00",
    roles: ["admin"],
    youtubeId: "",
    summary:
      "Deja listos los datos fiscales del recibo (nombre, NIT, dirección), métodos de pago activos, usuarios del equipo e impresora térmica.",
    quickSteps: [
      "Ve a Configuración → General y completa nombre comercial, NIT, dirección y pie de recibo.",
      "En M. Pago deja activos solo los medios que realmente recibes en caja.",
      "En Equipo crea las cuentas de tus cajeros, meseros o domiciliarios y asigna su rol.",
      "En Impresoras configura tu impresora IP si usas red local, o deja impresión directa USB 80mm.",
    ],
    guideAnchor: "guia-tienda-config",
  },
  "excel-maestro": {
    id: "excel-maestro",
    title: "2. Cómo llenar y subir el Excel Maestro",
    durationLabel: "4:00",
    roles: ["admin"],
    youtubeId: "",
    summary:
      "Carga decenas o cientos de productos, insumos, modificadores y recetas en minutos sin duplicar registros existentes.",
    quickSteps: [
      "Descarga la Plantilla Maestra (o Plantilla Retail) desde el botón Excel Maestro.",
      "Llena las hojas en orden: 1_Insumos → 2_Modificadores → 3_Productos → 4_Recetas.",
      "Escribe los valores exactos sin símbolos '$' (usa puntos o números limpios) y revisa la vista previa antes de confirmar.",
    ],
    guideAnchor: "guia-excel",
  },
  productos: {
    id: "productos",
    title: "3. Productos, precios, costos y códigos de barras",
    durationLabel: "3:00",
    roles: ["admin"],
    youtubeId: "",
    summary:
      "Crea categorías, productos, precio de venta y precio de costo unitario para ver márgenes reales y alertas de stock.",
    quickSteps: [
      "Crea primero tus categorías y luego añade cada producto con Precio de Venta y Costo Unitario.",
      "Elige Modo de Inventario: Stock Directo 1 a 1 (retail/bebidas), Receta de Insumos (cocina) o Sin control.",
      "Aunque no cargues recetas el Día 1, dejar el Costo Unitario lleno ya calcula tu Rentabilidad (P&G).",
    ],
    guideAnchor: "guia-productos",
  },
  "caja-pos": {
    id: "caja-pos",
    title: "4. Abrir caja, vender, cobrar (Efectivo / Mixto) y tirilla 80mm",
    durationLabel: "3:00",
    roles: ["admin", "cajero"],
    youtubeId: "",
    summary:
      "Flujo completo del cajero en mostrador: apertura de base, escaneo o selección rápida, pago mixto, devuelta e impresión.",
    quickSteps: [
      "Antes de la primera venta del día, abre la caja en Ventas → Arqueos con la base inicial en efectivo.",
      "En POS / Caja escanea el código de barras o toca los productos y elige variantes/modificadores.",
      "Pulsa Cobrar, usa billetes rápidos o Pago Mixto (2 medios) y confirma la impresión 80mm si aplica.",
    ],
    guideAnchor: "guia-caja-rapida",
  },
  mesas: {
    id: "mesas",
    title: "5. Mesas, comandas a cocina y dividir cuenta",
    durationLabel: "3:00",
    roles: ["admin", "cajero", "mesero"],
    youtubeId: "",
    summary:
      "Toma pedidos por mesa, envía comandas automáticas a cocina/barra, imprime pre-cuenta y divide la cuenta cuando pagan separado.",
    quickSteps: [
      "En Mesas toca una mesa libre para abrir la cuenta y agrega los productos del cliente.",
      "Envía a preparación para disparar la comanda a la impresora asignada.",
      "Usa Dividir Cuenta si los clientes desean pagar por separado o cierra la mesa al cobrar.",
    ],
    guideAnchor: "guia-ordenes",
  },
  "domicilios-web": {
    id: "domicilios-web",
    title: "6. Domicilios, repartidores y pedidos de Tienda Online",
    durationLabel: "3:00",
    roles: ["admin", "cajero", "domiciliario"],
    youtubeId: "",
    summary:
      "Recibe pedidos desde tu catálogo web público (/t/tu-negocio), despacha con domiciliario y liquida el recaudo al volver.",
    quickSteps: [
      "Activa tu Tienda Online y comparte tu enlace público o código QR con tus clientes.",
      "Acepta pedidos web entrantes desde la campana o Domicilios y asigna el repartidor.",
      "Liquida el recaudo de cada domicilio al cierre para que entre al arqueo del turno.",
    ],
    guideAnchor: "guia-tienda-config",
  },
  "ventas-arqueos": {
    id: "ventas-arqueos",
    title: "7. Ventas, cambio de método de pago, anulaciones y cierre de caja",
    durationLabel: "4:00",
    roles: ["admin", "cajero"],
    youtubeId: "",
    summary:
      "Reimprime tirillas, corrige un método de pago mal cobrado (Efectivo ↔ Transferencia ↔ Mixto) y cuadra el arqueo al cierre.",
    quickSteps: [
      "En Ventas filtra por fecha o medio de pago y reimprime cualquier recibo 80mm en un clic.",
      "Si el cajero cobró en Transferencia pero pagaron en Efectivo, abre el detalle y usa Cambiar Método de Pago con motivo.",
      "Al terminar el turno, ve a Arqueos → Cerrar Caja, cuenta los billetes físicos y valida la diferencia.",
    ],
    guideAnchor: "guia-ventas-arqueo",
  },
  transferya: {
    id: "transferya",
    title: "8. Conciliación automática de transferencias con TransferYA",
    durationLabel: "2:00",
    roles: ["admin", "cajero"],
    youtubeId: TRANSFERYA_VIDEO_ID,
    summary:
      "Verifica pagos reales de Nequi, Daviplata y banco 1 a 1 en caja sin entregar claves bancarias ni caer en comprobantes falsos.",
    quickSteps: [
      "Conecta tu Merchant ID de TransferYA en Configuración (o al contratar el módulo).",
      "Abre Conciliar Transferencias desde Arqueos/Ventas para cruzar los abonos recibidos contra las ventas.",
      "Confirma en segundos qué transferencias ya cayeron realmente a tu cuenta.",
    ],
    guideAnchor: "guia-transferya",
  },
  "gastos-rentabilidad": {
    id: "gastos-rentabilidad",
    title: "9. Gastos fijos en 1 clic y Rentabilidad real (P&G)",
    durationLabel: "4:00",
    roles: ["admin"],
    youtubeId: "",
    summary:
      "Registra gastos del turno vs. gastos fijos del mes (arriendo, nómina) y lee tu Ganancia Neta y Punto de Equilibrio.",
    quickSteps: [
      "Registra egresos diarios de gaveta indicando la caja abierta en 'Descontar de Caja'.",
      "Usa Plantilla Gastos Fijos una vez al mes para cargar Arriendo, Nómina y Servicios en 1 clic.",
      "En Ventas → Rentabilidad (P&G) revisa Ventas, Costo (Kardex o costo unitario), Mermas, Gastos y Ganancia Neta.",
    ],
    guideAnchor: "guia-rentabilidad",
  },
  "clientes-creditos": {
    id: "clientes-creditos",
    title: "10. Clientes, ventas a crédito (fiados) y abonos",
    durationLabel: "3:00",
    roles: ["admin", "cajero"],
    youtubeId: "",
    summary:
      "Lleva el directorio de clientes, cobra ventas a crédito (único o mixto), registra abonos en caja y cobra por WhatsApp.",
    quickSteps: [
      "Selecciona o crea el cliente al cobrar con método Crédito (también en Pago Mixto).",
      "En Créditos consulta cuánto debe cada cliente y su historial detallado de cargos y abonos.",
      "Registra abonos indicando si entran a la caja abierta o a banco y envía recordatorios por WhatsApp.",
    ],
    guideAnchor: "guia-clientes-creditos",
  },
  proveedores: {
    id: "proveedores",
    title: "11. Proveedores, facturas de compra con stock y cuentas por pagar",
    durationLabel: "4:00",
    roles: ["admin"],
    youtubeId: "",
    summary:
      "Centraliza qué te surte cada proveedor, registra facturas que suman inventario/CPP automáticamente y controla vencimientos.",
    quickSteps: [
      "Crea tus proveedores y vincula qué categorías, productos o insumos te surte cada uno.",
      "Registra facturas de compra cargando las líneas: suma stock al instante y recalcula el Costo Promedio (CPP).",
      "Controla facturas vencidas o por vencer desde el semáforo y registra abonos desde caja o banco.",
    ],
    guideAnchor: "guia-proveedores",
  },
  "insumos-recetas": {
    id: "insumos-recetas",
    title: "12. Insumos, Recetas/Escandallos, CPP y Mermas",
    durationLabel: "4:00",
    roles: ["admin"],
    youtubeId: "",
    summary:
      "Controla materias primas por gramos/ml/unidades, arma recetas por canal (mesa vs. llevar) y audita mermas en Kardex.",
    quickSteps: [
      "Crea tus materias primas y empaques en Insumos definiendo unidad (und, g, ml), stock mínimo y costo.",
      "En Recetas asigna qué insumos descuenta cada producto y cada modificador, diferenciando mesa vs. domicilio.",
      "Registra compras para actualizar el CPP y reporta mermas/daños para que el P&G refleje tu costo real.",
    ],
    guideAnchor: "guia-recetas",
  },
};

export interface ResolvedGuideVideo {
  config: GuideVideoConfig;
  videoId: string;
  hasVideo: boolean;
  youtubeUrl: string;
  embedUrl: string;
  posterSrc: string;
}

export function resolveGuideVideo(topicId: GuideVideoTopicId): ResolvedGuideVideo {
  const config = GUIDE_VIDEOS[topicId];
  const videoId = config?.youtubeId ? extractYouTubeVideoId(config.youtubeId) : "";
  const hasVideo = Boolean(videoId);

  return {
    config,
    videoId,
    hasVideo,
    youtubeUrl: hasVideo ? `https://youtu.be/${videoId}` : "",
    embedUrl: hasVideo
      ? `https://www.youtube-nocookie.com/embed/${videoId}?autoplay=1&rel=0&modestbranding=1`
      : "",
    posterSrc: hasVideo ? `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg` : "",
  };
}

export function resolveGuideTopicForPath(
  pathname: string,
  search = ""
): GuideVideoTopicId | null {
  const path = pathname.toLowerCase();
  if (path.startsWith("/admin/guia")) return null;

  if (
    path.startsWith("/admin/products") ||
    path.startsWith("/admin/categories") ||
    path.startsWith("/admin/modifiers")
  ) {
    return "productos";
  }

  if (path.startsWith("/admin/insumos") || path.startsWith("/admin/recetas")) {
    return "insumos-recetas";
  }

  if (path.startsWith("/admin/sales")) {
    const params = new URLSearchParams(search);
    return params.get("tab") === "rentabilidad"
      ? "gastos-rentabilidad"
      : "ventas-arqueos";
  }

  if (path.startsWith("/admin/gastos")) {
    return "gastos-rentabilidad";
  }

  if (path.startsWith("/admin/customers") || path.startsWith("/admin/credits")) {
    return "clientes-creditos";
  }

  if (path.startsWith("/admin/suppliers")) {
    return "proveedores";
  }

  if (path.startsWith("/admin/tables") || path.startsWith("/restaurant/tables")) {
    return "mesas";
  }

  if (path.startsWith("/restaurant/delivery") || path.startsWith("/admin/online-store")) {
    return "domicilios-web";
  }

  if (path.startsWith("/restaurant/counter")) {
    return "caja-pos";
  }

  if (
    path.startsWith("/admin/settings") ||
    path.startsWith("/admin/team") ||
    path.startsWith("/admin/printers") ||
    path.startsWith("/admin/payment-methods") ||
    path.startsWith("/admin/permissions")
  ) {
    return "configuracion";
  }

  return null;
}

// ============================================================================
// Diccionario Oficial de Columnas del Excel Maestro (sincronizado con excelCatalog.ts)
// ============================================================================

export type ExcelSheetId = "1_Insumos" | "2_Modificadores" | "3_Productos" | "4_Recetas";

export interface ExcelColumnSpec {
  column: string;
  required: boolean;
  description: string;
  validValues: string;
  example: string;
}

export interface ExcelSheetDictionary {
  sheetId: ExcelSheetId;
  title: string;
  whenToUse: string;
  columns: ExcelColumnSpec[];
}

export const EXCEL_MASTER_DICTIONARY: Record<ExcelSheetId, ExcelSheetDictionary> = {
  "3_Productos": {
    sheetId: "3_Productos",
    title: "Hoja 3_Productos — Catálogo de venta al público",
    whenToUse:
      "Obligatoria en todos los negocios (Retail y Gastronomía). En Retail es prácticamente la única hoja que necesitas llenar.",
    columns: [
      {
        column: "SKU",
        required: false,
        description: "Código o referencia interna del producto (evita duplicados si reimportas).",
        validValues: "Texto corto sin espacios raros",
        example: "HAM-01 / RET-001",
      },
      {
        column: "Codigo_Barras",
        required: false,
        description: "Código EAN-13 o UPC para leer con pistola láser en Caja Rápida.",
        validValues: "Dígitos o alfanumérico",
        example: "7702004003508",
      },
      {
        column: "Nombre*",
        required: true,
        description: "Nombre visible del producto en POS, comanda y Tienda Online.",
        validValues: "Texto único por tienda",
        example: "Hamburguesa Clásica",
      },
      {
        column: "Categoria*",
        required: true,
        description: "Categoría del producto (si no existe, el importador la crea automáticamente).",
        validValues: "Texto (ej. Hamburguesas, Bebidas, Maquillaje)",
        example: "Hamburguesas",
      },
      {
        column: "Descripcion",
        required: false,
        description: "Descripción corta visible en ficha y Tienda Online.",
        validValues: "Texto libre",
        example: "Carne artesanal 150g con papas",
      },
      {
        column: "Precio*",
        required: true,
        description: "Precio de venta al público.",
        validValues: "Número entero o decimal sin signo '$'",
        example: "15000",
      },
      {
        column: "Costo",
        required: false,
        description:
          "Precio de compra / costo unitario. Aunque no tengas recetas, este valor alimenta tu Rentabilidad (P&G).",
        validValues: "Número >= 0 sin '$'",
        example: "10000",
      },
      {
        column: "Modo_Inventario",
        required: false,
        description: "Cómo descuenta inventario cada venta de este producto.",
        validValues: "directo (1 a 1) | receta (insumos) | ninguno (sin stock)",
        example: "directo",
      },
      {
        column: "Stock_Inicial",
        required: false,
        description: "Unidades iniciales disponibles (solo aplica si Modo_Inventario es 'directo').",
        validValues: "Número entero >= 0",
        example: "24",
      },
      {
        column: "Stock_Minimo",
        required: false,
        description: "Umbral para mostrar alerta de stock bajo en campana y Productos.",
        validValues: "Número entero >= 0",
        example: "5",
      },
      {
        column: "Grupos_Modificadores",
        required: false,
        description: "Grupos de variantes/sabores definidos en 2_Modificadores.",
        validValues: "Nombres exactos separados por coma",
        example: "Término Carne, Adiciones",
      },
      {
        column: "Descuenta_Inventario",
        required: false,
        description: "Activa o desactiva el control de inventario del producto.",
        validValues: "SI | NO",
        example: "SI",
      },
      {
        column: "Disponible",
        required: false,
        description: "Indica si el producto aparece habilitado para vender en el POS.",
        validValues: "SI | NO",
        example: "SI",
      },
      {
        column: "Visible_Online",
        required: false,
        description: "Controla si el artículo se muestra en tu catálogo web (/t/tu-negocio).",
        validValues: "SI | NO",
        example: "SI",
      },
      {
        column: "Favorito",
        required: false,
        description: "Destaca el producto en los accesos rápidos del POS.",
        validValues: "SI | NO",
        example: "NO",
      },
      {
        column: "IVA_Incluido",
        required: false,
        description: "Indica si el precio de venta ya incluye impuestos.",
        validValues: "SI | NO",
        example: "SI",
      },
    ],
  },
  "1_Insumos": {
    sheetId: "1_Insumos",
    title: "Hoja 1_Insumos — Materias primas y empaques",
    whenToUse:
      "Solo para Gastronomía / Heladería / Cocina cuando vas a controlar inventario por ingredientes o empaques.",
    columns: [
      {
        column: "SKU",
        required: false,
        description: "Referencia interna del insumo para identificarlo en recetas o compras.",
        validValues: "Texto corto opcional",
        example: "CAR-150",
      },
      {
        column: "Nombre*",
        required: true,
        description: "Nombre exacto del insumo (se usará igual en 2_Modificadores y 4_Recetas).",
        validValues: "Texto único por tienda",
        example: "Pan Brioche",
      },
      {
        column: "Categoria",
        required: false,
        description: "Clasificación interna del insumo.",
        validValues: "insumo | helado | fruta | empaque | topping | lacteo | bebida | otro",
        example: "empaque",
      },
      {
        column: "Unidad",
        required: false,
        description: "Unidad en la que controlas stock y descuentas en recetas.",
        validValues: "und | g | kg | ml | l | oz | bola | porcion",
        example: "g",
      },
      {
        column: "Stock_Inicial",
        required: false,
        description: "Cantidad física con la que arrancas en bodega.",
        validValues: "Número >= 0",
        example: "5000",
      },
      {
        column: "Stock_Minimo",
        required: false,
        description: "Stock mínimo para alerta en campana superior.",
        validValues: "Número >= 0",
        example: "1000",
      },
      {
        column: "Costo_Unitario",
        required: false,
        description: "Costo por cada unidad/gramo/ml (ej. si 1000g cuestan $18.000, aquí va 18).",
        validValues: "Número >= 0 sin '$'",
        example: "18",
      },
      {
        column: "Activo",
        required: false,
        description: "Habilita o desactiva el insumo para recetas.",
        validValues: "SI | NO",
        example: "SI",
      },
    ],
  },
  "2_Modificadores": {
    sheetId: "2_Modificadores",
    title: "Hoja 2_Modificadores — Sabores, tamaños y adiciones",
    whenToUse:
      "Cuando un producto tiene opciones obligatorias u opcionales (ej. sabores de helado, término de carne, salsas o toppings).",
    columns: [
      {
        column: "Grupo*",
        required: true,
        description: "Nombre interno del grupo de opciones.",
        validValues: "Texto (ej. Sabor de Helado)",
        example: "Toppings Adicionales",
      },
      {
        column: "Nombre_Publico",
        required: false,
        description: "Título amigable que ve el cliente en Tienda Online.",
        validValues: "Texto opcional",
        example: "Elige tus toppings",
      },
      {
        column: "Logica_Precio",
        required: false,
        description: "Cómo se calcula el recargo si el cliente elige varias opciones.",
        validValues: "sum (suma) | max (mayor valor) | average (promedio)",
        example: "sum",
      },
      {
        column: "Min_Seleccion",
        required: false,
        description: "0 = opcional; 1 o más = el POS obliga a elegir antes de agregar.",
        validValues: "Entero >= 0",
        example: "1",
      },
      {
        column: "Max_Seleccion",
        required: false,
        description: "Cantidad máxima de opciones que se pueden marcar en ese grupo.",
        validValues: "Entero >= 1",
        example: "3",
      },
      {
        column: "Opcion*",
        required: true,
        description: "Nombre de cada opción dentro del grupo (una fila por opción).",
        validValues: "Texto",
        example: "Chispas de Chocolate",
      },
      {
        column: "Precio_Extra",
        required: false,
        description: "Valor adicional que suma esta opción al precio base del producto.",
        validValues: "Número >= 0 sin '$'",
        example: "2000",
      },
      {
        column: "Insumo_Descuenta",
        required: false,
        description: "Nombre exacto o SKU de 1_Insumos si esta opción descuenta materia prima.",
        validValues: "Coincidencia exacta con 1_Insumos",
        example: "Chispas de Chocolate",
      },
      {
        column: "Cantidad_Insumo",
        required: false,
        description: "Cantidad (en la unidad del insumo) que descuenta al elegir esta opción.",
        validValues: "Número > 0",
        example: "20",
      },
    ],
  },
  "4_Recetas": {
    sheetId: "4_Recetas",
    title: "Hoja 4_Recetas — Escandallos e insumos por producto",
    whenToUse:
      "Opcional en Gastronomía para descontar ingredientes y empaques automáticamente en cada venta cerrada.",
    columns: [
      {
        column: "Producto*",
        required: true,
        description: "Nombre exacto del producto creado en 3_Productos.",
        validValues: "Coincidencia exacta con 3_Productos.Nombre*",
        example: "Ensalada de Frutas Clásica",
      },
      {
        column: "Insumo*",
        required: true,
        description: "Nombre exacto o SKU del insumo creado en 1_Insumos.",
        validValues: "Coincidencia exacta con 1_Insumos",
        example: "Vaso Ensalada 12oz",
      },
      {
        column: "Cantidad*",
        required: true,
        description: "Cantidad que consume 1 unidad vendida (en la unidad del insumo).",
        validValues: "Número > 0",
        example: "250",
      },
      {
        column: "Merma_Porcentaje",
        required: false,
        description: "Porcentaje extra de merma técnica al preparar (0 a 99).",
        validValues: "Número entre 0 y 99",
        example: "5",
      },
      {
        column: "Canal",
        required: false,
        description: "En qué tipo de venta se descuenta este insumo (ideal para desechables).",
        validValues: "all | mesa | llevar_domicilio | domicilio | recoger",
        example: "llevar_domicilio",
      },
      {
        column: "Notas",
        required: false,
        description: "Observación interna de preparación o empaque.",
        validValues: "Texto libre opcional",
        example: "Solo aplica para llevar o domicilio",
      },
    ],
  },
};

export const EXCEL_COMMON_ERRORS: { mistake: string; fix: string }[] = [
  {
    mistake: "Escribir nombres distintos entre 3_Productos / 1_Insumos y 4_Recetas",
    fix: "Copia y pega exactamente el mismo nombre (o usa el SKU en el insumo) para que el importador enlace la receta sin advertencias.",
  },
  {
    mistake: "Confundir Costo_Unitario por bulto vs. por unidad de medida (g/ml)",
    fix: "Si compras 1 kilo (1.000 g) a $18.000 y la unidad del insumo es 'g', el Costo_Unitario es 18 (no 18000).",
  },
  {
    mistake: "Dejar Modo_Inventario en 'receta' para bebidas o productos retail",
    fix: "Usa 'directo' en bebidas embotelladas o productos retail con Stock_Inicial para que descuenten 1 a 1 automáticamente.",
  },
  {
    mistake: "Poner texto como '15 mil' o símbolos raros en Precio o Costo",
    fix: "Escribe solo el número (ej: 15000). Si usas decimales en gramos/litros, el importador acepta formato estándar.",
  },
  {
    mistake: "Editar masivamente sin guardar respaldo previo",
    fix: "Antes de una actualización grande, pulsa 'Exportar Catálogo' para conservar una copia de seguridad en tu computador.",
  },
];
