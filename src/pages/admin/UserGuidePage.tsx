import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  BookOpen,
  Search,
  UtensilsCrossed,
  Package,
  ChefHat,
  FileSpreadsheet,
  ShoppingCart,
  DollarSign,
  Receipt,
  TrendingUp,
  Store,
  Settings,
  ArrowRight,
  CheckCircle2,
  AlertTriangle,
  Sparkles,
  HelpCircle,
  Users,
  ScanBarcode,
  History,
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { BRAND, BRAND_ENDORSED_NAME } from "@/config/brand";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";

type GuideRole = "todos" | "admin" | "cajero" | "mesero" | "domiciliario";

interface GuideModule {
  id: string;
  title: string;
  subtitle: string;
  icon: typeof BookOpen;
  roles: Exclude<GuideRole, "todos">[];
  route: string;
  routeLabel: string;
  purpose: string;
  steps: string[];
  tips: string[];
  keywords: string[];
}

interface GuideFaq {
  id: string;
  question: string;
  answer: string;
  keywords: string[];
}

interface QuickStartStep {
  step: number;
  title: string;
  desc: string;
  route: string;
}

function normalize(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

export default function UserGuidePage() {
  const navigate = useNavigate();
  const { tenant, hasModule } = useAuth();
  const [search, setSearch] = useState("");
  const [selectedRole, setSelectedRole] = useState<GuideRole>("todos");

  const usesRecipes = hasModule("usa_recetas_insumos");
  const usesDirectStock = hasModule("usa_stock_directo") || hasModule("usa_codigo_barras");
  const usesTables = hasModule("usa_mesas");
  const usesKitchen = hasModule("usa_comandas_cocina");
  const usesDelivery = hasModule("usa_domicilios");
  const usesWebStore = hasModule("usa_pedidos_web");
  const isRetailMode = !usesRecipes && usesDirectStock;

  const businessName = tenant?.name || BRAND.productName;
  const storeUrl = tenant?.slug ? `/t/${tenant.slug}` : "/t/tu-negocio";

  const roleOptions = useMemo(() => {
    const opts: { id: GuideRole; label: string }[] = [
      { id: "todos", label: "Todos los roles" },
      { id: "admin", label: "Administrador / Dueño" },
      { id: "cajero", label: "Cajero / Vendedor" },
    ];
    if (usesTables) {
      opts.push({ id: "mesero", label: "Mesero" });
    }
    if (usesDelivery) {
      opts.push({ id: "domiciliario", label: "Domiciliario" });
    }
    return opts;
  }, [usesTables, usesDelivery]);

  const quickStartSteps = useMemo<QuickStartStep[]>(() => {
    if (isRetailMode) {
      return [
        {
          step: 1,
          title: "Configura tu tienda y equipo",
          desc: "Define nombre fiscal, NIT, dirección, métodos de pago y cuentas de cajeros.",
          route: "/admin/settings",
        },
        {
          step: 2,
          title: "Carga tu catálogo con códigos de barras",
          desc: "Crea tus productos con SKU, código de barras, costo y stock inicial (manual o Excel).",
          route: "/admin/products",
        },
        {
          step: 3,
          title: "Abre la caja al iniciar el turno",
          desc: "Registra la base inicial en Efectivo antes de cobrar la primera venta del día.",
          route: "/admin/sales?tab=arqueos",
        },
        {
          step: 4,
          title: "Escanea y cobra en 1 paso",
          desc: "Usa tu lector láser + Enter en Caja Rápida para descontar stock e imprimir tirilla 80mm.",
          route: "/restaurant/counter",
        },
        {
          step: 5,
          title: "Carga gastos fijos y revisa tu Ganancia Neta",
          desc: "Registra arriendo y nómina en 1 clic y consulta el Estado de Resultados (P&G) mensual.",
          route: "/admin/sales?tab=rentabilidad",
        },
      ];
    }

    return [
      {
        step: 1,
        title: "Configura tu negocio y equipo",
        desc: "Agrega nombre, NIT, dirección, métodos de pago y usuarios del personal.",
        route: "/admin/settings",
      },
      {
        step: 2,
        title: usesRecipes ? "Carga insumos, catálogo y recetas" : "Carga tu catálogo de productos",
        desc: usesRecipes
          ? "Usa el Excel Maestro o créalos manualmente para automatizar el descuento de inventario."
          : "Registra categorías, precios y stock desde Productos o Excel Maestro.",
        route: usesRecipes ? "/admin/insumos" : "/admin/products",
      },
      {
        step: 3,
        title: "Abre la caja al iniciar el turno",
        desc: "Registra la base inicial en Efectivo antes de tomar la primera orden del día.",
        route: "/admin/sales?tab=arqueos",
      },
      {
        step: 4,
        title: usesTables ? "Vende en Mostrador, Mesas o Domicilio" : "Vende en Caja / Mostrador",
        desc: "Cada orden cerrada descuenta inventario y suma ventas al arqueo automáticamente.",
        route: "/restaurant/counter",
      },
      {
        step: 5,
        title: "Carga gastos fijos y revisa tu Ganancia Neta",
        desc: "Carga Arriendo y Nómina en 1 clic y consulta el Estado de Resultados (P&G) mensual.",
        route: "/admin/sales?tab=rentabilidad",
      },
    ];
  }, [isRetailMode, usesRecipes, usesTables]);

  const guideModules = useMemo<GuideModule[]>(() => {
    const list: GuideModule[] = [];
    let num = 1;

    // 1. Productos
    if (isRetailMode) {
      list.push({
        id: "productos",
        title: `${num++}. Productos, Códigos de Barras y Stock Directo`,
        subtitle: "Organiza tu inventario retail con SKU, código de barras, costo y margen real",
        icon: ScanBarcode,
        roles: ["admin"],
        route: "/admin/products",
        routeLabel: "Ir a Productos",
        purpose:
          "Centraliza todos los artículos de tu tienda con su código de barras (EAN/UPC), SKU interno, precio de compra, precio de venta, margen de ganancia y stock mínimo para alertas.",
        steps: [
          "Crea primero tus categorías en Productos → Cat. de Productos (ej. Maquillaje, Cuidado Facial, Decoración, Globos).",
          "En Productos → Nuevo Producto, pasa el lector láser sobre el campo Código de Barras (o escríbelo), asigna SKU, costo de compra y precio de venta.",
          "Mantén activo el modo de inventario 'Stock Directo (1 a 1)' e indica el Stock Inicial y el Stock Mínimo de alerta.",
          "Usa el botón 'Stock Bajo / Agotados' en la barra superior de Productos para ver en 1 clic qué referencias necesitas reponer.",
        ],
        tips: [
          "El sistema calcula automáticamente tu margen porcentual al ingresar costo y precio de venta.",
          `Marca como 'Visible online' solo los artículos que quieras mostrar en tu catálogo web (${storeUrl}).`,
        ],
        keywords: [
          "productos",
          "codigo de barras",
          "sku",
          "retail",
          "stock directo",
          "margen",
          "precio",
          "stock bajo",
        ],
      });

      list.push({
        id: "kardex-retail",
        title: `${num++}. Compras (CPP), Ajustes y Kardex de Productos`,
        subtitle: "Auditoría completa de entradas, ventas, mermas y costo promedio ponderado",
        icon: History,
        roles: ["admin", "cajero"],
        route: "/admin/products",
        routeLabel: "Abrir Productos y Kardex",
        purpose:
          "Permite registrar compras a proveedores actualizando el Costo Promedio Ponderado (CPP), descontar mercancía dañada (merma) y consultar el historial completo de movimientos de cada artículo.",
        steps: [
          "Haz clic en el stock de un producto o en el ícono verde de entrada (+) para abrir el registro rápido de movimiento.",
          "Selecciona 'Compra / Entrada (+)', ingresa la cantidad recibida y el costo unitario: el sistema recalcula automáticamente el Costo Promedio Ponderado (CPP).",
          "Si un producto se rompe, vence o se daña, regístralo como 'Merma / Daño (-)' para reflejar esa pérdida en tu Rentabilidad (P&G).",
          "Cambia a la pestaña 'Kardex / Movimientos' (o haz clic en el ícono de reloj de un producto) para auditar cada entrada y salida con fecha, stock anterior, nuevo stock y costo.",
        ],
        tips: [
          "Mantener actualizado el costo en cada entrada garantiza que tu Ganancia Neta mensual en P&G sea exacta.",
          "Las ventas cerradas en Caja Rápida descuentan el stock automáticamente en tiempo real y dejan rastro en el Kardex.",
        ],
        keywords: [
          "kardex",
          "compras",
          "cpp",
          "costo promedio",
          "merma",
          "ajustes",
          "stock",
          "movimientos",
        ],
      });
    } else {
      list.push({
        id: "productos",
        title: `${num++}. Productos, Categorías y Modificadores`,
        subtitle: "Arma tu carta o catálogo con opciones obligatorias, extras y precios",
        icon: UtensilsCrossed,
        roles: ["admin"],
        route: "/admin/products",
        routeLabel: "Ir a Productos",
        purpose:
          "Define todo lo que vendes al público junto con sus categorías y grupos de modificadores configurables (sabores, tamaños, acompañamientos o extras).",
        steps: [
          "Crea primero tus categorías en Productos → Cat. de Productos.",
          "Si ofreces opciones variables, crea grupos en Productos → Modificadores (definiendo Mínimo y Máximo de selección).",
          usesRecipes
            ? "Dentro de cada opción de modificador, vincula cuántos gramos o unidades de insumo descuenta al elegirse."
            : "Asigna precio extra a las adiciones o variantes si aplica.",
          "Crea tus productos en Productos → Nuevo Producto asignando precio, foto, categoría y modo de inventario.",
        ],
        tips: [
          "Si un grupo tiene 'Mínimo 1', el POS obligará al vendedor a elegir una opción antes de agregar el producto al carrito.",
          `Marca como 'Visible online' los productos que desees publicar en tu Tienda Online (${storeUrl}).`,
        ],
        keywords: ["productos", "categorias", "modificadores", "precio", "catalogo", "carta"],
      });

      if (usesRecipes) {
        list.push({
          id: "inventario",
          title: `${num++}. Inventario de Insumos, Compras (CPP) y Kardex`,
          subtitle: "Control de materias primas, empaques y costo promedio ponderado",
          icon: Package,
          roles: ["admin", "cajero"],
          route: "/admin/insumos",
          routeLabel: "Ir a Insumos",
          purpose:
            "Lleva el control exacto en unidades, gramos o mililitros de toda tu materia prima y empaques, con historial auditado (Kardex) y alertas automáticas de stock bajo.",
          steps: [
            "Crea tus insumos definiendo unidad (und, g, ml), stock mínimo para alertas y costo unitario.",
            "Cuando compres a un proveedor, usa Movimiento → Compra / Entrada (+). Si se pagó en efectivo desde la caja abierta, marca el checkbox correspondiente para cuadrar el arqueo sin duplicarlo en Rentabilidad.",
            "El sistema actualiza automáticamente el Costo Promedio Ponderado (CPP) combinando tu inventario anterior con la nueva compra.",
            "Registra daños o vencimientos como 'Merma / Daño (-)' para que el Kardex y Rentabilidad reflejen esa pérdida.",
          ],
          tips: [
            "En 'Kardex General' puedes auditar cada entrada, salida por venta, reversión o merma con fecha y valor en pesos.",
            "Revisa la campana de alertas superior para detectar rápidamente insumos por debajo del stock mínimo.",
          ],
          keywords: ["inventario", "insumos", "kardex", "compras", "cpp", "merma", "stock bajo"],
        });

        list.push({
          id: "recetas",
          title: `${num++}. Recetas y Escandallos`,
          subtitle: "Descuento automático de ingredientes y empaques en cada venta",
          icon: ChefHat,
          roles: ["admin"],
          route: "/admin/recetas",
          routeLabel: "Ir a Recetas",
          purpose:
            "Muestra qué insumos consume cada producto y cada modificador, cuánto cuesta producirlo en tiempo real y qué margen bruto te deja.",
          steps: [
            "Entra a Insumos → Recetas para ver qué productos ya tienen receta configurada y cuáles faltan.",
            "Configura los ingredientes base de cada producto y el canal donde aplican ('Todos', 'Solo Mesa' o 'Solo Llevar / Domicilio').",
            "Vincula las opciones de modificadores con sus insumos variables correspondientes.",
          ],
          tips: [
            "Usa el botón 'Usar como costo' dentro del editor para copiar el costo calculado de la receta al campo costo base del producto.",
          ],
          keywords: ["recetas", "escandallo", "margen", "costo", "empaque", "descuento automatico"],
        });
      }
    }

    // Excel Maestro
    list.push({
      id: "excel",
      title: `${num++}. Carga y Respaldo en Excel Maestro`,
      subtitle: "Crea o actualiza todo tu catálogo e inventario desde un archivo .xlsx",
      icon: FileSpreadsheet,
      roles: ["admin"],
      route: usesRecipes ? "/admin/insumos" : "/admin/products",
      routeLabel: "Abrir Excel Maestro",
      purpose:
        "Permite cargar decenas o cientos de productos (con códigos de barras, SKU, precios y stock) en minutos y descargar un respaldo completo de tu negocio.",
      steps: [
        "Haz clic en el botón 'Excel Maestro' desde Productos.",
        "Descarga la 'Plantilla con ejemplos' si empiezas de cero, o 'Exportar datos actuales' si deseas editar o respaldar tu catálogo.",
        isRetailMode
          ? "Llena la hoja 3_Productos con Nombre, Categoría, Código de Barras, SKU, Modo ('direct'), Costo, Precio, Stock Inicial y Stock Mínimo."
          : "Llena las hojas en orden (Insumos, Modificadores, Productos y Recetas) asegurando coincidencia exacta de nombres.",
        "Sube el archivo, verifica la vista previa y ejecuta la importación.",
      ],
      tips: [
        "Puedes volver a subir el archivo sin duplicar registros existentes en modo 'Omitir existentes'.",
        "Guarda un respaldo exportado antes de hacer cambios masivos de precios.",
      ],
      keywords: ["excel", "plantilla", "importar", "exportar", "masivo", "respaldo", "sku"],
    });

    // Caja / POS
    if (!usesKitchen) {
      list.push({
        id: "caja-rapida",
        title: `${num++}. Caja Rápida POS (Lector de Barras y Cobro en 1 Paso)`,
        subtitle: "Escaneo instantáneo, cálculo de devuelta e impresión de recibo 80mm",
        icon: ShoppingCart,
        roles: ["admin", "cajero"],
        route: "/restaurant/counter",
        routeLabel: "Ir a Caja POS",
        purpose:
          "Diseñada para atender rápido en mostrador: escanea el producto con lector láser, calcula el cambio en segundos, cierra la venta en un paso e imprime la tirilla térmica.",
        steps: [
          "Abre POS / Caja (/restaurant/counter): el campo de escaneo rápido queda enfocado automáticamente.",
          "Escanea el código de barras con tu lector láser USB/Bluetooth (+ Enter): el producto suma +1 al carrito con confirmación sonora.",
          "Presiona 'Cobrar y Cerrar Venta', elige el método de pago y, si pagan en Efectivo, toca un billete rápido ($10.000, $20.000, $50.000, $100.000) o escribe el monto recibido para ver el Cambio / Devuelta al instante.",
          "Deja marcada la opción 'Imprimir recibo de venta (80mm)' y confirma: el sistema cierra la venta, descuenta el stock en Kardex e imprime el comprobante con los datos fiscales de tu negocio.",
        ],
        tips: [
          "Si tienes impresora térmica USB conectada al PC, el navegador abrirá automáticamente la tirilla 80mm lista para imprimir sin instalar programas extra.",
          "Si el producto no tiene código de barras, puedes buscarlo por nombre o SKU en el mismo buscador.",
        ],
        keywords: [
          "caja",
          "pos",
          "lector",
          "codigo de barras",
          "cobrar",
          "devuelta",
          "cambio",
          "recibo",
          "tirilla",
          "80mm",
        ],
      });
    } else {
      list.push({
        id: "ordenes",
        title: `${num++}. Órdenes: Mostrador${usesTables ? ", Mesas" : ""}${usesDelivery ? " y Domicilios" : ""}`,
        subtitle: "Operación diaria del Punto de Venta (POS), comandas y cobro",
        icon: ShoppingCart,
        roles: [
          "admin",
          "cajero",
          ...(usesTables ? (["mesero"] as const) : []),
          ...(usesDelivery ? (["domiciliario"] as const) : []),
        ],
        route: "/restaurant/counter",
        routeLabel: "Ir a Órdenes",
        purpose:
          "Gestiona la atención diaria al cliente: ventas en mostrador, control de cuentas abiertas, comandas de cocina y cobro con cálculo de cambio.",
        steps: [
          "Mostrador (/restaurant/counter): crea pedidos rápidos, agrega productos, envía a preparación y cobra al entregar.",
          ...(usesTables
            ? [
                "Mesas (/restaurant/tables): toca una mesa libre para abrir orden, añade productos, imprime pre-cuenta o divide la cuenta.",
              ]
            : []),
          ...(usesDelivery
            ? [
                "Domicilios (/restaurant/delivery): gestiona pedidos telefónicos y de Tienda Online, asigna domiciliario y liquida el recaudo.",
              ]
            : []),
          "Al cobrar en Efectivo, usa los botones rápidos de billete para calcular el cambio exacto e imprimir el recibo de venta 80mm.",
        ],
        tips: [
          "Al cerrar una orden, el inventario se descuenta automáticamente una sola vez.",
          "Si necesitas cancelar un producto ya preparado, márcalo como 'Merma' para que quede auditado en el Kardex.",
        ],
        keywords: ["ordenes", "pos", "mostrador", "mesas", "domicilio", "cobrar", "comanda", "cambio"],
      });
    }

    // Ventas y Arqueos
    list.push({
      id: "ventas-arqueo",
      title: `${num++}. Ventas y Arqueos de Caja`,
      subtitle: "Control de turnos, cuadre de gaveta diaria, reimpresión y conciliación",
      icon: DollarSign,
      roles: ["admin", "cajero"],
      route: "/admin/sales",
      routeLabel: "Ir a Ventas y Arqueos",
      purpose:
        "Consulta el historial detallado de todas las ventas por fecha o método de pago, reimprime recibos y cuadra el efectivo real al abrir y cerrar cada turno.",
      steps: [
        "Al iniciar el turno, ve a Ventas → Arqueos → Abrir Caja e ingresa la base inicial en efectivo de la gaveta.",
        "Durante el día, las ventas en Efectivo y egresos de caja actualizan el 'Efectivo Esperado', mientras Transferencias y Tarjetas se muestran aparte.",
        "En la pestaña 'Ventas' puedes filtrar por fecha o método de pago, reimprimir cualquier recibo 80mm y exportar a Excel.",
        "Al cerrar el turno, cuenta los billetes físicos e ingresa el monto en Cerrar Caja para validar si quedó cuadrada ($0), con sobrante o faltante.",
      ],
      tips: [
        "El Arqueo cuadra el efectivo físico del turno; para ver tu ganancia real del mes usa la pestaña Rentabilidad (P&G).",
        "Usa el botón 'Conciliar Transferencias' para verificar uno a uno los pagos por Nequi, Daviplata o banco.",
      ],
      keywords: ["ventas", "arqueo", "caja", "abrir caja", "cerrar caja", "reimprimir", "transferencias"],
    });

    // Gastos
    list.push({
      id: "gastos",
      title: `${num++}. Gastos y Plantilla de Gastos Fijos Mensuales`,
      subtitle: "Registro de egresos diarios y carga en 1 clic de Arriendo, Nómina y Servicios",
      icon: Receipt,
      roles: ["admin", "cajero"],
      route: "/admin/gastos",
      routeLabel: "Ir a Gastos",
      purpose:
        "Registra todos los egresos operativos y fijos de tu negocio separando claramente cuáles salieron de la caja del turno y cuáles se pagaron desde banco.",
      steps: [
        "Gastos del turno (pagados desde la gaveta): haz clic en '+ Nuevo gasto' y selecciona la caja abierta en 'Descontar de Caja'.",
        "Gastos fijos del mes (Arriendo, Nómina, Servicios, Internet): abre 'Plantilla Gastos Fijos', configura tus montos una sola vez y presiona 'Cargar gastos'.",
        "Las plantillas quedan guardadas exclusivamente para tu negocio y el sistema recuerda cuáles ya cargaste en el mes para evitar duplicados.",
        "Usa 'Ver Rentabilidad (P&G)' para ver el impacto directo de los gastos en tu utilidad neta.",
      ],
      tips: [
        "Si pagaste una compra de mercancía desde tu cuenta bancaria, regístrala como entrada de stock (no como gasto) para no descontarla doble.",
      ],
      keywords: ["gastos", "arriendo", "nomina", "servicios", "plantilla", "fijos", "egresos"],
    });

    // Rentabilidad
    list.push({
      id: "rentabilidad",
      title: `${num++}. Rentabilidad y Ganancia Neta (P&G)`,
      subtitle: "Estado de Resultados real mensual, punto de equilibrio y exportación a Excel",
      icon: TrendingUp,
      roles: ["admin"],
      route: "/admin/sales?tab=rentabilidad",
      routeLabel: "Ir a Rentabilidad (P&G)",
      purpose:
        "Calcula cuánto dinero real ganó o perdió el negocio en el mes después de descontar el costo de la mercancía vendida, mermas y gastos fijos.",
      steps: [
        "Entra a Ventas → Rentabilidad (P&G) y elige el mes a analizar.",
        "Revisa la cascada contable: (+) Ventas Cerradas → (-) Costo Real de Ventas → (-) Mermas → (=) Utilidad Bruta → (-) Gastos Fijos y Operativos → (=) Ganancia Neta.",
        "Consulta el 'Punto de Equilibrio Mensual' y el Ranking de Productos más vendidos y más rentables.",
        "Exporta el reporte completo a Excel para tu contabilidad o control gerencial.",
      ],
      tips: [
        "Si ves alertas de productos sin costo, revisa tu catálogo para asegurar que todos los artículos vendidos tengan su costo de compra configurado.",
      ],
      keywords: ["rentabilidad", "ganancia neta", "pyg", "p&g", "estado de resultados", "punto de equilibrio"],
    });

    // Tienda Online y Configuración
    list.push({
      id: "tienda-config",
      title: `${num++}. ${usesWebStore ? "Tienda Online y " : ""}Configuración del Negocio`,
      subtitle: "Datos fiscales en recibos, catálogo web, equipo de trabajo e impresoras",
      icon: Store,
      roles: ["admin"],
      route: usesWebStore ? "/admin/online-store" : "/admin/settings",
      routeLabel: usesWebStore ? "Ir a Tienda Online" : "Ir a Configuración",
      purpose: usesWebStore
        ? `Personaliza los datos fiscales de tus recibos, administra tu equipo de trabajo y comparte tu catálogo web público (${storeUrl}) para recibir pedidos sin intermediarios.`
        : "Personaliza los datos fiscales que aparecen en tus recibos de venta, métodos de pago, permisos del equipo e impresoras térmicas.",
      steps: [
        "Configuración → General (/admin/settings): actualiza nombre comercial, NIT, dirección, teléfono y mensaje de pie de recibo (se reflejan en todas tus tirillas 80mm).",
        "Configuración → Equipo y Permisos (/admin/team, /admin/permissions): crea cuentas para tus cajeros o vendedores y controla qué módulos puede ver cada rol.",
        "Configuración → Impresoras (/admin/printers): registra impresoras térmicas de red (IP) si trabajas con red local, o imprime directamente por USB desde el navegador.",
        ...(usesWebStore
          ? [
              `Tienda Online (/admin/online-store): activa tu tienda, define horarios, WhatsApp y comparte tu enlace público ${storeUrl} o código QR con tus clientes.`,
            ]
          : []),
      ],
      tips: [
        "Desactiva cualquier método de pago que no recibas en Configuración → M. Pago para agilizar la pantalla de cobro.",
      ],
      keywords: ["tienda online", "configuracion", "nit", "recibo", "equipo", "usuarios", "impresora", "qr"],
    });

    return list;
  }, [isRetailMode, usesRecipes, usesKitchen, usesTables, usesDelivery, usesWebStore, storeUrl]);

  const guideFaqs = useMemo<GuideFaq[]>(() => {
    const faqs: GuideFaq[] = [
      {
        id: "faq-compra-gasto",
        question:
          "Compré mercancía para el inventario, ¿por qué no se resta de la Ganancia Neta el mismo día?",
        answer:
          "Porque comprar inventario no es una pérdida inmediata: cambiaste dinero por mercancía lista para vender. Su costo se descuenta automáticamente en Rentabilidad (P&G) a medida que vendes cada unidad (Costo Real de Ventas) o si registras una merma. Si se restara al comprar y también al vender, se descontaría dos veces.",
        keywords: ["compra", "gastos", "ganancia", "inventario", "doble"],
      },
      {
        id: "faq-cpp",
        question: "¿Cómo funciona el Costo Promedio Ponderado (CPP) cuando cambia el precio de compra?",
        answer:
          "Cada vez que registras una Compra / Entrada, el sistema suma el valor de las unidades que ya tenías más el valor de la nueva compra y divide entre el nuevo stock total. Así, tu costo unitario se ajusta de forma realista y las siguientes ventas reflejan el margen verdadero.",
        keywords: ["costo promedio", "ponderado", "cpp", "precio", "kardex"],
      },
      {
        id: "faq-recibo",
        question: "¿Cómo imprimo recibos de venta en una impresora térmica USB de 80mm?",
        answer:
          "Al cobrar una venta en Caja, deja marcada la casilla 'Imprimir recibo de venta (80mm)'. Si no hay una impresora IP de red configurada, el sistema abre automáticamente una tirilla optimizada de 80mm en tu navegador (compatible con cualquier impresora térmica USB instalada en Windows o Mac). También puedes reimprimir cualquier recibo desde Ventas.",
        keywords: ["impresora", "usb", "80mm", "tirilla", "recibo", "reimprimir"],
      },
      {
        id: "faq-pyg",
        question: "¿Por qué se llama Rentabilidad (P&G) y qué significa Punto de Equilibrio?",
        answer:
          "P&G significa Estado de Pérdidas y Ganancias (Estado de Resultados). El Punto de Equilibrio te indica cuánto dinero mínimo debes vender en el mes para cubrir todos tus gastos fijos (arriendo, nómina, servicios) según el margen real de tus productos. Todo lo que vendas por encima es ganancia neta.",
        keywords: ["pyg", "p&g", "punto de equilibrio", "rentabilidad", "ganancia neta"],
      },
      {
        id: "faq-stock-bajo",
        question: "¿Cómo sé rápidamente qué productos están agotados o por agotarse?",
        answer: isRetailMode
          ? "La campana de notificaciones superior te avisa automáticamente cuando un producto llega a su stock mínimo o a 0. Además, dentro de Productos tienes el botón 'Stock Bajo / Agotados' para filtrar en 1 clic solo las referencias que debes reponer."
          : "Cuando un insumo o producto activo es menor o igual a su Stock Mínimo, aparece una alerta automática en la campana superior (en naranja si está bajo o rojo si llegó a 0) para que puedas reponer a tiempo.",
        keywords: ["alerta", "campana", "stock bajo", "agotado", "notificacion"],
      },
    ];

    if (usesKitchen) {
      faqs.splice(3, 0, {
        id: "faq-cancelacion",
        question:
          "¿Cuál es la diferencia al cancelar un producto entre 'No preparado' y 'Ya fue preparado / Merma'?",
        answer:
          "'No preparado' se usa por error de digitación o si el cliente cambió de opinión antes de prepararlo: no descuenta inventario ni suma al cobro. 'Ya fue preparado / Merma' descuenta los insumos como pérdida en el Kardex y resta ese costo en Rentabilidad.",
        keywords: ["cancelar", "merma", "no preparado", "desperdicio", "error"],
      });
    }

    return faqs;
  }, [isRetailMode, usesKitchen]);

  const filteredModules = useMemo(() => {
    const q = normalize(search.trim());
    return guideModules.filter((mod) => {
      if (selectedRole !== "todos" && !mod.roles.includes(selectedRole)) {
        return false;
      }
      if (!q) return true;
      const haystack = normalize(
        [
          mod.title,
          mod.subtitle,
          mod.purpose,
          ...mod.steps,
          ...mod.tips,
          ...mod.keywords,
        ].join(" ")
      );
      return haystack.includes(q);
    });
  }, [guideModules, search, selectedRole]);

  const filteredFaqs = useMemo(() => {
    const q = normalize(search.trim());
    if (!q) return guideFaqs;
    return guideFaqs.filter((faq) => {
      const haystack = normalize(
        [faq.question, faq.answer, ...faq.keywords].join(" ")
      );
      return haystack.includes(q);
    });
  }, [guideFaqs, search]);

  return (
    <div className="max-w-6xl mx-auto space-y-6 pb-12">
      {/* Hero Header */}
      <div className="bg-card rounded-2xl border border-border/60 p-6 shadow-premium space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center shrink-0 shadow-xs">
              <BookOpen className="h-6 w-6" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-headline text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
                  Guía de Operación — {businessName}
                </h1>
                <Badge variant="secondary" className="text-[11px] font-semibold">
                  {isRetailMode ? "Modo Retail / Venta Directa" : "Modo Gastronomía / Servicio"}
                </Badge>
              </div>
              <p className="text-sm text-muted-foreground mt-1">
                Manual práctico adaptado a los módulos activos de tu negocio, desde la carga del
                catálogo hasta tu ganancia neta mensual.
              </p>
            </div>
          </div>

          <div className="relative w-full lg:w-80">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={
                isRetailMode
                  ? "Buscar tema (ej. barras, kardex, recibo, arriendo)..."
                  : "Buscar tema (ej. recetas, arqueo, merma, excel)..."
              }
              className="h-10 pl-9 rounded-xl bg-background border-border/60"
            />
          </div>
        </div>

        {/* Role Filter Pills */}
        <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-border/40">
          <span className="text-xs font-medium text-muted-foreground flex items-center gap-1.5 mr-1">
            <Users className="h-3.5 w-3.5" />
            Filtrar por rol:
          </span>
          {roleOptions.map((opt) => {
            const active = selectedRole === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setSelectedRole(opt.id)}
                className={`px-3 py-1.5 rounded-full text-xs font-medium transition-all ${
                  active
                    ? "bg-primary text-primary-foreground shadow-xs"
                    : "bg-secondary/60 text-muted-foreground hover:text-foreground hover:bg-secondary"
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Ruta de Arranque Rápido */}
      {!search.trim() && (
        <div className="bg-card rounded-2xl border border-border/60 p-5 shadow-premium-soft space-y-4">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-primary" />
            <h2 className="font-headline text-lg font-bold text-foreground">
              Ruta de Arranque Rápido (Orden recomendado)
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {quickStartSteps.map((item) => (
              <button
                key={item.step}
                type="button"
                onClick={() => navigate(item.route)}
                className="text-left rounded-xl border border-border/60 bg-background/70 hover:border-primary/50 hover:bg-primary/5 p-3.5 transition-all flex flex-col justify-between gap-2 group"
              >
                <div className="space-y-1.5">
                  <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-primary/10 text-primary text-xs font-bold">
                    {item.step}
                  </span>
                  <h3 className="text-xs font-bold text-foreground leading-snug">
                    {item.title}
                  </h3>
                  <p className="text-[11px] text-muted-foreground leading-relaxed">
                    {item.desc}
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary group-hover:translate-x-0.5 transition-transform">
                  Abrir paso
                  <ArrowRight className="h-3 w-3" />
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Índice rápido de módulos */}
      {filteredModules.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {filteredModules.map((mod) => (
            <a
              key={mod.id}
              href={`#guia-${mod.id}`}
              className="text-xs px-3 py-1.5 rounded-full bg-card border border-border/60 text-muted-foreground hover:text-primary hover:border-primary/40 transition-colors"
            >
              {mod.title}
            </a>
          ))}
        </div>
      )}

      {/* Tarjetas detalladas por módulo */}
      {filteredModules.length === 0 ? (
        <div className="bg-card rounded-2xl border border-border/60 p-12 text-center space-y-2">
          <BookOpen className="h-9 w-9 text-muted-foreground/40 mx-auto" />
          <p className="text-sm font-semibold text-foreground">
            No encontramos temas que coincidan con “{search}”
          </p>
          <p className="text-xs text-muted-foreground">
            Prueba buscando palabras como “kardex”, “arqueo”, “recibo”, “arriendo” o “excel”.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredModules.map((mod) => {
            const Icon = mod.icon;
            return (
              <section
                id={`guia-${mod.id}`}
                key={mod.id}
                className="bg-card rounded-2xl border border-border/60 shadow-premium-soft overflow-hidden scroll-mt-24"
              >
                <div className="p-5 border-b border-border/50 bg-secondary/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
                      <Icon className="h-5 w-5" />
                    </div>
                    <div>
                      <h2 className="font-headline text-lg font-bold text-foreground">
                        {mod.title}
                      </h2>
                      <p className="text-xs text-muted-foreground mt-0.5">{mod.subtitle}</p>
                      <div className="flex flex-wrap gap-1.5 mt-2">
                        {mod.roles.map((r) => (
                          <Badge
                            key={r}
                            variant="secondary"
                            className="text-[10px] rounded-full bg-background border border-border/60 text-muted-foreground capitalize"
                          >
                            {r === "admin" ? "Administrador" : r}
                          </Badge>
                        ))}
                      </div>
                    </div>
                  </div>

                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => navigate(mod.route)}
                    className="rounded-xl gap-1.5 shrink-0 self-start sm:self-center border-primary/35 text-primary hover:bg-primary/5"
                  >
                    {mod.routeLabel}
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Button>
                </div>

                <div className="p-5 grid grid-cols-1 lg:grid-cols-12 gap-5">
                  <div className="lg:col-span-8 space-y-4">
                    <div>
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1">
                        ¿Para qué sirve?
                      </h3>
                      <p className="text-sm text-foreground leading-relaxed">{mod.purpose}</p>
                    </div>

                    <div>
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2">
                        Cómo se usa paso a paso
                      </h3>
                      <ol className="space-y-2">
                        {mod.steps.map((step, i) => (
                          <li key={i} className="flex items-start gap-2.5 text-sm text-foreground">
                            <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-primary/10 text-primary text-xs font-bold shrink-0 mt-0.5">
                              {i + 1}
                            </span>
                            <span className="leading-relaxed">{step}</span>
                          </li>
                        ))}
                      </ol>
                    </div>
                  </div>

                  <div className="lg:col-span-4">
                    <div className="rounded-xl bg-emerald-50/60 border border-emerald-200/70 p-4 space-y-2.5 h-full">
                      <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-800">
                        <CheckCircle2 className="h-4 w-4 shrink-0" />
                        Recomendaciones clave
                      </div>
                      <ul className="space-y-2">
                        {mod.tips.map((tip, i) => (
                          <li
                            key={i}
                            className="text-xs text-foreground/90 leading-relaxed flex items-start gap-2"
                          >
                            <AlertTriangle className="h-3.5 w-3.5 text-amber-600 shrink-0 mt-0.5" />
                            <span>{tip}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </div>
              </section>
            );
          })}
        </div>
      )}

      {/* Preguntas Frecuentes (FAQ) */}
      {filteredFaqs.length > 0 && (
        <div className="bg-card rounded-2xl border border-border/60 p-6 shadow-premium-soft space-y-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
              <HelpCircle className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-headline text-xl font-bold text-foreground">
                Preguntas Frecuentes (Operación y Contabilidad)
              </h2>
              <p className="text-xs text-muted-foreground">
                Dudas comunes del día a día resueltas de forma directa
              </p>
            </div>
          </div>

          <Accordion type="single" collapsible className="w-full">
            {filteredFaqs.map((faq) => (
              <AccordionItem key={faq.id} value={faq.id}>
                <AccordionTrigger className="text-left text-sm font-semibold text-foreground hover:text-primary">
                  {faq.question}
                </AccordionTrigger>
                <AccordionContent className="text-sm text-muted-foreground leading-relaxed">
                  {faq.answer}
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </div>
      )}

      {/* Footer note */}
      <div className="text-center text-xs text-muted-foreground flex items-center justify-center gap-1.5 pt-2">
        <Settings className="h-3.5 w-3.5" />
        <span>
          Guía integrada de <strong>{businessName}</strong> · Plataforma{" "}
          <strong>{BRAND_ENDORSED_NAME}</strong>.
        </span>
      </div>
    </div>
  );
}
