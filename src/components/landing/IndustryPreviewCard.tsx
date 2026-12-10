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
import { RealScreenShowcase } from "@/components/landing/RealScreenShowcase";

export type LandingIndustryId = "retail" | "restaurante" | "heladeria" | "mixto";

interface IndustryPreviewCardProps {
  industry: LandingIndustryId;
}

/**
 * Vista demostrativa con capturas reales de Muvendi según la industria elegida.
 * Cada captura es ampliable a pantalla completa en un clic.
 */
export function IndustryPreviewCard({ industry }: IndustryPreviewCardProps) {
  if (industry === "retail") {
    return (
      <RealScreenShowcase
        src="/landing/real/captura-retail-pos.webp"
        alt="Captura real de Caja Rápida Muvendi en Aura Cosméticos con lector de código de barras y stock en vivo"
        title="Caja Rápida (1 Paso) + Stock 1 a 1"
        badgeText="Lector USB activo"
        caption="Escanea códigos de barras con lector láser, consulta el stock en tiempo real por producto y cobra en un solo paso."
        icon={<ScanBarcode className="h-3.5 w-3.5 text-[#00C9C4] shrink-0" />}
        aspectClassName="aspect-[16/9]"
        footer={
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
            <span className="inline-flex items-center gap-1.5 font-semibold text-amber-900">
              <AlertTriangle className="h-3.5 w-3.5 text-amber-600 shrink-0" />
              Bloqueo automático sin stock y alerta en campana
            </span>
            <span className="font-bold text-[#0065FF]">Cobro directo en 1 paso</span>
          </div>
        }
      />
    );
  }

  if (industry === "restaurante") {
    return (
      <RealScreenShowcase
        src="/landing/real/captura-restaurante-mesas.webp"
        alt="Captura real del mapa de salas y mesas en Muvendi mostrando mesas libres y ocupadas en tiempo real"
        title="Salas, Mesas y Comandas Cocina"
        badgeText="Salón en vivo"
        caption="Visualiza al instante qué mesas están libres u ocupadas por salón o terraza, divide cuentas y envía comandas automáticas a cocina."
        icon={<UtensilsCrossed className="h-3.5 w-3.5 text-[#00C9C4] shrink-0" />}
        aspectClassName="aspect-[16/9]"
        footer={
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <span className="inline-flex items-center gap-1.5 font-semibold text-[#0B1F4B]">
              <ChefHat className="h-3.5 w-3.5 text-[#0065FF] shrink-0" />
              Salón Principal, Terraza y cuentas abiertas
            </span>
            <span className="inline-flex items-center gap-1 font-bold text-[#0065FF]">
              <Printer className="h-3 w-3" />
              Comanda térmica 80 mm auto
            </span>
          </div>
        }
      />
    );
  }

  if (industry === "heladeria") {
    return (
      <RealScreenShowcase
        src="/landing/real/captura-heladeria-recetas.webp"
        alt="Captura real de Recetas y Escandallos en Muvendi calculando costo real y margen bruto automático por producto"
        title="Recetas, Insumos y Margen Real (CPP)"
        badgeText="Descuento automático"
        caption="Cada bola de helado, topping, vaso y servilleta se descuenta de tu inventario y calcula tu margen bruto real por receta."
        icon={<IceCreamCone className="h-3.5 w-3.5 text-[#00C9C4] shrink-0" />}
        aspectClassName="aspect-[16/9]"
        footer={
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-800">
              <Bell className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
              Márgenes calculados en vivo + alertas de insumos bajos
            </span>
            <span className="font-bold text-[#0065FF]">73.9% margen prom.</span>
          </div>
        }
      />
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
