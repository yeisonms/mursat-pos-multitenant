import { useState } from "react";
import { ArrowRight, CheckCircle2, Play, Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { trackEvent } from "@/lib/analytics";

export const DEMO_VIDEO_ID = "cZD_XnHeZKQ";
export const DEMO_VIDEO_URL = `https://youtu.be/${DEMO_VIDEO_ID}`;

interface DemoVideoSectionProps {
  onRequestDemo: (context?: string) => void;
}

/**
 * Sección de demostración en video con carga diferida (Facade pattern):
 * no carga el iframe de YouTube hasta que el usuario hace clic en reproducir,
 * protegiendo la velocidad de carga inicial (LCP) en móviles y escritorio.
 */
export function DemoVideoSection({ onRequestDemo }: DemoVideoSectionProps) {
  const [isPlaying, setIsPlaying] = useState(false);

  const handlePlay = () => {
    setIsPlaying(true);
    trackEvent("play_demo_video", {
      video_id: DEMO_VIDEO_ID,
      duration_seconds: 46,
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
              Muvendi en acción · 46 segundos
            </Badge>
            <h2 className="text-3xl sm:text-4xl font-extrabold text-[#0B1F4B] tracking-tight leading-tight">
              Mira cómo funciona en el día a día.
            </h2>
            <p className="text-base sm:text-lg text-slate-600 leading-relaxed">
              En menos de un minuto descubre cómo vendes más rápido, controlas tu inventario,
              recibes pedidos por QR y revisas tus ganancias reales desde cualquier dispositivo.
            </p>
            <ul className="space-y-2.5 text-sm sm:text-[15px] text-slate-700">
              {[
                "Flujo real de caja, inventario y tienda online",
                "Sin instalaciones complicadas ni servidores propios",
                "Acompañamiento inicial incluido para dejar tu negocio listo",
              ].map((item) => (
                <li key={item} className="flex items-start gap-2.5">
                  <CheckCircle2 className="h-5 w-5 text-[#00C9C4] mt-0.5 shrink-0" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
            <div className="pt-1 flex flex-wrap items-center gap-3">
              <Button
                onClick={() => onRequestDemo("Video Demo Muvendi")}
                className="h-11 px-6 rounded-xl text-[15px] font-bold bg-[#0065FF] hover:bg-[#0052CC] text-white shadow-md shadow-[#0065FF]/20 gap-2"
              >
                Quiero una demo para mi negocio
                <ArrowRight className="h-4 w-4" />
              </Button>
            </div>
          </div>

          {/* Reproductor derecho con Facade */}
          <div className="lg:col-span-7">
            <div className="rounded-3xl border border-slate-200/90 bg-[#0B1F4B] shadow-2xl shadow-[#0B1F4B]/15 overflow-hidden">
              <div className="px-4 py-2.5 bg-[#0B1F4B] text-white flex items-center justify-between text-xs border-b border-white/10">
                <span className="font-bold flex items-center gap-2">
                  <span className="inline-block w-2 h-2 rounded-full bg-[#00C9C4]" />
                  Recorrido rápido · Muvendi POS
                </span>
                <span className="text-[11px] font-semibold text-[#00C9C4]">0:46 min</span>
              </div>

              <div className="relative aspect-video bg-[#0B1F4B]">
                {isPlaying ? (
                  <iframe
                    className="w-full h-full"
                    src={`https://www.youtube-nocookie.com/embed/${DEMO_VIDEO_ID}?autoplay=1&rel=0&modestbranding=1`}
                    title="Muvendi POS — Vende fácil, controla inventario, tienda QR y finanzas"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                    allowFullScreen
                  />
                ) : (
                  <button
                    type="button"
                    onClick={handlePlay}
                    className="group relative w-full h-full block text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00C9C4]"
                    aria-label="Reproducir video demostrativo de Muvendi"
                  >
                    <img
                      src="/landing/real/captura-retail-pos.webp"
                      alt="Vista previa del video demostrativo de Muvendi POS"
                      loading="lazy"
                      decoding="async"
                      className="w-full h-full object-cover object-top opacity-75 group-hover:opacity-90 group-hover:scale-[1.02] transition-all duration-500"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#0B1F4B]/90 via-[#0B1F4B]/35 to-[#0B1F4B]/20" />

                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-4">
                      <span className="w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-[#0065FF] group-hover:bg-[#00C9C4] text-white group-hover:text-[#0B1F4B] flex items-center justify-center shadow-2xl shadow-[#0065FF]/50 transition-all duration-300 group-hover:scale-110">
                        <Play className="h-7 w-7 sm:h-8 sm:w-8 fill-current ml-1" />
                      </span>
                      <span className="px-4 py-1.5 rounded-full bg-white/95 text-[#0B1F4B] text-xs sm:text-sm font-extrabold shadow-md">
                        Ver recorrido en 46 segundos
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
