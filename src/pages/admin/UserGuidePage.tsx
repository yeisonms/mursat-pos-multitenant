import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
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
  Circle,
  AlertTriangle,
  Sparkles,
  HelpCircle,
  Users,
  ScanBarcode,
  History,
  BookOpenCheck,
  Building2,
  ArrowLeftRight,
  Share2,
  Copy,
  ChevronDown,
  ChevronUp,
  Layers,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { BRAND, BRAND_ENDORSED_NAME } from "@/config/brand";
import { copyToClipboard } from "@/lib/utils";
import { toast } from "sonner";
import {
  EXCEL_COMMON_ERRORS,
  EXCEL_MASTER_DICTIONARY,
  type ExcelSheetId,
  type GuideVideoTopicId,
} from "@/config/guideVideos";
import { GuideVideoButton } from "@/components/admin/GuideVideoDialog";
import { MasterExcelModal } from "@/components/admin/MasterExcelModal";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";

type GuideRole = "todos" | "admin" | "cajero" | "mesero" | "domiciliario";
type GuideTab = "modulos" | "excel" | "faq";

interface GuideModule {
  id: string;
  anchorId: string;
  title: string;
  subtitle: string;
  icon: typeof BookOpen;
  roles: Exclude<GuideRole, "todos">[];
  route: string;
  routeLabel: string;
  videoTopicId: GuideVideoTopicId;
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

interface ChecklistStep {
  id: string;
  label: string;
  hint: string;
  done: boolean;
  optional?: boolean;
  route: string;
}

interface ChecklistCounts {
  hasBusinessInfo: boolean;
  productsCount: number;
  teamCount: number;
  registersCount: number;
  ordersCount: number;
  expensesCount: number;
  costedProductsCount: number;
  recipesCount: number;
}

function normalize(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

function isValidRole(value: string | null): value is GuideRole {
  return (
    value === "todos" ||
    value === "admin" ||
    value === "cajero" ||
    value === "mesero" ||
    value === "domiciliario"
  );
}

function isValidTab(value: string | null): value is GuideTab {
  return value === "modulos" || value === "excel" || value === "faq";
}

export default function UserGuidePage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { tenant, tenantId, hasModule } = useAuth();

  const usesRecipes = hasModule("usa_recetas_insumos");
  const usesDirectStock = hasModule("usa_stock_directo") || hasModule("usa_codigo_barras");
  const usesTables = hasModule("usa_mesas");
  const usesKitchen = hasModule("usa_comandas_cocina");
  const usesDelivery = hasModule("usa_domicilios");
  const usesWebStore = hasModule("usa_pedidos_web");
  const usesCustomers = hasModule("usa_clientes");
  const usesCredits = hasModule("usa_creditos");
  const usesSuppliers = hasModule("usa_proveedores");
  const usesTransferYa = hasModule("usa_conciliacion_transferencias");
  const isRetailMode = !usesRecipes && usesDirectStock;

  const initialRoleParam = searchParams.get("rol");
  const initialTabParam = searchParams.get("tab");

  const [search, setSearch] = useState("");
  const [selectedRole, setSelectedRole] = useState<GuideRole>(
    isValidRole(initialRoleParam) ? initialRoleParam : "todos"
  );
  const [activeTab, setActiveTab] = useState<GuideTab>(
    isValidTab(initialTabParam) ? initialTabParam : "modulos"
  );
  const [selectedExcelSheet, setSelectedExcelSheet] = useState<ExcelSheetId>(
    isRetailMode ? "3_Productos" : "1_Insumos"
  );
  const [checklistExpanded, setChecklistExpanded] = useState(true);
  const [excelModalOpen, setExcelModalOpen] = useState(false);

  useEffect(() => {
    const rolParam = searchParams.get("rol");
    if (isValidRole(rolParam) && rolParam !== selectedRole) {
      setSelectedRole(rolParam);
    }
    const tabParam = searchParams.get("tab");
    if (isValidTab(tabParam) && tabParam !== activeTab) {
      setActiveTab(tabParam);
    }
  }, [searchParams, selectedRole, activeTab]);

  const handleRoleChange = (nextRole: GuideRole) => {
    setSelectedRole(nextRole);
    const next = new URLSearchParams(searchParams);
    if (nextRole === "todos") {
      next.delete("rol");
    } else {
      next.set("rol", nextRole);
    }
    setSearchParams(next, { replace: true });
  };

  const handleTabChange = (nextTab: string) => {
    if (!isValidTab(nextTab)) return;
    setActiveTab(nextTab);
    const next = new URLSearchParams(searchParams);
    if (nextTab === "modulos") {
      next.delete("tab");
    } else {
      next.set("tab", nextTab);
    }
    setSearchParams(next, { replace: true });
  };

  const businessName = tenant?.name || BRAND.productName;
  const storeUrl = tenant?.slug ? `/t/${tenant.slug}` : "/t/tu-negocio";

  // Checklist en vivo de puesta en marcha (consulta liviana con conteos exactos)
  const { data: checklistData } = useQuery<ChecklistCounts | null>({
    queryKey: ["guide-activation-checklist", tenantId ?? "none"],
    enabled: !!tenantId,
    staleTime: 60_000,
    queryFn: async () => {
      if (!tenantId) return null;
      try {
        const [
          infoRes,
          prodRes,
          teamRes,
          regRes,
          orderRes,
          expRes,
          costedRes,
          recipesRes,
        ] = await Promise.all([
          supabase
            .from("restaurant_info")
            .select("name, phone, address")
            .eq("tenant_id", tenantId)
            .maybeSingle(),
          supabase
            .from("products")
            .select("id", { count: "exact", head: true })
            .eq("tenant_id", tenantId),
          supabase
            .from("profiles")
            .select("id", { count: "exact", head: true })
            .eq("tenant_id", tenantId),
          supabase
            .from("cash_registers")
            .select("id", { count: "exact", head: true })
            .eq("tenant_id", tenantId),
          supabase
            .from("orders")
            .select("id", { count: "exact", head: true })
            .eq("tenant_id", tenantId),
          supabase
            .from("expenses")
            .select("id", { count: "exact", head: true })
            .eq("tenant_id", tenantId),
          supabase
            .from("products")
            .select("id", { count: "exact", head: true })
            .eq("tenant_id", tenantId)
            .gt("cost", 0),
          usesRecipes
            ? supabase
                .from("product_recipes")
                .select("id", { count: "exact", head: true })
                .eq("tenant_id", tenantId)
            : Promise.resolve({ count: 0 }),
        ]);

        const info = infoRes.data;
        const hasBusinessInfo = Boolean(
          info?.name && (info?.phone || info?.address || tenant?.logo_url)
        );

        return {
          hasBusinessInfo,
          productsCount: prodRes.count ?? 0,
          teamCount: teamRes.count ?? 0,
          registersCount: regRes.count ?? 0,
          ordersCount: orderRes.count ?? 0,
          expensesCount: expRes.count ?? 0,
          costedProductsCount: costedRes.count ?? 0,
          recipesCount: (recipesRes as { count?: number | null })?.count ?? 0,
        };
      } catch {
        return null;
      }
    },
  });

  const checklistSteps = useMemo<ChecklistStep[]>(() => {
    const d = checklistData;
    return [
      {
        id: "business-info",
        label: "Datos del negocio y recibo",
        hint: "Nombre fiscal, teléfono/dirección o logo en Configuración",
        done: Boolean(d?.hasBusinessInfo),
        route: "/admin/settings",
      },
      {
        id: "catalog",
        label: "Catálogo con productos",
        hint: "Crea productos manuales o sube el Excel Maestro",
        done: (d?.productsCount ?? 0) > 0,
        route: "/admin/products",
      },
      {
        id: "costing",
        label: "Costos listos para Rentabilidad",
        hint: usesRecipes
          ? "Asigna Precio de Costo a tus productos o configura recetas"
          : "Asigna Precio de Compra / Costo Unitario en tus productos",
        done:
          (d?.costedProductsCount ?? 0) > 0 ||
          (usesRecipes && (d?.recipesCount ?? 0) > 0),
        route: "/admin/products",
      },
      {
        id: "team",
        label: "Equipo de trabajo creado",
        hint: "Recomendado si trabajas con cajeros, meseros o domiciliarios",
        done: (d?.teamCount ?? 0) > 1,
        optional: true,
        route: "/admin/team",
      },
      {
        id: "cash-register",
        label: "Primera caja abierta",
        hint: "Abre turno en Arqueos con la base inicial en efectivo",
        done: (d?.registersCount ?? 0) > 0,
        route: "/admin/sales?tab=arqueos",
      },
      {
        id: "first-sale",
        label: "Primera venta registrada",
        hint: "Realiza una venta en Caja / Mostrador o Mesas",
        done: (d?.ordersCount ?? 0) > 0,
        route: "/restaurant/counter",
      },
      {
        id: "expenses",
        label: "Gastos fijos o egresos cargados",
        hint: "Usa la Plantilla de Gastos Fijos (Arriendo, Nómina) en 1 clic",
        done: (d?.expensesCount ?? 0) > 0,
        route: "/admin/gastos",
      },
    ];
  }, [checklistData, usesRecipes]);

  const checklistCompletedCount = checklistSteps.filter((s) => s.done).length;
  const checklistPct = Math.round(
    (checklistCompletedCount / Math.max(1, checklistSteps.length)) * 100
  );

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

  const buildShareLink = () => {
    const url = new URL(window.location.href);
    url.pathname = "/admin/guia";
    url.search = "";
    if (selectedRole !== "todos") {
      url.searchParams.set("rol", selectedRole);
    }
    return url.toString();
  };

  const handleCopyGuideLink = async () => {
    const link = buildShareLink();
    await copyToClipboard(link);
    const roleLabel =
      roleOptions.find((r) => r.id === selectedRole)?.label || "Todos los roles";
    toast.success(`Enlace copiado (${roleLabel})`, {
      description: "Compártelo por WhatsApp con tu equipo para que vean solo sus módulos.",
    });
  };

  const handleShareWhatsApp = () => {
    const link = buildShareLink();
    const roleLabel =
      roleOptions.find((r) => r.id === selectedRole)?.label || "equipo";
    const text = `Hola, aquí tienes la guía paso a paso y videos de ${businessName} (${roleLabel}): ${link}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener,noreferrer");
  };

  // Implementación progresiva en 3 niveles para arrancar en minutos sin saturarse
  const implementationLevels = useMemo(() => {
    const levels = [
      {
        level: "Nivel 1 · Día 1 (30 min)",
        badge: "Arranque para facturar hoy",
        accent: "border-emerald-200 bg-emerald-50/60",
        badgeClass: "bg-emerald-100 text-emerald-800",
        items: [
          {
            title: "1. Configura tu negocio, pagos y equipo",
            route: "/admin/settings",
          },
          {
            title: isRetailMode
              ? "2. Carga productos con precio, costo y código de barras"
              : "2. Carga productos con precio y costo unitario (aún sin recetas)",
            route: "/admin/products",
          },
          {
            title: "3. Abre caja, vende y cierra el primer arqueo",
            route: "/restaurant/counter",
          },
        ],
      },
      {
        level: "Nivel 2 · Días 2 a 5",
        badge: "Control financiero y canales",
        accent: "border-sky-200 bg-sky-50/50",
        badgeClass: "bg-sky-100 text-sky-800",
        items: [
          {
            title: "4. Carga gastos fijos (Arriendo/Nómina) y lee Rentabilidad P&G",
            route: "/admin/sales?tab=rentabilidad",
          },
          ...(usesCustomers || usesCredits
            ? [
                {
                  title: "5. Administra clientes, fiados y abonos",
                  route: usesCredits ? "/admin/credits" : "/admin/customers",
                },
              ]
            : []),
          ...(usesWebStore || usesTransferYa
            ? [
                {
                  title: usesTransferYa
                    ? "6. Activa Tienda Online y concilia pagos con TransferYA"
                    : "6. Activa y comparte tu Tienda Online / QR",
                  route: usesWebStore ? "/admin/online-store" : "/admin/sales",
                },
              ]
            : []),
        ],
      },
    ];

    if (usesRecipes || usesSuppliers) {
      levels.push({
        level: "Nivel 3 · Semana 2 (Opcional)",
        badge: "Control avanzado de inventario",
        accent: "border-amber-200 bg-amber-50/50",
        badgeClass: "bg-amber-100 text-amber-800",
        items: [
          ...(usesRecipes
            ? [
                {
                  title: "7. Crea insumos, recetas/escandallos y control de mermas",
                  route: "/admin/recetas",
                },
              ]
            : []),
          ...(usesSuppliers
            ? [
                {
                  title: "8. Registra proveedores, facturas de compra y cuentas por pagar",
                  route: "/admin/suppliers",
                },
              ]
            : []),
        ],
      });
    }

    return levels;
  }, [isRetailMode, usesCustomers, usesCredits, usesWebStore, usesTransferYa, usesRecipes, usesSuppliers]);

  const guideModules = useMemo<GuideModule[]>(() => {
    const list: GuideModule[] = [];
    let num = 1;

    // 1. Productos
    if (isRetailMode) {
      list.push({
        id: "productos",
        anchorId: "guia-productos",
        title: `${num++}. Productos, Códigos de Barras y Stock Directo`,
        subtitle: "Organiza tu inventario retail con SKU, código de barras, costo y margen real",
        icon: ScanBarcode,
        roles: ["admin"],
        route: "/admin/products",
        routeLabel: "Ir a Productos",
        videoTopicId: "productos",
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
        anchorId: "guia-kardex-retail",
        title: `${num++}. Compras (CPP), Ajustes y Kardex de Productos`,
        subtitle: "Auditoría completa de entradas, ventas, mermas y costo promedio ponderado",
        icon: History,
        roles: ["admin", "cajero"],
        route: "/admin/products",
        routeLabel: "Abrir Productos y Kardex",
        videoTopicId: "productos",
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
        anchorId: "guia-productos",
        title: `${num++}. Productos, Categorías y Modificadores`,
        subtitle: "Arma tu carta o catálogo con precio, costo unitario, opciones obligatorias y extras",
        icon: UtensilsCrossed,
        roles: ["admin"],
        route: "/admin/products",
        routeLabel: "Ir a Productos",
        videoTopicId: "productos",
        purpose:
          "Define todo lo que vendes al público junto con sus categorías, costo unitario base y grupos de modificadores configurables (sabores, tamaños, acompañamientos o extras).",
        steps: [
          "Crea primero tus categorías en Productos → Cat. de Productos.",
          "Si ofreces opciones variables, crea grupos en Productos → Modificadores (definiendo Mínimo y Máximo de selección).",
          usesRecipes
            ? "Dentro de cada opción de modificador, vincula cuántos gramos o unidades de insumo descuenta al elegirse (opcional si aún no manejas recetas)."
            : "Asigna precio extra a las adiciones o variantes si aplica.",
          "Crea tus productos en Productos → Nuevo Producto asignando Precio de Venta y Costo Unitario (aunque todavía no agregues receta, ese costo ya entra a Rentabilidad P&G).",
        ],
        tips: [
          "Si un grupo tiene 'Mínimo 1', el POS obligará al vendedor a elegir una opción antes de agregar el producto al carrito.",
          `Marca como 'Visible online' los productos que desees publicar en tu Tienda Online (${storeUrl}).`,
        ],
        keywords: ["productos", "categorias", "modificadores", "precio", "costo", "catalogo", "carta"],
      });

      if (usesRecipes) {
        list.push({
          id: "inventario",
          anchorId: "guia-inventario",
          title: `${num++}. Inventario de Insumos, Compras (CPP) y Kardex`,
          subtitle: "Control de materias primas, empaques y costo promedio ponderado",
          icon: Package,
          roles: ["admin", "cajero"],
          route: "/admin/insumos",
          routeLabel: "Ir a Insumos",
          videoTopicId: "insumos-recetas",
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
          anchorId: "guia-recetas",
          title: `${num++}. Recetas y Escandallos`,
          subtitle: "Descuento automático de ingredientes y empaques en cada venta",
          icon: ChefHat,
          roles: ["admin"],
          route: "/admin/recetas",
          routeLabel: "Ir a Recetas",
          videoTopicId: "insumos-recetas",
          purpose:
            "Muestra qué insumos consume cada producto y cada modificador, cuánto cuesta producirlo en tiempo real y qué margen bruto te deja.",
          steps: [
            "Entra a Insumos → Recetas para ver qué productos ya tienen receta configurada y cuáles faltan.",
            "Configura los ingredientes base de cada producto y el canal donde aplican ('Todos', 'Solo Mesa' o 'Solo Llevar / Domicilio').",
            "Vincula las opciones de modificadores con sus insumos variables correspondientes.",
          ],
          tips: [
            "Usa el botón 'Usar como costo' dentro del editor para copiar el costo calculado de la receta al campo costo base del producto.",
            "Si un producto aún no tiene receta, Rentabilidad (P&G) usa automáticamente su Costo Unitario como respaldo para no mostrarte $0.",
          ],
          keywords: ["recetas", "escandallo", "margen", "costo", "empaque", "descuento automatico"],
        });
      }
    }

    // Excel Maestro
    list.push({
      id: "excel",
      anchorId: "guia-excel",
      title: `${num++}. Carga y Respaldo en Excel Maestro`,
      subtitle: "Crea o actualiza todo tu catálogo e inventario desde un archivo .xlsx",
      icon: FileSpreadsheet,
      roles: ["admin"],
      route: "/admin/guia?tab=excel",
      routeLabel: "Ver Diccionario de Columnas",
      videoTopicId: "excel-maestro",
      purpose:
        "Permite cargar decenas o cientos de productos (con códigos de barras, SKU, precios, costos y stock) en minutos y descargar un respaldo completo de tu negocio.",
      steps: [
        "Haz clic en el botón 'Excel Maestro' desde Productos o desde la pestaña 'Excel Maestro (Columnas)' de esta guía.",
        "Descarga la 'Plantilla con ejemplos' si empiezas de cero, o 'Exportar datos actuales' si deseas editar o respaldar tu catálogo.",
        isRetailMode
          ? "Llena la hoja 3_Productos con Nombre*, Categoria*, Codigo_Barras, SKU, Modo_Inventario ('directo'), Costo, Precio*, Stock_Inicial y Stock_Minimo."
          : "Llena las hojas en orden (1_Insumos, 2_Modificadores, 3_Productos y 4_Recetas) asegurando coincidencia exacta de nombres (si aún no usas recetas, puedes llenar solo 3_Productos).",
        "Sube el archivo, verifica la vista previa sin errores y ejecuta la importación.",
      ],
      tips: [
        "Puedes volver a subir el archivo sin duplicar registros existentes en modo 'Omitir existentes'.",
        "Consulta la pestaña 'Excel Maestro (Columnas)' aquí arriba si tienes duda sobre qué escribir en cualquier columna.",
      ],
      keywords: ["excel", "plantilla", "importar", "exportar", "masivo", "respaldo", "sku", "columnas"],
    });

    // Caja / POS
    if (!usesKitchen) {
      list.push({
        id: "caja-rapida",
        anchorId: "guia-caja-rapida",
        title: `${num++}. Caja Rápida POS (Lector de Barras, Pago Mixto y 80mm)`,
        subtitle: "Escaneo instantáneo, pago único o mixto, cálculo de devuelta e impresión",
        icon: ShoppingCart,
        roles: ["admin", "cajero"],
        route: "/restaurant/counter",
        routeLabel: "Ir a Caja POS",
        videoTopicId: "caja-pos",
        purpose:
          "Diseñada para atender rápido en mostrador: escanea el producto con lector láser, permite cobrar con un medio o Pago Mixto (ej. Efectivo + Nequi), calcula el cambio e imprime tirilla térmica.",
        steps: [
          "Abre POS / Caja (/restaurant/counter): el campo de escaneo rápido queda enfocado automáticamente.",
          "Escanea el código de barras con tu lector láser USB/Bluetooth (+ Enter) o busca por nombre/SKU.",
          "Presiona 'Cobrar y Cerrar Venta', elige un método (o activa 'Pago Mixto' para combinar 2 medios) y si pagan en Efectivo toca un billete rápido para ver el Cambio / Devuelta.",
          "Confirma la venta: el sistema descuenta el stock en Kardex, suma al arqueo e imprime la tirilla 80mm con tus datos fiscales.",
        ],
        tips: [
          "Si tienes impresora térmica USB conectada al PC, el navegador abrirá la tirilla 80mm lista para imprimir sin instalar programas extra.",
          "En Configuración → General puedes apagar 'Impresión automática' si solo deseas imprimir cuando el cliente pida tirilla.",
        ],
        keywords: [
          "caja",
          "pos",
          "lector",
          "codigo de barras",
          "cobrar",
          "pago mixto",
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
        anchorId: "guia-ordenes",
        title: `${num++}. Órdenes: Mostrador${usesTables ? ", Mesas" : ""}${usesDelivery ? " y Domicilios" : ""}`,
        subtitle: "Atención diaria en POS, comandas a cocina, dividir cuenta y cobro mixto",
        icon: ShoppingCart,
        roles: [
          "admin",
          "cajero",
          ...(usesTables ? (["mesero"] as const) : []),
          ...(usesDelivery ? (["domiciliario"] as const) : []),
        ],
        route: "/restaurant/counter",
        routeLabel: "Ir a Órdenes",
        videoTopicId: usesTables ? "mesas" : "caja-pos",
        purpose:
          "Gestiona la atención diaria al cliente: ventas rápidas en mostrador, cuentas abiertas en mesas con división de cuenta, comandas de cocina y cobro con Pago Mixto.",
        steps: [
          "Mostrador (/restaurant/counter): crea pedidos rápidos, agrega productos, envía a preparación y cobra al entregar.",
          ...(usesTables
            ? [
                "Mesas (/restaurant/tables): toca una mesa libre para abrir orden, añade productos, imprime pre-cuenta o usa 'Dividir Cuenta' cuando los clientes pagan por separado.",
              ]
            : []),
          ...(usesDelivery
            ? [
                "Domicilios (/restaurant/delivery): gestiona pedidos telefónicos y de Tienda Online, asigna domiciliario y liquida el recaudo al finalizar.",
              ]
            : []),
          "Al cobrar elige pago único o 'Pago Mixto' (combinar 2 métodos); en Efectivo usa los botones rápidos de billete para calcular el cambio exacto.",
        ],
        tips: [
          "Al cerrar una orden, el inventario se descuenta automáticamente una sola vez.",
          "Si necesitas cancelar un producto ya preparado, márcalo como 'Merma' para que quede auditado en el Kardex y en P&G.",
        ],
        keywords: ["ordenes", "pos", "mostrador", "mesas", "domicilio", "cobrar", "comanda", "dividir cuenta", "pago mixto"],
      });
    }

    // Ventas y Arqueos
    list.push({
      id: "ventas-arqueo",
      anchorId: "guia-ventas-arqueo",
      title: `${num++}. Ventas, Cambio de Método de Pago y Arqueos`,
      subtitle: "Control de turnos, cuadre de gaveta diaria, corrección auditada y reimpresión",
      icon: DollarSign,
      roles: ["admin", "cajero"],
      route: "/admin/sales",
      routeLabel: "Ir a Ventas y Arqueos",
      videoTopicId: "ventas-arqueos",
      purpose:
        "Consulta el historial detallado de todas las ventas, reimprime recibos, corrige un método de pago mal cobrado dejando traza auditable y cuadra el efectivo real al abrir y cerrar cada turno.",
      steps: [
        "Al iniciar el turno, ve a Ventas → Arqueos → Abrir Caja e ingresa la base inicial en efectivo de la gaveta.",
        "Durante el día, las ventas en Efectivo (incluyendo la parte en efectivo de Pagos Mixtos) y egresos de caja actualizan el 'Efectivo Esperado'.",
        "En Ventas puedes filtrar por fecha o medio de pago, reimprimir cualquier recibo 80mm o usar 'Cambiar Método de Pago' (Admin/Subadmin) si un cajero cobró en Transferencia lo que pagaron en Efectivo.",
        "Al cerrar el turno, cuenta los billetes físicos e ingresa el monto en Cerrar Caja para validar si quedó cuadrada ($0), con sobrante o faltante.",
      ],
      tips: [
        "Al cambiar el método de pago de una venta, el sistema actualiza automáticamente Ventas, el Arqueo de ese turno (incluso si ya estaba cerrado) y los créditos si aplica.",
        "El Arqueo cuadra el efectivo físico del turno; para ver tu ganancia real del mes usa la pestaña Rentabilidad (P&G).",
      ],
      keywords: [
        "ventas",
        "arqueo",
        "caja",
        "abrir caja",
        "cerrar caja",
        "reimprimir",
        "cambiar metodo de pago",
        "pago mixto",
      ],
    });

    // TransferYA (condicional)
    if (usesTransferYa) {
      list.push({
        id: "transferya",
        anchorId: "guia-transferya",
        title: `${num++}. Conciliación de Transferencias (TransferYA)`,
        subtitle: "Verifica pagos de Nequi, Daviplata y banco 1 a 1 sin entregar claves bancarias",
        icon: ArrowLeftRight,
        roles: ["admin", "cajero"],
        route: "/admin/sales",
        routeLabel: "Ir a Ventas / Conciliar",
        videoTopicId: "transferya",
        purpose:
          "Evita comprobantes falsos o capturas editadas cruzando automáticamente las transferencias reportadas en caja contra los abonos reales recibidos en tu cuenta.",
        steps: [
          "Verifica que el Merchant ID de tu negocio esté conectado en Configuración → General.",
          "Cuando un cliente pague por Nequi, Daviplata o transferencia bancaria, regístralo normalmente en POS / Caja.",
          "Abre 'Conciliar Transferencias' desde Ventas / Arqueos para emparejar cada venta con el abono real confirmado en banco.",
        ],
        tips: [
          "Si corriges una venta de Transferencia → Efectivo con 'Cambiar Método de Pago', el cruce anterior de TransferYA se libera automáticamente.",
        ],
        keywords: ["transferya", "transferencias", "nequi", "daviplata", "conciliar", "comprobante"],
      });
    }

    // Clientes y Créditos (condicional)
    if (usesCustomers || usesCredits) {
      list.push({
        id: "clientes-creditos",
        anchorId: "guia-clientes-creditos",
        title: `${num++}. Clientes${usesCredits ? ", Créditos (Fiados) y Abonos" : ""}`,
        subtitle: usesCredits
          ? "Directorio de clientes, ventas fiadas, abonos en caja y cobros por WhatsApp"
          : "Directorio de clientes con teléfono WhatsApp, dirección e historial",
        icon: BookOpenCheck,
        roles: ["admin", "cajero"],
        route: usesCredits ? "/admin/credits" : "/admin/customers",
        routeLabel: usesCredits ? "Ir a Créditos" : "Ir a Clientes",
        videoTopicId: "clientes-creditos",
        purpose: usesCredits
          ? "Gestiona tu base de clientes, permite cobrar ventas a Crédito (total o en Pago Mixto), lleva la cartera por cobrar y registra abonos que entran directo al arqueo."
          : "Centraliza datos de contacto, direcciones habituales para domicilios e historial de compras de tus clientes frecuentes.",
        steps: [
          "Crea clientes desde Clientes o directamente al cobrar desde el buscador rápido en Caja / Mostrador.",
          ...(usesCredits
            ? [
                "Para fiar una venta, elige método 'Crédito' (o úsalo dentro de Pago Mixto) y selecciona el cliente obligatorio.",
                "En Créditos revisa cuánto debe cada cliente, registra 'Nuevo Abono' (eligiendo si entra a la caja abierta o a banco) y envía recordatorios de saldo por WhatsApp.",
              ]
            : [
                "Usa el directorio para agilizar pedidos de domicilio autocompletando teléfono y dirección habitual.",
              ]),
        ],
        tips: usesCredits
          ? [
              "Los abonos que entran a la caja abierta suman automáticamente al efectivo/transferencia del arqueo sin duplicar ventas en Rentabilidad.",
            ]
          : ["Mantén el teléfono con indicativo para enviar mensajes de WhatsApp en 1 clic."],
        keywords: ["clientes", "creditos", "fiados", "cartera", "abonos", "whatsapp", "deuda"],
      });
    }

    // Proveedores (condicional)
    if (usesSuppliers) {
      list.push({
        id: "proveedores",
        anchorId: "guia-proveedores",
        title: `${num++}. Proveedores, Compras con Stock y Cuentas por Pagar`,
        subtitle: "Directorio por producto/rubro, facturas con entrada automática al Kardex y abonos",
        icon: Building2,
        roles: ["admin"],
        route: "/admin/suppliers",
        routeLabel: "Ir a Proveedores",
        videoTopicId: "proveedores",
        purpose:
          "Identifica rápidamente quién te surte cada producto o categoría, registra facturas de compra que cargan inventario/CPP de forma automática y controla vencimientos y abonos.",
        steps: [
          "Crea tus proveedores (NIT, WhatsApp, días de crédito, datos bancarios) y asígnales qué categorías, productos o insumos surten.",
          "Al recibir mercancía, entra a la ficha del proveedor y registra la factura detallando los productos o insumos comprados: el stock y el Costo Promedio (CPP) se actualizan solos.",
          "Revisa el semáforo de facturas ('Vencidas', 'Por vencer', 'Al día') y registra abonos indicando si salen de la caja abierta o desde banco.",
        ],
        tips: [
          "Usa el buscador de Proveedores por producto o categoría (ej. 'pan' o 'lociones') para saber en segundos a quién pedir reposición.",
        ],
        keywords: ["proveedores", "facturas", "cuentas por pagar", "compras", "abonos", "vencimientos"],
      });
    }

    // Gastos
    list.push({
      id: "gastos",
      anchorId: "guia-gastos",
      title: `${num++}. Gastos y Plantilla de Gastos Fijos Mensuales`,
      subtitle: "Registro de egresos diarios y carga en 1 clic de Arriendo, Nómina y Servicios",
      icon: Receipt,
      roles: ["admin", "cajero"],
      route: "/admin/gastos",
      routeLabel: "Ir a Gastos",
      videoTopicId: "gastos-rentabilidad",
      purpose:
        "Registra todos los egresos operativos y fijos de tu negocio separando claramente cuáles salieron de la caja del turno y cuáles se pagaron desde banco.",
      steps: [
        "Gastos del turno (pagados desde la gaveta): haz clic en '+ Nuevo gasto' y selecciona la caja abierta en 'Descontar de Caja'.",
        "Gastos fijos del mes (Arriendo, Nómina, Servicios, Internet): abre 'Plantilla Gastos Fijos', configura tus montos una sola vez y presiona 'Cargar gastos'.",
        "Las plantillas quedan guardadas exclusivamente para tu negocio y el sistema recuerda cuáles ya cargaste en el mes para evitar duplicados.",
        "Usa 'Ver Rentabilidad (P&G)' para ver el impacto directo de los gastos en tu utilidad neta.",
      ],
      tips: [
        "Si pagaste una compra de mercancía desde tu cuenta bancaria, regístrala como entrada de stock o factura de proveedor (no como gasto) para no descontarla doble.",
      ],
      keywords: ["gastos", "arriendo", "nomina", "servicios", "plantilla", "fijos", "egresos"],
    });

    // Rentabilidad
    list.push({
      id: "rentabilidad",
      anchorId: "guia-rentabilidad",
      title: `${num++}. Rentabilidad y Ganancia Neta (P&G)`,
      subtitle: "Estado de Resultados real mensual, punto de equilibrio y exportación a Excel",
      icon: TrendingUp,
      roles: ["admin"],
      route: "/admin/sales?tab=rentabilidad",
      routeLabel: "Ir a Rentabilidad (P&G)",
      videoTopicId: "gastos-rentabilidad",
      purpose:
        "Calcula cuánto dinero real ganó o perdió el negocio en el mes después de descontar el costo de la mercancía vendida (por Kardex o por Costo Unitario histórico), mermas y gastos fijos.",
      steps: [
        "Entra a Ventas → Rentabilidad (P&G) y elige el mes a analizar.",
        "Revisa la cascada contable: (+) Ventas Cerradas → (-) Costo Real en Kardex → (-) Costo Unitario de Referencia (para productos sin receta/stock directo) → (-) Mermas → (=) Utilidad Bruta → (-) Gastos Fijos y Operativos → (=) Ganancia Neta.",
        "Revisa la tarjeta 'Calidad del Cálculo': te muestra con total transparencia qué productos aún tienen costo $0 o cuáles se costearon con ficha por no tener receta.",
        "Consulta el 'Punto de Equilibrio Mensual', el Ranking de Productos más rentables y exporta todo a Excel.",
      ],
      tips: [
        "Prioridad de costo automática (sin doble conteo): 1° Kardex real (recetas/stock directo) → 2° Costo histórico congelado en la venta → 3° Costo de ficha del producto.",
        "Por eso puedes ver tu Rentabilidad real desde el Día 1 poniendo solo el Costo Unitario, y luego agregar recetas cuando quieras controlar gramos e ingredientes.",
      ],
      keywords: [
        "rentabilidad",
        "ganancia neta",
        "pyg",
        "p&g",
        "estado de resultados",
        "punto de equilibrio",
        "costo unitario",
      ],
    });

    // Tienda Online y Configuración
    list.push({
      id: "tienda-config",
      anchorId: "guia-tienda-config",
      title: `${num++}. ${usesWebStore ? "Tienda Online y " : ""}Configuración del Negocio`,
      subtitle: "Datos fiscales en recibos, catálogo web, equipo de trabajo e impresoras",
      icon: Store,
      roles: ["admin"],
      route: usesWebStore ? "/admin/online-store" : "/admin/settings",
      routeLabel: usesWebStore ? "Ir a Tienda Online" : "Ir a Configuración",
      videoTopicId: usesWebStore ? "domicilios-web" : "configuracion",
      purpose: usesWebStore
        ? `Personaliza los datos fiscales de tus recibos, administra tu equipo de trabajo y comparte tu catálogo web público (${storeUrl}) para recibir pedidos sin intermediarios.`
        : "Personaliza los datos fiscales que aparecen en tus recibos de venta, métodos de pago, permisos del equipo e impresoras térmicas.",
      steps: [
        "Configuración → General (/admin/settings): actualiza nombre comercial, NIT, dirección, teléfono y mensaje de pie de recibo (se reflejan en todas tus tirillas 80mm).",
        "Configuración → Equipo y Permisos (/admin/team, /admin/permissions): crea cuentas para tus cajeros, meseros o domiciliarios y controla qué módulos ve cada rol.",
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
  }, [
    isRetailMode,
    usesRecipes,
    usesKitchen,
    usesTables,
    usesDelivery,
    usesWebStore,
    usesCustomers,
    usesCredits,
    usesSuppliers,
    usesTransferYa,
    storeUrl,
  ]);

  const guideFaqs = useMemo<GuideFaq[]>(() => {
    const faqs: GuideFaq[] = [
      {
        id: "faq-costo-sin-receta",
        question:
          "¿Si pongo el Precio de Costo en un producto pero todavía no creo su receta, sí funciona Rentabilidad (P&G)?",
        answer:
          "Sí. Rentabilidad (P&G) usa una jerarquía inteligente: si el producto tiene receta o stock directo en Kardex, toma ese costo real; si no tiene movimientos en Kardex, toma automáticamente el Costo Unitario congelado en cada venta (o el costo actual de la ficha del producto) para que veas tu ganancia neta desde el Día 1 sin duplicar costos.",
        keywords: ["rentabilidad", "costo", "receta", "sin receta", "pyg", "historico"],
      },
      {
        id: "faq-compra-gasto",
        question:
          "Compré mercancía para el inventario, ¿por qué no se resta de la Ganancia Neta el mismo día?",
        answer:
          "Porque comprar inventario no es una pérdida inmediata: cambiaste dinero por mercancía lista para vender. Su costo se descuenta automáticamente en Rentabilidad (P&G) a medida que vendes cada unidad (Costo Real de Ventas) o si registras una merma. Si se restara al comprar y también al vender, se descontaría dos veces.",
        keywords: ["compra", "gastos", "ganancia", "inventario", "doble"],
      },
      {
        id: "faq-cambio-pago",
        question:
          "¿Qué hago si el cajero cobró una venta en Transferencia pero el cliente pagó en Efectivo (o en Pago Mixto)?",
        answer:
          "Un Administrador o Subadministrador puede abrir Ventas, seleccionar esa venta y pulsar 'Cambiar Método de Pago' indicando el motivo. El sistema actualiza la venta, deja nota de auditoría, recalcula el Arqueo de ese turno (aunque ya esté cerrado) y libera cruces anteriores de TransferYA o Crédito si aplica.",
        keywords: ["cambiar metodo", "pago mixto", "transferencia", "efectivo", "arqueo", "error cajero"],
      },
      {
        id: "faq-cpp",
        question: "¿Cómo funciona el Costo Promedio Ponderado (CPP) cuando cambia el precio de compra?",
        answer:
          "Cada vez que registras una Compra / Entrada (o una factura de Proveedor), el sistema suma el valor de las unidades que ya tenías más el valor de la nueva compra y divide entre el nuevo stock total. Así, tu costo unitario se ajusta de forma realista y las siguientes ventas reflejan el margen verdadero.",
        keywords: ["costo promedio", "ponderado", "cpp", "precio", "kardex"],
      },
      {
        id: "faq-recibo",
        question: "¿Cómo imprimo recibos de venta en una impresora térmica USB de 80mm?",
        answer:
          "Al cobrar una venta en Caja, deja marcada la casilla 'Imprimir recibo de venta (80mm)' (o actívala por defecto en Configuración → General). Si no hay impresora IP de red, el sistema abre una tirilla optimizada de 80mm compatible con cualquier impresora USB instalada en Windows o Mac. También puedes reimprimir desde Ventas.",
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

    if (usesCredits) {
      faqs.push({
        id: "faq-creditos-abono",
        question: "¿Cuando un cliente paga un abono de crédito (fiado), suma en Ventas o en Arqueos?",
        answer:
          "Suma en el Arqueo de Caja del turno (si eliges que entró a la caja abierta) para que te cuadre el efectivo o transferencia recibida hoy, pero NO duplica la venta en Rentabilidad porque la venta ya se contó el día que entregaste el producto.",
        keywords: ["creditos", "fiado", "abono", "cartera", "arqueo", "doble"],
      });
    }

    if (usesSuppliers) {
      faqs.push({
        id: "faq-proveedores-stock",
        question: "¿Si registro una factura en Proveedores debo también sumar el stock manualmente en Productos?",
        answer:
          "No. Cuando agregas productos o insumos dentro de la factura del proveedor en Proveedores, el sistema suma automáticamente las cantidades al inventario, actualiza el Costo Promedio Ponderado (CPP) y registra el movimiento en el Kardex.",
        keywords: ["proveedores", "factura", "stock", "kardex", "compra"],
      });
    }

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
  }, [isRetailMode, usesKitchen, usesCredits, usesSuppliers]);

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

  const availableExcelSheets = useMemo<ExcelSheetId[]>(
    () =>
      isRetailMode
        ? ["3_Productos"]
        : ["1_Insumos", "2_Modificadores", "3_Productos", "4_Recetas"],
    [isRetailMode]
  );

  const currentSheetSpec = EXCEL_MASTER_DICTIONARY[selectedExcelSheet];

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
                Centro de capacitación paso a paso con micro-videos, diccionario del Excel Maestro y
                rutas por rol para todo tu equipo.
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
                  ? "Buscar tema (ej. barras, pago mixto, excel)..."
                  : "Buscar tema (ej. recetas, arqueo, créditos, excel)..."
              }
              className="h-10 pl-9 rounded-xl bg-background border-border/60"
            />
          </div>
        </div>

        {/* Role Filter Pills + Compartir por rol */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-border/40">
          <div className="flex flex-wrap items-center gap-2">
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
                  onClick={() => handleRoleChange(opt.id)}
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

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleCopyGuideLink}
              className="rounded-xl text-xs gap-1.5 h-8"
            >
              <Copy className="h-3.5 w-3.5" />
              Copiar enlace
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleShareWhatsApp}
              className="rounded-xl text-xs gap-1.5 h-8 border-emerald-300 text-emerald-700 hover:bg-emerald-50"
            >
              <Share2 className="h-3.5 w-3.5" />
              Enviar por WhatsApp
            </Button>
          </div>
        </div>
      </div>

      {/* Checklist en vivo de Puesta en Marcha */}
      {tenantId && (
        <div className="bg-card rounded-2xl border border-border/60 p-5 shadow-premium-soft space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-primary" />
                <h2 className="font-headline text-base sm:text-lg font-bold text-foreground">
                  Progreso de Puesta en Marcha
                </h2>
                <Badge
                  variant="secondary"
                  className={
                    checklistPct === 100
                      ? "bg-emerald-100 text-emerald-800 text-xs"
                      : "bg-pastel-pink/70 text-primary text-xs"
                  }
                >
                  {checklistCompletedCount} de {checklistSteps.length} pasos ({checklistPct}%)
                </Badge>
              </div>
              <p className="text-xs text-muted-foreground">
                Completa estos hitos para dejar {businessName} operando al 100% desde el primer día.
              </p>
            </div>

            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setChecklistExpanded((v) => !v)}
              className="rounded-xl text-xs gap-1 self-start sm:self-center"
            >
              {checklistExpanded ? (
                <>
                  Ocultar pasos
                  <ChevronUp className="h-4 w-4" />
                </>
              ) : (
                <>
                  Ver pasos
                  <ChevronDown className="h-4 w-4" />
                </>
              )}
            </Button>
          </div>

          <Progress value={checklistPct} className="h-2.5 rounded-full" />

          {checklistExpanded && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 pt-1">
              {checklistSteps.map((step) => (
                <button
                  key={step.id}
                  type="button"
                  onClick={() => navigate(step.route)}
                  className={`text-left rounded-xl border p-3 transition-all flex items-start gap-2.5 ${
                    step.done
                      ? "border-emerald-200/80 bg-emerald-50/40 hover:bg-emerald-50"
                      : "border-border/60 bg-background/70 hover:border-primary/40 hover:bg-primary/5"
                  }`}
                >
                  {step.done ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                  ) : (
                    <Circle className="h-4 w-4 text-muted-foreground/50 shrink-0 mt-0.5" />
                  )}
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1">
                      <span
                        className={`text-xs font-semibold leading-snug ${
                          step.done ? "text-emerald-900" : "text-foreground"
                        }`}
                      >
                        {step.label}
                      </span>
                      {step.optional && !step.done && (
                        <span className="text-[10px] px-1.5 py-0.2 rounded bg-secondary text-muted-foreground">
                          Opcional
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-muted-foreground leading-snug mt-0.5">
                      {step.hint}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Pestañas principales de la Guía */}
      <Tabs value={activeTab} onValueChange={handleTabChange} className="space-y-5">
        <TabsList className="bg-card border border-border/60 rounded-2xl p-1.5 h-auto flex flex-wrap gap-1 w-full sm:w-fit">
          <TabsTrigger
            value="modulos"
            className="rounded-xl px-4 py-2 text-xs sm:text-sm gap-1.5 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"
          >
            <Layers className="h-4 w-4" />
            Módulos y Videos ({filteredModules.length})
          </TabsTrigger>
          <TabsTrigger
            value="excel"
            className="rounded-xl px-4 py-2 text-xs sm:text-sm gap-1.5 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"
          >
            <FileSpreadsheet className="h-4 w-4" />
            Excel Maestro (Columnas)
          </TabsTrigger>
          <TabsTrigger
            value="faq"
            className="rounded-xl px-4 py-2 text-xs sm:text-sm gap-1.5 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"
          >
            <HelpCircle className="h-4 w-4" />
            Preguntas Frecuentes ({filteredFaqs.length})
          </TabsTrigger>
        </TabsList>

        {/* TAB 1: MÓDULOS Y VIDEOS */}
        <TabsContent value="modulos" className="space-y-6 mt-0">
          {/* Ruta progresiva en 3 Niveles */}
          {!search.trim() && selectedRole === "todos" && (
            <div className="bg-card rounded-2xl border border-border/60 p-5 shadow-premium-soft space-y-4">
              <div>
                <h2 className="font-headline text-lg font-bold text-foreground">
                  Implementación recomendada en {implementationLevels.length} Niveles
                </h2>
                <p className="text-xs text-muted-foreground mt-0.5">
                  No necesitas dominar todo el Día 1: sigue este orden para empezar a facturar en 30
                  minutos y activar el resto gradualmente.
                </p>
              </div>

              <div
                className={`grid grid-cols-1 ${
                  implementationLevels.length === 3 ? "lg:grid-cols-3" : "lg:grid-cols-2"
                } gap-4`}
              >
                {implementationLevels.map((lvl) => (
                  <div
                    key={lvl.level}
                    className={`rounded-2xl border p-4 space-y-3 ${lvl.accent}`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold text-foreground">{lvl.level}</span>
                      <Badge variant="secondary" className={`text-[10px] ${lvl.badgeClass}`}>
                        {lvl.badge}
                      </Badge>
                    </div>
                    <div className="space-y-2">
                      {lvl.items.map((item) => (
                        <button
                          key={item.title}
                          type="button"
                          onClick={() => navigate(item.route)}
                          className="w-full text-left rounded-xl bg-white/85 hover:bg-white border border-border/50 px-3 py-2 text-xs font-medium text-foreground flex items-center justify-between gap-2 transition-colors"
                        >
                          <span>{item.title}</span>
                          <ArrowRight className="h-3.5 w-3.5 text-primary shrink-0" />
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Índice rápido */}
          {filteredModules.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {filteredModules.map((mod) => (
                <a
                  key={mod.id}
                  href={`#${mod.anchorId}`}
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
                Prueba buscando palabras como “kardex”, “arqueo”, “pago mixto”, “créditos” o “excel”.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {filteredModules.map((mod) => {
                const Icon = mod.icon;
                return (
                  <section
                    id={mod.anchorId}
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

                      <div className="flex flex-wrap items-center gap-2 self-start sm:self-center">
                        <GuideVideoButton
                          topicId={mod.videoTopicId}
                          className="rounded-xl text-xs border-primary/35 text-primary hover:bg-primary/5"
                        />
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => navigate(mod.route)}
                          className="rounded-xl gap-1.5 shrink-0"
                        >
                          {mod.routeLabel}
                          <ArrowRight className="h-3.5 w-3.5" />
                        </Button>
                      </div>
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
        </TabsContent>

        {/* TAB 2: DICCIONARIO DEL EXCEL MAESTRO */}
        <TabsContent value="excel" className="space-y-5 mt-0">
          <div className="bg-card rounded-2xl border border-border/60 p-5 shadow-premium-soft space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div>
                <h2 className="font-headline text-xl font-bold text-foreground">
                  Diccionario de Columnas del Excel Maestro
                </h2>
                <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
                  Consulta exactamente qué escribir en cada hoja y columna para importar tu catálogo
                  sin errores.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <GuideVideoButton
                  topicId="excel-maestro"
                  label="Ver video del Excel Maestro"
                  className="rounded-xl text-xs border-primary/35 text-primary hover:bg-primary/5"
                />
                <Button
                  type="button"
                  size="sm"
                  onClick={() => setExcelModalOpen(true)}
                  className="rounded-xl gap-1.5 text-xs"
                >
                  <FileSpreadsheet className="h-4 w-4" />
                  Abrir Excel Maestro
                </Button>
              </div>
            </div>

            {/* Selector de hoja */}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              {availableExcelSheets.map((sheetId) => {
                const active = selectedExcelSheet === sheetId;
                return (
                  <button
                    key={sheetId}
                    type="button"
                    onClick={() => setSelectedExcelSheet(sheetId)}
                    className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all ${
                      active
                        ? "bg-primary text-primary-foreground shadow-xs"
                        : "bg-secondary/60 text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {sheetId}
                  </button>
                );
              })}
            </div>

            <div className="rounded-xl bg-secondary/25 border border-border/50 p-3.5">
              <p className="text-xs font-bold text-foreground">{currentSheetSpec.title}</p>
              <p className="text-xs text-muted-foreground mt-0.5">{currentSheetSpec.whenToUse}</p>
            </div>

            <div className="overflow-x-auto rounded-xl border border-border/60">
              <table className="w-full text-xs sm:text-sm">
                <thead>
                  <tr className="bg-secondary/30 border-b border-border/60 text-[11px] uppercase tracking-wider text-muted-foreground">
                    <th className="text-left py-3 px-4">Columna</th>
                    <th className="text-left py-3 px-3">Requisito</th>
                    <th className="text-left py-3 px-3">Qué llenar</th>
                    <th className="text-left py-3 px-3">Valores válidos</th>
                    <th className="text-left py-3 px-4">Ejemplo</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/50">
                  {currentSheetSpec.columns.map((col) => (
                    <tr key={col.column} className="hover:bg-secondary/15">
                      <td className="py-3 px-4 font-mono text-xs font-bold text-foreground whitespace-nowrap">
                        {col.column}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <Badge
                          variant="secondary"
                          className={
                            col.required
                              ? "bg-rose-100 text-rose-800 text-[10px]"
                              : "bg-secondary text-muted-foreground text-[10px]"
                          }
                        >
                          {col.required ? "Obligatoria" : "Opcional"}
                        </Badge>
                      </td>
                      <td className="py-3 px-3 text-xs text-foreground leading-relaxed min-w-[210px]">
                        {col.description}
                      </td>
                      <td className="py-3 px-3 text-xs text-muted-foreground min-w-[170px]">
                        {col.validValues}
                      </td>
                      <td className="py-3 px-4 font-mono text-[11px] text-primary whitespace-nowrap">
                        {col.example}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Errores comunes al llenar el Excel */}
          <div className="bg-amber-50/70 rounded-2xl border border-amber-200 p-5 space-y-3">
            <div className="flex items-center gap-2 text-amber-900">
              <AlertTriangle className="h-5 w-5 text-amber-700 shrink-0" />
              <h3 className="font-headline text-base font-bold">
                5 errores comunes al llenar el Excel (y cómo evitarlos)
              </h3>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {EXCEL_COMMON_ERRORS.map((err, i) => (
                <div
                  key={i}
                  className="rounded-xl bg-white/90 border border-amber-200/80 p-3.5 text-xs space-y-1"
                >
                  <p className="font-bold text-amber-950">
                    {i + 1}. {err.mistake}
                  </p>
                  <p className="text-muted-foreground leading-relaxed">
                    <strong className="text-emerald-700">Solución:</strong> {err.fix}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </TabsContent>

        {/* TAB 3: PREGUNTAS FRECUENTES */}
        <TabsContent value="faq" className="mt-0">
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

            {filteredFaqs.length === 0 ? (
              <p className="text-xs text-muted-foreground py-6 text-center">
                No hay preguntas que coincidan con “{search}”.
              </p>
            ) : (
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
            )}
          </div>
        </TabsContent>
      </Tabs>

      {/* Footer note */}
      <div className="text-center text-xs text-muted-foreground flex items-center justify-center gap-1.5 pt-2">
        <Settings className="h-3.5 w-3.5" />
        <span>
          Guía integrada de <strong>{businessName}</strong> · Plataforma{" "}
          <strong>{BRAND_ENDORSED_NAME}</strong>.
        </span>
      </div>

      <MasterExcelModal open={excelModalOpen} onOpenChange={setExcelModalOpen} />
    </div>
  );
}
