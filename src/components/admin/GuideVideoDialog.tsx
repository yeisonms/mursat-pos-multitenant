import { useState, type ComponentProps } from "react";
import { useNavigate } from "react-router-dom";
import {
  Play,
  PlayCircle,
  ExternalLink,
  BookOpen,
  Clock,
  CheckCircle2,
  VideoOff,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { resolveGuideVideo, type GuideVideoTopicId } from "@/config/guideVideos";

interface GuideVideoDialogProps {
  topicId: GuideVideoTopicId;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function GuideVideoDialog({
  topicId,
  open,
  onOpenChange,
}: GuideVideoDialogProps) {
  const navigate = useNavigate();
  const [playing, setPlaying] = useState(false);
  const resolved = resolveGuideVideo(topicId);
  const { config } = resolved;

  const handleOpenChange = (next: boolean) => {
    if (!next) setPlaying(false);
    onOpenChange(next);
  };

  const handleGoToFullGuide = () => {
    handleOpenChange(false);
    navigate(`/admin/guia#${config.guideAnchor}`);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-2xl max-h-[92vh] flex flex-col rounded-2xl">
        <DialogHeader>
          <div className="flex flex-wrap items-center gap-2 mb-1">
            <Badge variant="secondary" className="text-[11px] gap-1 bg-pastel-pink/70 text-primary">
              <PlayCircle className="h-3 w-3" />
              Cápsula de capacitación
            </Badge>
            <Badge variant="outline" className="text-[11px] gap-1">
              <Clock className="h-3 w-3" />
              {config.durationLabel}
            </Badge>
          </div>
          <DialogTitle className="font-headline text-lg sm:text-xl text-foreground">
            {config.title}
          </DialogTitle>
          <DialogDescription>{config.summary}</DialogDescription>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto space-y-4 py-1 pr-1">
          {resolved.hasVideo ? (
            <div className="space-y-2">
              <div className="relative w-full aspect-video rounded-xl overflow-hidden border border-border bg-black">
                {playing ? (
                  <iframe
                    src={resolved.embedUrl}
                    title={config.title}
                    className="w-full h-full"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                  />
                ) : (
                  <button
                    type="button"
                    onClick={() => setPlaying(true)}
                    className="group relative w-full h-full flex items-center justify-center focus:outline-none"
                    aria-label={`Reproducir video: ${config.title}`}
                  >
                    <img
                      src={resolved.posterSrc}
                      alt={config.title}
                      className="w-full h-full object-cover opacity-90 group-hover:opacity-100 transition-opacity"
                    />
                    <div className="absolute inset-0 bg-black/30 group-hover:bg-black/20 transition-colors flex items-center justify-center">
                      <span className="w-16 h-16 rounded-full bg-primary text-primary-foreground flex items-center justify-center shadow-lg group-hover:scale-105 transition-transform">
                        <Play className="h-7 w-7 fill-current ml-0.5" />
                      </span>
                    </div>
                  </button>
                )}
              </div>
              <div className="flex justify-end">
                <a
                  href={resolved.youtubeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs text-primary hover:underline font-medium"
                >
                  Abrir video en YouTube
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-amber-300 bg-amber-50/70 p-4 flex items-start gap-3 text-xs text-amber-900">
              <VideoOff className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">Video tutorial en preparación</p>
                <p className="text-amber-800/90 mt-0.5 leading-relaxed">
                  Mientras publicamos el video de este módulo, puedes completar la configuración
                  siguiendo los pasos rápidos de abajo o abriendo la guía completa.
                </p>
              </div>
            </div>
          )}

          <div className="rounded-xl border border-border/60 bg-secondary/25 p-4 space-y-2.5">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
              Resumen paso a paso
            </p>
            <ol className="space-y-2">
              {config.quickSteps.map((step, i) => (
                <li key={i} className="flex items-start gap-2.5 text-xs sm:text-sm text-foreground">
                  <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-primary/10 text-primary text-[11px] font-bold shrink-0 mt-0.5">
                    {i + 1}
                  </span>
                  <span className="leading-relaxed">{step}</span>
                </li>
              ))}
            </ol>
          </div>
        </div>

        <DialogFooter className="gap-2 sm:gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={handleGoToFullGuide}
            className="rounded-xl gap-1.5"
          >
            <BookOpen className="h-4 w-4" />
            Abrir guía completa
          </Button>
          <Button
            type="button"
            onClick={() => handleOpenChange(false)}
            className="rounded-xl"
          >
            Entendido
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

interface GuideVideoButtonProps {
  topicId: GuideVideoTopicId;
  label?: string;
  variant?: ComponentProps<typeof Button>["variant"];
  size?: ComponentProps<typeof Button>["size"];
  className?: string;
}

export function GuideVideoButton({
  topicId,
  label,
  variant = "outline",
  size = "sm",
  className = "",
}: GuideVideoButtonProps) {
  const [open, setOpen] = useState(false);
  const resolved = resolveGuideVideo(topicId);
  const resolvedLabel =
    label ?? (resolved.hasVideo ? `Ver video (${resolved.config.durationLabel})` : "Guía rápida");

  return (
    <>
      <Button
        type="button"
        variant={variant}
        size={size}
        onClick={() => setOpen(true)}
        className={`gap-1.5 ${className}`}
        title={resolved.config.title}
      >
        <PlayCircle className="h-3.5 w-3.5 shrink-0" />
        <span>{resolvedLabel}</span>
      </Button>
      <GuideVideoDialog topicId={topicId} open={open} onOpenChange={setOpen} />
    </>
  );
}
