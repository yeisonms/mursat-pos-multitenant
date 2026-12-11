import { useState } from "react";
import {
  ArrowRight,
  Bell,
  Building2,
  CheckCircle2,
  ExternalLink,
  Package,
  QrCode,
  ShieldCheck,
  Smartphone,
  TrendingUp,
  XCircle,
} from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { RealScreenShowcase } from "@/components/landing/RealScreenShowcase";
import { TransferYaShowcase } from "@/components/landing/TransferYaShowcase";
import { BRAND } from "@/config/brand";
import { trackEvent } from "@/lib/analytics";

export const DEMO_STORE_SLUG = "aura-cosmeticos";
export const DEMO_STORE_PATH = `/t/${DEMO_STORE_SLUG}`;
export const DEMO_STORE_URL = `${BRAND.companyWebsite}${DEMO_STORE_PATH}`;

interface LandingShowcaseSectionsProps {
  onRequestDemo: (context?: string) => void;
}

/**
 * Fase 2 + Fase 4:
 * 1) Tres pilares diferenciales con capturas reales del software (click-to-zoom),
 *    tienda demo pública en vivo (/t/aura-cosmeticos) y código QR escaneable.
 * 2) Cuadrícula Bento moderna con mini-visualizaciones reales de la interfaz Muvendi.
 */
