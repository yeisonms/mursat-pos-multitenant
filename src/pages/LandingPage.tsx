import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronRight,
  Cloud,
  CreditCard,
  Headphones,
  IceCreamCone,
  Landmark,
  Lock,
  Mail,
  Menu,
  MessageCircle,
  Printer,
  QrCode,
  ScanBarcode,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Store,
  UtensilsCrossed,
  X,
} from "lucide-react";
import { BRAND } from "@/config/brand";
import { SAAS_PLANS, type PlanCode } from "@/lib/themes";
import { formatWhatsAppPhone } from "@/lib/deliveryUtils";
import { trackEvent } from "@/lib/analytics";
import { HeroPosDemo } from "@/components/landing/HeroPosDemo";
import {
  IndustryPreviewCard,
  type LandingIndustryId,
} from "@/components/landing/IndustryPreviewCard";
import { LandingShowcaseSections } from "@/components/landing/LandingShowcaseSections";
import { DemoVideoSection } from "@/components/landing/DemoVideoSection";
import { BusinessNichesDirectory } from "@/components/landing/BusinessNichesDirectory";
import { FloatingWhatsAppButton } from "@/components/landing/FloatingWhatsAppButton";
import { PlanComparisonAndRecommender } from "@/components/landing/PlanComparisonAndRecommender";
import { LegalDialogs, type LegalModalType } from "@/components/landing/LegalDialogs";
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

type IndustryId = LandingIndustryId;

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
      "Código de Barras",
      "Stock Directo",
      "Clientes y Fiados",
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
      "Adiciones y notas claras en cada pedido (término, salsas, sin ingredientes)",
      "Despacho de domicilios y cuadre exacto de efectivo con cada repartidor",
    ],
    recommendedModules: [
      "Mapa de Mesas",
      "Comandas Cocina",
      "Recetas e Insumos",
      "Domicilios",
      "Arqueo y Ganancias",
    ],
  },
  {
    id: "heladeria",
    label: "Heladerías & Fruterías",
    icon: IceCreamCone,
    headline: "Descuenta gramos, conos, vasos y toppings en cada venta.",
    description:
      "Calcula automáticamente cuánto te cuesta preparar cada copa o ensalada y cuánto te deja de ganancia real.",
    highlights: [
      "Recetas por producto y por sabor (descuenta ingredientes automáticamente)",
      "Calcula el costo real de compra y tu ganancia por cada producto vendido",
      "Catálogo web con código QR para pedidos para recoger o a domicilio",
      "Alertas sonoras instantáneas cuando llega un pedido online",
    ],
    recommendedModules: [
      "Recetas e Insumos",
      "Sabores y Adiciones",
      "Tienda Online QR",
      "Alertas en Tiempo Real",
      "Ganancias Reales",
    ],
  },
  {
    id: "mixto",
    label: "Negocios Mixtos",
    icon: Sparkles,
    headline: "Activa solo lo que tu negocio usa, todo en una sola pantalla.",
    description:
      "¿Vendes productos con código de barras y además atiendes mesas o pedidos por WhatsApp? Prendes o apagas cada función en segundos.",
    highlights: [
      "Combina control unitario (1 a 1) con recetas de preparación en el mismo catálogo",
      "Enciende o apaga Mesas, Domicilios, Clientes, Fiados o Tienda Web cuando quieras",
      "Permisos exactos por empleado (administrador, cajero, mesero o repartidor)",
      "Un solo arqueo de caja consolidado: efectivo, transferencias, datáfono y abonos",
    ],
    recommendedModules: [
      "Funciones a la Medida",
      "Permisos por Empleado",
      "Conciliación transferYA",
      "Fiados y Cartera",
    ],
  },
];

const HOW_IT_WORKS_STEPS = [
  {
    step: "01",
    title: "Personalizamos tu negocio",
    desc: "Configuramos tus módulos, marca, medios de pago y roles el mismo día sin costos ocultos.",
  },
  {
    step: "02",
    title: "Carga tus productos",
    desc: "Organiza tu catálogo manualmente o importa tu Excel actual con precios, códigos de barras e inventario.",
  },
  {
    step: "03",
    title: "Empieza a vender",
    desc: "Registra ventas en PC, tablet o celular, recibe pedidos online y controla tu operación en vivo.",
  },
];

const TRUST_PILLARS = [
  {
    icon: Headphones,
    title: "Acompañamiento humano",
    desc: "Soporte directo por WhatsApp en horario hábil (y prioritario en Plan Pro y Empresarial) con personas reales que conocen tu negocio.",
  },
  {
    icon: Cloud,
    title: "Información segura en la nube",
    desc: "Tus ventas, clientes e inventario viven respaldados en la nube con aislamiento estricto por negocio para que nada se pierda si cambias de equipo.",
  },
  {
    icon: Lock,
    title: "Control total de accesos",
    desc: "Define exactamente qué puede ver y hacer cada persona de tu equipo (Administrador, Subadmin, Cajero, Mesero o Repartidor).",
  },
  {
    icon: ShieldCheck,
    title: "Tecnología especializada",
    desc: "Una plataforma diseñada y evolucionada continuamente por MurSat Solutions para la realidad diaria del comercio latinoamericano.",
  },
];

