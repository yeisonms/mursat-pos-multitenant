import { useState } from "react";
import {
  CheckCircle2,
  Minus,
  Plus,
  RotateCcw,
  ScanBarcode,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import { BRAND } from "@/config/brand";
import { trackEvent } from "@/lib/analytics";
import { Button } from "@/components/ui/button";

interface DemoProduct {
  id: string;
  sku: string;
  name: string;
  price: number;
  stock: number;
}

const INITIAL_PRODUCTS: DemoProduct[] = [
  { id: "p1", sku: "COS-SKN-01", name: "Protector Solar SPF50", price: 52000, stock: 8 },
  { id: "p2", sku: "COS-LAB-02", name: "Labial Gloss Nude", price: 24000, stock: 14 },
  { id: "p3", sku: "COS-SKN-03", name: "Sérum Vitamina C", price: 56000, stock: 10 },
  { id: "p4", sku: "COS-FAC-04", name: "Agua Micelar 400ml", price: 29000, stock: 6 },
];

type DemoPayMethod = "Efectivo" | "Nequi" | "Crédito";

function formatCop(value: number): string {
  return `$${Math.round(value).toLocaleString("es-CO")}`;
}

/**
 * Simulador interactivo real de Caja Rápida Muvendi para el Hero de la landing.
 * Permite al visitante agregar/escanear productos, cobrar y ver el stock y las ventas
 * actualizarse en tiempo real sin salir de la pantalla principal.
 */
export function HeroPosDemo() {
  const [products, setProducts] = useState<DemoProduct[]>(INITIAL_PRODUCTS);
  const [cart, setCart] = useState<Record<string, number>>({ p1: 1, p2: 1 });
  const [payMethod, setPayMethod] = useState<DemoPayMethod>("Nequi");
  const [salesToday, setSalesToday] = useState(1480000);
  const [lastOrderNumber, setLastOrderNumber] = useState(1047);
  const [lastSaleFeedback, setLastSaleFeedback] = useState<{
    orderNumber: number;
    total: number;
    method: DemoPayMethod;
    units: number;
  } | null>(null);
  const [scannedId, setScannedId] = useState<string | null>(null);

  const cartEntries = products
    .filter((p) => (cart[p.id] || 0) > 0)
    .map((p) => ({ product: p, qty: cart[p.id] || 0 }));

  const cartTotal = cartEntries.reduce((sum, e) => sum + e.product.price * e.qty, 0);
  const cartUnits = cartEntries.reduce((sum, e) => sum + e.qty, 0);

  const addUnit = (productId: string) => {
    const prod = products.find((p) => p.id === productId);
    if (!prod) return;
    const current = cart[productId] || 0;
    if (current >= prod.stock) return;
    setLastSaleFeedback(null);
    setCart((prev) => ({ ...prev, [productId]: current + 1 }));
    setScannedId(productId);
    setTimeout(() => setScannedId((cur) => (cur === productId ? null : cur)), 450);
  };

  const removeUnit = (productId: string) => {
    const current = cart[productId] || 0;
    if (current <= 0) return;
    setCart((prev) => {
      const next = { ...prev };
      if (current === 1) delete next[productId];
      else next[productId] = current - 1;
      return next;
    });
  };

  const handleQuickScan = () => {
    const available = products.filter((p) => (cart[p.id] || 0) < p.stock);
    if (available.length === 0) return;
    const nextProd = available[cartUnits % available.length] ?? available[0];
    addUnit(nextProd.id);
  };

  const handleCheckout = () => {
    if (cartEntries.length === 0) return;
    const soldTotal = cartTotal;
    const soldUnits = cartUnits;
    const nextNumber = lastOrderNumber + 1;

    setProducts((prev) =>
      prev.map((p) => {
        const soldQty = cart[p.id] || 0;
        return soldQty > 0 ? { ...p, stock: Math.max(0, p.stock - soldQty) } : p;
      })
    );
    setSalesToday((prev) => prev + soldTotal);
    setLastOrderNumber(nextNumber);
    setCart({});
    setLastSaleFeedback({
      orderNumber: nextNumber,
      total: soldTotal,
      method: payMethod,
      units: soldUnits,
    });
    trackEvent("demo_pos_checkout", {
      total_cop: soldTotal,
      units: soldUnits,
      payment_method: payMethod,
    });
  };

  const handleResetDemo = () => {
    setProducts(INITIAL_PRODUCTS);
    setCart({ p1: 1, p2: 1 });
    setSalesToday(1480000);
    setLastOrderNumber(1047);
    setLastSaleFeedback(null);
  };

  return (
    <div className="relative">
      {/* Halo de marca azul eléctrico + turquesa */}
      <div className="absolute -inset-3 rounded-[2rem] bg-gradient-to-tr from-[#0065FF]/15 via-[#00C9C4]/15 to-[#0B1F4B]/10 blur-2xl pointer-events-none" />

      {/* Marco tipo aplicación Muvendi */}
      <div className="relative rounded-3xl border border-[#0B1F4B]/12 bg-white shadow-2xl shadow-[#0B1F4B]/12 overflow-hidden">
        {/* Barra superior de la app */}
        <div className="bg-[#0B1F4B] px-4 py-3 flex items-center justify-between gap-3 text-white">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-7 h-7 rounded-lg bg-white p-1 flex items-center justify-center shrink-0">
              <img
                src={BRAND.assets.logoMark}
                alt={BRAND.productName}
                className="w-full h-full object-contain"
              />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-extrabold tracking-tight truncate">
                Caja Rápida · Tienda Demo
              </p>
              <p className="text-[10px] text-[#00C9C4] font-semibold flex items-center gap-1">
                <span className="inline-block w-1.5 h-1.5 rounded-full bg-[#00C9C4] animate-pulse" />
                Stock y arqueo en tiempo real
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="hidden sm:flex items-center gap-1.5 rounded-xl bg-white/10 border border-white/15 px-2.5 py-1">
              <TrendingUp className="h-3.5 w-3.5 text-[#00C9C4]" />
              <span className="text-[11px] font-bold">
                Hoy: {formatCop(salesToday)}
              </span>
            </div>
            <button
              type="button"
              onClick={handleResetDemo}
              title="Reiniciar demo"
              aria-label="Reiniciar demostración"
              className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Barra simulada de lector de código de barras */}
        <div className="px-4 py-2.5 bg-[#F1F6FC] border-b border-slate-200/80 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs text-slate-500 min-w-0">
            <ScanBarcode className="h-4 w-4 text-[#0065FF] shrink-0" />
            <span className="truncate font-medium">
              Toca un producto o prueba el lector láser...
            </span>
          </div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={handleQuickScan}
            className="h-7 px-2.5 rounded-lg text-[11px] font-bold border-[#0065FF]/30 bg-white text-[#0065FF] hover:bg-[#0065FF] hover:text-white shrink-0 gap-1"
          >
            <ScanBarcode className="h-3.5 w-3.5" />
            Escanear +1
          </Button>
        </div>

        {/* Cuerpo del POS interactivo */}
        <div className="p-4 grid grid-cols-1 sm:grid-cols-12 gap-3.5 bg-white">
          {/* Productos con stock en vivo */}
          <div className="sm:col-span-7 grid grid-cols-2 gap-2.5">
            {products.map((prod) => {
              const inCart = cart[prod.id] || 0;
              const remaining = prod.stock - inCart;
              const isJustScanned = scannedId === prod.id;
              const isOut = remaining <= 0;

              return (
                <button
                  key={prod.id}
                  type="button"
                  onClick={() => addUnit(prod.id)}
                  disabled={isOut}
                  className={`relative rounded-2xl border p-3 text-left transition-all flex flex-col justify-between gap-1.5 ${
                    isJustScanned
                      ? "border-[#00C9C4] bg-[#00C9C4]/10 ring-2 ring-[#00C9C4]/40 scale-[0.99]"
                      : isOut
                      ? "border-slate-200 bg-slate-50 opacity-55 cursor-not-allowed"
                      : "border-slate-200/90 bg-white hover:border-[#0065FF] hover:shadow-md hover:shadow-[#0065FF]/10"
                  }`}
                >
                  <div className="flex items-center justify-between gap-1 w-full">
                    <span className="text-[10px] font-mono text-slate-400 truncate">
                      {prod.sku}
                    </span>
                    <span
                      className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${
                        prod.stock <= 2
                          ? "bg-amber-100 text-amber-800"
                          : "bg-[#00C9C4]/15 text-[#0B1F4B]"
                      }`}
                    >
                      Stock: {prod.stock}
                    </span>
                  </div>

                  <p className="text-xs font-bold text-[#0B1F4B] leading-snug line-clamp-2">
                    {prod.name}
                  </p>

                  <div className="flex items-center justify-between pt-0.5">
                    <span className="text-xs font-extrabold text-[#0065FF]">
                      {formatCop(prod.price)}
                    </span>
                    {inCart > 0 && (
                      <span className="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full bg-[#0065FF] text-white text-[10px] font-extrabold">
                        {inCart}
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Ticket / Cobro en vivo */}
          <div className="sm:col-span-5 rounded-2xl border border-slate-200 bg-[#F1F6FC]/70 p-3 flex flex-col justify-between gap-3">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#0B1F4B]">
                  Venta #{lastOrderNumber + 1}
                </span>
                <span className="text-[11px] font-semibold text-slate-500">
                  {cartUnits} {cartUnits === 1 ? "und" : "unds"}
                </span>
              </div>

              {lastSaleFeedback ? (
                <div className="rounded-xl border border-[#00C9C4]/50 bg-white p-3 text-center space-y-1.5">
                  <CheckCircle2 className="h-6 w-6 text-[#00C9C4] mx-auto" />
                  <p className="text-xs font-extrabold text-[#0B1F4B]">
                    Venta #{lastSaleFeedback.orderNumber} cobrada
                  </p>
                  <p className="text-[11px] text-slate-600 leading-snug">
                    {formatCop(lastSaleFeedback.total)} por{" "}
                    <strong>{lastSaleFeedback.method}</strong> · Se descontaron{" "}
                    <strong>{lastSaleFeedback.units}</strong> und del stock.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setLastSaleFeedback(null);
                      addUnit("p3");
                    }}
                    className="text-[11px] font-bold text-[#0065FF] hover:underline pt-0.5"
                  >
                    + Hacer otra venta de prueba
                  </button>
                </div>
              ) : cartEntries.length === 0 ? (
                <p className="text-xs text-slate-500 text-center py-4">
                  Toca cualquier producto para iniciar una venta.
                </p>
              ) : (
                <div className="space-y-1.5 max-h-[124px] overflow-y-auto pr-0.5">
                  {cartEntries.map(({ product, qty }) => (
                    <div
                      key={product.id}
                      className="flex items-center justify-between gap-1.5 rounded-xl bg-white px-2 py-1.5 border border-slate-200/70"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-[11px] font-bold text-[#0B1F4B] truncate">
                          {product.name}
                        </p>
                        <p className="text-[10px] font-semibold text-slate-500">
                          {formatCop(product.price * qty)}
                        </p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => removeUnit(product.id)}
                          aria-label={`Quitar ${product.name}`}
                          className="w-5 h-5 rounded-md border border-slate-200 flex items-center justify-center text-slate-600 hover:bg-slate-100"
                        >
                          <Minus className="h-2.5 w-2.5" />
                        </button>
                        <span className="text-[11px] font-extrabold w-4 text-center text-[#0B1F4B]">
                          {qty}
                        </span>
                        <button
                          type="button"
                          onClick={() => addUnit(product.id)}
                          aria-label={`Agregar ${product.name}`}
                          className="w-5 h-5 rounded-md border border-slate-200 flex items-center justify-center text-slate-600 hover:bg-slate-100"
                        >
                          <Plus className="h-2.5 w-2.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Medios de pago + Total + Cobrar */}
            <div className="space-y-2 pt-2 border-t border-slate-200/80">
              <div className="grid grid-cols-3 gap-1">
                {(["Efectivo", "Nequi", "Crédito"] as DemoPayMethod[]).map((method) => (
                  <button
                    key={method}
                    type="button"
                    onClick={() => setPayMethod(method)}
                    className={`py-1 rounded-lg text-[10px] font-bold transition-all ${
                      payMethod === method
                        ? "bg-[#0B1F4B] text-white"
                        : "bg-white text-slate-600 border border-slate-200 hover:border-[#0065FF]/50"
                    }`}
                  >
                    {method}
                  </button>
                ))}
              </div>

              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-600">Total</span>
                <span className="text-base font-extrabold text-[#0B1F4B]">
                  {formatCop(cartTotal)}
                </span>
              </div>

              <Button
                type="button"
                size="sm"
                onClick={handleCheckout}
                disabled={cartEntries.length === 0}
                className="w-full h-9 rounded-xl text-xs font-extrabold bg-[#0065FF] hover:bg-[#0052CC] text-white shadow-md shadow-[#0065FF]/25"
              >
                Cobrar venta
              </Button>
            </div>
          </div>
        </div>

        {/* Pie informativo del simulador */}
        <div className="px-4 py-2 bg-[#F1F6FC]/60 border-t border-slate-200/70 flex items-center justify-between gap-2 text-[11px] text-slate-600">
          <span className="flex items-center gap-1.5 font-medium">
            <Sparkles className="h-3.5 w-3.5 text-[#00C9C4] shrink-0" />
            Prueba interactiva: cobra una venta y mira cómo baja el stock automáticamente.
          </span>
        </div>
      </div>
    </div>
  );
}
