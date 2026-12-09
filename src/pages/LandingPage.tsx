import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  BarChart3,
  BookOpenCheck,
  Check,
  CheckCircle2,
  ChevronRight,
  CreditCard,
  IceCreamCone,
  Landmark,
  Menu,
  MessageCircle,
  Package,
  Printer,
  QrCode,
  ScanBarcode,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Store,
  Truck,
  Users,
  UtensilsCrossed,
  Wallet,
  X,
  Zap,
} from "lucide-react";
import { BRAND } from "@/config/brand";
import { SAAS_PLANS, type PlanCode } from "@/lib/themes";
import { formatWhatsAppPhone } from "@/lib/deliveryUtils";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

type IndustryId = "retail" | "restaurante" | "heladeria" | "mixto";

interface IndustryTab {
  id: IndustryId;
  label: string;
  icon: typeof Store;
  headline: string;
  description: string;
  highlights: string[];
  recommendedModules: string[];
}

const INDUSTRY_TABS: IndustryTab[] = [
  {
    id: "retail",
    label: "Tiendas & Retail",
    icon: ScanBarcode,
    headline: "Escanea, cobra y descuenta inventario en un solo paso.",
    description:
      "Ideal para tiendas de cosméticos, piñaterías, minimercados, papelerías y boutiques que necesitan agilidad máxima en caja sin procesos innecesarios.",
    highlights: [
      "Caja Rápida Express: escanea código de barras + Enter y cobra al instante",
      "Control de stock directo 1 a 1 con alertas de productos por agotarse",
      "Importación y actualización masiva de catálogo desde Excel",
      "Clientes registrados y ventas a crédito (fiados) directo desde mostrador",
    ],
    recommendedModules: [
      "Caja Rápida (1 Paso)",
      "Código de Barras / SKU",
      "Stock Directo",
      "Clientes y Créditos",
      "Tienda Online QR",
    ],
  },
  {
    id: "restaurante",
    label: "Restaurantes & Cafés",
    icon: UtensilsCrossed,
    headline: "Salas, mesas, comandas en cocina y domicilios sin enredos.",
    description:
      "Controla cada mesa desde el celular del mesero, envía comandas automáticas a cocina o barra y divide cuentas en segundos.",
    highlights: [
      "Mapa interactivo de salas y mesas con traslado y división de cuenta",
      "Impresión térmica automática de comandas por estación (cocina, barra, caja)",
      "Modificadores de productos (término, adiciones, salsas, sin ingredientes)",
      "Despacho de domicilios y cuadre exacto de efectivo con cada repartidor",
    ],
    recommendedModules: [
      "Mapa de Mesas",
      "Comandas Cocina",
      "Recetas e Insumos",
      "Domicilios",
      "Arqueos y P&G",
    ],
  },
  {
    id: "heladeria",
    label: "Heladerías & Fruterías",
    icon: IceCreamCone,
    headline: "Descuenta gramos, conos, vasos y toppings en cada venta.",
    description:
      "Calcula el costo real de cada copa o ensalada usando recetas vinculadas a materias primas y costo promedio ponderado (CPP).",
    highlights: [
      "Recetas por producto y por adición (descuenta insumos automáticamente)",
      "Costo promedio ponderado (CPP) para conocer tu margen real por producto",
      "Catálogo web con código QR para pedidos para recoger o a domicilio",
      "Alertas sonoras instantáneas cuando llega un pedido online",
    ],
    recommendedModules: [
      "Recetas e Insumos",
      "Modificadores",
      "Tienda Online QR",
      "Alertas en Tiempo Real",
      "Finanzas P&G",
    ],
  },
  {
    id: "mixto",
    label: "Negocios Mixtos",
    icon: Sparkles,
    headline: "Activa solo los módulos que usas, todo en una sola plataforma.",
    description:
      "¿Vendes productos empacados con código de barras y además atiendes mesas o pedidos por WhatsApp? Muvendi se adapta con interruptores modulares.",
    highlights: [
      "Combina stock directo 1 a 1 con recetas de preparación en el mismo catálogo",
      "Enciende o apaga Mesas, Domicilios, Clientes, Créditos o Tienda Web cuando quieras",
      "Roles y permisos granulares para administradores, cajeros, meseros y repartidores",
      "Un solo arqueo de caja consolidado: efectivo, transferencias, datáfono y abonos",
    ],
    recommendedModules: [
      "Módulos 100% Personalizables",
      "Multi-Rol",
      "Conciliación transferYA",
      "Créditos y Cartera",
    ],
  },
];

