import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ExternalLink,
  Landmark,
  Lock,
  MessageCircle,
  Play,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Sparkles,
} from "lucide-react";
import { BRAND } from "@/config/brand";
import {
  TRANSFERYA_OFFICIAL_URL,
  TRANSFERYA_SEO,
  TRANSFERYA_VIDEO_ID,
  extractYouTubeVideoId,
} from "@/config/transferya";
import { formatWhatsAppPhone } from "@/lib/deliveryUtils";
import { trackEvent } from "@/lib/analytics";
import { TransferYaShowcase } from "@/components/landing/TransferYaShowcase";
import { FloatingWhatsAppButton } from "@/components/landing/FloatingWhatsAppButton";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export default function TransferYaPage() {
  const [isVideoPlaying, setIsVideoPlaying] = useState(false);

  useEffect(() => {
    try {
      window.scrollTo(0, 0);
    } catch {
      // JSDOM en pruebas unitarias no implementa scrollTo
    }

    const prevTitle = document.title;
    document.title = TRANSFERYA_SEO.title;

    const metaDesc = document.querySelector('meta[name="description"]');
    const prevDesc = metaDesc?.getAttribute("content") ?? null;
    if (metaDesc) {
      metaDesc.setAttribute("content", TRANSFERYA_SEO.description);
    }

    return () => {
      document.title = prevTitle;
      if (metaDesc && prevDesc !== null) {
        metaDesc.setAttribute("content", prevDesc);
      }
    };
  }, []);

  const commercialWaPhone = formatWhatsAppPhone(BRAND.supportWhatsapp);

  const handleRequestCombo = (contextLabel = "Combo Muvendi + transferYA") => {
    const text = `¡Hola! 👋 Quiero conocer cómo activar *${contextLabel}* en mi negocio.`;
    trackEvent("generate_lead", {
      plan_label: contextLabel,
      source_page: "/transferya",
    });
    trackEvent("click_demo_whatsapp", {
      plan_label: contextLabel,
      source_page: "/transferya",
    });
    if (commercialWaPhone) {
      window.open(
        `https://wa.me/${commercialWaPhone}?text=${encodeURIComponent(text)}`,
        "_blank",
        "noopener,noreferrer"
      );
    }
  };

  const videoId = extractYouTubeVideoId(TRANSFERYA_VIDEO_ID);
  const hasVideo = Boolean(videoId);
  const thumbnailSrc = hasVideo
    ? `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`
    : "/landing/real/captura-finanzas-creditos.webp";

  return (
    <div className="min-h-screen bg-white text-slate-900">
      {/* Navbar superior */}
      <header className="sticky top-0 z-50 bg-white/95 backdrop-blur-xl border-b border-slate-200/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 sm:h-20 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <Link to="/home" className="flex items-center gap-2.5 shrink-0">
              <img
                src={BRAND.assets.logoMark}
                alt={BRAND.productName}
                className="h-9 w-9 sm:h-10 sm:w-10 object-contain"
              />
              <span className="text-xl sm:text-2xl font-extrabold tracking-tight text-[#0B1F4B]">
                {BRAND.productName.toLowerCase()}
                <span className="text-[#00C9C4]">.</span>
              </span>
            </Link>
            <span className="hidden md:inline-flex items-center px-2.5 py-0.5 rounded-full bg-violet-50 border border-violet-200 text-xs font-bold text-violet-700 truncate">
              Muvendi × transferYA
            </span>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <Link
              to="/home"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs sm:text-sm font-bold text-slate-700 hover:text-[#0065FF] hover:bg-[#F1F6FC] transition-colors"
            >
              <ArrowLeft className="h-4 w-4" />
              <span className="hidden sm:inline">Volver a Muvendi</span>
              <span className="sm:hidden">Inicio</span>
            </Link>
            <a
              href={TRANSFERYA_OFFICIAL_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#0B1F4B]/15 bg-white hover:bg-[#F1F6FC] text-xs sm:text-sm font-bold text-[#0B1F4B] transition-colors"
            >
              Web oficial transferYA
              <ExternalLink className="h-3.5 w-3.5 text-[#0065FF]" />
            </a>
            <Button
              size="sm"
              onClick={() => handleRequestCombo("Combo Muvendi + transferYA")}
              className="rounded-xl bg-[#0065FF] hover:bg-[#0052CC] text-white font-bold shadow-md shadow-[#0065FF]/20"
            >
              Activar combo
            </Button>
          </div>
        </div>
      </header>

      {/* Hero económico */}
      <section className="relative overflow-hidden bg-gradient-to-b from-[#F1F6FC] via-white to-white pt-10 pb-14 sm:pt-16 sm:pb-16 border-b border-slate-200/70">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 text-center space-y-6">
          <Badge className="bg-violet-50 text-violet-700 hover:bg-violet-50 border border-violet-200 px-3.5 py-1 text-xs font-extrabold">
            <ShieldCheck className="h-3.5 w-3.5 mr-1.5" />
            Protege tus ventas contra comprobantes falsos
          </Badge>

          <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-[#0B1F4B] leading-[1.1]">
            Un comprobante no siempre significa que te pagaron.
          </h1>

          <p className="text-base sm:text-lg text-slate-600 leading-relaxed max-w-3xl mx-auto">
            Conecta <strong className="text-[#0B1F4B]">Muvendi</strong> con{" "}
            <strong className="text-[#0065FF]">transferYA</strong> para validar cada transferencia
            de Nequi, Daviplata o banco contra la notificación real recibida, sin pedir jamás las
            claves de tu banco ni depender de pantallazos.
          </p>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
            <Button
              size="lg"
              onClick={() => handleRequestCombo("Combo Muvendi + transferYA")}
              className="h-12 px-7 rounded-xl text-[15px] sm:text-base font-bold bg-[#0065FF] hover:bg-[#0052CC] text-white shadow-lg shadow-[#0065FF]/25 gap-2"
            >
              <MessageCircle className="h-5 w-5" />
              Pedir demo Muvendi + transferYA
            </Button>
            <a
              href={TRANSFERYA_OFFICIAL_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 h-12 px-6 rounded-xl border border-[#0B1F4B]/20 bg-white hover:bg-[#F1F6FC] text-[15px] font-bold text-[#0B1F4B] transition-colors"
            >
              Ir a la página oficial de transferYA
              <ExternalLink className="h-4 w-4 text-[#0065FF]" />
            </a>
          </div>
        </div>
      </section>

      {/* Cómo funciona en 3 pasos + Video explicativo */}
      <section id="video-transferya" className="py-14 sm:py-20 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {[
              {
                step: "01",
                icon: Smartphone,
                title: "El cliente paga por transferencia",
                desc: "Cobra en mostrador, mesa o domicilio con Nequi, Daviplata o cuenta bancaria como siempre lo haces.",
              },
              {
                step: "02",
                icon: Lock,
                title: "transferYA lee la notificación real",
                desc: "El celular donde recibes las notificaciones confirma el dinero que sí entró al banco, sin tocar claves.",
              },
              {
                step: "03",
                icon: RefreshCw,
                title: "Muvendi cruza 1 a 1 cada pedido",
                desc: "En segundos ves qué ventas están verificadas y cuáles no tienen respaldo antes de cerrar turno.",
              },
            ].map((item) => (
              <div
                key={item.step}
                className="rounded-3xl border border-slate-200/90 bg-[#F1F6FC]/55 p-6 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center justify-center w-11 h-11 rounded-2xl bg-[#0B1F4B] text-[#00C9C4]">
                    <item.icon className="h-5 w-5" />
                  </span>
                  <span className="text-xs font-extrabold text-[#0065FF]">{item.step}</span>
                </div>
                <h2 className="text-lg font-extrabold text-[#0B1F4B]">{item.title}</h2>
                <p className="text-sm text-slate-600 leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>

          {/* Bloque de video explicativo */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center rounded-3xl border border-slate-200/90 bg-[#F1F6FC]/60 p-6 sm:p-8 lg:p-10">
            <div className="lg:col-span-5 space-y-4">
              <Badge className="bg-white text-[#0065FF] hover:bg-white border border-[#0065FF]/20 px-3 py-1 text-xs font-extrabold">
                <Sparkles className="h-3 w-3 mr-1" />
                Demostración en video
              </Badge>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-[#0B1F4B] leading-tight">
                Mira cómo funciona transferYA paso a paso.
              </h2>
              <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                Descubre en vivo cómo el cajero deja de pedirle fotos o esperar confirmación del
                dueño cada vez que pagan por Nequi o Daviplata.
              </p>
              <div className="flex flex-wrap gap-2.5 pt-1">
                <a
                  href="#transferya"
                  className="inline-flex items-center gap-1.5 h-10 px-4 rounded-xl bg-[#0B1F4B] hover:bg-slate-800 text-white text-xs sm:text-sm font-bold transition-colors"
                >
                  Probar simulador 1 a 1 abajo
                  <ArrowRight className="h-4 w-4" />
                </a>
                <a
                  href={TRANSFERYA_OFFICIAL_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 h-10 px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-[#0B1F4B] text-xs sm:text-sm font-bold transition-colors"
                >
                  Ver landing oficial transferYA
                  <ExternalLink className="h-3.5 w-3.5 text-[#0065FF]" />
                </a>
              </div>
            </div>

            <div className="lg:col-span-7">
              <div className="rounded-2xl border border-slate-200 bg-[#0B1F4B] overflow-hidden shadow-xl">
                <div className="relative aspect-video bg-[#0B1F4B]">
                  {hasVideo && isVideoPlaying ? (
                    <iframe
                      className="w-full h-full"
                      src={`https://www.youtube-nocookie.com/embed/${videoId}?autoplay=1&rel=0&modestbranding=1`}
                      title="Cómo funciona transferYA con Muvendi POS"
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                      allowFullScreen
                    />
                  ) : hasVideo ? (
                    <button
                      type="button"
                      onClick={() => {
                        setIsVideoPlaying(true);
                        trackEvent("play_demo_video", {
                          video_id: videoId,
                          source_page: "/transferya",
                        });
                      }}
                      className="group relative w-full h-full block text-left"
                      aria-label="Reproducir video explicativo de transferYA"
                    >
                      <img
                        src={thumbnailSrc}
                        onError={(e) => {
                          e.currentTarget.src = "/landing/real/captura-finanzas-creditos.webp";
                        }}
                        alt="Vista previa del video explicativo de transferYA"
                        className="w-full h-full object-cover object-center opacity-80 group-hover:opacity-95 transition-opacity"
                      />
                      <div className="absolute inset-0 bg-[#0B1F4B]/55 flex flex-col items-center justify-center gap-3 p-4">
                        <span className="w-16 h-16 rounded-full bg-[#0065FF] group-hover:bg-[#00C9C4] text-white group-hover:text-[#0B1F4B] flex items-center justify-center shadow-2xl transition-all">
                          <Play className="h-7 w-7 fill-current ml-1" />
                        </span>
                        <span className="px-4 py-1.5 rounded-full bg-white text-[#0B1F4B] text-xs sm:text-sm font-extrabold shadow">
                          Ver video explicativo de transferYA
                        </span>
                      </div>
                    </button>
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center text-center p-6 sm:p-8 text-white space-y-4 bg-gradient-to-br from-[#0B1F4B] via-[#102964] to-[#0B1F4B]">
                      <span className="w-14 h-14 rounded-2xl bg-[#00C9C4]/20 border border-[#00C9C4]/40 text-[#00C9C4] flex items-center justify-center">
                        <Play className="h-7 w-7" />
                      </span>
                      <div className="space-y-1.5 max-w-md">
                        <p className="text-base sm:text-lg font-extrabold">
                          Video explicativo en preparación
                        </p>
                        <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                          Mientras conectamos el video en esta sección, puedes probar el simulador
                          interactivo 1 a 1 abajo o conocer todos los detalles en la web oficial de
                          transferYA.
                        </p>
                      </div>
                      <a
                        href={TRANSFERYA_OFFICIAL_URL}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#00C9C4] hover:bg-[#00b5b0] text-[#0B1F4B] text-xs font-extrabold transition-colors"
                      >
                        Visitar transferya.app/landing
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Simulador interactivo + precios combo */}
      <section className="py-10 sm:py-14 bg-[#F1F6FC]/70 border-y border-slate-200/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <TransferYaShowcase onRequestDemo={handleRequestCombo} hideLearnMoreLink />
        </div>
      </section>

      {/* Compatibilidad y condiciones transparentes */}
      <section className="py-14 sm:py-20 bg-white">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          <div className="text-center space-y-2">
            <h2 className="text-2xl sm:text-3xl font-extrabold text-[#0B1F4B]">
              Compatibilidad y condiciones claras
            </h2>
            <p className="text-sm sm:text-base text-slate-600">
              Para que contrates con total tranquilidad sabiendo qué incluye cada plan.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="rounded-3xl border border-slate-200 bg-[#F1F6FC]/45 p-6 space-y-3">
              <p className="text-sm font-extrabold text-[#0B1F4B] flex items-center gap-2">
                <Landmark className="h-4 w-4 text-[#0065FF]" />
                Medios de pago compatibles
              </p>
              <ul className="space-y-2 text-sm text-slate-700">
                {[
                  "Nequi, Daviplata, Bancolombia y billeteras o apps bancarias en Colombia.",
                  "Funciona leyendo las notificaciones entrantes en el celular Android autorizado.",
                  "No solicita usuarios ni claves bancarias en ningún momento.",
                  "Cruza ventas de mostrador, mesas, domicilios y abonos de fiados.",
                ].map((item) => (
                  <li key={item} className="flex items-start gap-2">
                    <CheckCircle2 className="h-4 w-4 text-[#00C9C4] mt-0.5 shrink-0" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-3xl border border-slate-200 bg-white p-6 space-y-3 shadow-sm">
              <p className="text-sm font-extrabold text-[#0B1F4B] flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-[#0065FF]" />
                Planes y tarifas claras
              </p>
              <ul className="space-y-2 text-sm text-slate-700">
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="h-4 w-4 text-[#0065FF] mt-0.5 shrink-0" />
                  <span>
                    <strong>Plan Esencial ($59.900/mes):</strong> requiere cuenta transferYA aparte.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="h-4 w-4 text-[#0065FF] mt-0.5 shrink-0" />
                  <span>
                    <strong>Plan Pro ($89.900/mes):</strong> la activas en combo preferencial por{" "}
                    <strong>+$20.000/mes</strong>.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="h-4 w-4 text-[#0065FF] mt-0.5 shrink-0" />
                  <span>
                    <strong>Plan Empresarial ($159.900/mes):</strong> ya viene{" "}
                    <strong>incluida gratis</strong>.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="h-4 w-4 text-[#0065FF] mt-0.5 shrink-0" />
                  <span>
                    ¿Solo necesitas validar transferencias sin POS? Conócela directamente en{" "}
                    <a
                      href={TRANSFERYA_OFFICIAL_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[#0065FF] font-bold underline"
                    >
                      transferya.app/landing
                    </a>
                    .
                  </span>
                </li>
              </ul>
            </div>
          </div>

          {/* Cierre doble CTA */}
          <div className="rounded-3xl bg-[#0B1F4B] text-white p-7 sm:p-10 text-center space-y-5">
            <h2 className="text-2xl sm:text-3xl font-extrabold">
              Deja de perder plata por comprobantes sin respaldo.
            </h2>
            <p className="text-sm sm:text-base text-slate-300 max-w-2xl mx-auto">
              Escríbenos y te mostramos cómo quedan conectadas tus ventas y tus transferencias en
              15 minutos, o visita la landing oficial de transferYA.
            </p>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
              <Button
                size="lg"
                onClick={() => handleRequestCombo("Combo Muvendi + transferYA")}
                className="h-12 px-7 rounded-xl bg-[#00C9C4] hover:bg-[#00b5b0] text-[#0B1F4B] font-extrabold text-sm sm:text-base gap-2"
              >
                <MessageCircle className="h-5 w-5" />
                Solicitar combo por WhatsApp
              </Button>
              <a
                href={TRANSFERYA_OFFICIAL_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 h-12 px-6 rounded-xl border border-white/25 bg-white/10 hover:bg-white/20 text-sm sm:text-base font-bold text-white transition-colors"
              >
                Ir a la web oficial de transferYA
                <ExternalLink className="h-4 w-4 text-[#00C9C4]" />
              </a>
            </div>
          </div>
        </div>
      </section>

      <FloatingWhatsAppButton
        onClick={() => handleRequestCombo("Consulta Muvendi + transferYA")}
      />
    </div>
  );
}
