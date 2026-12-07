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
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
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

const ROLE_OPTIONS: { id: GuideRole; label: string }[] = [
  { id: "todos", label: "Todos los roles" },
  { id: "admin", label: "Administrador / Dueño" },
  { id: "cajero", label: "Cajero" },
  { id: "mesero", label: "Mesero" },
  { id: "domiciliario", label: "Domiciliario" },
];

const QUICK_START_STEPS = [
  {
    step: 1,
    title: "Configura tu negocio y equipo",
    desc: "Agrega nombre, dirección, mesas, métodos de pago y usuarios del personal.",
    route: "/admin/settings",
  },
  {
    step: 2,
    title: "Carga insumos, catálogo y recetas",
    desc: "Usa la Plantilla Excel Maestro o créalos manualmente para automatizar el inventario.",
    route: "/admin/insumos",
  },
  {
    step: 3,
    title: "Abre la caja al iniciar el turno",
    desc: "Registra la base inicial en Efectivo antes de tomar la primera orden del día.",
    route: "/admin/sales?tab=arqueos",
  },
  {
    step: 4,
    title: "Vende en Mostrador, Mesas o Domicilio",
    desc: "Cada orden cerrada descuenta ingredientes y suma ventas al arqueo automáticamente.",
    route: "/restaurant/counter",
  },
  {
    step: 5,
    title: "Carga gastos fijos y revisa tu Ganancia Neta",
    desc: "Carga Arriendo y Nómina en 1 clic y consulta el Estado de Resultados (P&G) mensual.",
    route: "/admin/sales?tab=rentabilidad",
  },
];

