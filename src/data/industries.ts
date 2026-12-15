import type { PlanCode } from "../lib/themes";
import {
  NICHE_VIDEOS,
  extractYouTubeVideoId,
  type BusinessNicheSlug,
} from "../config/videos";

export type BusinessNicheFamily = "retail" | "gastronomia";

export type NicheIconKey =
  | "sparkles"
  | "shopping-basket"
  | "wrench"
  | "gift"
  | "shirt"
  | "smartphone"
  | "wine"
  | "paw-print"
  | "utensils"
  | "flame"
  | "ice-cream"
  | "coffee";

export interface BusinessNicheTestimonial {
  businessName: string;
  city: string;
  author: string;
  quote: string;
}

export interface BusinessNicheProfile {
  slug: BusinessNicheSlug;
  name: string;
  shortName: string;
  family: BusinessNicheFamily;
  iconKey: NicheIconKey;
  headline: string;
  subheadline: string;
  painPoints: string[];
  howMuvendiAdapts: string[];
  activeModules: string[];
  recommendedPlan: Extract<PlanCode, "emprendedor" | "pro">;
  screenshotSrc: string;
  screenshotTitle: string;
  screenshotCaption: string;
  seoTitle: string;
  seoDescription: string;
  /** Espacios opcionales listos para conectar video o caso real autorizado por sector. */
  videoId?: string;
  testimonial?: BusinessNicheTestimonial;
}

/**
 * Catálogo oficial de los 12 sectores comerciales 100% compatibles con Muvendi hoy.
 * Fuente única compartida por la Landing principal (Fase A) y las rutas `/pos/:slug` (Fase B).
 */
