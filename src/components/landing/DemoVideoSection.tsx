import { useEffect, useState } from "react";
import { ArrowRight, CheckCircle2, Play, Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { GENERAL_DEMO_VIDEO_ID, resolveNicheVideo } from "@/config/videos";
import type { BusinessNicheProfile } from "@/data/industries";
import { trackEvent } from "@/lib/analytics";

export const DEMO_VIDEO_ID = GENERAL_DEMO_VIDEO_ID;
export const DEMO_VIDEO_URL = `https://youtu.be/${DEMO_VIDEO_ID}`;

interface DemoVideoSectionProps {
  onRequestDemo: (context?: string) => void;
  niche?: BusinessNicheProfile;
  videoIdOverride?: string;
}

/**
 * Sección de demostración en video con carga diferida (Facade pattern):
 * no carga el iframe de YouTube hasta que el usuario hace clic en reproducir,
 * protegiendo la velocidad de carga inicial (LCP) en móviles y escritorio.
 * Si se pasa `niche`, resuelve automáticamente el video específico del comercio
 * desde `src/config/videos.ts` o usa el video general de Muvendi como respaldo.
 */
export function DemoVideoSection({
  onRequestDemo,
  niche,
  videoIdOverride,
}: DemoVideoSectionProps) {
  const [isPlaying, setIsPlaying] = useState(false);
  const [posterFailed, setPosterFailed] = useState(false);

  const resolved = resolveNicheVideo(
    niche?.slug,
    videoIdOverride ?? niche?.videoId,
    niche?.screenshotSrc
  );

  useEffect(() => {
    setIsPlaying(false);
    setPosterFailed(false);
  }, [resolved.videoId, niche?.slug]);

  const isVertical = resolved.aspectRatio === "9:16";

  const badgeText = niche
    ? resolved.isCustomNicheVideo
      ? `Video para ${niche.shortName}${resolved.durationLabel ? ` · ${resolved.durationLabel}` : ""}`
      : "Muvendi en acción · 46 segundos"
    : "Muvendi en acción · 46 segundos";

  const headingText = niche
    ? resolved.isCustomNicheVideo
      ? resolved.title || `Mira cómo funciona Muvendi en tu ${niche.shortName}.`
      : `Mira cómo funciona Muvendi en el día a día.`
    : "Mira cómo funciona en el día a día.";

  const descriptionText = niche
    ? resolved.isCustomNicheVideo
      ? `Descubre en acción cómo vendes más rápido, controlas el inventario y organizas la operación diaria de tu negocio de ${niche.name.toLowerCase()} desde cualquier dispositivo.`
      : `Recorrido general de Muvendi aplicado a tu ${niche.shortName}: agiliza caja, controla existencias, recibe pedidos por QR y revisa tus ganancias reales desde cualquier dispositivo.`
    : "En menos de un minuto descubre cómo vendes más rápido, controlas tu inventario, recibes pedidos por QR y revisas tus ganancias reales desde cualquier dispositivo.";

  const bullets = niche
    ? niche.howMuvendiAdapts.slice(0, 3)
    : [
        "Flujo real de caja, inventario y tienda online",
        "Sin instalaciones complicadas ni servidores propios",
        "Acompañamiento inicial incluido para dejar tu negocio listo",
      ];

  const ctaLabel = niche
    ? `Quiero demo para mi ${niche.shortName}`
    : "Quiero una demo para mi negocio";
  const ctaContext = niche ? `Video Demo ${niche.name}` : "Video Demo Muvendi";

  const topBarTitle = niche
    ? resolved.isCustomNicheVideo
      ? `Demo para ${niche.shortName}`
      : `Recorrido rápido · ${niche.shortName}`
    : "Recorrido rápido · Muvendi POS";

  const topBarDuration = niche
    ? resolved.isCustomNicheVideo
      ? resolved.durationLabel
        ? `${resolved.durationLabel} min`
        : "Video del sector"
      : "0:46 min"
    : "0:46 min";

  const playPillLabel = niche
    ? resolved.isCustomNicheVideo
      ? resolved.durationLabel
        ? `Ver video (${resolved.durationLabel})`
        : `Ver Muvendi para ${niche.shortName}`
      : "Ver recorrido en 46 segundos"
    : "Ver recorrido en 46 segundos";

  const playAriaLabel = niche
    ? `Reproducir video demostrativo de Muvendi para ${niche.name}`
    : "Reproducir video demostrativo de Muvendi";

  const iframeTitle = niche
    ? `Muvendi POS para ${niche.name}`
    : "Muvendi POS — Vende fácil, controla inventario, tienda QR y finanzas";

  const posterAlt = niche
    ? `Vista previa del video demostrativo de Muvendi para ${niche.name}`
    : "Vista previa del video demostrativo de Muvendi POS";

  const handlePlay = () => {
    setIsPlaying(true);
    trackEvent("play_demo_video", {
      video_id: resolved.videoId,
      is_custom_niche_video: resolved.isCustomNicheVideo,
      ...(niche ? { niche_slug: niche.slug } : { duration_seconds: 46 }),
    });
  };

  return (
    <section
      id="demo-video"
      className="py-16 sm:py-20 bg-white border-b border-slate-200/70"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          {/* Copy izquierdo */}
          <div className="lg:col-span-5 space-y-5">
            <Badge className="bg-[#0065FF]/10 text-[#0065FF] hover:bg-[#0065FF]/10 border border-[#0065FF]/25 px-3 py-1 text-xs font-extrabold">
              <Sparkles className="h-3 w-3 mr-1" />
              {badgeText}
            </Badge>
            <h2 className="text-3xl sm:text-4xl font-extrabold text-[#0B1F4B] tracking-tight leading-tight">
              {headingText}
            </h2>
            <p className="text-base sm:text-lg text-slate-600 leading-relaxed">
              {descriptionText}
            </p>
            <ul className="space-y-2.5 text-sm sm:text-[15px] text-slate-700">
              {bullets.map((item) => (
                <li key={item} className="flex items-start gap-2.5">
                  <CheckCircle2 className="h-5 w-5 text-[#00C9C4] mt-0.5 shrink-0" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
            <div className="pt-1 flex flex-wrap items-center gap-3">
              <Button
                onClick={() => onRequestDemo(ctaContext)}
                className="h-11 px-6 rounded-xl text-[15px] font-bold bg-[#0065FF] hover:bg-[#0052CC] text-white shadow-md shadow-[#0065FF]/20 gap-2"
              >
                {ctaLabel}
                <ArrowRight className="h-4 w-4" />
              </Button>
            </div>
          </div>

          {/* Reproductor derecho con Facade */}
          <div className="lg:col-span-7">
            <div
              className={`rounded-3xl border border-slate-200/90 bg-[#0B1F4B] shadow-2xl shadow-[#0B1F4B]/15 overflow-hidden ${
                isVertical ? "max-w-[340px] mx-auto" : ""
              }`}
            >
              <div className="px-4 py-2.5 bg-[#0B1F4B] text-white flex items-center justify-between text-xs border-b border-white/10">
                <span className="font-bold flex items-center gap-2 truncate">
                  <span className="inline-block w-2 h-2 rounded-full bg-[#00C9C4] shrink-0" />
                  <span className="truncate">{topBarTitle}</span>
                </span>
                <span className="text-[11px] font-semibold text-[#00C9C4] shrink-0">
                  {topBarDuration}
                </span>
              </div>

              <div
                className={`relative bg-[#0B1F4B] ${
                  isVertical ? "aspect-[9/16]" : "aspect-video"
                }`}
              >
                {isPlaying ? (
                  <iframe
                    className="w-full h-full"
                    src={resolved.embedUrl}
                    title={iframeTitle}
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                    allowFullScreen
                  />
                ) : (
                  <button
                    type="button"
                    onClick={handlePlay}
                    className="group relative w-full h-full block text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00C9C4]"
                    aria-label={playAriaLabel}
                  >
                    <img
                      src={posterFailed ? resolved.fallbackPosterSrc : resolved.posterSrc}
                      onError={() => setPosterFailed(true)}
                      alt={posterAlt}
                      loading="lazy"
                      decoding="async"
                      className="w-full h-full object-cover object-top opacity-75 group-hover:opacity-90 group-hover:scale-[1.02] transition-all duration-500"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#0B1F4B]/90 via-[#0B1F4B]/35 to-[#0B1F4B]/20" />

                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-4">
                      <span className="w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-[#0065FF] group-hover:bg-[#00C9C4] text-white group-hover:text-[#0B1F4B] flex items-center justify-center shadow-2xl shadow-[#0065FF]/50 transition-all duration-300 group-hover:scale-110">
                        <Play className="h-7 w-7 sm:h-8 sm:w-8 fill-current ml-1" />
                      </span>
                      <span className="px-4 py-1.5 rounded-full bg-white/95 text-[#0B1F4B] text-xs sm:text-sm font-extrabold shadow-md text-center">
                        {playPillLabel}
                      </span>
                    </div>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