const GUIDE_MODULES: GuideModule[] = [
  {
    id: "productos",
    title: "1. Productos, Categorías y Modificadores",
    subtitle: "Cómo armar tu carta de heladería y frutería con sabores obligatorios y extras",
    icon: UtensilsCrossed,
    roles: ["admin"],
    route: "/admin/products",
    routeLabel: "Ir a Productos",
    purpose:
      "Define todo lo que vendes al público (conos, copas, ensaladas, malteadas) junto con sus opciones configurables como Sabores de Helado, Toppings y Salsas.",
    steps: [
      "Crea primero tus categorías en Productos → Cat. de Productos (ej. Conos, Copas, Ensaladas de Frutas, Bebidas).",
      "Crea tus grupos de opciones en Productos → Modificadores (ej. 'Sabor de Helado' con Mínimo 1 / Máximo 1 para que el sistema obligue a elegir sabor antes de vender).",
      "Dentro de cada opción de modificador (ej. 'Fresa', 'Chocolate'), vincula cuántos gramos o unidades de insumo descuenta al elegirse.",
      "Crea los productos en Productos → Nuevo Producto, asigna precio de venta, foto, grupos de modificadores aplicables y su receta base.",
    ],
    tips: [
      "Si un grupo tiene 'Mínimo 1' (ej. Sabor de Helado), el POS bloqueará agregar el producto si el vendedor olvida elegir el sabor, protegiendo tu inventario.",
      "Marca como 'Visible online' solo los productos que quieras mostrar en tu Tienda Online (/menu).",
    ],
    keywords: [
      "productos",
      "categorias",
      "modificadores",
      "sabores",
      "toppings",
      "precio",
      "menu",
      "obligatorio",
    ],
  },
  {
    id: "inventario",
    title: "2. Inventario, Compras (CPP) y Kardex",
    subtitle: "Control de conos, vasos, servilletas, frutas, helados y costo promedio ponderado",
    icon: Package,
    roles: ["admin", "cajero"],
    route: "/admin/insumos",
    routeLabel: "Ir a Inventario",
    purpose:
      "Lleva el control exacto en unidades, gramos o mililitros de toda tu materia prima y empaques, con historial auditado (Kardex) y alertas automáticas de stock bajo.",
    steps: [
      "Crea tus insumos definiendo unidad (und, g, ml), stock mínimo para alertas y costo unitario (puedes usar la calculadora rápida indicando cuánto pagaste por el lote).",
      "Cuando compres mercancía a un proveedor, haz clic en Movimiento → Compra / Entrada (+), elige 'Por total pagado ($)', ingresa cantidad y valor de la factura. Si el cajero sacó ese efectivo de la caja registradora, marca el checkbox 'Pagado en efectivo desde la caja abierta' para descontarlo automáticamente del Arqueo sin duplicarlo en Rentabilidad.",
      "El sistema calcula automáticamente el costo unitario y actualiza el Costo Promedio Ponderado (CPP) combinando tu inventario anterior con la nueva compra.",
      "Si un insumo se daña, derrite o vence, regístralo como Movimiento → Merma / Daño (-) para que el Kardex y la Rentabilidad reflejen esa pérdida.",
      "Revisa la campana de notificaciones arriba o haz clic en la tarjeta 'Alertas de Stock Bajo' para saber qué debes reponer.",
    ],
    tips: [
      "En el botón 'Kardex General' (o el ícono de reloj de cada insumo) puedes auditar cada entrada, salida por venta, reversión o merma con fecha, usuario y valor en pesos.",
      "Mantener actualizado el costo en cada compra garantiza que tu Ganancia Neta mensual sea 100% real.",
    ],
    keywords: [
      "inventario",
      "insumos",
      "kardex",
      "compras",
      "costo promedio",
      "cpp",
      "calculadora",
      "merma",
      "stock bajo",
      "campana",
    ],
  },
  {
    id: "recetas",
    title: "3. Recetas y Escandallos",
    subtitle: "Cómo el sistema descuenta ingredientes automáticamente en cada venta",
    icon: ChefHat,
    roles: ["admin"],
    route: "/admin/recetas",
    routeLabel: "Ir a Recetas",
    purpose:
      "Muestra en una sola tabla qué insumos consume cada producto y cada sabor/modificador, cuánto cuesta producirlo en tiempo real y qué margen bruto te deja.",
    steps: [
      "Entra a Inventario → Recetas para ver en la pestaña 'Productos' cuáles tienen receta configurada y cuáles faltan.",
      "Haz clic en 'Configurar' o 'Editar receta' sobre cualquier producto para agregar sus insumos base (ej. 1 Cono Waffle, 1 Servilleta).",
      "Configura el canal en cada ingrediente: 'Todos los pedidos', 'Solo Mesa' o 'Solo Para Llevar / Domicilio' (ideal para vasos, tapas, cucharas o bolsas que no se usan en mesa).",
      "En la pestaña 'Sabores y Modificadores', vincula cada sabor o topping con su insumo (ej. Sabor Fresa → 90 g de Helado Fresa).",
    ],
    tips: [
      "Receta de Producto = ingredientes fijos (cono, vaso, servilleta). Receta de Modificador = ingredientes variables elegidos por el cliente (sabor de helado, topping).",
      "El botón 'Usar como costo' dentro del editor copia el costo calculado de la receta al campo costo base del producto.",
    ],
    keywords: [
      "recetas",
      "escandallo",
      "margen",
      "costo",
      "empaque",
      "llevar",
      "mesa",
      "descuento automatico",
    ],
  },
  {
    id: "excel",
    title: "4. Carga y Respaldo en Excel Maestro",
    subtitle: "Monta o actualiza todo el negocio desde un solo archivo .xlsx",
    icon: FileSpreadsheet,
    roles: ["admin"],
    route: "/admin/insumos",
    routeLabel: "Abrir desde Inventario",
    purpose:
      "Permite crear decenas de insumos, sabores, productos y recetas en minutos sin digitarlos uno por uno, y descargar un respaldo completo de tu catálogo actual.",
    steps: [
      "Haz clic en 'Excel (Plantilla / Importar)' desde Productos, Inventario o Recetas.",
      "Descarga la 'Plantilla con ejemplos' si empiezas de cero, o 'Exportar datos actuales' si quieres editar o respaldar lo que ya tienes.",
      "Llena las 4 hojas en orden: 1_Insumos, 2_Modificadores, 3_Productos y 4_Recetas (los nombres deben coincidir exactamente).",
      "Sube el archivo, revisa la vista previa detectada, elige qué hacer si un insumo ya existe (omitir, actualizar costo/mínimo o sumar compra) y ejecuta la importación.",
    ],
    tips: [
      "Es idempotente: si vuelves a subir el mismo archivo en modo 'Omitir existentes', no duplica insumos ni productos y solo asegura los vínculos de recetas.",
      "Evita asignar el mismo SKU a dos insumos con nombres distintos; el sistema te advertirá si detecta una colisión.",
    ],
    keywords: [
      "excel",
      "plantilla",
      "importar",
      "exportar",
      "masivo",
      "respaldo",
      "sku",
      "hojas",
    ],
  },
  {
    id: "ordenes",
    title: "5. Órdenes: Mostrador, Mesas y Domicilios",
    subtitle: "Operación diaria del Punto de Venta (POS) y cancelaciones con control de merma",
    icon: ShoppingCart,
    roles: ["admin", "cajero", "mesero", "domiciliario"],
    route: "/restaurant/counter",
    routeLabel: "Ir a Órdenes",
    purpose:
      "Gestiona toda la atención al cliente: ventas rápidas en mostrador, mapa visual de mesas con cuentas abiertas, división de cuenta y seguimiento de domicilios.",
    steps: [
      "Mostrador (/restaurant/counter): ideal para ventas rápidas y pedidos para recoger. Agrega productos, elige sabores obligatorios, confirma y cobra.",
      "Mesas (/restaurant/tables): toca una mesa libre para abrir orden, añade productos a medida que el cliente pide, imprime pre-cuenta o divide la cuenta si pagan por separado.",
      "Domicilios (/restaurant/delivery): gestiona pedidos telefónicos y de Tienda Online, asigna domiciliario, marca entrega y liquida el dinero recaudado.",
      "Cancelaciones: si debes cancelar un producto de una orden activa, elige cuántas unidades cancelar y marca 'No preparado' (sin desperdicio) o 'Ya fue preparado / Merma' (descuenta insumos como pérdida en Kardex).",
    ],
    tips: [
      "Al cobrar y cerrar una orden, el inventario se descuenta automáticamente una sola vez (tanto productos como sabores elegidos).",
      "Si una orden ya cerrada se anula por completo, el sistema revierte el stock en el Kardex automáticamente.",
    ],
    keywords: [
      "ordenes",
      "pos",
      "mostrador",
      "mesas",
      "domicilio",
      "cancelar",
      "dividir cuenta",
      "cobrar",
      "comanda",
    ],
  },
  {
    id: "ventas-arqueo",
    title: "6. Ventas y Arqueos de Caja",
    subtitle: "Control de turnos, cuadre de caja diaria y conciliación de transferencias",
    icon: DollarSign,
    roles: ["admin", "cajero"],
    route: "/admin/sales",
    routeLabel: "Ir a Ventas y Arqueos",
    purpose:
      "Permite consultar el historial detallado de todas las ventas por día/semana/mes y cuadrar el dinero al abrir y cerrar cada turno de caja.",
    steps: [
      "Al iniciar el día o turno, ve a Ventas → Arqueos → Abrir Caja e ingresa el dinero base en efectivo con el que arranca la gaveta.",
      "Durante el turno, las ventas en Efectivo y los egresos de caja actualizan el 'Efectivo Esperado en Gaveta', mientras que Transferencias y Crédito se muestran por separado (fuera de gaveta).",
      "En la pestaña 'Ventas' puedes filtrar por fecha, tipo, vendedor o método de pago, imprimir cualquier comprobante y descargar el reporte con el botón 'Exportar Excel'.",
      "Al finalizar el turno, cuenta solo los billetes y monedas físicos, ve a Arqueos → Cerrar Caja e ingresa el monto contado para validar si la caja quedó cuadrada ($0), con sobrante o faltante. También puedes imprimir el resumen del arqueo.",
    ],
    tips: [
      "Recuerda que el Arqueo cuadra el flujo de dinero del turno; NO calcula ganancia neta (para eso usa la pestaña Rentabilidad).",
      "Antes de cerrar la noche puedes usar el botón de Conciliación de Transferencias para verificar uno a uno los pagos digitales.",
    ],
    keywords: [
      "ventas",
      "arqueo",
      "caja",
      "abrir caja",
      "cerrar caja",
      "base",
      "diferencia",
      "transferencias",
      "efectivo",
    ],
  },
  {
    id: "gastos",
    title: "7. Gastos y Plantilla de Gastos Fijos Mensuales",
    subtitle: "Registro de egresos diarios y carga en 1 clic de Arriendo, Nómina y Servicios",
    icon: Receipt,
    roles: ["admin", "cajero"],
    route: "/admin/gastos",
    routeLabel: "Ir a Gastos",
    purpose:
      "Registra todos los gastos operativos y fijos del negocio diferenciando claramente cuáles salieron de la caja del turno y cuáles se pagaron desde banco.",
    steps: [
      "Gastos pequeños del turno (ej. hielo, aseo pagado desde la gaveta): haz clic en '+ Nuevo gasto' y selecciona la caja abierta en 'Descontar de Caja' para que le cuadre al cajero.",
      "Gastos fijos del mes (Arriendo, Nómina, Luz, Agua, Internet): haz clic en 'Plantilla Gastos Fijos', escribe tus montos mensuales una sola vez y presiona 'Cargar gastos'.",
      "Los gastos de la plantilla se registran automáticamente como 'Independientes' (sin afectar la caja del cajero) y el sistema recuerda cuáles ya cargaste ese mes para no duplicarlos.",
      "Si te equivocas al digitar un gasto, usa los botones Editar (✏️) o Eliminar (🗑️) en cada fila: el sistema sincroniza automáticamente el efectivo esperado del arqueo vinculado. En 'Cat. de Gastos' también puedes eliminar categorías que no tengan gastos asociados.",
      "Usa el botón 'Ver Rentabilidad (P&G)' para saltar directo al Estado de Resultados del mismo mes.",
    ],
    tips: [
      "Si pagaste una compra de inventario desde banco, regístrala solo en Inventario (no en Gastos).",
      "Si el cajero pagó una compra de insumos en efectivo sacando billetes de la caja abierta, regístrala en Gastos bajo 'Frutas e Insumos' (o 'Empaques') con la caja abierta: cuadrará el arqueo y Rentabilidad la excluirá automáticamente para no restarla doble.",
    ],
    keywords: [
      "gastos",
      "arriendo",
      "nomina",
      "servicios",
      "plantilla",
      "fijos",
      "egresos",
      "caja",
    ],
  },
  {
    id: "rentabilidad",
    title: "8. Rentabilidad y Ganancia Neta (P&G)",
    subtitle: "Estado de Resultados real mensual, punto de equilibrio y exportación a Excel",
    icon: TrendingUp,
    roles: ["admin"],
    route: "/admin/sales?tab=rentabilidad",
    routeLabel: "Ir a Rentabilidad (P&G)",
    purpose:
      "Responde la pregunta más importante del dueño: cuánto dinero real ganó o perdió el negocio en el mes después de descontar ingredientes vendidos, mermas y todos los gastos fijos.",
    steps: [
      "Entra a Ventas → Rentabilidad (P&G) y selecciona el mes que deseas analizar.",
      "Revisa la cascada contable: (+) Ventas Cerradas → (-) Costo Real de Insumos Vendidos → (-) Mermas → (=) Utilidad Bruta → (-) Gastos Fijos y Operativos → (=) Ganancia Neta Real.",
      "Si aparece el aviso de gastos fijos pendientes, cárgalos en 1 clic para que el resultado incluya Arriendo y Nómina.",
      "Consulta el recuadro 'Punto de Equilibrio Mensual' y la tabla 'Ranking de Productos y Sabores' (más vendidos, más rentables y sabores favoritos) para tomar decisiones sobre tu carta.",
      "Haz clic en 'Exportar Excel' para descargar el reporte mensual completo en hasta 5 hojas (Estado de Resultados, Resumen por Categoría, Detalle de Gastos, Top Productos y Top Sabores).",
    ],
    tips: [
      "Mantén encendido el interruptor 'Evitar doble descuento de compras de insumos' para que las compras anotadas en categorías de insumos no se resten dos veces.",
      "Si aparece alerta en 'Calidad del Cálculo', revisa Inventario → Recetas para asegurarte de que todos los productos vendidos tengan receta y costos mayores a $0.",
    ],
    keywords: [
      "rentabilidad",
      "ganancia neta",
      "pyg",
      "p&g",
      "estado de resultados",
      "utilidad",
      "punto de equilibrio",
      "margen",
    ],
  },
  {
    id: "tienda-config",
    title: "9. Tienda Online y Configuración del Sistema",
    subtitle: "Catálogo web para clientes, mesas, usuarios, permisos e impresoras térmicas",
    icon: Store,
    roles: ["admin"],
    route: "/admin/online-store",
    routeLabel: "Ir a Tienda Online",
    purpose:
      "Permite recibir pedidos por internet sin intermediarios (/menu) y personalizar todos los parámetros operativos del negocio.",
    steps: [
      "Tienda Online (/admin/online-store): configura descripción, número de WhatsApp, horarios de apertura, valor de domicilio y activa pedidos para recoger o domicilio.",
      "Comparte el enlace /menu con tus clientes; cada pedido nuevo suena y aparece en la campana superior para aceptarlo o rechazarlo.",
      "Configuración → General (/admin/settings): actualiza nombre del negocio, NIT, dirección y mensaje de pie de factura.",
      "Configuración → Salas y Mesas (/admin/tables): diseña el mapa visual de tu local (salones, formas y capacidades).",
      "Configuración → Equipo y Permisos (/admin/team, /admin/permissions): crea cuentas para meseros, cajeros y domiciliarios y controla qué puede ver cada rol.",
      "Configuración → Impresoras (/admin/printers): registra las IP de tus impresoras térmicas y asigna qué categorías imprimen en cada una (requiere print-proxy activo en el PC de caja).",
    ],
    tips: [
      "Usa el botón 'Probar conexión' en Impresoras para confirmar que la impresora térmica responde antes de abrir el local.",
      "Desactiva un método de pago en Configuración → M. Pago si ya no lo aceptas.",
    ],
    keywords: [
      "tienda online",
      "menu",
      "whatsapp",
      "configuracion",
      "mesas",
      "salas",
      "equipo",
      "usuarios",
      "permisos",
      "impresora",
      "print-proxy",
    ],
  },
];

