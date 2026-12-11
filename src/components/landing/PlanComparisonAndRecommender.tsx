import { useState } from "react";
import {
  ArrowRight,
  Check,
  ChevronDown,
  ChevronUp,
  IceCreamCone,
  Minus,
  ScanBarcode,
  Sparkles,
  Store,
  UtensilsCrossed,
} from "lucide-react";
import { SAAS_PLANS, type PlanCode } from "@/lib/themes";
import { trackEvent } from "@/lib/analytics";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

export type RecommenderBusinessType = "retail" | "restaurante" | "heladeria" | "mixto";
export type RecommenderNeedId =
  | "recipes"
  | "online_store"
  | "credits_suppliers"
  | "high_volume";

export interface PlanRecommendationResult {
  planCode: PlanCode;
  reason: string;
}

/**
 * Lógica real de recomendación alineada con las capacidades vigentes de los 3 planes de Muvendi.
 */
export function computeRecommendedPlan(
  businessType: RecommenderBusinessType,
  needs: RecommenderNeedId[]
): PlanRecommendationResult {
  if (needs.includes("high_volume")) {
    return {
      planCode: "empresarial",
      reason:
        "Necesitas usuarios ilimitados, múltiples impresoras por estación o soporte VIP para una operación de alto flujo.",
    };
  }

  const requiresPro =
    businessType === "restaurante" ||
    businessType === "heladeria" ||
    businessType === "mixto" ||
    needs.includes("recipes") ||
    needs.includes("online_store") ||
    needs.includes("credits_suppliers");

  if (requiresPro) {
    return {
      planCode: "pro",
      reason:
        "Incluye hasta 8 usuarios, Tienda Online QR, Recetas/Mesas, Créditos (fiados) y Proveedores por solo $1.000 más al día que el Esencial.",
    };
  }

  return {
    planCode: "emprendedor",
    reason:
      "Ideal para empezar a digitalizar tus ventas con Caja Rápida, lector de código de barras, stock 1 a 1 y reporte real de ganancias hasta 3 usuarios.",
  };
}

interface ComparisonRow {
  feature: string;
  emprendedor: string | boolean;
  pro: string | boolean;
  empresarial: string | boolean;
}

const COMPARISON_ROWS: ComparisonRow[] = [
  {
    feature: "Usuarios y roles incluidos",
    emprendedor: "Hasta 3 usuarios",
    pro: "Hasta 8 usuarios",
    empresarial: "Ilimitados",
  },
  {
    feature: "Dispositivos simultáneos (PC, tablet, celular)",
    emprendedor: "Ilimitados (1 sede)",
    pro: "Ilimitados (1 sede)",
    empresarial: "Ilimitados (multi-estación)",
  },
  {
    feature: "Caja Rápida 1 paso + Lector código de barras",
    emprendedor: true,
    pro: true,
    empresarial: true,
  },
  {
    feature: "Stock directo 1 a 1, alertas y bloqueo sin stock",
    emprendedor: true,
    pro: true,
    empresarial: true,
  },
  {
    feature: "Recetas, insumos, empaques y costo real",
    emprendedor: false,
    pro: true,
    empresarial: true,
  },
  {
    feature: "Salas, mesas, división de cuenta y domicilios",
    emprendedor: false,
    pro: true,
    empresarial: true,
  },
  {
    feature: "Tu Tienda Online con tu logo y Código QR",
    emprendedor: "Activación opcional",
    pro: true,
    empresarial: true,
  },
  {
    feature: "Directorio de clientes e historial",
    emprendedor: true,
    pro: true,
    empresarial: true,
  },
  {
    feature: "Créditos (fiados), abonos y cobro por WhatsApp",
    emprendedor: false,
    pro: true,
    empresarial: true,
  },
  {
    feature: "Proveedores, búsqueda inversa y Cuentas por Pagar",
    emprendedor: false,
    pro: true,
    empresarial: true,
  },
  {
    feature: "Arqueo de caja, gastos y ganancias netas reales",
    emprendedor: true,
    pro: true,
    empresarial: true,
  },
  {
    feature: "Conciliación 1 a 1 Muvendi × transferYA (Nequi / Bancos)",
    emprendedor: "Cuenta aparte",
    pro: "Combo +$20.000/mes",
    empresarial: "Incluido gratis",
  },
  {
    feature: "Auditoría de anulaciones y devoluciones",
    emprendedor: false,
    pro: false,
    empresarial: true,
  },
  {
    feature: "Valorización total de inventario (inversión vs. venta)",
    emprendedor: false,
    pro: "Insumos",
    empresarial: true,
  },
  {
    feature: "Comparativo de arqueos por cajero y turno",
    emprendedor: false,
    pro: false,
    empresarial: true,
  },
  {
    feature: "Impresión térmica 80/58 mm y etiquetas de barras",
    emprendedor: "1 estación",
    pro: "Caja + cocina",
    empresarial: "Múltiples estaciones",
  },
  {
    feature: "Importación y exportación masiva en Excel",
    emprendedor: true,
    pro: true,
    empresarial: "Con carga acompañada",
  },
  {
    feature: "Soporte y acompañamiento humano",
    emprendedor: "WhatsApp horario hábil",
    pro: "Prioritario WhatsApp",
    empresarial: "VIP + seguimiento",
  },
];

