import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  ChefHat,
  IceCreamCone,
  Package,
  Printer,
  ScanBarcode,
  SlidersHorizontal,
  UtensilsCrossed,
} from "lucide-react";

export type LandingIndustryId = "retail" | "restaurante" | "heladeria" | "mixto";

interface IndustryPreviewCardProps {
  industry: LandingIndustryId;
}

/**
 * Vista demostrativa realista del módulo principal de Muvendi según la industria elegida.
 * Muestra el aplicativo tangible en lugar de solo texto descriptivo.
 */
export function IndustryPreviewCard({ industry }: IndustryPreviewCardProps) {
  if (industry === "retail") {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white shadow-lg shadow-[#0B1F4B]/5 overflow-hidden">
        <div className="bg-[#0B1F4B] text-white px-4 py-2.5 flex items-center justify-between text-xs">
          <span className="font-bold flex items-center gap-1.5">
            <ScanBarcode className="h-3.5 w-3.5 text-[#00C9C4]" />
            Módulo Caja Rápida + Stock 1 a 1
          </span>
          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#00C9C4]/20 text-[#00C9C4]">
            Lector USB activo
          </span>
        </div>
        <div className="p-4 space-y-3">
          <div className="rounded-xl bg-[#F1F6FC] border border-[#0065FF]/20 px-3 py-2 flex items-center justify-between text-xs">
            <span className="font-mono text-slate-600">7702004003584</span>
            <span className="font-bold text-[#0065FF]">+1 Escaneado</span>
          </div>

          <div className="space-y-2">
            {[
              { name: "Agua Micelar 400ml", sku: "COS-SKN-02", stock: "16 und", price: "$29.000", state: "ok" },
              { name: "Protector Solar SPF50", sku: "COS-SKN-01", stock: "2 und", price: "$52.000", state: "low" },
              { name: "Esponja Beauty Blender", sku: "COS-ACC-01", stock: "Agotado", price: "$14.000", state: "out" },
            ].map((item) => (
              <div
                key={item.sku}
                className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/80 px-3 py-2 text-xs"
              >
                <div className="min-w-0">
                  <p className="font-bold text-[#0B1F4B] truncate">{item.name}</p>
                  <p className="text-[10px] font-mono text-slate-400">{item.sku}</p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      item.state === "out"
                        ? "bg-rose-100 text-rose-700"
                        : item.state === "low"
                        ? "bg-amber-100 text-amber-800"
                        : "bg-emerald-100 text-emerald-800"
                    }`}
                  >
                    {item.stock}
                  </span>
                  <span className="font-extrabold text-[#0B1F4B]">{item.price}</span>
                </div>
              </div>
            ))}
          </div>

          <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 flex items-center gap-2 text-[11px] text-amber-900">
            <AlertTriangle className="h-3.5 w-3.5 text-amber-600 shrink-0" />
            <span>Bloqueo automático sin stock y alerta en campana de inventario.</span>
          </div>
        </div>
      </div>
    );
  }

  if (industry === "restaurante") {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white shadow-lg shadow-[#0B1F4B]/5 overflow-hidden">
        <div className="bg-[#0B1F4B] text-white px-4 py-2.5 flex items-center justify-between text-xs">
          <span className="font-bold flex items-center gap-1.5">
            <UtensilsCrossed className="h-3.5 w-3.5 text-[#00C9C4]" />
            Salas, Mesas y Comandas Cocina
          </span>
          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#00C9C4]/20 text-[#00C9C4]">
            Salón Principal
          </span>
        </div>
        <div className="p-4 space-y-3">
          <div className="grid grid-cols-2 gap-2.5">
            {[
              { table: "Mesa 01", status: "Ocupada", amount: "$68.000", tone: "blue" },
              { table: "Mesa 02", status: "Libre", amount: "Disponible", tone: "emerald" },
              { table: "Mesa 03", status: "En cocina", amount: "$94.500", tone: "amber" },
              { table: "Mesa 04", status: "Cuenta dividida", amount: "$122.000", tone: "navy" },
            ].map((m) => (
              <div
                key={m.table}
                className={`rounded-xl border p-2.5 space-y-1 ${
                  m.tone === "blue"
                    ? "border-[#0065FF]/40 bg-[#F1F6FC]"
                    : m.tone === "amber"
                    ? "border-amber-300 bg-amber-50/60"
                    : m.tone === "navy"
                    ? "border-[#0B1F4B]/30 bg-slate-50"
                    : "border-emerald-200 bg-emerald-50/50"
                }`}
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-extrabold text-[#0B1F4B]">{m.table}</span>
                  <span className="text-[10px] font-bold text-slate-500">{m.status}</span>
                </div>
                <p className="text-xs font-extrabold text-[#0065FF]">{m.amount}</p>
              </div>
            ))}
          </div>

          <div className="rounded-xl bg-[#0B1F4B] text-white px-3 py-2.5 flex items-center justify-between text-xs">
            <span className="flex items-center gap-2 font-semibold">
              <ChefHat className="h-4 w-4 text-[#00C9C4]" />
              Comanda #42 enviada a Cocina
            </span>
            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[#00C9C4]">
              <Printer className="h-3 w-3" />
              80 mm auto
            </span>
          </div>
        </div>
      </div>
    );
  }

  if (industry === "heladeria") {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white shadow-lg shadow-[#0B1F4B]/5 overflow-hidden">
        <div className="bg-[#0B1F4B] text-white px-4 py-2.5 flex items-center justify-between text-xs">
          <span className="font-bold flex items-center gap-1.5">
            <IceCreamCone className="h-3.5 w-3.5 text-[#00C9C4]" />
            Recetas, Insumos y Costo CPP
          </span>
          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#00C9C4]/20 text-[#00C9C4]">
            Descuento automático
          </span>
        </div>
        <div className="p-4 space-y-3">
          <div className="flex items-center justify-between rounded-xl bg-[#F1F6FC] px-3 py-2">
            <div>
              <p className="text-xs font-extrabold text-[#0B1F4B]">Ensalada de Frutas Especial</p>
              <p className="text-[11px] text-slate-500">Precio venta: $16.000 · Costo receta: $5.450</p>
            </div>
            <span className="px-2 py-1 rounded-lg bg-emerald-100 text-emerald-800 text-[11px] font-extrabold">
              66% margen
            </span>
          </div>

          <div className="space-y-1.5 text-xs">
            {[
              { ing: "Helado Artesanal Vainilla", qty: "-2 bolas", stock: "Restan 48" },
              { ing: "Mix Fruta Fresca Picada", qty: "-180 g", stock: "Restan 3.2 kg" },
              { ing: "Vaso Desechable 16oz + Cuchara", qty: "-1 und", stock: "Restan 140" },
            ].map((row) => (
              <div
                key={row.ing}
                className="flex items-center justify-between rounded-lg border border-slate-200/80 px-3 py-1.5"
              >
                <span className="font-semibold text-slate-700 truncate">{row.ing}</span>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="font-bold text-rose-600">{row.qty}</span>
                  <span className="text-[10px] text-slate-400">{row.stock}</span>
                </div>
              </div>
            ))}
          </div>

          <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 flex items-center justify-between text-[11px] text-emerald-900">
            <span className="flex items-center gap-1.5 font-semibold">
              <Bell className="h-3.5 w-3.5 text-emerald-600" />
              Pedido Web #109 recibido con alerta sonora
            </span>
            <span className="font-bold">1 clic WA</span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-slate-200 bg-white shadow-lg shadow-[#0B1F4B]/5 overflow-hidden">
      <div className="bg-[#0B1F4B] text-white px-4 py-2.5 flex items-center justify-between text-xs">
        <span className="font-bold flex items-center gap-1.5">
          <SlidersHorizontal className="h-3.5 w-3.5 text-[#00C9C4]" />
          Interruptores Modulares Muvendi
        </span>
        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#00C9C4]/20 text-[#00C9C4]">
          100% adaptable
        </span>
      </div>
      <div className="p-4 space-y-2">
        {[
          { label: "Caja Rápida + Código de Barras", on: true },
          { label: "Stock Directo 1 a 1 + Recetas", on: true },
          { label: "Tienda Online Marca Blanca (/t/:slug)", on: true },
          { label: "Clientes, Fiados y Proveedores", on: true },
          { label: "Mapa de Mesas y Comandas Cocina", on: false },
        ].map((mod) => (
          <div
            key={mod.label}
            className="flex items-center justify-between rounded-xl border border-slate-200/80 px-3 py-2 text-xs"
          >
            <span className="font-semibold text-[#0B1F4B] flex items-center gap-2">
              <Package className="h-3.5 w-3.5 text-[#0065FF]" />
              {mod.label}
            </span>
            <span
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                mod.on
                  ? "bg-[#00C9C4]/20 text-[#0B1F4B]"
                  : "bg-slate-100 text-slate-500"
              }`}
            >
              {mod.on && <CheckCircle2 className="h-3 w-3 text-[#00C9C4]" />}
              {mod.on ? "Activo" : "Opcional"}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