const GUIDE_FAQS: GuideFaq[] = [
  {
    id: "faq-compra-gasto",
    question:
      "Compré $40.000 de helado en Inventario, ¿por qué no se restan de la Ganancia Neta hoy mismo?",
    answer:
      "Porque comprar inventario no es una pérdida inmediata: cambiaste $40.000 en dinero por $40.000 en mercancía guardada en bodega (tu Valor Estimado de Stock subió $40.000). Ese costo se descuenta automáticamente en Rentabilidad (P&G) a medida que vendes cada producto (Costo Real de Insumos Vendidos) o si se daña (Mermas). Si se restara hoy al comprarlo y también al vender cada cono, lo estarías restando dos veces.",
    keywords: ["compra", "40000", "gastos", "ganancia", "inventario", "doble"],
  },
  {
    id: "faq-proveedor-caja",
    question:
      "¿Qué hago si el cajero sacó efectivo de la caja registradora para pagarle a un proveedor de insumos?",
    answer:
      "Al registrar la entrada en Inventario → Movimiento → Compra/Entrada, simplemente marca la casilla 'Pagado en efectivo desde la caja abierta'. El sistema sube el stock con Costo Promedio Ponderado, descuenta ese efectivo del Arqueo del cajero bajo 'Frutas e Insumos' (o 'Empaques y Desechables') y Rentabilidad (P&G) lo excluye automáticamente para no restarlo dos veces.",
    keywords: ["proveedor", "caja", "efectivo", "arqueo", "insumos", "retiro"],
  },
  {
    id: "faq-cpp",
    question: "¿Cómo funciona el Costo Promedio Ponderado (CPP) cuando sube o baja el precio de un insumo?",
    answer:
      "Cada vez que haces una compra, el sistema suma el valor total de lo que ya tenías en bodega más el valor total de la nueva compra y divide entre el nuevo stock total. Ejemplo: si tenías 4.410 g a $20/g ($88.200) y compras 1.000 g a $30/g ($30.000), el nuevo costo promedio queda en $21,85/g. En el Kardex queda registrado el pago real de $30.000 y las siguientes ventas se costearán a $21,85/g.",
    keywords: ["costo promedio", "ponderado", "cpp", "precio", "sube", "baja", "kardex"],
  },
  {
    id: "faq-cancelacion",
    question:
      "¿Cuál es la diferencia al cancelar un producto entre 'No preparado' y 'Ya fue preparado / Merma'?",
    answer:
      "'No preparado' se usa por error de digitación o si el cliente cambió de opinión antes de servirlo: no descuenta inventario ni suma al cobro. 'Ya fue preparado / Merma' se usa si el cono o ensalada ya se armó o se cayó al piso: no se le cobra al cliente, pero descuenta sus insumos como 'Merma / Desperdicio' en el Kardex y resta ese costo en Rentabilidad.",
    keywords: ["cancelar", "merma", "no preparado", "desperdicio", "error"],
  },
  {
    id: "faq-pyg",
    question: "¿Por qué se llama Rentabilidad (P&G) y qué significa Punto de Equilibrio?",
    answer:
      "P&G significa Estado de Pérdidas y Ganancias (Estado de Resultados). El Punto de Equilibrio te indica cuánto dinero mínimo debes vender en el mes para cubrir todos tus gastos fijos (arriendo, nómina, servicios) según el margen real de tus productos. Todo lo que vendas por encima de ese punto es ganancia neta para el negocio.",
    keywords: ["pyg", "p&g", "punto de equilibrio", "rentabilidad", "ganancia neta"],
  },
  {
    id: "faq-stock-bajo",
    question: "¿Cómo funcionan las alertas de Stock Bajo en la campana?",
    answer:
      "Cuando el stock actual de un insumo activo es menor o igual a su Stock Mínimo, aparece una alerta automática en la campana superior (en naranja si está bajo o rojo si llegó a 0). Al hacer clic sobre la alerta, el sistema te lleva directo a Inventario filtrado solo por los insumos que necesitas reponer.",
    keywords: ["alerta", "campana", "stock bajo", "agotado", "notificacion"],
  },
];

