import { useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Bell,
  BookOpenCheck,
  Building2,
  CheckCircle2,
  ExternalLink,
  Package,
  Printer,
  QrCode,
  ScanBarcode,
  ShieldCheck,
  Smartphone,
  TrendingUp,
  Users,
  Wallet,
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
                "Control de stock automático en tu catálogo online para evitar ventas agotadas",
                "Instalable en el celular de tus clientes como app con la marca de tu negocio",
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
                "Arqueo de caja exacto: separa efectivo en gaveta, transferencias, gastos y abonos",
                "Control de fiados (créditos): ventas a crédito únicas o mixtas y cobro amigable por WhatsApp",
                "Proveedores y Cuentas por Pagar: semáforo de facturas vencidas, próximas y abonos",
                "Conciliación bancaria transferYA y Estado de Resultados (P&G) real automático",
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
                Rentabilidad (P&amp;G)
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
                alt="Captura real del Estado de Resultados P&G y Ganancia Neta Real en Muvendi"
                title="Estado de Resultados (P&G) y Punto de Equilibrio"
                badgeText="Cálculo en vivo"
                caption="Ventas netas menos costo real de inventario, mermas y gastos operativos. Sabe exactamente cuánto te queda libre y en qué día superas tu punto de equilibrio."
                icon={<TrendingUp className="h-3.5 w-3.5 text-[#00C9C4] shrink-0" />}
                aspectClassName="aspect-[16/9]"
                footer={
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <span className="font-semibold text-slate-600">
                      Ventas netas · Costo Kardex · Gastos fijos · Punto de equilibrio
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
              alt="Captura real de Inventario Inteligente, Recetas y Márgenes Brutos en Muvendi"
              title="Recetas, Escandallos e Inventario Inteligente"
              badgeText="CPP automático"
              caption="Vincula ingredientes, empaques y sabores a cada producto o usa stock directo 1 a 1 con alertas tempranas antes de quedarte sin mercancía."
              icon={<Package className="h-3.5 w-3.5 text-[#00C9C4] shrink-0" />}
              aspectClassName="aspect-[16/9]"
              footer={
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-[#0B1F4B]">
                    <Bell className="h-3.5 w-3.5 text-[#00C9C4] shrink-0" />
                    Kardex en vivo · Alertas de mínimo · Etiquetas de barras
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
                "Stock directo 1 a 1 con bloqueo opcional de venta sin stock para evitar descuadres",
                "Recetas de insumos y empaques con cálculo automático de Costo Promedio Ponderado (CPP)",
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

        {/* ─── BENTO GRID MODERNO: TODO TU NEGOCIO CONECTADO ─── */}
        <div className="space-y-10 pt-4">
          <div className="text-center max-w-2xl mx-auto space-y-3">
            <Badge className="bg-[#F1F6FC] text-[#0065FF] hover:bg-[#F1F6FC] border border-[#0065FF]/20 px-3 py-1 text-xs font-extrabold">
              Ecosistema todo en uno
            </Badge>
            <h2 className="text-3xl sm:text-4xl font-extrabold text-[#0B1F4B] tracking-tight">
              Todo tu negocio conectado.
            </h2>
            <p className="text-base text-slate-600">
              Cada módulo conversa entre sí para que tu equipo venda más rápido y tú tengas el
              control real desde cualquier lugar.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
            {/* Bento 1 (Principal 6 cols): Vende en segundos */}
            <div className="md:col-span-6 rounded-3xl border border-slate-200/90 bg-gradient-to-br from-[#0B1F4B] via-[#0F2A63] to-[#0B1F4B] text-white p-6 sm:p-7 flex flex-col justify-between gap-6 shadow-xl shadow-[#0B1F4B]/10">
              <div className="space-y-2">
                <div className="w-11 h-11 rounded-2xl bg-[#00C9C4]/20 text-[#00C9C4] flex items-center justify-center">
                  <ScanBarcode className="h-5 w-5" />
                </div>
                <h3 className="text-xl sm:text-2xl font-extrabold">Vende en segundos.</h3>
                <p className="text-sm sm:text-[15px] text-slate-300 leading-relaxed">
                  Registra productos con lector láser o táctil, aplica descuentos, cobra con pagos
                  mixtos y actualiza tu inventario desde una sola pantalla.
                </p>
              </div>

              <div className="rounded-2xl bg-white/10 border border-white/15 p-3.5 space-y-2 backdrop-blur-sm">
                <div className="flex items-center justify-between text-xs text-slate-200">
                  <span>1× Producto A</span>
                  <span className="font-bold text-white">$15.000</span>
                </div>
                <div className="flex items-center justify-between text-xs text-slate-200">
                  <span>1× Producto B</span>
                  <span className="font-bold text-white">$8.000</span>
                </div>
                <div className="flex items-center justify-between text-xs text-slate-200">
                  <span>1× Producto C</span>
                  <span className="font-bold text-white">$12.000</span>
                </div>
                <div className="pt-2 border-t border-white/15 flex items-center justify-between">
                  <span className="text-base font-extrabold text-white">$35.000</span>
                  <span className="px-3 py-1 rounded-lg bg-[#00C9C4] text-[#0B1F4B] text-xs font-extrabold">
                    Cobrar
                  </span>
                </div>
              </div>
            </div>

            {/* Bento 2 (3 cols): Inventario inteligente */}
            <div className="md:col-span-3 rounded-3xl border border-slate-200/90 bg-[#F1F6FC]/70 p-6 flex flex-col justify-between gap-5 hover:border-[#0065FF]/40 transition-colors">
              <div className="space-y-2">
                <div className="w-11 h-11 rounded-2xl bg-white text-[#0065FF] shadow-sm flex items-center justify-center">
                  <Package className="h-5 w-5" />
                </div>
                <h3 className="text-lg sm:text-xl font-extrabold text-[#0B1F4B]">
                  Inventario inteligente
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Productos, recetas, ingredientes y alertas de stock bajo.
                </p>
              </div>
              <div className="rounded-2xl bg-white border border-slate-200 p-3.5 space-y-1.5">
                <p className="text-3xl font-extrabold text-[#0B1F4B]">324</p>
                <p className="text-xs font-bold text-[#00C9C4] flex items-center gap-1">
                  <CheckCircle2 className="h-3.5 w-3.5" /> En stock activo
                </p>
                <p className="text-[11px] text-amber-700 font-semibold flex items-center gap-1">
                  <AlertTriangle className="h-3 w-3" /> 3 por reponer
                </p>
              </div>
            </div>

            {/* Bento 3 (3 cols): Finanzas claras */}
            <div className="md:col-span-3 rounded-3xl border border-slate-200/90 bg-white p-6 flex flex-col justify-between gap-5 shadow-sm hover:border-[#0065FF]/40 transition-colors">
              <div className="space-y-2">
                <div className="w-11 h-11 rounded-2xl bg-[#0065FF]/10 text-[#0065FF] flex items-center justify-center">
                  <BarChart3 className="h-5 w-5" />
                </div>
                <h3 className="text-lg sm:text-xl font-extrabold text-[#0B1F4B]">
                  Finanzas claras
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Arqueo de caja, gastos, rentabilidad P&amp;G real y conexión transferYA.
                </p>
              </div>
              <div className="space-y-2">
                <div className="flex items-end gap-2 h-14 px-1">
                  <div className="flex-1 bg-slate-200 rounded-t-md h-7" />
                  <div className="flex-1 bg-[#0065FF]/40 rounded-t-md h-10" />
                  <div className="flex-1 bg-[#0065FF] rounded-t-md h-12" />
                  <div className="flex-1 bg-[#00C9C4] rounded-t-md h-14" />
                </div>
                <p className="text-[11px] font-bold text-emerald-700 flex items-center gap-1">
                  <Wallet className="h-3.5 w-3.5" /> Utilidad visible al día
                </p>
              </div>
            </div>

            {/* Bento 4 (4 cols): Tu tienda online */}
            <div className="md:col-span-4 rounded-3xl border border-slate-200/90 bg-white p-6 flex flex-col justify-between gap-4 shadow-sm hover:border-[#00C9C4] transition-colors">
              <div className="space-y-2">
                <div className="w-11 h-11 rounded-2xl bg-[#00C9C4]/15 text-[#0B1F4B] flex items-center justify-center">
                  <Smartphone className="h-5 w-5" />
                </div>
                <h3 className="text-lg sm:text-xl font-extrabold text-[#0B1F4B]">
                  Tu tienda online
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Catálogo web 24/7 con código QR, pedidos directos sin comisión y confirmación por
                  WhatsApp.
                </p>
              </div>
              <a
                href={DEMO_STORE_PATH}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => trackEvent("open_demo_store", { source: "bento_card" })}
                className="rounded-xl bg-[#F1F6FC] hover:bg-[#0065FF]/10 px-3 py-2 flex items-center justify-between text-xs font-bold text-[#0B1F4B] transition-colors"
              >
                <span className="truncate">Probar {DEMO_STORE_PATH}</span>
                <ExternalLink className="h-4 w-4 text-[#0065FF] shrink-0" />
              </a>
            </div>

            {/* Bento 5 (4 cols): Control de fiados y proveedores */}
            <div className="md:col-span-4 rounded-3xl border border-slate-200/90 bg-white p-6 flex flex-col justify-between gap-4 shadow-sm hover:border-[#0065FF]/40 transition-colors">
              <div className="space-y-2">
                <div className="w-11 h-11 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center">
                  <BookOpenCheck className="h-5 w-5" />
                </div>
                <h3 className="text-lg sm:text-xl font-extrabold text-[#0B1F4B]">
                  Fiados y proveedores
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Organiza los créditos de tus clientes y las facturas por pagar a tus proveedores en
                  un solo lugar.
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                <span className="px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200 text-[11px] font-bold text-amber-800">
                  Cobro WhatsApp
                </span>
                <span className="px-2.5 py-1 rounded-full bg-[#F1F6FC] border border-[#0065FF]/20 text-[11px] font-bold text-[#0B1F4B]">
                  Semáforo facturas
                </span>
              </div>
            </div>

            {/* Bento 6 (4 cols): Impresión térmica + Roles y permisos */}
            <div className="md:col-span-4 rounded-3xl border border-slate-200/90 bg-white p-6 flex flex-col justify-between gap-4 shadow-sm hover:border-[#0065FF]/40 transition-colors">
              <div className="space-y-2">
                <div className="w-11 h-11 rounded-2xl bg-slate-100 text-[#0B1F4B] flex items-center justify-center">
                  <Printer className="h-5 w-5" />
                </div>
                <h3 className="text-lg sm:text-xl font-extrabold text-[#0B1F4B]">
                  Impresión y roles de equipo
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Tickets 80/58 mm, comandas, etiquetas de barras y permisos exactos por rol.
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {["Admin", "Cajero", "Mesero", "Domiciliario"].map((roleLabel) => (
                  <span
                    key={roleLabel}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-100 text-[11px] font-bold text-slate-700"
                  >
                    {roleLabel === "Admin" ? (
                      <ShieldCheck className="h-3 w-3 text-[#0065FF]" />
                    ) : (
                      <Users className="h-3 w-3 text-slate-500" />
                    )}
                    {roleLabel}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
