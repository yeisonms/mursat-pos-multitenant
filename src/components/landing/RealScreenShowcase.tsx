import { useState, type ReactNode } from "react";
import { Maximize2, Sparkles } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { trackEvent } from "@/lib/analytics";

interface RealScreenShowcaseProps {
  src: string;
  alt: string;
  title: string;
  badgeText?: string;
  caption?: string;
  icon?: ReactNode;
  footer?: ReactNode;
  aspectClassName?: string;
}

/**
 * Marco limpio estilo SaaS para exhibir capturas reales de Muvendi
 * con vista ampliable (lightbox) al hacer clic y carga diferida optimizada.
 */
export function RealScreenShowcase({
  src,
  alt,
  title,
  badgeText = "Captura real",
  caption,
  icon,
  footer,
  aspectClassName = "aspect-[16/10]",
}: RealScreenShowcaseProps) {
  const [zoomOpen, setZoomOpen] = useState(false);

  const handleOpenZoom = () => {
    setZoomOpen(true);
    trackEvent("view_real_screenshot", { screen_title: title });
  };

  return (
    <>
      <div className="rounded-2xl border border-slate-200/90 bg-white shadow-xl shadow-[#0B1F4B]/10 overflow-hidden group">
        {/* Cabecera estilo ventana de producto Muvendi */}
        <div className="bg-[#0B1F4B] text-white px-4 py-2.5 flex items-center justify-between gap-2 text-xs">
          <span className="font-bold flex items-center gap-2 min-w-0 truncate">
            {icon}
            <span className="truncate">{title}</span>
          </span>
          <div className="flex items-center gap-2 shrink-0">
            <span className="hidden sm:inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#00C9C4]/20 text-[#00C9C4]">
              <Sparkles className="h-2.5 w-2.5" />
              {badgeText}
            </span>
            <button
              type="button"
              onClick={handleOpenZoom}
              className="inline-flex items-center gap-1 rounded-md bg-white/10 hover:bg-white/20 px-2 py-1 text-[10px] font-bold text-white transition-colors"
              aria-label={`Ampliar captura: ${title}`}
            >
              <Maximize2 className="h-3 w-3" />
              Ampliar
            </button>
          </div>
        </div>

        {/* Imagen real clicable para ampliar */}
        <button
          type="button"
          onClick={handleOpenZoom}
          className={`relative block w-full ${aspectClassName} bg-[#F1F6FC] overflow-hidden text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0065FF]`}
          aria-label={`Ver en pantalla completa: ${title}`}
        >
          <img
            src={src}
            alt={alt}
            loading="lazy"
            decoding="async"
            className="w-full h-full object-cover object-top transition-transform duration-500 group-hover:scale-[1.015]"
          />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-[#0B1F4B]/20 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
          <span className="pointer-events-none absolute bottom-3 right-3 inline-flex items-center gap-1.5 rounded-full bg-[#0B1F4B]/90 text-white px-3 py-1 text-[11px] font-bold opacity-0 group-hover:opacity-100 transition-opacity shadow-md">
            <Maximize2 className="h-3 w-3 text-[#00C9C4]" />
            Clic para ampliar
          </span>
        </button>

        {/* Pie informativo opcional */}
        {footer && (
          <div className="border-t border-slate-100 bg-white px-4 py-2.5">{footer}</div>
        )}
      </div>

      {/* Lightbox de alta resolución */}
      <Dialog open={zoomOpen} onOpenChange={setZoomOpen}>
        <DialogContent className="max-w-5xl w-[95vw] p-4 sm:p-6 bg-white">
          <DialogHeader>
            <DialogTitle className="text-[#0B1F4B] flex items-center gap-2 text-base sm:text-lg">
              {icon}
              {title}
            </DialogTitle>
            {caption && (
              <DialogDescription className="text-slate-600 text-xs sm:text-sm">
                {caption}
              </DialogDescription>
            )}
          </DialogHeader>
          <div className="mt-2 rounded-xl border border-slate-200 bg-[#F1F6FC] overflow-hidden max-h-[75vh] overflow-y-auto">
            <img
              src={src}
              alt={alt}
              className="w-full h-auto block"
            />
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