const CORE_FEATURES = [
  {
    icon: ScanBarcode,
    title: "Caja Rápida + Código de Barras",
    desc: "Cobra en segundos con lector láser, búsqueda instantánea, descuentos y pagos mixtos (ej. efectivo + Nequi).",
    accent: "bg-blue-50 text-blue-600",
  },
  {
    icon: Package,
    title: "Inventario, Kardex y Recetas",
    desc: "Stock directo 1 a 1 para retail o descuento por receta de insumos con costo promedio ponderado (CPP).",
    accent: "bg-sky-50 text-sky-600",
  },
  {
    icon: QrCode,
    title: "Tienda Online Marca Blanca",
    desc: "Tu propio catálogo web /t/tu-negocio con código QR, tu logo, tus colores y confirmación por WhatsApp en 1 clic.",
    accent: "bg-emerald-50 text-emerald-600",
  },
  {
    icon: BookOpenCheck,
    title: "Clientes y Créditos (Fiados)",
    desc: "Directorio con historial de compras, ventas fiadas, abonos integrados al arqueo y cobro amigable por WhatsApp.",
    accent: "bg-amber-50 text-amber-600",
  },
  {
    icon: Wallet,
    title: "Arqueo de Caja + transferYA",
    desc: "Separa efectivo en gaveta, transferencias y abonos automáticamente, con cruce 1 a 1 de pagos bancarios.",
    accent: "bg-violet-50 text-violet-600",
  },
  {
    icon: BarChart3,
    title: "Gastos y Rentabilidad (P&G)",
    desc: "Registra egresos diarios, plantilla de gastos fijos mensuales y consulta tu utilidad neta real al instante.",
    accent: "bg-rose-50 text-rose-600",
  },
  {
    icon: Printer,
    title: "Impresión Térmica 80mm / 58mm",
    desc: "Comprobantes con tu logo, NIT y resolución POS, además de comandas en cocina vía USB, IP o Bluetooth (RawBT).",
    accent: "bg-slate-100 text-slate-700",
  },
  {
    icon: ShieldCheck,
    title: "Multi-Rol y Aislamiento Total",
    desc: "Controla qué ve cada cajero, mesero o domiciliario. Los datos de cada negocio están 100% aislados en la nube.",
    accent: "bg-cyan-50 text-cyan-700",
  },
];

const HOW_IT_WORKS_STEPS = [
  {
    step: "01",
    title: "Configuramos tu negocio",
    desc: "Activamos únicamente los módulos que tu operación necesita, cargamos tu logo, colores y medios de pago.",
  },
  {
    step: "02",
    title: "Carga tu catálogo en minutos",
    desc: "Crea tus productos manualmente o impórtalos masivamente desde Excel con precios, códigos de barras e inventario inicial.",
  },
  {
    step: "03",
    title: "Vende y controla desde cualquier equipo",
    desc: "Instala Muvendi en tu PC, tablet o celular, empieza a facturar y recibe pedidos de tu tienda online en tiempo real.",
  },
];

const PLAN_ORDER: PlanCode[] = ["emprendedor", "pro", "empresarial"];

const FAQ_ITEMS = [
  {
    q: "¿Necesito comprar equipos especiales o instalar programas pesados?",
    a: "No. Muvendi funciona en la nube desde cualquier navegador moderno y se instala como aplicación ligera (PWA) en Windows, Mac, tablets o celulares Android/iOS. Puedes usar tu computador actual, impresora térmica USB/red/Bluetooth y cualquier lector de código de barras estándar.",
  },
  {
    q: "¿Puedo activar solo las funciones que necesita mi negocio?",
    a: "Sí. Muvendi es 100% modular: si tienes una tienda retail puedes trabajar con Caja Rápida, Código de Barras y Stock Directo sin ver pantallas de cocina o mesas; y si tienes restaurante o heladería activas Mesas, Comandas, Recetas e Insumos. También puedes encender o apagar Clientes, Créditos y Tienda Online cuando quieras.",
  },
  {
    q: "¿Cómo funciona la Tienda Online y el Código QR?",
    a: "Cada negocio recibe su propio enlace exclusivo (/t/tu-negocio) y código QR descargable con el logo y colores de tu marca. Tus clientes hacen el pedido desde su celular, a ti te suena una alerta instantánea en el POS y con un solo clic confirmas el pedido y envías el mensaje por WhatsApp.",
  },
  {
    q: "¿Cómo se controla el dinero de la caja y los créditos (fiados)?",
    a: "El arqueo separa automáticamente el efectivo físico en gaveta, las transferencias, los gastos de caja y los abonos de cartera. Si vendes a crédito (único o pago mixto), el saldo se carga a la cuenta del cliente y puedes enviarle recordatorios de cobro por WhatsApp con el detalle de sus pedidos.",
  },
  {
    q: "¿Cómo se realizan los pagos del plan y hay cláusulas de permanencia?",
    a: "No hay cláusulas de permanencia ni cobros ocultos. Puedes pagar mensualmente o con descuento anual mediante Nequi, Daviplata, Transferencia bancaria o PSE, y cambiar de plan en cualquier momento según crezca tu negocio.",
  },
];

function formatCop(amount: number) {
  return `$${Math.round(amount).toLocaleString("es-CO")}`;
}

