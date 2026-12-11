import { useState } from "react";
import { Link } from "react-router-dom";
import { CheckCircle2, ExternalLink, MessageCircle, Store } from "lucide-react";
import {
  BUSINESS_NICHES,
  type BusinessNicheFamily,
  type BusinessNicheProfile,
} from "@/data/industries";
import { SAAS_PLANS } from "@/lib/themes";
import { trackEvent } from "@/lib/analytics";
import { NicheIcon } from "@/components/landing/NicheIcon";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

interface BusinessNichesDirectoryProps {
  onRequestDemo: (context?: string) => void;
}

function formatCop(amount: number): string {
  return `$${Math.round(amount).toLocaleString("es-CO")}`;
}

/**
 * Fase A: Directorio interactivo de 12 comercios reales compatibles con Muvendi.
 * Permite que cualquier comerciante identifique su negocio en segundos y vea
 * exactamente cómo se adapta el sistema sin prometer módulos inexistentes.
 */
export function BusinessNichesDirectory({ onRequestDemo }: BusinessNichesDirectoryProps) {
  const [familyFilter, setFamilyFilter] = useState<"all" | BusinessNicheFamily>("all");
  const [selectedSlug, setSelectedSlug] = useState<string>(BUSINESS_NICHES[0].slug);

  const visibleNiches =
    familyFilter === "all"
      ? BUSINESS_NICHES
      : BUSINESS_NICHES.filter((n) => n.family === familyFilter);

  const activeNiche: BusinessNicheProfile =
    visibleNiches.find((n) => n.slug === selectedSlug) ??
    visibleNiches[0] ??
    BUSINESS_NICHES[0];

  const plan = SAAS_PLANS[activeNiche.recommendedPlan];

  const handleSelectNiche = (niche: BusinessNicheProfile) => {
    setSelectedSlug(niche.slug);
    trackEvent("select_business_niche", {
      niche_slug: niche.slug,
      niche_name: niche.name,
    });
  };

  return (
    <div id="comercios" className="pt-6 space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <p className="text-xs font-extrabold uppercase tracking-wider text-[#0065FF] flex items-center gap-1.5">
            <Store className="h-3.5 w-3.5" />
            ¿Cuál es tu tipo de negocio?
          </p>
          <h3 className="text-2xl sm:text-3xl font-extrabold text-[#0B1F4B] tracking-tight">
            Explora cómo se adapta Muvendi a 12 comercios reales
          </h3>
        </div>

        {/* Filtros por familia operativa */}
        <div className="inline-flex flex-wrap rounded-2xl bg-white border border-slate-200 p-1 shadow-sm self-start md:self-auto">
          {[
            { id: "all" as const, label: "Todos (12)" },
            { id: "retail" as const, label: "Tiendas y Mostrador (8)" },
            { id: "gastronomia" as const, label: "Gastronomía y Alimentos (4)" },
          ].map((f) => {
            const active = familyFilter === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => {
                  setFamilyFilter(f.id);
                  if (f.id !== "all") {
                    const firstInFamily = BUSINESS_NICHES.find((n) => n.family === f.id);
                    if (firstInFamily && activeNiche.family !== f.id) {
                      setSelectedSlug(firstInFamily.slug);
                    }
                  }
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                  active
                    ? "bg-[#0B1F4B] text-white shadow-sm"
                    : "text-slate-600 hover:text-[#0B1F4B]"
                }`}
              >
                {f.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Cuadrícula compacta de los 12 comercios */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-3">
        {visibleNiches.map((niche) => {
          const isSelected = activeNiche.slug === niche.slug;
          return (
            <button
              key={niche.slug}
              type="button"
              onClick={() => handleSelectNiche(niche)}
              className={`rounded-2xl border px-3.5 py-3 text-left transition-all flex items-center gap-2.5 ${
                isSelected
                  ? "bg-[#0B1F4B] text-white border-[#0B1F4B] shadow-md shadow-[#0B1F4B]/15"
                  : "bg-white text-[#0B1F4B] border-slate-200 hover:border-[#0065FF]/50 hover:bg-white"
              }`}
            >
              <span
                className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                  isSelected
                    ? "bg-[#00C9C4]/20 text-[#00C9C4]"
                    : "bg-[#F1F6FC] text-[#0065FF]"
                }`}
              >
                <NicheIcon iconKey={niche.iconKey} className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <p className="text-xs sm:text-[13px] font-bold leading-tight truncate">
                  {niche.name}
                </p>
                <p
                  className={`text-[10px] mt-0.5 ${
                    isSelected ? "text-[#00C9C4]" : "text-slate-400"
                  }`}
                >
                  {niche.family === "retail" ? "Retail / Mostrador" : "Alimentos / Mesas"}
                </p>
              </div>
            </button>
          );
        })}
      </div>

      {/* Ficha detallada del comercio seleccionado */}
      <div className="rounded-3xl bg-white border border-slate-200/90 p-6 sm:p-8 shadow-lg shadow-[#0B1F4B]/5 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
        <div className="lg:col-span-7 space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <Badge className="bg-[#0065FF]/10 text-[#0065FF] hover:bg-[#0065FF]/10 border border-[#0065FF]/20 text-xs font-extrabold">
              <NicheIcon iconKey={activeNiche.iconKey} className="h-3.5 w-3.5 mr-1.5" />
              {activeNiche.name}
            </Badge>
            <span className="text-xs font-bold text-slate-500">
              Sugerido: {plan.name} · Desde {formatCop(plan.suggestedMonthlyCop)}/mes
            </span>
          </div>

          <h4 className="text-xl sm:text-2xl font-extrabold text-[#0B1F4B] leading-snug">
            {activeNiche.headline}
          </h4>

          <p className="text-sm text-slate-600 leading-relaxed">{activeNiche.subheadline}</p>

          <ul className="space-y-2 text-sm text-slate-700">
            {activeNiche.howMuvendiAdapts.map((item) => (
              <li key={item} className="flex items-start gap-2">
                <CheckCircle2 className="h-4 w-4 text-[#00C9C4] mt-0.5 shrink-0" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="lg:col-span-5 rounded-2xl bg-[#F1F6FC]/80 border border-slate-200/80 p-5 space-y-4">
          <div>
            <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#0B1F4B]">
              Módulos que activamos para tu {activeNiche.shortName}
            </p>
            <div className="flex flex-wrap gap-1.5 mt-2.5">
              {activeNiche.activeModules.map((mod) => (
                <span
                  key={mod}
                  className="px-2.5 py-1 rounded-full bg-white border border-[#0065FF]/20 text-[11px] font-bold text-[#0B1F4B]"
                >
                  {mod}
                </span>
              ))}
            </div>
          </div>

          <div className="pt-2 border-t border-slate-200/80 space-y-2.5">
            <Button
              type="button"
              onClick={() => onRequestDemo(`Muvendi para ${activeNiche.name}`)}
              className="w-full h-11 rounded-xl text-sm font-bold bg-[#0065FF] hover:bg-[#0052CC] text-white shadow-md shadow-[#0065FF]/20 gap-2"
            >
              <MessageCircle className="h-4 w-4" />
              Ver Muvendi para mi {activeNiche.shortName}
            </Button>

            <Link
              to={`/pos/${activeNiche.slug}`}
              className="w-full inline-flex items-center justify-center gap-1.5 h-10 rounded-xl border border-[#0B1F4B]/15 bg-white hover:bg-slate-50 text-xs sm:text-sm font-bold text-[#0B1F4B] transition-colors"
            >
              Ver página completa de {activeNiche.name}
              <ExternalLink className="h-3.5 w-3.5 text-[#0065FF]" />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
