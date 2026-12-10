import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Bell,
  BookOpenCheck,
  Building2,
  CheckCircle2,
  MessageCircle,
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
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

interface LandingShowcaseSectionsProps {
  onRequestDemo: (context?: string) => void;
}

/**
 * Fase 2:
 * 1) Tres pilares diferenciales orientados a beneficio real (Tienda QR, Finanzas/Fiados/Proveedores, Inventario Inteligente).
 * 2) Cuadrícula Bento moderna con mini-visualizaciones reales de la interfaz Muvendi.
 */
export function LandingShowcaseSections({ onRequestDemo }: LandingShowcaseSectionsProps) {
  return (
    <section id="funciones" className="py-16 sm:py-24 bg-white">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-20 sm:space-y-24">
        {/* ─── PILAR 1: TIENDA ONLINE CON CÓDIGO QR ─── */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center">
          <div className="lg:col-span-6 order-2 lg:order-1">
            <div className="rounded-3xl border border-slate-200/90 bg-gradient-to-br from-[#F1F6FC] via-white to-[#00C9C4]/10 p-5 sm:p-7 shadow-xl shadow-[#0B1F4B]/5 space-y-4">
              {/* Mockup de tienda móvil marca blanca */}
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
                <div className="sm:col-span-7 rounded-2xl border border-slate-200 bg-white shadow-md overflow-hidden">
                  <div className="bg-[#0B1F4B] text-white px-3.5 py-2.5 flex items-center justify-between">
                    <div>
                      <p className="text-xs font-extrabold">Tu Marca Aquí</p>
                      <p className="text-[10px] text-[#00C9C4]">muvendi.app/t/tu-negocio</p>
                    </div>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-400/20 text-emerald-300">
                      Abierto
                    </span>
                  </div>
                  <div className="p-3 space-y-2">
                    {[
                      { name: "Combo Especial Destacado", price: "$28.000", tag: "Popular" },
                      { name: "Producto Catálogo QR", price: "$42.000", tag: "Disponible" },
                    ].map((p) => (
                      <div
                        key={p.name}
                        className="flex items-center justify-between rounded-xl border border-slate-100 bg-[#F1F6FC]/60 px-2.5 py-2"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-[#0B1F4B] truncate">{p.name}</p>
                          <p className="text-[11px] font-extrabold text-[#0065FF]">{p.price}</p>
                        </div>
                        <span className="w-6 h-6 rounded-full bg-[#0065FF] text-white flex items-center justify-center text-xs font-bold shrink-0">
                          +
                        </span>
                      </div>
                    ))}
                    <div className="rounded-xl bg-[#0065FF] text-white text-center py-2 text-xs font-bold">
                      Hacer pedido · $70.000
                    </div>
                  </div>
                </div>

                {/* Tarjeta QR + Alerta en POS */}
                <div className="sm:col-span-5 space-y-3">
                  <div className="rounded-2xl border border-slate-200 bg-white p-4 text-center space-y-2 shadow-sm">
                    <div className="w-16 h-16 mx-auto rounded-2xl bg-[#0B1F4B] text-[#00C9C4] flex items-center justify-center">
                      <QrCode className="h-9 w-9" />
                    </div>
                    <p className="text-xs font-extrabold text-[#0B1F4B]">Código QR listo</p>
                    <p className="text-[11px] text-slate-500 leading-snug">
                      Compártelo en Instagram, WhatsApp o mesas. Sin comisiones.
                    </p>
                  </div>

                  <div className="rounded-2xl border border-[#00C9C4]/50 bg-white p-3 shadow-sm space-y-1">
                    <div className="flex items-center gap-1.5 text-[11px] font-extrabold text-[#0B1F4B]">
                      <Bell className="h-3.5 w-3.5 text-[#00C9C4]" />
                      Pedido Web #105
                    </div>
                    <p className="text-[11px] text-slate-600">
                      Suena en caja y confirmas por WhatsApp en 1 clic.
                    </p>
                  </div>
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
            <div className="pt-1">
              <Button
                variant="outline"
                onClick={() => onRequestDemo("Tienda Online con Código QR")}
                className="h-11 px-5 rounded-xl text-[15px] font-bold border-[#0065FF]/35 text-[#0065FF] hover:bg-[#F1F6FC] gap-2"
              >
                Conocer una tienda de demostración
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

          <div className="lg:col-span-6">
            <div className="rounded-3xl border border-slate-200/90 bg-gradient-to-br from-[#F1F6FC] via-white to-[#0065FF]/5 p-5 sm:p-7 shadow-xl shadow-[#0B1F4B]/5 space-y-4">
              {/* Mini panel financiero */}
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-2xl bg-[#0B1F4B] text-white p-4 space-y-1">
                  <p className="text-[11px] font-semibold text-slate-300">Utilidad Neta del Mes</p>
                  <p className="text-2xl font-extrabold text-white">$6.420.000</p>
                  <p className="text-[11px] font-bold text-[#00C9C4] flex items-center gap-1">
                    <TrendingUp className="h-3.5 w-3.5" />
                    Margen neto 34% · P&amp;G real
                  </p>
                </div>
                <div className="rounded-2xl bg-white border border-slate-200 p-4 space-y-1 shadow-sm">
                  <p className="text-[11px] font-semibold text-slate-500">Arqueo de Caja Hoy</p>
                  <p className="text-2xl font-extrabold text-[#0B1F4B]">$1.850.000</p>
                  <p className="text-[11px] font-bold text-emerald-700 flex items-center gap-1">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Cuadrado al peso · transferYA
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="rounded-2xl bg-white border border-slate-200 p-3.5 space-y-2 shadow-sm">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-extrabold text-[#0B1F4B] flex items-center gap-1.5">
                      <BookOpenCheck className="h-4 w-4 text-[#0065FF]" />
                      Fiados por cobrar
                    </span>
                    <span className="text-[11px] font-bold text-amber-700">$485.000</span>
                  </div>
                  <div className="flex items-center justify-between text-[11px] bg-[#F1F6FC] rounded-lg px-2.5 py-1.5">
                    <span className="font-semibold text-slate-700">Daniela Castro</span>
                    <span className="font-bold text-emerald-700 flex items-center gap-1">
                      <MessageCircle className="h-3 w-3" /> Cobrar WA
                    </span>
                  </div>
                </div>

                <div className="rounded-2xl bg-white border border-slate-200 p-3.5 space-y-2 shadow-sm">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-extrabold text-[#0B1F4B] flex items-center gap-1.5">
                      <Building2 className="h-4 w-4 text-[#00C9C4]" />
                      Proveedores
                    </span>
                    <span className="text-[11px] font-bold text-rose-600">1 vence pronto</span>
                  </div>
                  <div className="flex items-center justify-between text-[11px] bg-amber-50 rounded-lg px-2.5 py-1.5">
                    <span className="font-semibold text-slate-700 truncate">Dist. Aromas</span>
                    <span className="font-bold text-amber-800 shrink-0">Vence en 3d</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* ─── PILAR 3: INVENTARIO INTELIGENTE ─── */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center">
          <div className="lg:col-span-6 order-2 lg:order-1">
            <div className="rounded-3xl border border-slate-200/90 bg-gradient-to-br from-[#F1F6FC] via-white to-[#00C9C4]/10 p-5 sm:p-7 shadow-xl shadow-[#0B1F4B]/5 space-y-3.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold uppercase tracking-wider text-[#0B1F4B] flex items-center gap-1.5">
                  <Package className="h-4 w-4 text-[#0065FF]" />
                  Kardex, Stock y Proveedores
                </span>
                <span className="px-2.5 py-1 rounded-full bg-[#00C9C4]/15 text-[#0B1F4B] text-[11px] font-extrabold">
                  CPP automático
                </span>
              </div>

              <div className="space-y-2">
                {[
                  {
                    name: "Loción Vainilla 100ml",
                    detail: "Compra Factura #FE-410 (+24 und)",
                    metric: "Stock: 34 und",
                    sub: "Costo CPP: $34.200",
                    tone: "ok",
                  },
                  {
                    name: "Protector Solar SPF50",
                    detail: "Mínimo configurado: 5 und",
                    metric: "Quedan 2 und",
                    sub: "Alerta stock bajo",
                    tone: "low",
                  },
                  {
                    name: "Helado Artesanal (Receta)",
                    detail: "Descuenta gramos, conos y empaques",
                    metric: "Kardex en vivo",
                    sub: "Sin fugas de merma",
                    tone: "blue",
                  },
                ].map((row) => (
                  <div
                    key={row.name}
                    className="rounded-2xl bg-white border border-slate-200/90 px-4 py-3 flex items-center justify-between gap-3 shadow-sm"
                  >
                    <div className="min-w-0">
                      <p className="text-xs sm:text-sm font-bold text-[#0B1F4B] truncate">
                        {row.name}
                      </p>
                      <p className="text-[11px] text-slate-500 truncate">{row.detail}</p>
                    </div>
                    <div className="text-right shrink-0">
                      <span
                        className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                          row.tone === "low"
                            ? "bg-amber-100 text-amber-800"
                            : row.tone === "blue"
                            ? "bg-[#0065FF]/10 text-[#0065FF]"
                            : "bg-emerald-100 text-emerald-800"
                        }`}
                      >
                        {row.metric}
                      </span>
                      <p className="text-[10px] text-slate-500 mt-0.5">{row.sub}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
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
                  Arqueo de caja, transferYA, gastos y rentabilidad P&amp;G real.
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
              <div className="rounded-xl bg-[#F1F6FC] px-3 py-2 flex items-center justify-between text-xs font-bold text-[#0B1F4B]">
                <span className="truncate">/t/tu-negocio</span>
                <QrCode className="h-4 w-4 text-[#0065FF] shrink-0" />
              </div>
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