const RAW_BUSINESS_NICHES: BusinessNicheProfile[] = [
  {
    slug: "cosmeticos",
    name: "Cosméticos y Perfumerías",
    shortName: "Tienda de Cosméticos",
    family: "retail",
    iconKey: "sparkles",
    headline: "Vende por código de barras y exhibe tu catálogo 24/7 sin comisiones.",
    subheadline:
      "Ideal para maquillaje, skincare, perfumería y cuidado capilar con cientos de referencias por tono, aroma y presentación.",
    painPoints: [
      "Vender un producto en caja cuando ya no quedaba existencia física.",
      "Perder tiempo buscando a qué proveedor comprarle cada loción o marca.",
      "Responder precios y fotos uno por uno por WhatsApp todo el día.",
    ],
    howMuvendiAdapts: [
      "Caja Rápida en 1 paso: escanea con lector láser, cobra y descuenta stock 1 a 1 al instante.",
      "Bloqueo automático sin stock y campana de alerta temprana antes de quedarte sin best-sellers.",
      "Etiquetas de código de barras (50×25 mm y 32×25 mm) para marcar envases y cajas.",
      "Tienda Online marca blanca con QR (/t/tu-tienda) y búsqueda inversa de proveedores por línea.",
    ],
    activeModules: [
      "Caja Rápida 1 Paso",
      "Código de Barras y Etiquetas",
      "Stock Directo + Alertas",
      "Proveedores y Cuentas por Pagar",
      "Tienda Online QR",
    ],
    recommendedPlan: "pro",
    screenshotSrc: "/landing/real/captura-retail-pos.webp",
    screenshotTitle: "Muvendi en Tienda de Cosméticos — Caja Rápida",
    screenshotCaption:
      "Escaneo directo con lector de barras, control exacto por tono/referencia y cliente asignado desde mostrador.",
    seoTitle: "Software POS para Tiendas de Cosméticos y Perfumerías | Muvendi",
    seoDescription:
      "Sistema POS para tiendas de cosméticos y skincare en Colombia: código de barras, bloqueo sin stock, etiquetas, proveedores y tienda online con QR.",
  },
  {
    slug: "minimercados",
    name: "Minimercados y Tiendas de Barrio",
    shortName: "Minimercado",
    family: "retail",
    iconKey: "shopping-basket",
    headline: "Cobra rápido en horas pico, controla fiados y cuadra Nequi sin enredos.",
    subheadline:
      "Diseñado para tiendas de barrio, autoservicios y despensas con alta rotación diaria de efectivo, transferencias y crédito.",
    painPoints: [
      "Filas lentas en caja digitando precios de memoria.",
      "Cuadernos de fiados perdidos o clientes que se olvidan de abonar.",
      "Descuadres entre lo que dice el cajón y los comprobantes de Nequi/Daviplata.",
    ],
    howMuvendiAdapts: [
      "Escáner USB ultrarrápido + carga masiva de catálogo desde Excel en minutos.",
      "Módulo de Clientes y Fiados con registro de abonos en caja y cobro amigable por WhatsApp.",
      "Pagos mixtos (parte efectivo, parte Nequi/fiado) y arqueo exacto de efectivo físico.",
      "Verificación 1 a 1 con transferYA para evitar pantallazos falsos en hora pico.",
    ],
    activeModules: [
      "Caja Rápida 1 Paso",
      "Lector Láser USB",
      "Clientes y Fiados",
      "Arqueo + P&G Real",
      "transferYA Opcional",
    ],
    recommendedPlan: "emprendedor",
    screenshotSrc: "/landing/real/captura-retail-pos.webp",
    screenshotTitle: "Muvendi para Minimercados y Tiendas",
    screenshotCaption:
      "Cobro ágil con lector de código de barras, cliente habitual y control de existencias en mostrador.",
    seoTitle: "Sistema POS para Minimercados y Tiendas de Barrio | Muvendi",
    seoDescription:
      "Agiliza la caja de tu minimercado o tienda con Muvendi: lector de código de barras, inventario 1 a 1, control de fiados y arqueo diario exacto.",
  },
  {
    slug: "ferreterias",
    name: "Ferreterías y Repuestos",
    shortName: "Ferretería",
    family: "retail",
    iconKey: "wrench",
    headline: "Controla miles de referencias, facturas a proveedores y tu dinero en bodega.",
    subheadline:
      "Hecho para ferreterías, eléctricas y almacenes de repuestos que necesitan saber quién surte cada pieza y cuánto deben pagar.",
    painPoints: [
      "No recordar qué proveedor vende un tornillo, herramienta o repuesto específico.",
      "Facturas de proveedores vencidas por falta de un semáforo claro de pagos.",
      "Desconocer cuánto dinero real hay invertido en inventario y cuánto deja cada venta.",
    ],
    howMuvendiAdapts: [
      "Búsqueda inversa de proveedores: escribe el producto o rubro y mira al instante quién lo surte.",
      "Cuentas por Pagar con semáforo de facturas vencidas, próximas a vencer y abonos parciales.",
      "Impresión de etiquetas de código de barras para artículos sin código de fábrica.",
      "Valorización de inventario (costo vs. venta) y carga masiva desde Excel.",
    ],
    activeModules: [
      "Proveedores y Cartera",
      "Carga Masiva Excel",
      "Etiquetas de Barras",
      "Costo Real Promedio",
      "Stock Directo 1 a 1",
    ],
    recommendedPlan: "pro",
    screenshotSrc: "/landing/real/captura-proveedores.webp",
    screenshotTitle: "Proveedores y Cuentas por Pagar para Ferreterías",
    screenshotCaption:
      "Directorio por producto surtido, facturas pendientes, vencimientos y registro directo de abonos.",
    seoTitle: "Software POS para Ferreterías y Repuestos en Colombia | Muvendi",
    seoDescription:
      "Controla el inventario, códigos de barras, etiquetas, proveedores y cuentas por pagar de tu ferretería o venta de repuestos con Muvendi.",
  },
  {
    slug: "papelerias",
    name: "Papelerías y Piñaterías",
    shortName: "Papelería / Piñatería",
    family: "retail",
    iconKey: "gift",
    headline: "Marca cada artículo, arma combos por temporada y cobra sin demoras.",
    subheadline:
      "Pensado para papelerías, misceláneas, cacharrerías y piñaterías con cientos de artículos pequeños de distinto margen.",
    painPoints: [
      "Artículos de piñatería o escolar que llegan sin código de barras impreso.",
      "No saber cuál es el margen real al comprar a distintos precios durante el año.",
      "Quiebres de stock inesperados en temporadas altas (escolar, fiestas, diciembre).",
    ],
    howMuvendiAdapts: [
      "Generador automático de códigos EAN-13 internos e impresión de etiquetas térmicas o en hoja A4.",
      "Cálculo automático de costo real y ganancia por producto al registrar compras.",
      "Alertas visuales de stock mínimo y reposición desde la campana del panel.",
      "Tienda online lista para recibir pedidos de decoraciones, kits o útiles escolares.",
    ],
    activeModules: [
      "Etiquetas 50×25 / A4",
      "Códigos Propios EAN-13",
      "Caja Rápida + Favoritos",
      "Alertas de Reposición",
      "Ganancias Reales",
    ],
    recommendedPlan: "emprendedor",
    screenshotSrc: "/landing/real/captura-retail-pos.webp",
    screenshotTitle: "Caja Rápida y Etiquetado para Papelerías",
    screenshotCaption:
      "Botones de favoritos para ítems sin código y lectura instantánea para cuadernos, kits y piñatería.",
    seoTitle: "Sistema POS para Papelerías, Misceláneas y Piñaterías | Muvendi",
    seoDescription:
      "Organiza tu papelería o piñatería con Muvendi: genera códigos de barras propios, imprime etiquetas, controla stock y calcula tu ganancia real.",
  },
  {
    slug: "ropa-y-calzado",
    name: "Ropa, Calzado y Boutiques",
    shortName: "Boutique de Ropa y Calzado",
    family: "retail",
    iconKey: "shirt",
    headline: "Vende en mostrador y por Instagram/WhatsApp con catálogo online propio.",
    subheadline:
      "Para boutiques, zapaterías y tiendas de accesorios que combinan vitrina física con pedidos diarios por redes sociales.",
    painPoints: [
      "Vender por Instagram la última talla que ya se acababa de vender en el local.",
      "Etiquetar prendas o cajas de zapatos a mano sin código ni precio claro.",
      "Perder ventas de clientas habituales que piden fiado o abonos quincenales.",
    ],
    howMuvendiAdapts: [
      "Catálogo web (/t/tu-boutique) con fotos, precios y stock sincronizado en tiempo real con la caja.",
      "Impresión de etiquetas con nombre de tienda, precio y código para cajas de calzado y marquillas.",
      "Control completo de fiados y abonos con recordatorio elegante por WhatsApp.",
      "Conciliación con transferYA para confirmar al instante transferencias de Nequi o Bancolombia.",
    ],
    activeModules: [
      "Tienda Online + QR",
      "Etiquetas Comerciales",
      "Fiados y Abonos",
      "Stock Sincronizado",
      "Combo transferYA",
    ],
    recommendedPlan: "pro",
    screenshotSrc: "/landing/real/captura-tienda-qr.webp",
    screenshotTitle: "Catálogo Web Marca Blanca para Boutiques y Calzado",
    screenshotCaption:
      "Tienda pública con logo propio, categorías limpias y pedidos directos sin comisiones por venta.",
    seoTitle: "POS y Tienda Online para Boutiques de Ropa y Calzado | Muvendi",
    seoDescription:
      "Sincroniza tu boutique de ropa o calzado con catálogo web QR, etiquetas de barras, control de abonos/créditos y conciliación transferYA.",
  },
  {
    slug: "tecnologia",
    name: "Tecnología y Celulares",
    shortName: "Tienda de Tecnología",
    family: "retail",
    iconKey: "smartphone",
    headline: "Protege cada equipo, controla pagos mixtos y mira tu utilidad real al día.",
    subheadline:
      "Enfocado en tiendas de accesorios móviles, audio, cómputo y periféricos que manejan tickets altos y múltiples medios de pago.",
    painPoints: [
      "Clientes que pagan mitad efectivo, mitad transferencia o tarjeta en la misma compra.",
      "Alto valor en bodega sin reporte claro de capital invertido vs. ganancia.",
      "Riesgo alto ante comprobantes falsos en ventas de montos elevados.",
    ],
    howMuvendiAdapts: [
      "Cobro ágil con pagos mixtos divididos en caja (Efectivo + Transferencia + Datáfono).",
      "Reporte real de ventas, gastos y cuánto te queda libre cada mes.",
      "Valorización total de inventario (dinero invertido vs. valor de venta) exportable a Excel.",
      "Verificación 1 a 1 contra transferYA para validar al instante transferencias de alto monto.",
    ],
    activeModules: [
      "Pagos Mixtos en Caja",
      "Ganancias Netas Reales",
      "Control de Códigos y Stock",
      "Cruce transferYA",
      "Proveedores",
    ],
    recommendedPlan: "emprendedor",
    screenshotSrc: "/landing/real/captura-finanzas-creditos.webp",
    screenshotTitle: "Ganancias Reales y Punto de Equilibrio en Tecnología",
    screenshotCaption:
      "Control exacto de ventas netas, costo real de inventario, gastos operativos y utilidad neta mensual.",
    seoTitle: "Software POS para Tiendas de Tecnología y Celulares | Muvendi",
    seoDescription:
      "Administra tu tienda de tecnología y accesorios con Muvendi: pagos mixtos, ganancias reales, control por código y validación de transferencias.",
  },
  {
    slug: "licoreras",
    name: "Licoreras y Estancos",
    shortName: "Licorera",
    family: "retail",
    iconKey: "wine",
    headline: "Atiende domicilios nocturnos rápido, sin descuadres de repartidores ni Nequi.",
    subheadline:
      "Optimizado para licoreras, cigarrerías y distribuidoras nocturnas donde la velocidad, el domicilio y la verificación de transferencias son vitales.",
    painPoints: [
      "Comprobantes de transferencia falsos o repetidos en entregas nocturnas.",
      "Descuadres al final de la noche liquidando efectivo y domicilios a varios repartidores.",
      "Quedarse sin stock de cervezas o botellas clave a mitad del fin de semana.",
    ],
    howMuvendiAdapts: [
      "Cruce nocturno automático 1 a 1 con transferYA para domicilios y mostrador.",
      "Módulo de Domicilios con asignación de repartidor, tarifa de envío y liquidación de efectivo.",
      "Tienda Web 24/7 con QR para recibir pedidos nocturnos con alerta sonora en caja.",
      "Bloqueo automático sin stock y control por turno para cajeros nocturnos.",
    ],
    activeModules: [
      "Caja Rápida + Barras",
      "Domicilios y Repartidores",
      "Tienda Web 24/7",
      "Alerta Sonora En Vivo",
      "Conciliación Nocturna",
    ],
    recommendedPlan: "pro",
    screenshotSrc: "/landing/real/captura-retail-pos.webp",
    screenshotTitle: "Operación Ágil de Caja y Domicilios para Licoreras",
    screenshotCaption:
      "Lectura inmediata por código de barras, pagos mixtos y control estricto de existencias.",
    seoTitle: "Sistema POS para Licoreras y Domicilios Nocturnos | Muvendi",
    seoDescription:
      "Vende más rápido en tu licorera con Muvendi: lector de código de barras, tienda web nocturna, liquidación de domicilios y cruce transferYA.",
  },
  {
    slug: "pet-shops",
    name: "Tiendas de Mascotas (Pet Shops)",
    shortName: "Pet Shop",
    family: "retail",
    iconKey: "paw-print",
    headline: "Controla concentrados, snacks, accesorios y envíos recurrentes a domicilio.",
    subheadline:
      "Pensado para tiendas de mascotas y agropuntos que combinan venta en mostrador, servicios y entregas periódicas a clientes frecuentes.",
    painPoints: [
      "Perder recompra de clientes que compran alimento cada mes sin recordatorio.",
      "Confusión combinando cobros de accesorios con servicios sin inventario (baño/peluquería).",
      "Pedidos por WhatsApp largos que consumen tiempo digitando dirección y total.",
    ],
    howMuvendiAdapts: [
      "Combina productos con stock 1 a 1 (concentrados/snacks) con servicios sin stock en un mismo catálogo.",
      "Ficha de clientes con teléfono, dirección habitual e historial de compras y créditos.",
      "Tienda Online QR para que tus clientes reordenen su alimento favorito en 30 segundos.",
      "Control de proveedores y alertas automáticas antes de agotar marcas líderes.",
    ],
    activeModules: [
      "Stock Directo + Servicios",
      "Clientes e Historial",
      "Tienda Online QR",
      "Domicilios WhatsApp",
      "Proveedores",
    ],
    recommendedPlan: "pro",
    screenshotSrc: "/landing/real/captura-tienda-qr.webp",
    screenshotTitle: "Catálogo Web para Recompra Fácil en Pet Shops",
    screenshotCaption:
      "Tus clientes piden concentrado, arena o snacks desde el celular y el pedido suena directo en caja.",
    seoTitle: "Software POS para Tiendas de Mascotas y Pet Shops | Muvendi",
    seoDescription:
      "Gestiona inventario, servicios, clientes frecuentes, domicilios y tienda online QR para tu Pet Shop o tienda de mascotas con Muvendi.",
  },
  {
    slug: "restaurantes",
    name: "Restaurantes y Gastrobares",
    shortName: "Restaurante",
    family: "gastronomia",
    iconKey: "utensils",
    headline: "Salas, mesas desde el celular, comandas por estación y división de cuenta.",
    subheadline:
      "Control total del salón, cocina, barra y caja para restaurantes, bares y gastrobares con atención a la mesa.",
    painPoints: [
      "Comandas en papel perdidas o platos demorados entre meseros, cocina y barra.",
      "Problemas cuando un grupo de clientes pide dividir la cuenta en mesas.",
      "No saber cuál es el costo real ni la merma de cada plato del menú.",
    ],
    howMuvendiAdapts: [
      "Mapa interactivo de mesas por zonas (Salón, Terraza) con toma de pedidos desde celular/tablet.",
      "Impresión térmica automática de comandas por categoría (Cocina vs. Bar) con notas y modificadores.",
      "Traslado de mesa y división de cuenta en segundos sin reingresar productos.",
      "Recetas por ingrediente con descuento automático de inventario y cálculo real de ganancia.",
    ],
    activeModules: [
      "Mapa de Mesas y Zonas",
      "Comandas Cocina/Bar",
      "División de Cuenta",
      "Recetas e Insumos",
      "Domicilios + Arqueo",
    ],
    recommendedPlan: "pro",
    screenshotSrc: "/landing/real/captura-restaurante-mesas.webp",
    screenshotTitle: "Mapa de Mesas en Tiempo Real para Restaurantes",
    screenshotCaption:
      "Visualiza mesas libres y ocupadas por salón, traslada cuentas y envía comandas automáticas.",
    seoTitle: "Sistema POS para Restaurantes, Bares y Gastrobares | Muvendi",
    seoDescription:
      "Digitaliza tu restaurante con Muvendi: mapa de mesas, comandas en cocina/barra, división de cuenta, recetas con insumos y arqueo diario.",
  },
  {
    slug: "comidas-rapidas",
    name: "Comidas Rápidas y Pizzerías",
    shortName: "Comidas Rápidas",
    family: "gastronomia",
    iconKey: "flame",
    headline: "Adiciones claras en cocina, pedidos web por QR y control de domicilios.",
    subheadline:
      "Hecho para hamburgueserías, pizzerías, perrerías y asaderos con alto ritmo de mostrador, personalizaciones y domicilios.",
    painPoints: [
      "Errores en cocina con notas como «sin cebolla, con extra queso o doble salsa».",
      "Pedidos de domicilio por WhatsApp difíciles de cuadrar con el domiciliario.",
      "Gasto invisible de empaques, cajas, bolsas y salsas en cada envío.",
    ],
    howMuvendiAdapts: [
      "Modificadores de productos (adiciones, salsas, términos, combos) impresos claros en comanda.",
      "Recetas inteligentes que descuentan empaques y domicilios solo cuando aplica envío/llevar.",
      "Tienda Web QR sin comisiones con alerta sonora en caja y envío automático al WhatsApp del cliente.",
      "Módulo de Domicilios con cálculo de tiempo estimado, repartidor y cuadre exacto de efectivo.",
    ],
    activeModules: [
      "Modificadores y Extras",
      "Comandas 80/58 mm",
      "Tienda Online Sin Comisiones",
      "Domicilios y Repartidores",
      "Empaques por Canal",
    ],
    recommendedPlan: "pro",
    screenshotSrc: "/landing/real/captura-restaurante-mesas.webp",
    screenshotTitle: "Control de Mostrador, Mesas y Domicilios en Comidas Rápidas",
    screenshotCaption:
      "Flujo veloz de comandas a cocina, pedidos web en vivo y control de entregas a domicilio.",
    seoTitle: "Software POS para Comidas Rápidas, Hamburgueserías y Pizzerías | Muvendi",
    seoDescription:
      "Agiliza tu negocio de comidas rápidas con Muvendi: comandas con adiciones, tienda web QR sin comisiones, domicilios y control de empaques.",
  },
  {
    slug: "heladerias",
    name: "Heladerías y Fruterías",
    shortName: "Heladería / Frutería",
    family: "gastronomia",
    iconKey: "ice-cream",
    headline: "Descuenta bolas de helado, gramos de fruta, conos y vasos en cada venta.",
    subheadline:
      "Creado y probado en heladerías y fruterías reales para controlar sabores, toppings, ensaladas de frutas y malteadas sin fugas.",
    painPoints: [
      "No saber cuánta utilidad queda después de descontar fruta, helado, crema, vasos y cucharas.",
      "Modificadores de sabores (vainilla, fresa, chocolate) que consumen insumos distintos.",
      "Fugas por desperdicios o mermas de fruta fresca que nunca se registran.",
    ],
    howMuvendiAdapts: [
      "Recetas exactas por producto y por sabor/modificador seleccionado por el cliente.",
      "Registro de porcentaje de desperdicio en recetas e insumos para calcular el costo real exacto.",
      "Control diferenciado de vasos, tapas y cucharas solo cuando el pedido es para llevar o domicilio.",
      "Catálogo web QR con selección guiada de sabores y toppings directo desde el celular.",
    ],
    activeModules: [
      "Recetas + Sabores",
      "Control de Gramos y Desperdicios",
      "Empaques por Canal",
      "Tienda Online QR",
      "Ganancias Reales",
    ],
    recommendedPlan: "pro",
    screenshotSrc: "/landing/real/captura-heladeria-recetas.webp",
    screenshotTitle: "Recetas y Márgenes Reales para Heladerías y Fruterías",
    screenshotCaption:
      "Margen bruto calculado automáticamente por copa, cono, ensalada de frutas o malteada.",
    seoTitle: "Sistema POS para Heladerías y Fruterías en Colombia | Muvendi",
    seoDescription:
      "Controla sabores, toppings, gramos de fruta, empaques, mermas y márgenes reales en tu heladería o frutería con Muvendi.",
  },
  {
    slug: "cafeterias-panaderias",
    name: "Cafeterías y Panaderías",
    shortName: "Cafetería / Panadería",
    family: "gastronomia",
    iconKey: "coffee",
    headline: "Combina vitrina de mostrador rápida con mesas, bebidas preparadas e insumos.",
    subheadline:
      "Perfecto para cafés de especialidad, panaderías y reposterías que venden productos listos en mostrador y preparaciones en barra.",
    painPoints: [
      "Vender pan/repostería de vitrina rápido mientras se atienden mesas con café y desayunos.",
      "No controlar el consumo de leche, café en grano, vasos y pitillos en barra.",
      "Cierres de caja complejos cuando hay varios turnos de mañana y tarde.",
    ],
    howMuvendiAdapts: [
      "Modo mixto: productos empacados con stock 1 a 1 + bebidas calientes/frías por receta.",
      "Modificadores para tipo de leche, tamaño, endulzante o adiciones de pastelería.",
      "Impresión de comandas hacia barra de café y control completo de turnos mañana/tarde.",
      "Tienda online QR para pedidos anticipados para recoger o desayunos a domicilio.",
    ],
    activeModules: [
      "Stock Mixto (1 a 1 + Recetas)",
      "Modificadores de Bebida",
      "Mesas + Mostrador Rápido",
      "Turnos Mañana/Tarde",
      "Tienda Web QR",
    ],
    recommendedPlan: "pro",
    screenshotSrc: "/landing/real/captura-heladeria-recetas.webp",
    screenshotTitle: "Recetas, Insumos y Márgenes para Cafeterías y Panaderías",
    screenshotCaption:
      "Controla grano, leche, empaques y márgenes brutos de cada bebida o producto de pastelería.",
    seoTitle: "Software POS para Cafeterías, Panaderías y Reposterías | Muvendi",
    seoDescription:
      "Administra tu cafetería o panadería con Muvendi: mostrador rápido, mesas, recetas de bebidas, control de turnos y tienda online QR.",
  },
];

export const BUSINESS_NICHES: BusinessNicheProfile[] = RAW_BUSINESS_NICHES.map((niche) => {
  const resolvedId = extractYouTubeVideoId(
    niche.videoId || NICHE_VIDEOS[niche.slug]?.youtubeId || ""
  );
  return {
    ...niche,
    videoId: resolvedId || undefined,
  };
});

export function getBusinessNicheBySlug(slug?: string | null): BusinessNicheProfile | undefined {
  if (!slug) return undefined;
  const clean = slug.trim().toLowerCase();
  return BUSINESS_NICHES.find((n) => n.slug === clean);
}