export function LandingShowcaseSections({ onRequestDemo }: LandingShowcaseSectionsProps) {
  const [financeTab, setFinanceTab] = useState<"pg" | "proveedores">("pg");

  return (
    <section id="funciones" className="py-16 sm:py-24 bg-white">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-20 sm:space-y-24">
        {/* ─── PILAR 1: TIENDA ONLINE CON CÓDIGO QR ─── */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center">
          <div className="lg:col-span-6 order-2 lg:order-1 space-y-4">
            <RealScreenShowcase
              src="/landing/real/captura-tienda-qr.webp"
              alt="Captura real de la tienda online marca blanca Aura Cosméticos funcionando en Muvendi"
              title="Aura Cosméticos · Tienda Online Marca Blanca"
              badgeText="Demo real en vivo"
              caption="Catálogo público con el logo, colores y dominio de tu comercio. Tus clientes arman el pedido desde el celular y llega directo al POS."
              icon={<Smartphone className="h-3.5 w-3.5 text-[#00C9C4] shrink-0" />}
              aspectClassName="aspect-[16/10]"
            />

            {/* Tarjeta QR real escaneable -> https://muvendi.app/t/aura-cosmeticos */}
            <div className="rounded-2xl border border-[#00C9C4]/40 bg-gradient-to-r from-[#F1F6FC] via-white to-[#00C9C4]/10 p-4 shadow-md shadow-[#0B1F4B]/5 flex flex-col sm:flex-row items-center gap-4">
              <div className="shrink-0 rounded-xl bg-white p-2.5 border border-slate-200 shadow-sm">
                <QRCodeSVG
                  value={DEMO_STORE_URL}
                  size={88}
                  level="M"
                  fgColor="#0B1F4B"
                  bgColor="#FFFFFF"
                  aria-label="Código QR escaneable de la tienda demo Aura Cosméticos"
                />
              </div>
              <div className="space-y-1.5 text-center sm:text-left min-w-0 flex-1">
                <div className="inline-flex items-center gap-1.5 rounded-full bg-[#0B1F4B] text-[#00C9C4] px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wide">
                  <QrCode className="h-3 w-3" />
                  Escanea desde tu celular
                </div>
                <p className="text-sm font-extrabold text-[#0B1F4B]">
                  Prueba nuestra tienda demo en vivo
                </p>
                <p className="text-xs text-slate-600 leading-snug">
                  Explora el catálogo real de{" "}
                  <strong className="text-[#0B1F4B]">Aura Cosméticos</strong> exactamente como lo
                  verán tus clientes.
                </p>
                <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 pt-0.5">
                  <span className="text-[11px] font-mono font-bold text-[#0065FF] bg-[#0065FF]/10 px-2 py-0.5 rounded-md">
                    muvendi.app/t/aura-cosmeticos
                  </span>
                  <a
                    href={DEMO_STORE_PATH}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => trackEvent("open_demo_store", { source: "qr_card" })}
                    className="inline-flex items-center gap-1 text-xs font-extrabold text-[#0B1F4B] hover:text-[#0065FF] transition-colors"
                  >
                    Abrir ahora
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6 order-1 lg:order-2 space-y-5">
            <Badge className="bg-[#00C9C4]/15 text-[#0B1F4B] hover:bg-[#00C9C4]/15 border border-[#00C9C4]/40 px-3 py-1 text-xs font-extrabold">
              Tienda Online Marca Blanca + Código QR
            </Badge>
            <h2 className="text-3xl sm:text-4xl font-extrabold text-[#0B1F4B] tracking-tight leading-tight">
              Tu negocio abierto, incluso cuando cierras.
            </h2>
            <p className="text-base sm:text-lg text-slate-600 leading-relaxed">
              Permite que tus clientes consulten tus productos y realicen pedidos desde su celular,
              con una tienda online personalizada con{" "}
              <strong className="text-[#0B1F4B]">tu logo, tus colores y cero comisiones</strong> por
              venta.
            </p>
            <ul className="space-y-3 text-[15px] text-slate-700">
              {[
                "Alerta sonora inmediata en el POS sin importar la pestaña en la que estés",
                "Acepta pedidos y envía confirmación o «Pedido en camino» por WhatsApp en 1 clic",
                "Control automático de existencias en tu catálogo online para evitar ventas sin stock",
                "Tus clientes la guardan en su celular con el nombre y logo de tu negocio",
              ].map((item) => (
                <li key={item} className="flex items-start gap-2.5">
                  <CheckCircle2 className="h-5 w-5 text-[#00C9C4] mt-0.5 shrink-0" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Button
                asChild
                className="h-11 px-5 rounded-xl text-[15px] font-bold bg-[#0065FF] hover:bg-[#0052CC] text-white shadow-md shadow-[#0065FF]/20 gap-2"
              >
                <a
                  href={DEMO_STORE_PATH}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => trackEvent("open_demo_store", { source: "pillar_cta" })}
                >
                  Probar tienda demo en vivo
                  <ExternalLink className="h-4 w-4" />
                </a>
              </Button>
              <Button
                variant="outline"
                onClick={() => onRequestDemo("Tienda Online con Código QR")}
                className="h-11 px-5 rounded-xl text-[15px] font-bold border-[#0B1F4B]/20 text-[#0B1F4B] hover:bg-[#F1F6FC] gap-2"
              >
                Quiero mi tienda con QR
                <ArrowRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </div>

        {/* ─── PILAR 2: FINANZAS, FIADOS Y PROVEEDORES ─── */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center">
          <div className="lg:col-span-6 space-y-5">
            <Badge className="bg-[#0065FF]/10 text-[#0065FF] hover:bg-[#0065FF]/10 border border-[#0065FF]/25 px-3 py-1 text-xs font-extrabold">
              Finanzas, Créditos y Cuentas por Pagar
            </Badge>
            <h2 className="text-3xl sm:text-4xl font-extrabold text-[#0B1F4B] tracking-tight leading-tight">
              Vender mucho no siempre significa ganar mucho.
            </h2>
            <p className="text-base sm:text-lg text-slate-600 leading-relaxed">
              Conoce cuánto vendes, cuáles son tus gastos,{" "}
              <strong className="text-[#0B1F4B]">quién te debe dinero, a qué proveedor le debes</strong>{" "}
              y cuál es tu ganancia neta real cada día y cada mes.
            </p>
            <ul className="space-y-3 text-[15px] text-slate-700">
              {[
                "Arqueo de caja exacto: separa efectivo en cajón, transferencias, gastos y abonos",
                "Control de fiados: ventas a crédito únicas o mixtas y cobro amigable por WhatsApp",
                "Proveedores y Cuentas por Pagar: aviso de facturas vencidas, próximas y abonos",
                "Cruce automático con transferYA y reporte real de ganancias y gastos",
              ].map((item) => (
                <li key={item} className="flex items-start gap-2.5">
                  <CheckCircle2 className="h-5 w-5 text-[#0065FF] mt-0.5 shrink-0" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
            <div className="pt-1">
              <Button
                variant="outline"
                onClick={() => onRequestDemo("Control Financiero, Fiados y Proveedores")}
                className="h-11 px-5 rounded-xl text-[15px] font-bold border-[#0B1F4B]/20 text-[#0B1F4B] hover:bg-[#F1F6FC] gap-2"
              >
                Descubre cómo controlar tus finanzas
                <ArrowRight className="h-4 w-4" />
              </Button>
            </div>
          </div>

          <div className="lg:col-span-6 space-y-3">
            {/* Selector de capturas reales: P&G vs Proveedores */}
            <div className="inline-flex rounded-xl bg-[#F1F6FC] p-1 border border-slate-200/80">
              <button
                type="button"
                onClick={() => setFinanceTab("pg")}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold transition-all ${
                  financeTab === "pg"
                    ? "bg-[#0B1F4B] text-white shadow-sm"
                    : "text-slate-600 hover:text-[#0B1F4B]"
                }`}
              >
                <TrendingUp className="h-3.5 w-3.5" />
                Ganancias Reales
              </button>
              <button
                type="button"
                onClick={() => setFinanceTab("proveedores")}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold transition-all ${
                  financeTab === "proveedores"
                    ? "bg-[#0B1F4B] text-white shadow-sm"
                    : "text-slate-600 hover:text-[#0B1F4B]"
                }`}
              >
                <Building2 className="h-3.5 w-3.5" />
                Proveedores y Facturas
              </button>
            </div>

            {financeTab === "pg" ? (
              <RealScreenShowcase
                src="/landing/real/captura-finanzas-creditos.webp"
                alt="Captura real de Ventas, Gastos y Ganancia Neta Real en Muvendi"
                title="Ventas, Gastos y Ganancia Neta Real"
                badgeText="Cálculo en vivo"
                caption="Ventas netas menos costo real de inventario, desperdicios y gastos fijos. Sabe exactamente cuánto te queda libre y en qué día cubres tus gastos del mes."
                icon={<TrendingUp className="h-3.5 w-3.5 text-[#00C9C4] shrink-0" />}
                aspectClassName="aspect-[16/9]"
                footer={
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <span className="font-semibold text-slate-600">
                      Ventas · Costo real · Gastos fijos · Punto de equilibrio
                    </span>
                    <span className="font-bold text-emerald-700">Exportable a Excel</span>
                  </div>
                }
              />
            ) : (
              <RealScreenShowcase
                src="/landing/real/captura-proveedores.webp"
                alt="Captura real del módulo de Proveedores y Cuentas por Pagar en Muvendi"
                title="Proveedores y Cuentas por Pagar"
                badgeText="Semáforo de facturas"
                caption="Controla cuánto debes a cada proveedor, fechas de vencimiento, abonos parciales y búsqueda inversa para saber quién te surte cada producto."
                icon={<Building2 className="h-3.5 w-3.5 text-[#00C9C4] shrink-0" />}
                aspectClassName="aspect-[16/9]"
                footer={
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <span className="font-semibold text-slate-600">
                      Directorio por producto · Abonos parciales · Saldos al día
                    </span>
                    <span className="font-bold text-[#0065FF]">Vinculado a Gastos</span>
                  </div>
                }
              />
            )}
          </div>
        </div>

        {/* ─── PILAR 3: INVENTARIO INTELIGENTE ─── */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center">
          <div className="lg:col-span-6 order-2 lg:order-1">
            <RealScreenShowcase
              src="/landing/real/captura-heladeria-recetas.webp"
              alt="Captura real de Inventario Inteligente, Recetas y Ganancias en Muvendi"
              title="Recetas, Insumos e Inventario en Vivo"
              badgeText="Costo real automático"
              caption="Vincula ingredientes, empaques y sabores a cada producto o usa control unitario 1 a 1 con alertas tempranas antes de quedarte sin mercancía."
              icon={<Package className="h-3.5 w-3.5 text-[#00C9C4] shrink-0" />}
              aspectClassName="aspect-[16/9]"
              footer={
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-[#0B1F4B]">
                    <Bell className="h-3.5 w-3.5 text-[#00C9C4] shrink-0" />
                    Historial de entradas y salidas · Alertas de mínimo · Etiquetas
                  </span>
                  <span className="font-bold text-[#0065FF]">Importa desde Excel</span>
                </div>
              }
            />
          </div>

          <div className="lg:col-span-6 order-1 lg:order-2 space-y-5">
            <Badge className="bg-amber-50 text-amber-800 hover:bg-amber-50 border border-amber-200 px-3 py-1 text-xs font-extrabold">
              Inventario Inteligente + Compras + Etiquetas
            </Badge>
            <h2 className="text-3xl sm:text-4xl font-extrabold text-[#0B1F4B] tracking-tight leading-tight">
              Que tu inventario no vuelva a ser una sorpresa.
            </h2>
            <p className="text-base sm:text-lg text-slate-600 leading-relaxed">
              Controla tus productos, ingredientes, empaques y existencias conforme registras tus
              ventas y compras a proveedores, con{" "}
              <strong className="text-[#0B1F4B]">alertas automáticas antes de quedarte sin stock</strong>.
            </p>
            <ul className="space-y-3 text-[15px] text-slate-700">
              {[
                "Stock directo 1 a 1 con bloqueo opcional si no hay unidades para evitar descuadres",
                "Recetas de insumos y empaques calculando el costo real promedio de compra",
                "Búsqueda inversa de proveedores: escribe «lociones» o «sandalias» y sabe quién te surte",
                "Generación e impresión de etiquetas de código de barras (50×25 mm, 32×25 mm, 80 mm y A4)",
              ].map((item) => (
                <li key={item} className="flex items-start gap-2.5">
                  <CheckCircle2 className="h-5 w-5 text-[#00C9C4] mt-0.5 shrink-0" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
            <div className="pt-1">
              <Button
                variant="outline"
                onClick={() => onRequestDemo("Inventario Inteligente y Proveedores")}
                className="h-11 px-5 rounded-xl text-[15px] font-bold border-[#0B1F4B]/20 text-[#0B1F4B] hover:bg-[#F1F6FC] gap-2"
              >
                Conoce el inventario inteligente
                <ArrowRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </div>

        {/* ─── PILAR 4 ESTRELLA: CONEXIÓN NATIVA MUVENDI × TRANSFERYA ─── */}
        <TransferYaShowcase onRequestDemo={onRequestDemo} />

        {/* ─── COMPARACIÓN COMERCIAL: SIN MUVENDI VS. CON MUVENDI ─── */}
        <div className="space-y-8 pt-4">
          <div className="text-center max-w-2xl mx-auto space-y-3">
            <Badge className="bg-[#F1F6FC] text-[#0065FF] hover:bg-[#F1F6FC] border border-[#0065FF]/20 px-3 py-1 text-xs font-extrabold">
              El cambio en tu día a día
            </Badge>
            <h2 className="text-3xl sm:text-4xl font-extrabold text-[#0B1F4B] tracking-tight">
              Así cambia tu negocio desde el primer día.
            </h2>
            <p className="text-base text-slate-600">
              Pasa de anotar a mano y descubrir descuadres en la noche a controlar tus ventas,
              existencias y ganancias en tiempo real.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
            {/* Sin Muvendi */}
            <div className="rounded-3xl border border-rose-200/80 bg-rose-50/40 p-6 sm:p-8 flex flex-col justify-between gap-6">
              <div className="space-y-4">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white border border-rose-200 text-xs font-extrabold text-rose-700">
                  <XCircle className="h-3.5 w-3.5" />
                  Sin Muvendi (cuaderno o Excel suelto)
                </div>
                <h3 className="text-xl sm:text-2xl font-extrabold text-[#0B1F4B]">
                  Mucho trabajo y poca claridad al cerrar el día
                </h3>
                <ul className="space-y-3 text-sm sm:text-[15px] text-slate-700">
                  {[
                    "Anotas ventas en cuaderno o demoras buscando precios en chats.",
                    "Te enteras de que un producto se acabó cuando el cliente ya preguntó por él.",
                    "Vendes bastante pero no sabes cuánto te quedó libre después de costos y gastos.",
                    "Pierdes el rastro de quién te debe fiados o confías en pantallazos de Nequi a ojo.",
                    "Dependes de estar metido todo el día en el local para saber cómo va la caja.",
                  ].map((item) => (
                    <li key={item} className="flex items-start gap-2.5">
                      <XCircle className="h-4 w-4 text-rose-500 mt-1 shrink-0" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <p className="text-xs font-semibold text-rose-700/80 border-t border-rose-200/70 pt-3">
                Cada descuadre o agotado te cuesta más que el plan mensual.
              </p>
            </div>

            {/* Con Muvendi */}
            <div className="rounded-3xl bg-[#0B1F4B] text-white p-6 sm:p-8 flex flex-col justify-between gap-6 shadow-xl shadow-[#0B1F4B]/15 border border-[#0065FF]/40">
              <div className="space-y-4">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#00C9C4]/20 border border-[#00C9C4]/40 text-xs font-extrabold text-[#00C9C4]">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Con Muvendi funcionando en tu local
                </div>
                <h3 className="text-xl sm:text-2xl font-extrabold text-white">
                  Control total en segundos desde cualquier pantalla
                </h3>
                <ul className="space-y-3 text-sm sm:text-[15px] text-slate-200">
                  {[
                    "Cobras en 1 paso con lector de barras, mesas o desde tu Tienda Online con QR.",
                    "El inventario se descuenta solo y te alerta antes de quedarte sin mercancía.",
                    "Ves tu venta, tus gastos, tus facturas a proveedores y tu ganancia real al instante.",
                    "Controlas los fiados con cobro por WhatsApp y verificas transferencias con transferYA.",
                    "Revisas tus cierres de caja y movimientos desde tu celular estés donde estés.",
                  ].map((item) => (
                    <li key={item} className="flex items-start gap-2.5">
                      <CheckCircle2 className="h-4 w-4 text-[#00C9C4] mt-1 shrink-0" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="pt-2 border-t border-white/15 flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs font-semibold text-slate-300">
                  Desde $59.900/mes · Sin permanencia
                </span>
                <Button
                  type="button"
                  onClick={() => onRequestDemo("Comparación Sin Muvendi vs Con Muvendi")}
                  className="h-10 px-5 rounded-xl bg-[#00C9C4] hover:bg-[#00b5b0] text-[#0B1F4B] font-extrabold text-xs sm:text-sm gap-1.5"
                >
                  Quiero dar el salto con Muvendi
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