const BUSINESS_OPTIONS: {
  id: RecommenderBusinessType;
  label: string;
  icon: typeof Store;
}[] = [
  { id: "retail", label: "Tienda o comercio minorista", icon: ScanBarcode },
  { id: "restaurante", label: "Restaurante o cafetería", icon: UtensilsCrossed },
  { id: "heladeria", label: "Heladería o frutería", icon: IceCreamCone },
  { id: "mixto", label: "Negocio mixto / otro", icon: Store },
];

const NEED_OPTIONS: { id: RecommenderNeedId; label: string }[] = [
  { id: "online_store", label: "Tienda online con código QR y pedidos web" },
  { id: "recipes", label: "Recetas, ingredientes, mesas o comandas de cocina" },
  { id: "credits_suppliers", label: "Créditos (fiados) y Cuentas por Pagar a proveedores" },
  { id: "high_volume", label: "Más de 8 usuarios, múltiples impresoras o alto flujo" },
];

function formatCop(amount: number): string {
  return `$${Math.round(amount).toLocaleString("es-CO")}`;
}

interface Props {
  billingCycle: "monthly" | "quarterly" | "annual";
  onRequestDemo: (planContext: string) => void;
  showComparisonTable?: boolean;
  onToggleComparisonTable?: (next: boolean) => void;
}