const PLAN_ORDER: PlanCode[] = ["emprendedor", "pro", "empresarial"];

const FAQ_ITEMS = [
  {
    q: "¿Necesito comprar una impresora o un lector de código de barras especial?",
    a: "No. Muvendi funciona en la nube desde cualquier navegador moderno (Windows, Mac, tablet o celular) y es compatible con lectores láser USB/Bluetooth estándar e impresoras térmicas de 80 mm o 58 mm (USB, red IP o Android con RawBT), además de etiquetadoras adhesivas 50×25 mm y 32×25 mm.",
  },
  {
    q: "¿Muvendi funciona si se cae el internet del local?",
    a: "Muvendi funciona en la nube para que tu inventario, tu caja, tus empleados y tu tienda online estén siempre al día. Si se cae el Wi-Fi del local, puedes seguir vendiendo al instante compartiendo datos desde un celular o entrando directo desde el navegador móvil.",
  },
  {
    q: "¿Puedo importar los productos que ya tengo en Excel?",
    a: "Sí. Todos los planes te permiten subir y descargar tu lista de productos en Excel (precios, costos, códigos de barras e inventario inicial) en pocos minutos, sin digitar uno por uno.",
  },
  {
    q: "¿Muvendi incluye facturación electrónica DIAN?",
    a: "Muvendi imprime tirillas y recibos POS de 80/58 mm personalizados con tu logo, NIT y datos de tu negocio para tus ventas diarias. No funciona como proveedor de facturación electrónica DIAN, por lo que si ya usas un facturador tributario puedes complementarlos sin problema.",
  },
  {
    q: "¿Puedo activar solo las funciones que necesita mi negocio?",
    a: "Sí. Solo enciendes lo que tu negocio usa: en una tienda trabajas directo con Caja Rápida, Código de Barras y Stock sin pantallas de cocina; y en un restaurante o heladería activas Mesas, Comandas y Recetas. También puedes prender o apagar Clientes, Fiados, Proveedores y Tienda Online cuando quieras.",
  },
  {
    q: "¿Cómo funciona la Tienda Online y el Código QR?",
    a: "Cada negocio recibe su propio enlace web y código QR descargable con su logo y colores. Tus clientes piden desde el celular sin descargar aplicaciones pesadas, a ti te suena una alerta instantánea en caja y con un clic confirmas por WhatsApp.",
  },
  {
    q: "¿Cómo se controlan la caja, los créditos (fiados) y los proveedores?",
    a: "El cierre de caja separa automáticamente efectivo físico en cajón, transferencias (con cruce transferYA si lo tienes activo), gastos y abonos de fiados. Además, llevas el control de tus clientes y las facturas por pagar a proveedores con aviso de fechas de vencimiento.",
  },
  {
    q: "¿Cómo funciona la conciliación con transferYA y qué costo tiene?",
    a: "Se conecta de forma 100% segura (sin pedir jamás claves de tu banco ni de Nequi) para cruzar 1 a 1 cada venta por transferencia contra las notificaciones reales de dinero recibido. En Plan Esencial va con cuenta transferYA aparte; en Plan Pro puedes sumarlo en combo por solo +$20.000/mes; y en Plan Empresarial viene incluido gratis.",
  },
  {
    q: "¿La implementación tiene algún costo adicional y cuánto tarda?",
    a: "La configuración inicial estándar y el acompañamiento de arranque están incluidos en tu plan y normalmente quedas operando el mismo día. Si requieres carga asistida de catálogos muy extensos, la coordinamos contigo desde el inicio sin sorpresas.",
  },
  {
    q: "¿Puedo administrar varias sucursales o cambiar de plan cuando crezca?",
    a: "Sí. Puedes escalar entre Plan Esencial, Pro y Empresarial en cualquier momento conservando todo tu historial. Si manejas varias sedes, podemos habilitar cuentas independientes con tarifa preferencial bajo el Plan Empresarial.",
  },
  {
    q: "¿Puedo probar Muvendi antes de contratar y qué pasa con mis datos si cancelo?",
    a: "Claro: te hacemos una demostración en vivo adaptada a tu tipo de negocio antes de contratar. No hay cláusulas de permanencia y tus datos siempre son tuyos: si decides cancelar, puedes exportar tu catálogo y reportes en Excel antes del cierre.",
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
  const [legalModal, setLegalModal] = useState<LegalModalType>(null);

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

    trackEvent("generate_lead", {
      plan_label: planLabel || "Demo General",
      billing_cycle: cycleLabel,
    });
    trackEvent("click_demo_whatsapp", {
      plan_label: planLabel || "Demo General",
      billing_cycle: cycleLabel,
    });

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
    <div className="min-h-screen bg-white text-slate-900 selection:bg-[#0065FF] selection:text-white">
      {/* ─── 1. STICKY GLASS NAVBAR (LOGO LIMPIO SIN ESLOGAN) ─── */}
      <header className="sticky top-0 z-50 bg-white/90 backdrop-blur-xl border-b border-slate-200/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 sm:h-20 flex items-center justify-between gap-4">
          <a
            href="#inicio"
            className="flex items-center gap-2.5 shrink-0 group"
            aria-label={`${BRAND.productName} — Inicio`}
          >
            <img
              src={BRAND.assets.logoMark}
              alt={BRAND.productName}
              className="h-10 w-10 sm:h-11 sm:w-11 object-contain transition-transform group-hover:scale-105"
            />
            <span className="font-extrabold text-2xl sm:text-[26px] tracking-tight text-[#0B1F4B] leading-none">
              {BRAND.productName}
              <span className="text-[#00C9C4]">.</span>
            </span>
          </a>

          <nav className="hidden md:flex items-center gap-7 text-[15px] font-semibold text-slate-600">
            <a href="#funciones" className="hover:text-[#0065FF] transition-colors">
              Funcionalidades
            </a>
            <a href="#industrias" className="hover:text-[#0065FF] transition-colors">
              Industrias
            </a>
            <a href="#como-funciona" className="hover:text-[#0065FF] transition-colors">
              Cómo funciona
            </a>
            <a href="#planes" className="hover:text-[#0065FF] transition-colors">
              Planes y precios
            </a>
            <a href="#preguntas" className="hover:text-[#0065FF] transition-colors">
              Preguntas
            </a>
          </nav>

          <div className="hidden md:flex items-center gap-2.5">
            <Button
              asChild
              variant="ghost"
              className="h-10 px-4 text-[15px] font-semibold text-[#0B1F4B] hover:text-[#0065FF] hover:bg-[#F1F6FC] rounded-xl"
            >
              <Link to="/auth">Ingresar</Link>
            </Button>
            <Button
              onClick={() => handleRequestDemo()}
              className="h-10 px-5 rounded-xl text-[15px] font-bold bg-[#0065FF] hover:bg-[#0052CC] text-white shadow-md shadow-[#0065FF]/25 gap-1.5"
            >
              Solicitar demo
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
            <div className="flex flex-col space-y-2 text-[15px] font-semibold text-slate-700">
              <a href="#funciones" onClick={() => setMobileMenuOpen(false)} className="py-1.5">
                Funcionalidades
              </a>
              <a href="#industrias" onClick={() => setMobileMenuOpen(false)} className="py-1.5">
                Industrias
              </a>
              <a href="#como-funciona" onClick={() => setMobileMenuOpen(false)} className="py-1.5">
                Cómo funciona
              </a>
              <a href="#planes" onClick={() => setMobileMenuOpen(false)} className="py-1.5">
                Planes y precios
              </a>
              <a href="#preguntas" onClick={() => setMobileMenuOpen(false)} className="py-1.5">
                Preguntas frecuentes
              </a>
            </div>
            <div className="pt-2 border-t border-slate-100 flex flex-col gap-2">
              <Button asChild variant="outline" className="w-full h-11 rounded-xl font-semibold text-[15px]">
                <Link to="/auth">Ingresar</Link>
              </Button>
              <Button
                onClick={() => {
                  setMobileMenuOpen(false);
                  handleRequestDemo();
                }}
                className="w-full h-11 rounded-xl font-bold text-[15px] bg-[#0065FF] hover:bg-[#0052CC] text-white"
              >
                Solicitar demo gratis
              </Button>
            </div>
          </div>
        )}
      </header>

      {/* ─── 2. HERO SECTION (PRODUCTO REAL INTERACTIVO + PROPUESTA DIRECTA) ─── */}
      <section
        id="inicio"
        className="relative overflow-hidden bg-gradient-to-b from-[#F1F6FC] via-[#F7FAFF] to-white pt-10 pb-14 sm:pt-16 sm:pb-20"
      >
        <div className="absolute -top-28 right-0 w-[460px] h-[460px] rounded-full bg-[#00C9C4]/15 blur-3xl pointer-events-none" />
        <div className="absolute top-36 -left-24 w-[400px] h-[400px] rounded-full bg-[#0065FF]/10 blur-3xl pointer-events-none" />

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            {/* Left Copy */}
            <div className="lg:col-span-6 space-y-6">
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white border border-[#00C9C4]/45 shadow-sm text-xs font-extrabold tracking-wide uppercase text-[#0B1F4B]">
                <span className="inline-block w-2 h-2 rounded-full bg-[#00C9C4]" />
                El sistema POS que tu negocio necesita
              </div>

              <h1 className="text-4xl sm:text-5xl lg:text-[58px] font-extrabold tracking-tight text-[#0B1F4B] leading-[1.06]">
                Vende fácil.
                <br />
                <span className="bg-gradient-to-r from-[#0065FF] to-[#00C9C4] bg-clip-text text-transparent">
                  Controla todo.
                </span>
              </h1>

              <p className="text-base sm:text-lg text-slate-600 leading-relaxed max-w-xl">
                Administra tus ventas, inventarios, pedidos y finanzas desde una sola plataforma.{" "}
                <strong className="text-[#0B1F4B] font-semibold">
                  Ideal para tiendas, cosméticos, minimercados, ferreterías, restaurantes y heladerías.
                </strong>
              </p>

              <div className="flex flex-col sm:flex-row gap-3 pt-1">
                <Button
                  size="lg"
                  onClick={() => handleRequestDemo()}
                  className="h-12 px-7 rounded-xl text-[15px] sm:text-base font-bold bg-[#0065FF] hover:bg-[#0052CC] text-white shadow-lg shadow-[#0065FF]/25 gap-2"
                >
                  <MessageCircle className="h-5 w-5" />
                  Solicitar demo gratis
                </Button>
                <Button
                  asChild
                  size="lg"
                  variant="outline"
                  className="h-12 px-7 rounded-xl text-[15px] sm:text-base font-bold border-[#0B1F4B]/20 bg-white text-[#0B1F4B] hover:bg-[#F1F6FC] hover:border-[#0065FF]/40"
                >
                  <a href="#demo-video">Ver cómo funciona</a>
                </Button>
              </div>

              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-2 text-sm font-semibold text-[#0B1F4B]">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-[#00C9C4] shrink-0" />
                  Desde $59.900 al mes
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-[#00C9C4] shrink-0" />
                  Sin permanencia
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-[#00C9C4] shrink-0" />
                  Demo gratis en 15 min · Listo el mismo día
                </span>
              </div>
            </div>

            {/* Right Interactive Product Showcase */}
            <div className="lg:col-span-6">
              <HeroPosDemo />
            </div>
          </div>
        </div>
      </section>

      {/* ─── 3. FRANJA DE CONFIANZA INMEDIATA ─── */}
      <section className="bg-[#0B1F4B] text-white border-y border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
            {[
              {
                icon: Smartphone,
                title: "PC, tablet y celular",
                sub: "Desde el navegador, sin instalaciones",
              },
              {
                icon: Printer,
                title: "Térmicas y lector láser",
                sub: "Recibos 80/58 mm y comandas",
              },
              {
                icon: QrCode,
                title: "Tienda Online con QR",
                sub: "100% con la marca de tu negocio",
              },
              {
                icon: ShieldCheck,
                title: "Respaldo MurSat Solutions",
                sub: "Datos aislados y soporte humano",
              },
            ].map((item) => (
              <div key={item.title} className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-white/10 border border-[#00C9C4]/35 text-[#00C9C4] flex items-center justify-center shrink-0">
                  <item.icon className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs sm:text-sm font-bold text-white leading-tight truncate">
                    {item.title}
                  </p>
                  <p className="text-[11px] sm:text-xs text-slate-300 leading-tight mt-0.5 truncate">
                    {item.sub}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ─── 4. SOLUCIONES POR INDUSTRIA (SELECTOR + VISTA REAL DEL SOFTWARE) ─── */}
      <section id="industrias" className="py-16 sm:py-24 bg-[#F1F6FC]/70 border-b border-slate-200/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
          <div className="text-center max-w-3xl mx-auto space-y-3">
            <Badge className="bg-white text-[#0065FF] hover:bg-white border border-[#0065FF]/20 px-3.5 py-1 text-xs font-extrabold shadow-sm">
              Solo ves lo que tu negocio usa
            </Badge>
            <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[#0B1F4B]">
              Diferentes negocios. Una sola solución.
            </h2>
            <p className="text-slate-600 text-base sm:text-lg">
              Elige tu industria y mira cómo Muvendi activa únicamente los módulos que realmente
              necesitas en tu operación diaria.
            </p>
          </div>

          {/* Tabs grandes y táctiles */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 max-w-4xl mx-auto">
            {INDUSTRY_TABS.map((tab) => {
              const Icon = tab.icon;
              const isActive = tab.id === activeIndustry;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveIndustry(tab.id)}
                  className={`flex items-center justify-center gap-2.5 px-4 py-3.5 rounded-2xl text-sm sm:text-[15px] font-bold transition-all ${
                    isActive
                      ? "bg-[#0065FF] text-white shadow-lg shadow-[#0065FF]/25 ring-2 ring-[#00C9C4]/40"
                      : "bg-white text-[#0B1F4B] border border-slate-200 hover:border-[#0065FF]/50 hover:text-[#0065FF]"
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="truncate">{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* Active Industry Card with live module preview */}
          <div className="bg-white rounded-3xl border border-slate-200/90 shadow-xl shadow-[#0B1F4B]/5 p-6 sm:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
            <div className="lg:col-span-6 space-y-5">
              <h3 className="text-2xl sm:text-3xl font-extrabold text-[#0B1F4B] leading-tight">
                {currentIndustry.headline}
              </h3>
              <p className="text-base text-slate-600 leading-relaxed">
                {currentIndustry.description}
              </p>
              <ul className="space-y-3">
                {currentIndustry.highlights.map((h) => (
                  <li key={h} className="flex items-start gap-3 text-[15px] text-slate-700">
                    <span className="mt-0.5 w-5 h-5 rounded-full bg-[#00C9C4]/20 text-[#0B1F4B] flex items-center justify-center shrink-0">
                      <Check className="h-3.5 w-3.5 stroke-[3] text-[#0065FF]" />
                    </span>
                    <span>{h}</span>
                  </li>
                ))}
              </ul>

              <div className="flex flex-wrap gap-2 pt-1">
                {currentIndustry.recommendedModules.map((mod) => (
                  <span
                    key={mod}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#F1F6FC] border border-[#0065FF]/20 text-xs font-bold text-[#0B1F4B]"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5 text-[#00C9C4]" />
                    {mod}
                  </span>
                ))}
              </div>

              <div className="pt-2">
                <Button
                  size="lg"
                  onClick={() => handleRequestDemo(`Muvendi para ${currentIndustry.label}`)}
                  className="h-11 px-6 rounded-xl bg-[#0B1F4B] hover:bg-slate-800 text-white font-bold text-[15px] gap-2"
                >
                  Ver Muvendi para mi negocio
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </div>

            <div className="lg:col-span-6">
              <IndustryPreviewCard industry={activeIndustry} />
            </div>
          </div>

          {/* Directorio interactivo de 12 comercios concretos (Fase A) */}
          <BusinessNichesDirectory onRequestDemo={handleRequestDemo} />
        </div>
      </section>

      {/* ─── 4.5 VIDEO DEMO DEL PRODUCTO (CARGA DIFERIDA) ─── */}
      <DemoVideoSection onRequestDemo={handleRequestDemo} />

      {/* ─── 5. TRES PILARES DIFERENCIALES + BENTO GRID VISUAL ─── */}
      <LandingShowcaseSections onRequestDemo={handleRequestDemo} />

      {/* ─── 6. IMPLEMENTACIÓN EN 3 PASOS ─── */}
      <section
        id="como-funciona"
        className="py-16 sm:py-24 bg-[#0B1F4B] text-white relative overflow-hidden"
      >
        <div className="absolute -top-24 -right-24 w-96 h-96 rounded-full bg-[#0065FF]/30 blur-3xl pointer-events-none" />
        <div className="absolute -bottom-24 -left-24 w-96 h-96 rounded-full bg-[#00C9C4]/20 blur-3xl pointer-events-none" />

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10 space-y-12">
          <div className="text-center max-w-2xl mx-auto space-y-3">
            <Badge className="bg-white/10 text-[#00C9C4] hover:bg-white/10 border border-white/15 px-3 py-1 text-xs font-extrabold">
              Puesta en marcha rápida
            </Badge>
            <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight">
              Tu negocio digital en 3 pasos.
            </h2>
            <p className="text-base text-slate-300">
              Te acompañamos paso a paso para que empieces a vender hoy mismo, sin curvas técnicas
              complicadas.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {HOW_IT_WORKS_STEPS.map((item) => (
              <div
                key={item.step}
                className="rounded-3xl bg-white/5 border border-white/10 p-7 backdrop-blur-sm space-y-4"
              >
                <span className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-gradient-to-br from-[#0065FF] to-[#00C9C4] text-white font-extrabold text-lg shadow-lg">
                  {item.step}
                </span>
                <h3 className="text-xl font-bold text-white">{item.title}</h3>
                <p className="text-[15px] text-slate-300 leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 rounded-2xl bg-white/5 border border-white/15 px-6 py-4">
            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-x-5 gap-y-2 text-xs sm:text-sm font-semibold text-slate-200">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-[#00C9C4]" /> Activación el mismo día
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-[#00C9C4]" /> Migración desde Excel incluida
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-[#00C9C4]" /> Capacitación inicial guiada
              </span>
            </div>
            <Button
              onClick={() => handleRequestDemo("Puesta en marcha Muvendi")}
              className="h-11 px-6 rounded-xl bg-[#00C9C4] hover:bg-[#00b5b0] text-[#0B1F4B] font-extrabold text-sm gap-1.5 shrink-0"
            >
              Quiero empezar con Muvendi
              <ArrowRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </section>

      {/* ─── 7. CONFIANZA Y RESPALDO MURSAT SOLUTIONS ─── */}
      <section className="py-16 sm:py-24 bg-white border-b border-slate-200/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
          <div className="text-center max-w-3xl mx-auto space-y-3">
            <Badge className="bg-[#F1F6FC] text-[#0B1F4B] hover:bg-[#F1F6FC] border border-[#00C9C4]/40 px-3.5 py-1 text-xs font-extrabold">
              Seguridad y respaldo real
            </Badge>
            <h2 className="text-3xl sm:text-4xl font-extrabold text-[#0B1F4B] tracking-tight">
              Tu negocio merece tecnología en la que puedas confiar.
            </h2>
            <p className="text-base sm:text-lg text-slate-600">
              No te dejamos solo con un software. Combinamos arquitectura segura en la nube con
              soporte humano directo para cuidar tus ventas e información todos los días.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {TRUST_PILLARS.map((pillar) => {
              const Icon = pillar.icon;
              return (
                <div
                  key={pillar.title}
                  className="rounded-3xl border border-slate-200/90 bg-[#F1F6FC]/50 p-6 space-y-3 hover:border-[#00C9C4] hover:bg-white hover:shadow-lg hover:shadow-[#0B1F4B]/5 transition-all"
                >
                  <div className="w-12 h-12 rounded-2xl bg-[#0B1F4B] text-[#00C9C4] flex items-center justify-center shadow-sm">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="text-lg font-extrabold text-[#0B1F4B]">{pillar.title}</h3>
                  <p className="text-sm sm:text-[15px] text-slate-600 leading-relaxed">
                    {pillar.desc}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ─── 8. PLANES, RECOMENDADOR Y TABLA COMPARATIVA ─── */}
      <section id="planes" className="py-16 sm:py-24 bg-[#F1F6FC]/70">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
          <div className="text-center max-w-3xl mx-auto space-y-4">
            <Badge className="bg-white text-[#0065FF] hover:bg-white border border-[#0065FF]/20 px-3.5 py-1 text-xs font-extrabold shadow-sm">
              Planes transparentes en COP
            </Badge>
            <h2 className="text-3xl sm:text-4xl font-extrabold text-[#0B1F4B] tracking-tight">
              Elige el plan ideal para la etapa de tu negocio
            </h2>
            <p className="text-base sm:text-lg text-slate-600">
              Sin cláusulas de permanencia. Todos los planes incluyen respaldo en la nube,
              actualizaciones y acompañamiento inicial.
            </p>

            {/* Monthly / Quarterly / Annual Billing Toggle */}
            <div className="inline-flex flex-wrap items-center justify-center p-1.5 rounded-2xl bg-white border border-slate-200 shadow-sm mt-2 gap-1">
              <button
                type="button"
                onClick={() => setBillingCycle("monthly")}
                className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all ${
                  billingCycle === "monthly"
                    ? "bg-[#0B1F4B] text-white shadow"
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
                    ? "bg-[#0065FF] text-white shadow"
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
                    ? "bg-[#0065FF] text-white shadow"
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

          {/* Argumento comercial del Plan Pro ($1.000/día adicionales) */}
          <div className="max-w-3xl mx-auto rounded-2xl border border-[#00C9C4]/45 bg-white px-5 py-3.5 shadow-sm flex flex-col sm:flex-row items-center justify-between gap-3 text-center sm:text-left">
            <div className="flex items-center gap-3">
              <span className="px-2.5 py-1 rounded-lg bg-[#0B1F4B] text-[#00C9C4] text-[11px] font-extrabold uppercase tracking-wider shrink-0">
                Plan Pro
              </span>
              <p className="text-sm font-bold text-[#0B1F4B]">
                Más control por solo <span className="text-[#0065FF]">$1.000 adicionales al día</span>{" "}
                <span className="font-normal text-slate-600">
                  (+$30.000/mes frente al Esencial: suma Tienda Online QR, Créditos, Proveedores y hasta 8 usuarios).
                </span>
              </p>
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
              const quarterlySavings = plan.suggestedMonthlyCop * 3 - plan.quarterlyCop;
              const annualSavings = plan.suggestedMonthlyCop * 12 - plan.annualCop;

              return (
                <div
                  key={plan.code}
                  className={`rounded-3xl p-7 sm:p-8 flex flex-col justify-between transition-all ${
                    isPopular
                      ? "bg-[#0B1F4B] text-white border-2 border-[#0065FF] shadow-2xl shadow-blue-900/20 lg:-translate-y-2"
                      : "bg-white text-slate-900 border border-slate-200 shadow-lg shadow-slate-900/5"
                  }`}
                >
                  <div className="space-y-5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3
                          className={`text-xl sm:text-2xl font-extrabold ${
                            isPopular ? "text-white" : "text-[#0B1F4B]"
                          }`}
                        >
                          {plan.name}
                        </h3>
                        <p
                          className={`text-xs sm:text-sm font-semibold mt-0.5 ${
                            isPopular ? "text-[#00C9C4]" : "text-[#0065FF]"
                          }`}
                        >
                          {plan.subtitle}
                        </p>
                      </div>
                      {isPopular && (
                        <Badge className="bg-[#00C9C4] text-[#0B1F4B] hover:bg-[#00C9C4] font-extrabold text-[11px] shrink-0">
                          Más Popular
                        </Badge>
                      )}
                    </div>

                    <p
                      className={`text-sm sm:text-[15px] ${
                        isPopular ? "text-slate-300" : "text-slate-600"
                      }`}
                    >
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
                          className={`text-xs mt-1.5 ${
                            isPopular ? "text-[#00C9C4]" : "text-[#0065FF] font-semibold"
                          }`}
                        >
                          Facturado trimestralmente ({formatCop(plan.quarterlyCop)} / trim.) · Ahorras{" "}
                          <strong>{formatCop(quarterlySavings)}</strong>
                        </p>
                      )}
                      {billingCycle === "annual" && (
                        <p
                          className={`text-xs mt-1.5 ${
                            isPopular ? "text-[#00C9C4]" : "text-emerald-700 font-semibold"
                          }`}
                        >
                          Facturado anualmente ({formatCop(plan.annualCop)} / año) · Ahorras{" "}
                          <strong>{formatCop(annualSavings)}</strong>
                        </p>
                      )}
                    </div>

                    <ul className="space-y-2.5 pt-4 border-t border-current/10">
                      {plan.features.map((feat) => (
                        <li key={feat} className="flex items-start gap-2.5 text-sm sm:text-[15px]">
                          <Check
                            className={`h-4 w-4 mt-1 shrink-0 stroke-[3] ${
                              isPopular ? "text-[#00C9C4]" : "text-[#0065FF]"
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
                      className={`w-full h-12 rounded-xl font-bold text-[15px] gap-2 ${
                        isPopular
                          ? "bg-[#0065FF] hover:bg-[#0052CC] text-white shadow-lg shadow-blue-600/30"
                          : "bg-[#0B1F4B] hover:bg-slate-800 text-white"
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

          {/* Recomendador Interactivo + Tabla Comparativa completa */}
          <PlanComparisonAndRecommender
            billingCycle={billingCycle}
            onRequestDemo={handleRequestDemo}
          />

          {/* Payment Methods Box */}
          <div className="rounded-3xl bg-white border border-slate-200 p-6 sm:p-8 flex flex-col md:flex-row items-center justify-between gap-6 shadow-sm">
            <div className="space-y-1 text-center md:text-left">
              <p className="text-sm sm:text-base font-extrabold text-[#0B1F4B] flex items-center justify-center md:justify-start gap-2">
                <CreditCard className="h-4 w-4 text-[#0065FF]" />
                Medios de pago flexibles y activación el mismo día
              </p>
              <p className="text-xs sm:text-sm text-slate-600">
                Paga tu mensualidad, trimestre o anualidad fácilmente y recibe acompañamiento en la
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
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#F1F6FC] border border-slate-200 text-xs font-bold text-[#0B1F4B]"
                >
                  <pm.icon className="h-3.5 w-3.5 text-[#0065FF]" />
                  {pm.label}
                </span>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ─── 9. FAQ AMPLIADO (10 PREGUNTAS CLAVE) ─── */}
      <section id="preguntas" className="py-16 sm:py-24 bg-white">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
          <div className="text-center space-y-2.5">
            <Badge className="bg-[#F1F6FC] text-[#0065FF] hover:bg-[#F1F6FC] border border-[#0065FF]/20 px-3 py-1 text-xs font-extrabold">
              Dudas resueltas con claridad
            </Badge>
            <h2 className="text-3xl sm:text-4xl font-extrabold text-[#0B1F4B] tracking-tight">
              Preguntas frecuentes
            </h2>
            <p className="text-base text-slate-600">
              Resolvemos las preguntas más importantes sobre equipos, internet, datos y planes antes
              de empezar.
            </p>
          </div>

          <Accordion type="single" collapsible className="space-y-3">
            {FAQ_ITEMS.map((item, idx) => (
              <AccordionItem
                key={item.q}
                value={`faq-${idx}`}
                className="rounded-2xl border border-slate-200 px-5 bg-[#F1F6FC]/40 data-[state=open]:bg-white data-[state=open]:border-[#0065FF]/40 transition-colors"
              >
                <AccordionTrigger className="text-left font-bold text-sm sm:text-base text-[#0B1F4B] hover:no-underline py-4">
                  {item.q}
                </AccordionTrigger>
                <AccordionContent className="text-sm sm:text-[15px] text-slate-600 leading-relaxed pb-4">
                  {item.a}
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </div>
      </section>

      {/* ─── 10. CIERRE COMERCIAL PERSUASIVO ─── */}
      <section className="px-4 sm:px-6 lg:px-8 pb-16">
        <div className="max-w-7xl mx-auto rounded-3xl bg-gradient-to-r from-[#0B1F4B] via-[#0F2A63] to-[#0052CC] text-white p-8 sm:p-14 text-center space-y-6 shadow-2xl shadow-[#0B1F4B]/20 relative overflow-hidden">
          <div className="absolute -bottom-16 -right-16 w-72 h-72 rounded-full bg-[#00C9C4]/20 blur-3xl pointer-events-none" />
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-white p-2.5 shadow-lg mx-auto relative z-10">
            <img
              src={BRAND.assets.logoMark}
              alt={BRAND.productName}
              className="w-full h-full object-contain"
            />
          </div>
          <h2 className="text-3xl sm:text-4xl lg:text-[42px] font-extrabold tracking-tight max-w-3xl mx-auto leading-tight relative z-10">
            Tu negocio ya tiene suficiente trabajo.{" "}
            <span className="text-[#00C9C4]">Administrarlo no debería ser otro problema.</span>
          </h2>
          <p className="text-slate-200 max-w-xl mx-auto text-base sm:text-lg relative z-10">
            Descubre cómo Muvendi simplifica tu caja, tu inventario y tus finanzas en una demo en
            vivo de 15 minutos.
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2 relative z-10">
            <Button
              size="lg"
              onClick={() => handleRequestDemo()}
              className="h-12 px-8 rounded-xl text-[15px] font-bold bg-[#00C9C4] text-[#0B1F4B] hover:bg-[#00b5b0] gap-2 shadow-lg"
            >
              <MessageCircle className="h-5 w-5" />
              Solicitar mi demo gratis
            </Button>
            <Button
              asChild
              size="lg"
              variant="outline"
              className="h-12 px-8 rounded-xl text-[15px] font-bold border-white/30 bg-white/10 text-white hover:bg-white/20"
            >
              <Link to="/auth">Ya tengo cuenta</Link>
            </Button>
          </div>
          <p className="text-xs font-semibold text-slate-300 relative z-10">
            {BRAND.productName} · {BRAND.tagline}.
          </p>
        </div>
      </section>

      {/* ─── 11. FOOTER CORPORATIVO 4 COLUMNAS ─── */}
      <footer className="border-t border-slate-200 bg-[#0B1F4B] text-slate-300 pt-14 pb-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-8 lg:gap-10">
            {/* Col 1: Identidad comercial */}
            <div className="lg:col-span-4 space-y-4">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-white p-1.5 flex items-center justify-center shrink-0">
                  <img
                    src={BRAND.assets.logoMark}
                    alt={BRAND.productName}
                    className="w-full h-full object-contain"
                  />
                </div>
                <div>
                  <span className="font-extrabold text-2xl tracking-tight text-white leading-none block">
                    {BRAND.productName}
                    <span className="text-[#00C9C4]">.</span>
                  </span>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#00C9C4]">
                    by MurSat Solutions
                  </span>
                </div>
              </div>
              <p className="text-sm text-slate-300 leading-relaxed max-w-xs">
                {BRAND.tagline}. Tu plataforma de ventas, inventarios, clientes, proveedores y
                finanzas en la nube.
              </p>
              <div className="space-y-1.5 text-xs text-slate-300">
                <p className="flex items-center gap-2">
                  <Mail className="h-3.5 w-3.5 text-[#00C9C4]" />
                  <span>{BRAND.supportEmail}</span>
                </p>
                <p className="flex items-center gap-2">
                  <MessageCircle className="h-3.5 w-3.5 text-[#00C9C4]" />
                  <span>WhatsApp comercial: +57 {BRAND.supportWhatsapp}</span>
                </p>
              </div>
            </div>

            {/* Col 2: Producto */}
            <div className="lg:col-span-3 space-y-3">
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-white">
                Producto
              </h4>
              <ul className="space-y-2 text-sm">
                <li>
                  <a href="#funciones" className="hover:text-[#00C9C4] transition-colors">
                    Funcionalidades
                  </a>
                </li>
                <li>
                  <a href="#industrias" className="hover:text-[#00C9C4] transition-colors">
                    Soluciones por industria
                  </a>
                </li>
                <li>
                  <a href="#planes" className="hover:text-[#00C9C4] transition-colors">
                    Planes y precios
                  </a>
                </li>
                <li>
                  <a href="#comparador-planes" className="hover:text-[#00C9C4] transition-colors">
                    Comparar planes
                  </a>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => handleRequestDemo()}
                    className="hover:text-[#00C9C4] transition-colors"
                  >
                    Solicitar demo gratis
                  </button>
                </li>
              </ul>
            </div>

            {/* Col 3: Recursos */}
            <div className="lg:col-span-2 space-y-3">
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-white">
                Recursos
              </h4>
              <ul className="space-y-2 text-sm">
                <li>
                  <a href="#como-funciona" className="hover:text-[#00C9C4] transition-colors">
                    Cómo funciona
                  </a>
                </li>
                <li>
                  <a href="#recomendador-plan" className="hover:text-[#00C9C4] transition-colors">
                    Recomendador de plan
                  </a>
                </li>
                <li>
                  <a href="#preguntas" className="hover:text-[#00C9C4] transition-colors">
                    Preguntas frecuentes
                  </a>
                </li>
                <li>
                  <Link to="/auth" className="text-[#00C9C4] font-semibold hover:underline">
                    Acceso clientes
                  </Link>
                </li>
              </ul>
            </div>

            {/* Col 4: Empresa y Legal */}
            <div className="lg:col-span-3 space-y-3">
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-white">
                Empresa y Legal
              </h4>
              <ul className="space-y-2 text-sm">
                <li>
                  <span className="text-slate-300">MurSat Solutions</span>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => handleRequestDemo("Contacto y Soporte Técnico")}
                    className="hover:text-[#00C9C4] transition-colors"
                  >
                    Contáctanos / Soporte técnico
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => setLegalModal("terms")}
                    className="hover:text-[#00C9C4] transition-colors"
                  >
                    Términos y condiciones
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => setLegalModal("privacy")}
                    className="hover:text-[#00C9C4] transition-colors"
                  >
                    Política de privacidad y datos
                  </button>
                </li>
              </ul>
            </div>
          </div>

          <div className="pt-6 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-400">
            <p>
              © {new Date().getFullYear()} {BRAND.productName} by MurSat Solutions. Todos los
              derechos reservados.
            </p>
            <p>{BRAND.domain} · Colombia</p>
          </div>
        </div>
      </footer>

      <LegalDialogs openType={legalModal} onClose={() => setLegalModal(null)} />
      <FloatingWhatsAppButton
        onClick={() => handleRequestDemo("Consulta desde botón flotante")}
      />

      {/* Fallback Demo Modal when BRAND.supportWhatsapp is not yet configured */}
      <Dialog open={!!demoDialogPlan} onOpenChange={(v) => !v && setDemoDialogPlan(null)}>
        <DialogContent className="sm:max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-[#0B1F4B]">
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
              <Button asChild className="flex-1 rounded-xl bg-[#0065FF] hover:bg-[#0052CC]">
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
