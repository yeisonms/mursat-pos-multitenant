import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { CheckCircle2, ExternalLink, MessageCircle, Monitor, Play, Store } from "lucide-react";
import { resolveNicheVideo } from "@/config/videos";
import {
  BUSINESS_NICHES,
  type BusinessNicheFamily,
  type BusinessNicheProfile,
} from "@/data/industries";
import { SAAS_PLANS } from "@/lib/themes";
import { trackEvent } from "@/lib/analytics";
import { NicheIcon } from "@/components/landing/NicheIcon";
import { RealScreenShowcase } from "@/components/landing/RealScreenShowcase";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

interface BusinessNichesDirectoryProps {
  onRequestDemo: (context?: string) => void;
}

function formatCop(amount: number): string {
  return `$${Math.round(amount).toLocaleString("es-CO")}`;
}

/**
 * Selector único de industrias y comercios compatibles con Muvendi:
 * permite elegir tu tipo de negocio una sola vez, ver cómo queda en pantalla real
 * y solicitar demo personalizada o entrar a la página de tu sector (`/pos/:slug`).
 */
export function BusinessNichesDirectory({ onRequestDemo }: BusinessNichesDirectoryProps) {
  const [familyFilter, setFamilyFilter] = useState<"all" | BusinessNicheFamily>("all");
  const [selectedSlug, setSelectedSlug] = useState<string>(BUSINESS_NICHES[0].slug);
  const [mediaTab, setMediaTab] = useState<"screen" | "video">("screen");
  const [isInlineVideoPlaying, setIsInlineVideoPlaying] = useState(false);
  const [posterFailed, setPosterFailed] = useState(false);

  const visibleNiches =
    familyFilter === "all"
      ? BUSINESS_NICHES
      : BUSINESS_NICHES.filter((n) => n.family === familyFilter);

  const activeNiche: BusinessNicheProfile =
    visibleNiches.find((n) => n.slug === selectedSlug) ??
    visibleNiches[0] ??
    BUSINESS_NICHES[0];

  const plan = SAAS_PLANS[activeNiche.recommendedPlan];
  const nicheVideo = resolveNicheVideo(
    activeNiche.slug,
    activeNiche.videoId,
    activeNiche.screenshotSrc
  );

  useEffect(() => {
    setMediaTab("screen");
    setIsInlineVideoPlaying(false);
    setPosterFailed(false);
  }, [activeNiche.slug]);

  const handleSelectNiche = (niche: BusinessNicheProfile) => {
    setSelectedSlug(niche.slug);
    setMediaTab("screen");
    setIsInlineVideoPlaying(false);
    setPosterFailed(false);
    trackEvent("select_business_niche", {
      niche_slug: niche.slug,
      niche_name: niche.name,
    });
  };

  return (
    <div id="comercios" className="space-y-8">
      <div className="text-center max-w-3xl mx-auto space-y-3">
        <Badge className="bg-white text-[#0065FF] hover:bg-white border border-[#0065FF]/20 px-3.5 py-1 text-xs font-extrabold shadow-sm">
          Solo ves lo que tu negocio usa
        </Badge>
        <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[#0B1F4B]">
          ¿Qué tipo de negocio tienes?
        </h2>
        <p className="text-slate-600 text-base sm:text-lg">
          Explora cómo se adapta Muvendi a 12 comercios reales y mira cómo queda en tu operación
          diaria.
        </p>
      </div>

      {/* Filtros por familia operativa */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <p className="text-xs font-extrabold uppercase tracking-wider text-[#0065FF] flex items-center gap-1.5">
          <Store className="h-3.5 w-3.5" />
          Elige tu comercio y pruébalo visualmente
        </p>

        <div className="inline-flex flex-wrap rounded-2xl bg-white border border-slate-200 p-1 shadow-sm self-start sm:self-auto">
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
                      setMediaTab("screen");
                      setIsInlineVideoPlaying(false);
                      setPosterFailed(false);
                    }
                  }
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${active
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
              className={`rounded-2xl border px-3.5 py-3 text-left transition-all flex items-center gap-2.5 ${isSelected
                  ? "bg-[#0B1F4B] text-white border-[#0B1F4B] shadow-md shadow-[#0B1F4B]/15"
                  : "bg-white text-[#0B1F4B] border-slate-200 hover:border-[#0065FF]/50 hover:bg-white"
                }`}
            >
              <span
                className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${isSelected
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
                  className={`text-[10px] mt-0.5 ${isSelected ? "text-[#00C9C4]" : "text-slate-400"
                    }`}
                >
                  {niche.family === "retail" ? "Retail / Mostrador" : "Alimentos / Mesas"}
                </p>
              </div>
            </button>
          );
        })}
      </div>

      {/* Ficha única del comercio seleccionado + captura real del módulo */}
      <div className="rounded-3xl bg-white border border-slate-200/90 p-6 sm:p-8 lg:p-10 shadow-xl shadow-[#0B1F4B]/5 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
        <div className="lg:col-span-6 space-y-5">
          <div className="flex flex-wrap items-center gap-2">
            <Badge className="bg-[#0065FF]/10 text-[#0065FF] hover:bg-[#0065FF]/10 border border-[#0065FF]/20 text-xs font-extrabold">
              <NicheIcon iconKey={activeNiche.iconKey} className="h-3.5 w-3.5 mr-1.5" />
              {activeNiche.name}
            </Badge>
            <span className="text-xs font-bold text-slate-500">
              Sugerido: {plan.name} · Desde {formatCop(plan.suggestedMonthlyCop)}/mes
            </span>
          </div>

          <h3 className="text-2xl sm:text-3xl font-extrabold text-[#0B1F4B] leading-tight">
            {activeNiche.headline}
          </h3>

          <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
            {activeNiche.subheadline}
          </p>

          <ul className="space-y-2.5 text-sm sm:text-[15px] text-slate-700">
            {activeNiche.howMuvendiAdapts.map((item) => (
              <li key={item} className="flex items-start gap-2.5">
                <CheckCircle2 className="h-4 w-4 text-[#00C9C4] mt-1 shrink-0" />
                <span>{item}</span>
              </li>
            ))}
          </ul>

          <div className="flex flex-wrap gap-1.5 pt-1">
            {activeNiche.activeModules.map((mod) => (
              <span
                key={mod}
                className="px-2.5 py-1 rounded-full bg-[#F1F6FC] border border-[#0065FF]/20 text-[11px] font-bold text-[#0B1F4B]"
              >
                {mod}
              </span>
            ))}
          </div>

          <div className="pt-2 flex flex-col sm:flex-row sm:items-center gap-3">
            <Button
              type="button"
              size="lg"
              onClick={() => onRequestDemo(`Muvendi para ${activeNiche.name}`)}
              className="h-11 px-5 rounded-xl text-sm font-bold bg-[#0065FF] hover:bg-[#0052CC] text-white shadow-md shadow-[#0065FF]/20 gap-2 whitespace-nowrap w-full sm:w-auto"
            >
              <MessageCircle className="h-4 w-4 shrink-0" />
              Solicitar demo gratis
            </Button>

            <Link
              to={`/pos/${activeNiche.slug}`}
              aria-label={`Ver página de ${activeNiche.shortName}`}
              className="inline-flex items-center justify-center gap-2 h-11 px-5 rounded-xl border border-[#0B1F4B]/15 bg-[#F1F6FC]/70 hover:bg-[#F1F6FC] text-sm font-bold text-[#0B1F4B] transition-colors whitespace-nowrap w-full sm:w-auto"
            >
              <span>Ver solución completa</span>
              <ExternalLink className="h-3.5 w-3.5 text-[#0065FF] shrink-0" />
            </Link>
          </div>
        </div>

        <div className="lg:col-span-6 space-y-3">
          {nicheVideo.isCustomNicheVideo && (
            <div className="inline-flex rounded-xl bg-[#F1F6FC] p-1 border border-slate-200/80">
              <button
                type="button"
                onClick={() => {
                  setMediaTab("screen");
                  setIsInlineVideoPlaying(false);
                }}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold transition-all ${mediaTab === "screen"
                    ? "bg-[#0B1F4B] text-white shadow-sm"
                    : "text-slate-600 hover:text-[#0B1F4B]"
                  }`}
              >
                <Monitor className="h-3.5 w-3.5" />
                Captura real
              </button>
              <button
                type="button"
                onClick={() => setMediaTab("video")}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold transition-all ${mediaTab === "video"
                    ? "bg-[#0B1F4B] text-white shadow-sm"
                    : "text-slate-600 hover:text-[#0B1F4B]"
                  }`}
              >
                <Play className="h-3.5 w-3.5" />
                Video del sector
              </button>
            </div>
          )}

          {mediaTab === "video" && nicheVideo.isCustomNicheVideo ? (
            <div className="rounded-2xl border border-slate-200/90 bg-[#0B1F4B] shadow-xl overflow-hidden">
              <div className="px-4 py-2.5 bg-[#0B1F4B] text-white flex items-center justify-between text-xs border-b border-white/10">
                <span className="font-bold flex items-center gap-2 truncate">
                  <Play className="h-3.5 w-3.5 text-[#00C9C4] shrink-0" />
                  <span className="truncate">
                    {nicheVideo.title || `Video para ${activeNiche.name}`}
                  </span>
                </span>
                <span className="text-[11px] font-semibold text-[#00C9C4] shrink-0">
                  {nicheVideo.durationLabel || "YouTube"}
                </span>
              </div>

              <div
                className={
                  nicheVideo.aspectRatio === "9:16"
                    ? "relative aspect-[9/16] max-w-[280px] mx-auto bg-[#0B1F4B]"
                    : "relative aspect-[16/9] bg-[#0B1F4B]"
                }
              >
                {isInlineVideoPlaying ? (
                  <iframe
                    className="w-full h-full"
                    src={nicheVideo.embedUrl}
                    title={`Video de Muvendi para ${activeNiche.name}`}
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                    allowFullScreen
                  />
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setIsInlineVideoPlaying(true);
                      trackEvent("play_demo_video", {
                        video_id: nicheVideo.videoId,
                        niche_slug: activeNiche.slug,
                        is_custom_niche_video: true,
                        source: "business_niches_directory",
                      });
                    }}
                    className="group relative w-full h-full block text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00C9C4]"
                    aria-label={`Reproducir video de ${activeNiche.name}`}
                  >
                    <img
                      src={posterFailed ? nicheVideo.fallbackPosterSrc : nicheVideo.posterSrc}
                      onError={() => setPosterFailed(true)}
                      alt={`Vista previa del video de ${activeNiche.name}`}
                      loading="lazy"
                      decoding="async"
                      className="w-full h-full object-cover object-center opacity-80 group-hover:opacity-95 transition-opacity"
                    />
                    <div className="absolute inset-0 bg-[#0B1F4B]/50 flex flex-col items-center justify-center gap-2.5 p-4">
                      <span className="w-14 h-14 rounded-full bg-[#0065FF] group-hover:bg-[#00C9C4] text-white group-hover:text-[#0B1F4B] flex items-center justify-center shadow-2xl transition-all group-hover:scale-110">
                        <Play className="h-6 w-6 fill-current ml-0.5" />
                      </span>
                      <span className="px-3.5 py-1 rounded-full bg-white/95 text-[#0B1F4B] text-xs font-extrabold shadow">
                        Ver video de {activeNiche.shortName}
                      </span>
                    </div>
                  </button>
                )}
              </div>
            </div>
          ) : (
            <RealScreenShowcase
              src={activeNiche.screenshotSrc}
              alt={`Captura real del módulo de ${activeNiche.name} en Muvendi`}
              title={activeNiche.name}
              badgeText="En vivo"
              caption={activeNiche.screenshotCaption}
              icon={<Monitor className="h-3.5 w-3.5 text-[#00C9C4] shrink-0" />}
              aspectClassName="aspect-[16/9]"
              footer={
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="font-semibold text-slate-600 truncate">
                    {activeNiche.screenshotTitle}
                  </span>
                  <span className="font-bold text-[#0065FF] shrink-0">Clic para ampliar</span>
                </div>
              }
            />
          )}
        </div>
      </div>
    </div>
  );
}