export default function LandingPage() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeIndustry, setActiveIndustry] = useState<IndustryId>("retail");
  const [billingCycle, setBillingCycle] = useState<"monthly" | "quarterly" | "annual">("monthly");
  const [demoDialogPlan, setDemoDialogPlan] = useState<string | null>(null);

  useEffect(() => {
    document.title = `${BRAND.productName} — ${BRAND.tagline}`;
  }, []);

  const currentIndustry =
    INDUSTRY_TABS.find((t) => t.id === activeIndustry) ?? INDUSTRY_TABS[0];

  const commercialWaPhone = formatWhatsAppPhone(BRAND.supportWhatsapp);

  const handleRequestDemo = (planLabel?: string) => {
    const cycleLabel =
      billingCycle === "annual"
        ? "facturación anual"
        : billingCycle === "quarterly"
        ? "facturación trimestral"
        : "facturación mensual";
    const contextText = planLabel
      ? `¡Hola! 👋 Quiero solicitar una demo de *Muvendi* y conocer más sobre el *${planLabel}* (${cycleLabel}).`
      : "¡Hola! 👋 Quiero solicitar una demo de *Muvendi* para mi negocio.";

    if (commercialWaPhone) {
      window.open(
        `https://wa.me/${commercialWaPhone}?text=${encodeURIComponent(contextText)}`,
        "_blank",
        "noopener,noreferrer"
      );
      return;
    }
    setDemoDialogPlan(planLabel || "Demo Personalizada Muvendi");
  };

  return (
    <div className="min-h-screen bg-white text-slate-900 selection:bg-blue-600 selection:text-white">
      {/* ─── 1. STICKY GLASS NAVBAR ─── */}
      <header className="sticky top-0 z-50 bg-white/85 backdrop-blur-xl border-b border-slate-200/70">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 sm:h-20 flex items-center justify-between gap-4">
          <a href="#inicio" className="flex items-center gap-2.5 shrink-0">
            <img
              src={BRAND.assets.logoFull}
              alt={`${BRAND.productName} — ${BRAND.tagline}`}
              className="h-11 sm:h-14 w-auto object-contain hidden sm:block"
            />
            <div className="flex items-center gap-2 sm:hidden">
              <img
                src={BRAND.assets.logoMark}
                alt={BRAND.productName}
                className="h-10 w-10 object-contain"
              />
              <span className="font-extrabold text-xl tracking-tight text-[#0A1D4E]">
                {BRAND.productName}
              </span>
            </div>
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-semibold text-slate-600">
            <a href="#funciones" className="hover:text-[#0066FF] transition-colors">
              Funciones
            </a>
            <a href="#industrias" className="hover:text-[#0066FF] transition-colors">
              Industrias
            </a>
            <a href="#como-funciona" className="hover:text-[#0066FF] transition-colors">
              Cómo funciona
            </a>
            <a href="#planes" className="hover:text-[#0066FF] transition-colors">
              Planes y Pagos
            </a>
            <a href="#preguntas" className="hover:text-[#0066FF] transition-colors">
              Preguntas
            </a>
          </nav>

          <div className="hidden md:flex items-center gap-2.5">
            <Button
              asChild
              variant="ghost"
              className="font-semibold text-slate-700 hover:text-[#0066FF] rounded-xl"
            >
              <Link to="/auth">Iniciar Sesión</Link>
            </Button>
            <Button
              onClick={() => handleRequestDemo()}
              className="rounded-xl font-semibold bg-[#0066FF] hover:bg-[#0052CC] text-white shadow-md shadow-blue-600/20 gap-1.5"
            >
              Solicitar Demo
              <ArrowRight className="h-4 w-4" />
            </Button>
          </div>

          <Button
            variant="ghost"
            size="icon"
            className="md:hidden"
            aria-label="Abrir menú"
            onClick={() => setMobileMenuOpen((v) => !v)}
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </Button>
        </div>

        {/* Mobile drawer */}
        {mobileMenuOpen && (
          <div className="md:hidden border-t border-slate-200 bg-white px-4 py-4 space-y-3 shadow-lg">
            <div className="flex flex-col space-y-2 text-sm font-semibold text-slate-700">
              <a href="#funciones" onClick={() => setMobileMenuOpen(false)} className="py-1.5">
                Funciones
              </a>
              <a href="#industrias" onClick={() => setMobileMenuOpen(false)} className="py-1.5">
                Industrias
              </a>
              <a href="#como-funciona" onClick={() => setMobileMenuOpen(false)} className="py-1.5">
                Cómo funciona
              </a>
              <a href="#planes" onClick={() => setMobileMenuOpen(false)} className="py-1.5">
                Planes y Pagos
              </a>
              <a href="#preguntas" onClick={() => setMobileMenuOpen(false)} className="py-1.5">
                Preguntas Frecuentes
              </a>
            </div>
            <div className="pt-2 border-t border-slate-100 flex flex-col gap-2">
              <Button asChild variant="outline" className="w-full rounded-xl font-semibold">
                <Link to="/auth">Iniciar Sesión</Link>
              </Button>
              <Button
                onClick={() => {
                  setMobileMenuOpen(false);
                  handleRequestDemo();
                }}
                className="w-full rounded-xl font-semibold bg-[#0066FF] hover:bg-[#0052CC] text-white"
              >
                Solicitar Demo Gratis
              </Button>
            </div>
          </div>
        )}
      </header>

      {/* ─── 2. HERO SECTION (3D VISUAL + VALUE PROP) ─── */}
      <section
        id="inicio"
        className="relative overflow-hidden bg-gradient-to-b from-[#F4F8FF] via-white to-white pt-12 pb-16 sm:pt-16 sm:pb-24"
      >
        <div className="absolute -top-24 right-0 w-[420px] h-[420px] rounded-full bg-[#00C2FF]/15 blur-3xl pointer-events-none" />
        <div className="absolute top-32 -left-24 w-[380px] h-[380px] rounded-full bg-[#0066FF]/10 blur-3xl pointer-events-none" />

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            {/* Left Copy */}
            <div className="lg:col-span-6 space-y-6">
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-blue-50 border border-blue-200/80 text-xs font-bold text-[#0052CC]">
                <Zap className="h-3.5 w-3.5 text-[#0066FF]" />
                Sistema POS Multi-Negocio en la Nube
              </div>

              <h1 className="text-4xl sm:text-5xl lg:text-[54px] font-extrabold tracking-tight text-[#0A1D4E] leading-[1.08]">
                Vende fácil.{" "}
                <span className="bg-gradient-to-r from-[#0066FF] to-[#00B4FF] bg-clip-text text-transparent">
                  Controla todo
                </span>{" "}
                desde un solo lugar.
              </h1>

              <p className="text-base sm:text-lg text-slate-600 leading-relaxed max-w-xl">
                El punto de venta todo en uno para{" "}
                <strong className="text-slate-800">
                  tiendas retail, restaurantes, heladerías y comercios modernos
                </strong>
                . Caja rápida con código de barras, inventario y recetas, tienda online QR,
                clientes, créditos y rentabilidad real.
              </p>

              <div className="flex flex-col sm:flex-row gap-3 pt-1">
                <Button
                  size="lg"
                  onClick={() => handleRequestDemo()}
                  className="h-12 px-7 rounded-xl text-base font-bold bg-[#0066FF] hover:bg-[#0052CC] text-white shadow-lg shadow-blue-600/25 gap-2"
                >
                  <MessageCircle className="h-5 w-5" />
                  Solicitar Demo Gratis
                </Button>
                <Button
                  asChild
                  size="lg"
                  variant="outline"
                  className="h-12 px-7 rounded-xl text-base font-bold border-slate-300 text-slate-800 hover:bg-slate-50"
                >
                  <a href="#planes">Ver Planes y Precios</a>
                </Button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4 border-t border-slate-200/80">
                {[
                  { icon: Smartphone, text: "PC, Tablet y Celular" },
                  { icon: Printer, text: "Térmicas 80/58mm" },
                  { icon: QrCode, text: "Tienda Online QR" },
                  { icon: ShieldCheck, text: "Multi-Rol Seguro" },
                ].map((item) => (
                  <div key={item.text} className="flex items-center gap-2 text-xs font-semibold text-slate-600">
                    <item.icon className="h-4 w-4 text-[#0066FF] shrink-0" />
                    <span>{item.text}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Right 3D Visual */}
            <div className="lg:col-span-6 relative">
              <div className="relative rounded-3xl overflow-hidden border border-blue-100 bg-gradient-to-br from-[#F4F8FF] to-white shadow-2xl shadow-blue-900/10 p-2 sm:p-3">
                <img
                  src="/landing/hero-pos-3d.jpg"
                  alt="Muvendi POS — Terminal punto de venta, lector de código de barras, impresora térmica y analítica en tiempo real"
                  className="w-full h-auto rounded-2xl object-cover"
                />
              </div>

              {/* Floating subtle badges */}
              <div className="hidden sm:flex items-center gap-2.5 bg-white/95 backdrop-blur-md border border-slate-200/80 shadow-xl rounded-2xl px-4 py-2.5 absolute -bottom-4 -left-4">
                <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-600 flex items-center justify-center shrink-0">
                  <CheckCircle2 className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-xs font-extrabold text-slate-900">Arqueo cuadrado al centavo</p>
                  <p className="text-[11px] text-slate-500">Efectivo, Nequi, Daviplata y Créditos</p>
                </div>
              </div>

              <div className="hidden sm:flex items-center gap-2.5 bg-[#0A1D4E] text-white shadow-xl rounded-2xl px-4 py-2.5 absolute -top-4 -right-3">
                <div className="w-8 h-8 rounded-xl bg-[#00C2FF]/20 text-[#00C2FF] flex items-center justify-center shrink-0">
                  <ScanBarcode className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-xs font-bold">Caja Rápida 1 Paso</p>
                  <p className="text-[11px] text-sky-200">Escanea + Enter + Factura</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ─── 3. INTERACTIVE INDUSTRY TABS ─── */}
      <section id="industrias" className="py-16 sm:py-24 bg-slate-50/70 border-y border-slate-200/70">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
          <div className="text-center max-w-3xl mx-auto space-y-3">
            <Badge className="bg-blue-100 text-[#0052CC] hover:bg-blue-100 border-0 px-3 py-1 text-xs font-bold">
              Arquitectura 100% Modular
            </Badge>
            <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[#0A1D4E]">
              Un solo sistema que se adapta al ritmo de tu negocio
            </h2>
            <p className="text-slate-600 text-base">
              Elige tu industria y descubre cómo Muvendi activa únicamente las herramientas que
              realmente necesitas.
            </p>
          </div>

          {/* Tabs */}
          <div className="flex flex-wrap justify-center gap-2.5">
            {INDUSTRY_TABS.map((tab) => {
              const Icon = tab.icon;
              const isActive = tab.id === activeIndustry;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveIndustry(tab.id)}
                  className={`inline-flex items-center gap-2 px-5 py-3 rounded-2xl text-sm font-bold transition-all ${
                    isActive
                      ? "bg-[#0066FF] text-white shadow-lg shadow-blue-600/25"
                      : "bg-white text-slate-700 border border-slate-200 hover:border-blue-300 hover:text-[#0066FF]"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* Active Industry Card */}
          <div className="bg-white rounded-3xl border border-slate-200/80 shadow-xl shadow-slate-900/5 p-6 sm:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-7 space-y-5">
              <h3 className="text-2xl sm:text-3xl font-extrabold text-[#0A1D4E] leading-tight">
                {currentIndustry.headline}
              </h3>
              <p className="text-slate-600 leading-relaxed">{currentIndustry.description}</p>
              <ul className="space-y-3">
                {currentIndustry.highlights.map((h) => (
                  <li key={h} className="flex items-start gap-3 text-sm text-slate-700">
                    <span className="mt-0.5 w-5 h-5 rounded-full bg-blue-100 text-[#0066FF] flex items-center justify-center shrink-0">
                      <Check className="h-3.5 w-3.5 stroke-[3]" />
                    </span>
                    <span>{h}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="lg:col-span-5 bg-gradient-to-br from-[#F4F8FF] to-blue-50/50 rounded-2xl border border-blue-100 p-6 space-y-4">
              <p className="text-xs font-extrabold uppercase tracking-wider text-[#0052CC]">
                Módulos recomendados para {currentIndustry.label}
              </p>
              <div className="flex flex-wrap gap-2">
                {currentIndustry.recommendedModules.map((mod) => (
                  <span
                    key={mod}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-blue-200/70 text-xs font-bold text-[#0A1D4E] shadow-sm"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5 text-[#0066FF]" />
                    {mod}
                  </span>
                ))}
              </div>
              <div className="pt-2">
                <Button
                  onClick={() => handleRequestDemo(`Muvendi para ${currentIndustry.label}`)}
                  className="w-full rounded-xl bg-[#0A1D4E] hover:bg-slate-800 text-white font-semibold gap-2"
                >
                  Probar esta configuración
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ─── 4. TWO 3D VISUAL SPOTLIGHTS + 8-MODULE BENTO GRID ─── */}
      <section id="funciones" className="py-16 sm:py-24 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-20">
          {/* Spotlight 1: Online Store QR + WhatsApp */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center">
            <div className="lg:col-span-6 order-2 lg:order-1">
              <div className="rounded-3xl overflow-hidden border border-blue-100 bg-[#F5F9FF] p-3 shadow-xl shadow-blue-900/5">
                <img
                  src="/landing/store-qr-3d.jpg"
                  alt="Tienda Online Marca Blanca Muvendi con Código QR y WhatsApp"
                  className="w-full h-auto rounded-2xl object-cover"
                />
              </div>
            </div>

            <div className="lg:col-span-6 order-1 lg:order-2 space-y-5">
              <Badge className="bg-emerald-50 text-emerald-700 hover:bg-emerald-50 border border-emerald-200 px-3 py-1 text-xs font-bold">
                Tienda Online + Domicilios + WhatsApp
              </Badge>
              <h2 className="text-3xl sm:text-4xl font-extrabold text-[#0A1D4E] tracking-tight leading-tight">
                Tu propia tienda online con QR — 100% con la marca de tu negocio
              </h2>
              <p className="text-slate-600 leading-relaxed">
                Cada comercio tiene su enlace exclusivo y código QR listo para compartir en
                Instagram, WhatsApp o mesas. Tus clientes piden sin descargar nada y la app se
                instala en su celular con <strong>tu logo y tu nombre</strong>.
              </p>
              <ul className="space-y-3 text-sm text-slate-700">
                {[
                  "Alerta sonora inmediata en el POS cuando entra un pedido web",
                  "Acepta o rechaza pedidos y envía confirmación por WhatsApp en 1 solo clic",
                  "Botón «Pedido en camino» para avisar al cliente apenas sale el domiciliario",
                  "Despacho y cuadre automático del dinero de cada repartidor",
                ].map((item) => (
                  <li key={item} className="flex items-start gap-2.5">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 mt-0.5 shrink-0" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* Spotlight 2: Finance, Credits & transferYA */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center">
            <div className="lg:col-span-6 space-y-5">
              <Badge className="bg-blue-50 text-[#0052CC] hover:bg-blue-50 border border-blue-200 px-3 py-1 text-xs font-bold">
                Finanzas, Créditos y Conciliación Bancaria
              </Badge>
              <h2 className="text-3xl sm:text-4xl font-extrabold text-[#0A1D4E] tracking-tight leading-tight">
                Control total de tu caja, tus fiados y tu utilidad neta real
              </h2>
              <p className="text-slate-600 leading-relaxed">
                Deja atrás los cuadernos y las cuentas que no cuadran. Muvendi cruza tus ventas,
                costos, gastos y abonos de clientes automáticamente para mostrarte cuánto ganas de
                verdad cada día y cada mes.
              </p>
              <ul className="space-y-3 text-sm text-slate-700">
                {[
                  "Arqueo de caja inteligente: separa efectivo en gaveta, transferencias y abonos sin duplicar ventas",
                  "Módulo de Créditos y Cartera: vende fiado en pago único o mixto y cobra por WhatsApp con el detalle",
                  "Integración transferYA: valida 1 a 1 transferencias de Nequi, Daviplata y bancos",
                  "Control de gastos operativos, gastos fijos mensuales y Estado de Resultados (P&G)",
                ].map((item) => (
                  <li key={item} className="flex items-start gap-2.5">
                    <CheckCircle2 className="h-4 w-4 text-[#0066FF] mt-0.5 shrink-0" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="lg:col-span-6">
              <div className="rounded-3xl overflow-hidden border border-blue-100 bg-[#F5F9FF] p-3 shadow-xl shadow-blue-900/5">
                <img
                  src="/landing/finance-credits-3d.jpg"
                  alt="Finanzas, Arqueo de Caja, Créditos y Rentabilidad P&G en Muvendi"
                  className="w-full h-auto rounded-2xl object-cover"
                />
              </div>
            </div>
          </div>

          {/* 8-Feature Bento Grid */}
          <div className="space-y-10 pt-4">
            <div className="text-center max-w-2xl mx-auto space-y-2.5">
              <h2 className="text-3xl sm:text-4xl font-extrabold text-[#0A1D4E] tracking-tight">
                Todo lo que necesitas para operar sin límites
              </h2>
              <p className="text-slate-600">
                Herramientas diseñadas para comercios reales, rápidas de aprender por cualquier
                empleado en minutos.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {CORE_FEATURES.map((feat) => {
                const Icon = feat.icon;
                return (
                  <div
                    key={feat.title}
                    className="rounded-2xl border border-slate-200/80 bg-white p-6 hover:border-blue-300 hover:shadow-lg hover:shadow-blue-900/5 transition-all space-y-3"
                  >
                    <div
                      className={`w-11 h-11 rounded-xl flex items-center justify-center ${feat.accent}`}
                    >
                      <Icon className="h-5 w-5" />
                    </div>
                    <h3 className="font-bold text-base text-[#0A1D4E]">{feat.title}</h3>
                    <p className="text-sm text-slate-600 leading-relaxed">{feat.desc}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* ─── 5. HOW IT WORKS (3 STEPS) ─── */}
      <section
        id="como-funciona"
        className="py-16 sm:py-24 bg-[#0A1D4E] text-white relative overflow-hidden"
      >
        <div className="absolute -top-24 -right-24 w-96 h-96 rounded-full bg-[#0066FF]/30 blur-3xl pointer-events-none" />
        <div className="absolute -bottom-24 -left-24 w-96 h-96 rounded-full bg-[#00C2FF]/20 blur-3xl pointer-events-none" />

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10 space-y-12">
          <div className="text-center max-w-2xl mx-auto space-y-3">
            <Badge className="bg-white/10 text-sky-300 hover:bg-white/10 border border-white/15 px-3 py-1 text-xs font-bold">
              Puesta en marcha rápida
            </Badge>
            <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight">
              Empieza a vender con Muvendi en 3 pasos simples
            </h2>
            <p className="text-slate-300">
              Te acompañamos en la configuración inicial para que empieces a facturar el mismo día.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {HOW_IT_WORKS_STEPS.map((item) => (
              <div
                key={item.step}
                className="rounded-3xl bg-white/5 border border-white/10 p-7 backdrop-blur-sm space-y-4"
              >
                <span className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-gradient-to-br from-[#0066FF] to-[#00C2FF] text-white font-extrabold text-lg shadow-lg">
                  {item.step}
                </span>
                <h3 className="text-xl font-bold text-white">{item.title}</h3>
                <p className="text-sm text-slate-300 leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ─── 6. PRICING & PAYMENT METHODS ─── */}
      <section id="planes" className="py-16 sm:py-24 bg-[#F4F8FF]/70">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
          <div className="text-center max-w-3xl mx-auto space-y-4">
            <Badge className="bg-blue-100 text-[#0052CC] hover:bg-blue-100 border-0 px-3 py-1 text-xs font-bold">
              Planes transparentes en COP
            </Badge>
            <h2 className="text-3xl sm:text-4xl font-extrabold text-[#0A1D4E] tracking-tight">
              Elige el plan ideal para la etapa de tu negocio
            </h2>
            <p className="text-slate-600">
              Sin cláusulas de permanencia. Todos los planes incluyen respaldo en la nube,
              actualizaciones y soporte cercano.
            </p>

            {/* Monthly / Quarterly / Annual Billing Toggle */}
            <div className="inline-flex flex-wrap items-center justify-center p-1.5 rounded-2xl bg-white border border-slate-200 shadow-sm mt-2 gap-1">
              <button
                type="button"
                onClick={() => setBillingCycle("monthly")}
                className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all ${
                  billingCycle === "monthly"
                    ? "bg-[#0A1D4E] text-white shadow"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Pago Mensual
              </button>
              <button
                type="button"
                onClick={() => setBillingCycle("quarterly")}
                className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all flex items-center gap-1.5 ${
                  billingCycle === "quarterly"
                    ? "bg-[#0066FF] text-white shadow"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Trimestral
                <span
                  className={`text-[10px] px-2 py-0.5 rounded-full font-extrabold ${
                    billingCycle === "quarterly"
                      ? "bg-white/20 text-white"
                      : "bg-sky-100 text-sky-700"
                  }`}
                >
                  -12%
                </span>
              </button>
              <button
                type="button"
                onClick={() => setBillingCycle("annual")}
                className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all flex items-center gap-1.5 ${
                  billingCycle === "annual"
                    ? "bg-[#0066FF] text-white shadow"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Pago Anual
                <span
                  className={`text-[10px] px-2 py-0.5 rounded-full font-extrabold ${
                    billingCycle === "annual"
                      ? "bg-white/20 text-white"
                      : "bg-emerald-100 text-emerald-700"
                  }`}
                >
                  -20%
                </span>
              </button>
            </div>
          </div>

          {/* 3 Plans Grid synced with SAAS_PLANS */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch">
            {PLAN_ORDER.map((code) => {
              const plan = SAAS_PLANS[code];
              const isPopular = code === "pro";
              const monthlyEquivalent =
                billingCycle === "annual"
                  ? Math.round(plan.annualCop / 12)
                  : billingCycle === "quarterly"
                  ? Math.round(plan.quarterlyCop / 3)
                  : plan.suggestedMonthlyCop;

              return (
                <div
                  key={plan.code}
                  className={`rounded-3xl p-7 sm:p-8 flex flex-col justify-between transition-all ${
                    isPopular
                      ? "bg-[#0A1D4E] text-white border-2 border-[#0066FF] shadow-2xl shadow-blue-900/20 lg:-translate-y-2"
                      : "bg-white text-slate-900 border border-slate-200 shadow-lg shadow-slate-900/5"
                  }`}
                >
                  <div className="space-y-5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3
                          className={`text-xl font-extrabold ${
                            isPopular ? "text-white" : "text-[#0A1D4E]"
                          }`}
                        >
                          {plan.name}
                        </h3>
                        <p
                          className={`text-xs font-semibold mt-0.5 ${
                            isPopular ? "text-sky-300" : "text-[#0066FF]"
                          }`}
                        >
                          {plan.subtitle}
                        </p>
                      </div>
                      {isPopular && (
                        <Badge className="bg-[#00C2FF] text-[#0A1D4E] hover:bg-[#00C2FF] font-extrabold text-[11px] shrink-0">
                          Más Popular
                        </Badge>
                      )}
                    </div>

                    <p className={`text-sm ${isPopular ? "text-slate-300" : "text-slate-600"}`}>
                      {plan.idealFor}.
                    </p>

                    <div className="pt-2">
                      <div className="flex items-baseline gap-1.5">
                        <span className="text-4xl font-extrabold tracking-tight">
                          {formatCop(monthlyEquivalent)}
                        </span>
                        <span
                          className={`text-sm font-medium ${
                            isPopular ? "text-slate-300" : "text-slate-500"
                          }`}
                        >
                          COP / mes
                        </span>
                      </div>
                      {billingCycle === "quarterly" && (
                        <p
                          className={`text-xs mt-1 ${
                            isPopular ? "text-sky-300" : "text-sky-700 font-semibold"
                          }`}
                        >
                          Facturado trimestralmente ({formatCop(plan.quarterlyCop)} / trim.)
                        </p>
                      )}
                      {billingCycle === "annual" && (
                        <p
                          className={`text-xs mt-1 ${
                            isPopular ? "text-sky-300" : "text-emerald-600 font-semibold"
                          }`}
                        >
                          Facturado anualmente ({formatCop(plan.annualCop)} / año)
                        </p>
                      )}
                    </div>

                    <ul className="space-y-2.5 pt-4 border-t border-current/10">
                      {plan.features.map((feat) => (
                        <li key={feat} className="flex items-start gap-2.5 text-sm">
                          <Check
                            className={`h-4 w-4 mt-0.5 shrink-0 stroke-[3] ${
                              isPopular ? "text-[#00C2FF]" : "text-[#0066FF]"
                            }`}
                          />
                          <span className={isPopular ? "text-slate-200" : "text-slate-700"}>
                            {feat}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="pt-8">
                    <Button
                      onClick={() => handleRequestDemo(plan.name)}
                      className={`w-full h-12 rounded-xl font-bold text-sm gap-2 ${
                        isPopular
                          ? "bg-[#0066FF] hover:bg-[#0052CC] text-white shadow-lg shadow-blue-600/30"
                          : "bg-slate-900 hover:bg-slate-800 text-white"
                      }`}
                    >
                      Elegir {plan.name}
                      <ArrowRight className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Payment Methods Box */}
          <div className="rounded-3xl bg-white border border-slate-200 p-6 sm:p-8 flex flex-col md:flex-row items-center justify-between gap-6 shadow-sm">
            <div className="space-y-1 text-center md:text-left">
              <p className="text-sm font-extrabold text-[#0A1D4E] flex items-center justify-center md:justify-start gap-2">
                <CreditCard className="h-4 w-4 text-[#0066FF]" />
                Medios de pago flexibles y activación el mismo día
              </p>
              <p className="text-xs text-slate-600">
                Paga tu mensualidad o anualidad fácilmente y recibe acompañamiento en la
                configuración inicial de tu negocio.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              {[
                { label: "Nequi", icon: Smartphone },
                { label: "Daviplata", icon: Smartphone },
                { label: "Transferencia / Bancolombia", icon: Landmark },
                { label: "PSE / Wompi", icon: CreditCard },
              ].map((pm) => (
                <span
                  key={pm.label}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-700"
                >
                  <pm.icon className="h-3.5 w-3.5 text-[#0066FF]" />
                  {pm.label}
                </span>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ─── 7. FAQ ─── */}
      <section id="preguntas" className="py-16 sm:py-24 bg-white">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
          <div className="text-center space-y-2.5">
            <h2 className="text-3xl sm:text-4xl font-extrabold text-[#0A1D4E] tracking-tight">
              Preguntas frecuentes
            </h2>
            <p className="text-slate-600">
              Resolvemos las dudas más comunes antes de empezar con Muvendi.
            </p>
          </div>

          <Accordion type="single" collapsible className="space-y-3">
            {FAQ_ITEMS.map((item, idx) => (
              <AccordionItem
                key={item.q}
                value={`faq-${idx}`}
                className="rounded-2xl border border-slate-200 px-5 bg-slate-50/50 data-[state=open]:bg-white data-[state=open]:border-blue-200 transition-colors"
              >
                <AccordionTrigger className="text-left font-bold text-sm sm:text-base text-[#0A1D4E] hover:no-underline py-4">
                  {item.q}
                </AccordionTrigger>
                <AccordionContent className="text-sm text-slate-600 leading-relaxed pb-4">
                  {item.a}
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </div>
      </section>

      {/* ─── 8. FINAL CTA + FOOTER ─── */}
      <section className="px-4 sm:px-6 lg:px-8 pb-16">
        <div className="max-w-7xl mx-auto rounded-3xl bg-gradient-to-r from-[#0A1D4E] via-[#0E2B6E] to-[#0052CC] text-white p-8 sm:p-14 text-center space-y-6 shadow-2xl shadow-blue-900/20">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-white p-2.5 shadow-lg mx-auto">
            <img
              src={BRAND.assets.logoMark}
              alt={BRAND.productName}
              className="w-full h-full object-contain"
            />
          </div>
          <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight max-w-2xl mx-auto">
            Lleva el control de tu negocio al siguiente nivel con Muvendi
          </h2>
          <p className="text-slate-200 max-w-xl mx-auto text-sm sm:text-base">
            Agenda una demostración en vivo de 15 minutos y descubre cómo configurar tu caja, tu
            inventario y tu tienda online hoy mismo.
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
            <Button
              size="lg"
              onClick={() => handleRequestDemo()}
              className="h-12 px-8 rounded-xl font-bold bg-white text-[#0A1D4E] hover:bg-blue-50 gap-2"
            >
              <MessageCircle className="h-5 w-5 text-[#0066FF]" />
              Solicitar Demo Ahora
            </Button>
            <Button
              asChild
              size="lg"
              variant="outline"
              className="h-12 px-8 rounded-xl font-bold border-white/30 bg-white/10 text-white hover:bg-white/20"
            >
              <Link to="/auth">Ya tengo cuenta</Link>
            </Button>
          </div>
        </div>
      </section>

      <footer className="border-t border-slate-200 bg-slate-50 py-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="flex items-center gap-3">
            <img
              src={BRAND.assets.logoFull}
              alt={BRAND.productName}
              className="h-12 w-auto object-contain"
            />
          </div>
          <div className="flex flex-wrap items-center justify-center gap-5 text-xs font-semibold text-slate-600">
            <a href="#funciones" className="hover:text-[#0066FF]">
              Funciones
            </a>
            <a href="#industrias" className="hover:text-[#0066FF]">
              Industrias
            </a>
            <a href="#planes" className="hover:text-[#0066FF]">
              Planes
            </a>
            <a href="#preguntas" className="hover:text-[#0066FF]">
              Preguntas
            </a>
            <Link to="/auth" className="text-[#0066FF] hover:underline">
              Acceso Clientes
            </Link>
          </div>
          <p className="text-xs text-slate-500">
            © {new Date().getFullYear()} {BRAND.productName} · {BRAND.tagline}
          </p>
        </div>
      </footer>

      {/* Fallback Demo Modal when BRAND.supportWhatsapp is not yet configured */}
      <Dialog open={!!demoDialogPlan} onOpenChange={(v) => !v && setDemoDialogPlan(null)}>
        <DialogContent className="sm:max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-[#0A1D4E]">
              <img src={BRAND.assets.logoMark} alt={BRAND.productName} className="h-6 w-6" />
              {demoDialogPlan}
            </DialogTitle>
            <DialogDescription>
              Para recibir demos directas por WhatsApp desde este botón, configura tu número
              comercial en <code className="text-xs font-mono">src/config/brand.ts</code>{" "}
              (campo <code className="text-xs font-mono">supportWhatsapp</code>).
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 pt-2 text-sm text-slate-600">
            <p>
              Si ya tienes una cuenta activa de <strong>Muvendi</strong>, puedes ingresar
              directamente a tu panel o consola:
            </p>
            <div className="flex flex-col sm:flex-row gap-2">
              <Button asChild className="flex-1 rounded-xl bg-[#0066FF] hover:bg-[#0052CC]">
                <Link to="/auth">Ir a Iniciar Sesión</Link>
              </Button>
              <Button
                variant="outline"
                onClick={() => setDemoDialogPlan(null)}
                className="rounded-xl"
              >
                Cerrar
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