function normalize(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

export default function UserGuidePage() {
  const navigate = useNavigate();
  const [search, setSearch] = useState("");
  const [selectedRole, setSelectedRole] = useState<GuideRole>("todos");

  const filteredModules = useMemo(() => {
    const q = normalize(search.trim());
    return GUIDE_MODULES.filter((mod) => {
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
  }, [search, selectedRole]);

  const filteredFaqs = useMemo(() => {
    const q = normalize(search.trim());
    if (!q) return GUIDE_FAQS;
    return GUIDE_FAQS.filter((faq) => {
      const haystack = normalize(
        [faq.question, faq.answer, ...faq.keywords].join(" ")
      );
      return haystack.includes(q);
    });
  }, [search]);

  return (
    <div className="max-w-6xl mx-auto space-y-6 pb-12">
      {/* Hero Header */}
      <div className="bg-card rounded-2xl border border-border/60 p-6 shadow-premium space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-pastel-pink text-primary flex items-center justify-center shrink-0 shadow-xs">
              <BookOpen className="h-6 w-6" />
            </div>
            <div>
              <h1 className="font-headline text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
                Guía de Utilización — Las Delicias de Tueta
              </h1>
              <p className="text-sm text-muted-foreground mt-1">
                Manual práctico paso a paso para operar cada módulo del sistema, desde la carga
                inicial hasta el cálculo de tu ganancia neta mensual.
              </p>
            </div>
          </div>

          <div className="relative w-full lg:w-80">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar tema (ej. arriendo, merma, excel)..."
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
          {ROLE_OPTIONS.map((opt) => {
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

      {/* Ruta de Arranque Rápido (solo visible si no hay búsqueda activa) */}
      {!search.trim() && (
        <div className="bg-card rounded-2xl border border-border/60 p-5 shadow-premium-soft space-y-4">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-primary" />
            <h2 className="font-headline text-lg font-bold text-foreground">
              Ruta de Arranque Rápido (Orden recomendado)
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {QUICK_START_STEPS.map((item) => (
              <button
                key={item.step}
                type="button"
                onClick={() => navigate(item.route)}
                className="text-left rounded-xl border border-border/60 bg-background/70 hover:border-primary/50 hover:bg-pastel-pink/25 p-3.5 transition-all flex flex-col justify-between gap-2 group"
              >
                <div className="space-y-1.5">
                  <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-pastel-pink text-primary text-xs font-bold">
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
            Prueba buscando palabras como “recetas”, “arqueo”, “arriendo”, “merma” o “excel”.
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
                    <div className="w-10 h-10 rounded-xl bg-pastel-pink/80 text-primary flex items-center justify-center shrink-0">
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
                  {/* Propósito + Paso a paso */}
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

                  {/* Buenas prácticas / Recomendaciones */}
                  <div className="lg:col-span-4">
                    <div className="rounded-xl bg-pastel-mint/35 border border-emerald-200/70 p-4 space-y-2.5 h-full">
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
            <div className="w-9 h-9 rounded-xl bg-pastel-blush text-primary flex items-center justify-center">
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
          Guía integrada de <strong>Las Delicias de Tueta</strong> · Disponible en cualquier momento
          desde el botón <strong>Guía</strong> en la barra superior.
        </span>
      </div>
    </div>
  );
}