export function PlanComparisonAndRecommender({
  billingCycle,
  onRequestDemo,
  showComparisonTable: controlledShowTable,
  onToggleComparisonTable,
}: Props) {
  const [businessType, setBusinessType] = useState<RecommenderBusinessType>("retail");
  const [selectedNeeds, setSelectedNeeds] = useState<RecommenderNeedId[]>([]);
  const [internalShowTable, setInternalShowTable] = useState(false);

  const showComparisonTable = controlledShowTable ?? internalShowTable;
  const setShowComparisonTable = (next: boolean) => {
    if (onToggleComparisonTable) {
      onToggleComparisonTable(next);
    } else {
      setInternalShowTable(next);
    }
  };

  const toggleNeed = (id: RecommenderNeedId) => {
    setSelectedNeeds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const recommendation = computeRecommendedPlan(businessType, selectedNeeds);
  const recommendedPlan = SAAS_PLANS[recommendation.planCode];
  const recommendedMonthly =
    billingCycle === "annual"
      ? Math.round(recommendedPlan.annualCop / 12)
      : billingCycle === "quarterly"
      ? Math.round(recommendedPlan.quarterlyCop / 3)
      : recommendedPlan.suggestedMonthlyCop;

  const businessLabel =
    BUSINESS_OPTIONS.find((b) => b.id === businessType)?.label ?? "Mi negocio";

  const renderCell = (val: string | boolean, highlight = false) => {
    if (val === true) {
      return (
        <span
          className={`inline-flex items-center justify-center w-6 h-6 rounded-full ${
            highlight ? "bg-[#00C9C4]/20 text-[#0B1F4B]" : "bg-emerald-100 text-emerald-700"
          }`}
          aria-label="Incluido"
        >
          <Check className="h-3.5 w-3.5 stroke-[3]" />
        </span>
      );
    }
    if (val === false) {
      return (
        <span
          className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-slate-100 text-slate-400"
          aria-label="No incluido"
        >
          <Minus className="h-3.5 w-3.5" />
        </span>
      );
    }
    return (
      <span className={`text-xs font-semibold ${highlight ? "text-[#0B1F4B]" : "text-slate-700"}`}>
        {val}
      </span>
    );
  };

  return (
    <div className="space-y-10">
      {/* ─── RECOMENDADOR INTERACTIVO DE PLAN ─── */}
      <div
        id="recomendador-plan"
        className="rounded-3xl bg-white border border-slate-200/90 shadow-xl shadow-[#0B1F4B]/5 p-6 sm:p-8 lg:p-10 space-y-6"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <Badge className="bg-[#00C9C4]/15 text-[#0B1F4B] hover:bg-[#00C9C4]/15 border border-[#00C9C4]/40 text-xs font-extrabold">
              <Sparkles className="h-3 w-3 mr-1 text-[#0065FF]" />
              Recomendador rápido
            </Badge>
            <h3 className="text-2xl sm:text-3xl font-extrabold text-[#0B1F4B] tracking-tight">
              Descubre qué plan es ideal para ti
            </h3>
            <p className="text-sm sm:text-base text-slate-600">
              Selecciona tu tipo de negocio y lo que necesitas controlar hoy.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* Preguntas */}
          <div className="lg:col-span-7 space-y-5">
            <div className="space-y-2.5">
              <p className="text-sm font-extrabold text-[#0B1F4B]">
                1. ¿Qué tipo de negocio tienes?
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {BUSINESS_OPTIONS.map((opt) => {
                  const Icon = opt.icon;
                  const active = businessType === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setBusinessType(opt.id);
                        const nextRec = computeRecommendedPlan(opt.id, selectedNeeds);
                        trackEvent("plan_recommender_used", {
                          business_type: opt.id,
                          recommended_plan: nextRec.planCode,
                        });
                      }}
                      className={`flex items-center gap-2.5 rounded-2xl border px-3.5 py-3 text-left text-sm font-bold transition-all ${
                        active
                          ? "border-[#0065FF] bg-[#F1F6FC] text-[#0B1F4B] ring-1 ring-[#0065FF]"
                          : "border-slate-200 bg-white text-slate-700 hover:border-[#0065FF]/40"
                      }`}
                    >
                      <Icon
                        className={`h-4 w-4 shrink-0 ${
                          active ? "text-[#0065FF]" : "text-slate-400"
                        }`}
                      />
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2.5">
              <p className="text-sm font-extrabold text-[#0B1F4B]">
                2. ¿Qué necesitas controlar? (opcional, elige varios)
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {NEED_OPTIONS.map((need) => {
                  const checked = selectedNeeds.includes(need.id);
                  return (
                    <button
                      key={need.id}
                      type="button"
                      onClick={() => toggleNeed(need.id)}
                      className={`flex items-start gap-2.5 rounded-2xl border px-3.5 py-3 text-left text-xs sm:text-sm font-semibold transition-all ${
                        checked
                          ? "border-[#00C9C4] bg-[#00C9C4]/10 text-[#0B1F4B]"
                          : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"
                      }`}
                    >
                      <span
                        className={`mt-0.5 w-4 h-4 rounded flex items-center justify-center shrink-0 border ${
                          checked
                            ? "bg-[#0065FF] border-[#0065FF] text-white"
                            : "border-slate-300 bg-white"
                        }`}
                      >
                        {checked && <Check className="h-3 w-3 stroke-[3]" />}
                      </span>
                      <span className="leading-snug">{need.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Resultado sugerido */}
          <div className="lg:col-span-5 rounded-3xl bg-[#0B1F4B] text-white p-6 flex flex-col justify-between gap-5 shadow-xl">
            <div className="space-y-3">
              <span className="inline-block text-[11px] font-extrabold uppercase tracking-wider px-2.5 py-1 rounded-full bg-[#00C9C4]/20 text-[#00C9C4]">
                Plan sugerido para ti
              </span>
              <div>
                <h4 className="text-2xl font-extrabold text-white">
                  Muvendi {recommendedPlan.name.replace(/^Plan\s+/i, "")}
                </h4>
                <p className="text-xs font-semibold text-sky-200 mt-0.5">
                  {recommendedPlan.subtitle}
                </p>
              </div>
              <div className="flex items-baseline gap-1.5 pt-1">
                <span className="text-4xl font-extrabold text-white">
                  {formatCop(recommendedMonthly)}
                </span>
                <span className="text-sm text-slate-300">COP / mes</span>
              </div>
              <p className="text-sm text-slate-200 leading-relaxed">{recommendation.reason}</p>
            </div>

            <Button
              type="button"
              size="lg"
              onClick={() =>
                onRequestDemo(
                  `${recommendedPlan.name} (Negocio: ${businessLabel})`
                )
              }
              className="w-full h-12 rounded-xl bg-[#0065FF] hover:bg-[#0052CC] text-white font-bold text-sm gap-2 shadow-lg shadow-[#0065FF]/30"
            >
              Solicitar {recommendedPlan.name}
              <ArrowRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </div>

      {/* ─── TABLA COMPARATIVA COMPLETA ─── */}
      <div
        id="comparador-planes"
        className="rounded-3xl bg-white border border-slate-200/90 shadow-sm overflow-hidden"
      >
        <button
          type="button"
          onClick={() => {
            const next = !showComparisonTable;
            setShowComparisonTable(next);
            if (next) {
              trackEvent("view_comparison_table", { billing_cycle: billingCycle });
            }
          }}
          className="w-full px-6 py-4 flex items-center justify-between gap-3 bg-[#F1F6FC]/70 hover:bg-[#F1F6FC] transition-colors text-left"
        >
          <div>
            <h3 className="text-base sm:text-lg font-extrabold text-[#0B1F4B]">
              Comparativa detallada entre planes
            </h3>
            <p className="text-xs sm:text-sm text-slate-600">
              Revisa qué incluye exactamente Esencial, Pro y Empresarial antes de decidir.
            </p>
          </div>
          <span className="inline-flex items-center gap-1 text-xs font-bold text-[#0065FF] shrink-0">
            {showComparisonTable ? "Ocultar tabla" : "Ver tabla"}
            {showComparisonTable ? (
              <ChevronUp className="h-4 w-4" />
            ) : (
              <ChevronDown className="h-4 w-4" />
            )}
          </span>
        </button>

        {showComparisonTable && (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left border-collapse">
              <thead>
                <tr className="border-y border-slate-200 bg-slate-50/80 text-xs uppercase tracking-wider text-slate-500">
                  <th className="py-3.5 px-5 font-extrabold text-[#0B1F4B]">Característica</th>
                  <th className="py-3.5 px-4 text-center font-extrabold text-[#0B1F4B]">
                    Esencial
                    <span className="block text-[11px] font-bold text-slate-500 normal-case mt-0.5">
                      $59.900/mes
                    </span>
                  </th>
                  <th className="py-3.5 px-4 text-center font-extrabold text-[#0065FF] bg-[#F1F6FC]/70">
                    Pro · Recomendado
                    <span className="block text-[11px] font-bold text-[#0B1F4B] normal-case mt-0.5">
                      $89.900/mes
                    </span>
                  </th>
                  <th className="py-3.5 px-4 text-center font-extrabold text-[#0B1F4B]">
                    Empresarial
                    <span className="block text-[11px] font-bold text-slate-500 normal-case mt-0.5">
                      $159.900/mes
                    </span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {COMPARISON_ROWS.map((row) => (
                  <tr key={row.feature} className="hover:bg-slate-50/60">
                    <td className="py-3 px-5 font-medium text-slate-700">{row.feature}</td>
                    <td className="py-3 px-4 text-center">{renderCell(row.emprendedor)}</td>
                    <td className="py-3 px-4 text-center bg-[#F1F6FC]/40">
                      {renderCell(row.pro, true)}
                    </td>
                    <td className="py-3 px-4 text-center">{renderCell(row.empresarial)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
