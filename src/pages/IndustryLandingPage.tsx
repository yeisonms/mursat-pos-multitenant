import { useEffect } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ExternalLink,
  MessageCircle,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { BRAND } from "@/config/brand";
import { SAAS_PLANS } from "@/lib/themes";
import { formatWhatsAppPhone } from "@/lib/deliveryUtils";
import { trackEvent } from "@/lib/analytics";
import { BUSINESS_NICHES, getBusinessNicheBySlug } from "@/data/industries";
import { NicheIcon } from "@/components/landing/NicheIcon";
import { RealScreenShowcase } from "@/components/landing/RealScreenShowcase";
import { DemoVideoSection } from "@/components/landing/DemoVideoSection";
import { DEMO_STORE_PATH } from "@/components/landing/LandingShowcaseSections";
import { FloatingWhatsAppButton } from "@/components/landing/FloatingWhatsAppButton";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

function formatCop(amount: number): string {
  return `$${Math.round(amount).toLocaleString("es-CO")}`;
}

/**
 * Fase B: Plantilla SEO y de pauta por sector (`/pos/:slug`).
 * Alimentada por `BUSINESS_NICHES` (`src/data/industries.ts`) con los 12 comercios reales.
 */
export default function IndustryLandingPage() {
  const { slug } = useParams<{ slug: string }>();
  const niche = getBusinessNicheBySlug(slug);

  useEffect(() => {
    if (!niche) return;
    try {
      window.scrollTo(0, 0);
    } catch {
      // JSDOM en pruebas unitarias no implementa scrollTo
    }

    const prevTitle = document.title;
    document.title = niche.seoTitle;

    const metaDesc = document.querySelector('meta[name="description"]');
    const prevDesc = metaDesc?.getAttribute("content") ?? null;
    if (metaDesc) {
      metaDesc.setAttribute("content", niche.seoDescription);
    }

    return () => {
      document.title = prevTitle;
      if (metaDesc && prevDesc !== null) {
        metaDesc.setAttribute("content", prevDesc);
      }
    };
  }, [niche]);

  if (!niche) {
    return <Navigate to="/home#industrias" replace />;
  }

  const recommendedPlan = SAAS_PLANS[niche.recommendedPlan];
  const commercialWaPhone = formatWhatsAppPhone(BRAND.supportWhatsapp);
  const otherNiches = BUSINESS_NICHES.filter((n) => n.slug !== niche.slug);

  const handleRequestDemo = (contextLabel?: string) => {
    const topic = contextLabel || `Muvendi para ${niche.name}`;
    const text = `¡Hola! 👋 Tengo un negocio de *${niche.shortName}* y quiero solicitar una demo de *Muvendi* (${topic}).`;

    trackEvent("generate_lead", {
      plan_label: topic,
      niche_slug: niche.slug,
    });
    trackEvent("click_demo_whatsapp", {
      plan_label: topic,
      niche_slug: niche.slug,
    });

    if (commercialWaPhone) {
      window.open(
        `https://wa.me/${commercialWaPhone}?text=${encodeURIComponent(text)}`,
        "_blank",
        "noopener,noreferrer"
      );
    }
  };

  return (
    <div className="min-h-screen bg-white text-slate-900 selection:bg-[#0065FF] selection:text-white">
      {/* Navbar limpio */}
      <header className="sticky top-0 z-50 bg-white/90 backdrop-blur-xl border-b border-slate-200/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 sm:h-20 flex items-center justify-between gap-4">
          <Link
            to="/home"
            className="flex items-center gap-2.5 shrink-0 group"
            aria-label={`${BRAND.productName} — Inicio`}
          >
            <img
              src={BRAND.assets.logoMark}
              alt={BRAND.productName}
              className="h-10 w-10 object-contain transition-transform group-hover:scale-105"
            />
            <span className="font-extrabold text-2xl tracking-tight text-[#0B1F4B] leading-none">
              {BRAND.productName}
              <span className="text-[#00C9C4]">.</span>
            </span>
          </Link>

          <nav className="hidden md:flex items-center gap-6 text-[15px] font-semibold text-slate-600">
            <a href="#demo-video" className="hover:text-[#0065FF] transition-colors">
              Ver video
            </a>
            <Link to="/home#industrias" className="hover:text-[#0065FF] transition-colors">
              Todos los sectores
            </Link>
            <Link to="/home#planes" className="hover:text-[#0065FF] transition-colors">
              Planes y precios
            </Link>
            <a href="#plan-sector" className="hover:text-[#0065FF] transition-colors">
              Plan sugerido
            </a>
          </nav>

          <div className="flex items-center gap-2.5">
            <Button
              asChild
              variant="ghost"
              className="hidden sm:inline-flex h-10 px-4 text-sm font-semibold text-[#0B1F4B] hover:text-[#0065FF] hover:bg-[#F1F6FC] rounded-xl"
            >
              <Link to="/auth">Ingresar</Link>
            </Button>
            <Button
              onClick={() => handleRequestDemo()}
              className="h-10 px-4 sm:px-5 rounded-xl text-sm font-bold bg-[#0065FF] hover:bg-[#0052CC] text-white shadow-md shadow-[#0065FF]/25 gap-1.5"
            >
              Solicitar demo
              <ArrowRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </header>

      {/* Hero específico del sector */}
      <section className="relative overflow-hidden bg-gradient-to-b from-[#F1F6FC] via-[#F7FAFF] to-white pt-10 pb-16 sm:pt-14 sm:pb-20 border-b border-slate-200/70">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
            <Link
              to="/home#comercios"
              className="inline-flex items-center gap-1 hover:text-[#0065FF] transition-colors"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Volver a Muvendi
            </Link>
            <span>/</span>
            <span className="text-[#0B1F4B] font-bold">{niche.name}</span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            <div className="lg:col-span-6 space-y-6">
              <Badge className="bg-white text-[#0B1F4B] hover:bg-white border border-[#00C9C4]/50 px-3.5 py-1.5 text-xs font-extrabold shadow-sm gap-1.5">
                <NicheIcon iconKey={niche.iconKey} className="h-3.5 w-3.5 text-[#0065FF]" />
                Sistema POS para {niche.name}
              </Badge>

              <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-[#0B1F4B] leading-[1.08]">
                {niche.headline}
              </h1>

              <p className="text-base sm:text-lg text-slate-600 leading-relaxed">
                {niche.subheadline}
              </p>

              <div className="flex flex-col sm:flex-row gap-3 pt-1">
                <Button
                  size="lg"
                  onClick={() => handleRequestDemo()}
                  className="h-12 px-6 rounded-xl text-[15px] font-bold bg-[#0065FF] hover:bg-[#0052CC] text-white shadow-lg shadow-[#0065FF]/25 gap-2"
                >
                  <MessageCircle className="h-5 w-5" />
                  Quiero demo para mi {niche.shortName}
                </Button>
                <Button
                  asChild
                  size="lg"
                  variant="outline"
                  className="h-12 px-6 rounded-xl text-[15px] font-bold border-[#0B1F4B]/20 bg-white text-[#0B1F4B] hover:bg-[#F1F6FC] gap-2"
                >
                  <a
                    href={DEMO_STORE_PATH}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() =>
                      trackEvent("open_demo_store", { source: `sector_${niche.slug}` })
                    }
                  >
                    Probar tienda demo QR
                    <ExternalLink className="h-4 w-4" />
                  </a>
                </Button>
              </div>

              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm font-semibold text-[#0B1F4B]">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-[#00C9C4]" />
                  Desde {formatCop(SAAS_PLANS.emprendedor.suggestedMonthlyCop)}/mes
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-[#00C9C4]" />
                  Sin permanencia
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-[#00C9C4]" />
                  Configuración guiada incluida
                </span>
              </div>
            </div>

            <div className="lg:col-span-6">
              <RealScreenShowcase
                src={niche.screenshotSrc}
                alt={`Captura real de Muvendi para ${niche.name}`}
                title={niche.screenshotTitle}
                badgeText="Software real"
                caption={niche.screenshotCaption}
                icon={<NicheIcon iconKey={niche.iconKey} className="h-3.5 w-3.5 text-[#00C9C4]" />}
                aspectClassName="aspect-[16/9]"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Video específico del sector (o general si aún no se configura uno propio) */}
      <DemoVideoSection
        key={niche.slug}
        niche={niche}
        onRequestDemo={(ctx) => handleRequestDemo(ctx)}
      />

      {/* Problemas que elimina + Cómo se adapta Muvendi */}
      <section className="py-16 sm:py-20 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Problemas */}
          <div className="lg:col-span-5 rounded-3xl border border-rose-200/80 bg-rose-50/40 p-6 sm:p-8 space-y-5">
            <Badge className="bg-rose-100 text-rose-800 hover:bg-rose-100 border border-rose-200 text-xs font-extrabold">
              <AlertCircle className="h-3.5 w-3.5 mr-1" />
              Lo que frenaba tu operación antes
            </Badge>
            <h2 className="text-2xl font-extrabold text-[#0B1F4B]">
              Problemas frecuentes en un {niche.shortName}
            </h2>
            <ul className="space-y-3.5 text-sm sm:text-[15px] text-slate-700">
              {niche.painPoints.map((pain) => (
                <li key={pain} className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-rose-200/80 text-rose-800 flex items-center justify-center text-xs font-extrabold shrink-0 mt-0.5">
                    !
                  </span>
                  <span>{pain}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Solución adaptada */}
          <div className="lg:col-span-7 rounded-3xl border border-slate-200/90 bg-[#F1F6FC]/60 p-6 sm:p-8 space-y-5">
            <Badge className="bg-[#00C9C4]/20 text-[#0B1F4B] hover:bg-[#00C9C4]/20 border border-[#00C9C4]/40 text-xs font-extrabold">
              <Sparkles className="h-3.5 w-3.5 mr-1 text-[#0065FF]" />
              Así se adapta Muvendi a tu negocio
            </Badge>
            <h2 className="text-2xl font-extrabold text-[#0B1F4B]">
              Módulos exactos para {niche.name}
            </h2>
            <ul className="space-y-3 text-sm sm:text-[15px] text-slate-700">
              {niche.howMuvendiAdapts.map((item) => (
                <li key={item} className="flex items-start gap-2.5">
                  <CheckCircle2 className="h-5 w-5 text-[#00C9C4] mt-0.5 shrink-0" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
            <div className="flex flex-wrap gap-2 pt-2">
              {niche.activeModules.map((mod) => (
                <span
                  key={mod}
                  className="px-3 py-1 rounded-full bg-white border border-[#0065FF]/20 text-xs font-bold text-[#0B1F4B]"
                >
                  {mod}
                </span>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Plan recomendado para este sector */}
      <section id="plan-sector" className="py-16 bg-[#F1F6FC]/70 border-y border-slate-200/80">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="rounded-3xl bg-[#0B1F4B] text-white p-7 sm:p-10 shadow-2xl shadow-[#0B1F4B]/15 grid grid-cols-1 md:grid-cols-12 gap-8 items-center">
            <div className="md:col-span-7 space-y-4">
              <Badge className="bg-[#00C9C4] text-[#0B1F4B] hover:bg-[#00C9C4] font-extrabold text-xs">
                Plan recomendado para {niche.shortName}
              </Badge>
              <h2 className="text-2xl sm:text-3xl font-extrabold">
                {recommendedPlan.name} — {recommendedPlan.subtitle}
              </h2>
              <p className="text-sm text-slate-300 leading-relaxed">{recommendedPlan.tagline}</p>
              <ul className="space-y-2 text-xs sm:text-sm text-slate-200">
                {recommendedPlan.features.slice(0, 5).map((feat) => (
                  <li key={feat} className="flex items-start gap-2">
                    <Check className="h-4 w-4 text-[#00C9C4] mt-0.5 shrink-0" />
                    <span>{feat}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="md:col-span-5 rounded-2xl bg-white/10 border border-white/15 p-6 space-y-4 text-center md:text-left">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-[#00C9C4]">
                  Inversión mensual
                </p>
                <p className="text-4xl font-extrabold mt-1 tabular-nums">
                  {formatCop(recommendedPlan.suggestedMonthlyCop)}
                  <span className="text-sm font-medium text-slate-300"> / mes</span>
                </p>
                <p className="text-xs text-slate-300 mt-1">
                  O desde{" "}
                  <strong className="text-white">
                    {formatCop(Math.round(recommendedPlan.annualCop / 12))}/mes
                  </strong>{" "}
                  en pago anual (-20%).
                </p>
              </div>

              <div className="space-y-2">
                <Button
                  size="lg"
                  onClick={() =>
                    handleRequestDemo(`${recommendedPlan.name} para ${niche.shortName}`)
                  }
                  className="w-full h-11 rounded-xl bg-[#0065FF] hover:bg-[#0052CC] text-white font-bold gap-2"
                >
                  Contratar o pedir demo
                  <ArrowRight className="h-4 w-4" />
                </Button>
                <Link
                  to="/home#planes"
                  className="w-full inline-flex items-center justify-center h-10 rounded-xl border border-white/20 text-xs font-bold text-white hover:bg-white/10 transition-colors"
                >
                  Comparar los 3 planes completos
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Navegación a otros sectores */}
      <section className="py-14 bg-[#F1F6FC]/50 border-t border-slate-200/70">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
          <div className="text-center space-y-1.5">
            <h2 className="text-2xl font-extrabold text-[#0B1F4B]">
              Otros comercios que también operan con Muvendi
            </h2>
            <p className="text-sm text-slate-600">
              Explora cómo adaptamos el sistema a cada modelo de negocio.
            </p>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
            {otherNiches.map((item) => (
              <Link
                key={item.slug}
                to={`/pos/${item.slug}`}
                className="rounded-xl border border-slate-200 bg-white hover:border-[#0065FF]/50 px-3.5 py-2.5 flex items-center gap-2.5 text-xs font-bold text-[#0B1F4B] transition-colors"
              >
                <NicheIcon iconKey={item.iconKey} className="h-4 w-4 text-[#0065FF] shrink-0" />
                <span className="truncate">{item.name}</span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Footer compacto */}
      <footer className="bg-[#0B1F4B] text-slate-300 py-8 px-4">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4 text-xs">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-[#00C9C4]" />
            <span>
              © {new Date().getFullYear()} {BRAND.productName} · Desarrollado por MurSat Solutions
            </span>
          </div>
          <div className="flex items-center gap-5">
            <Link to="/home" className="hover:text-white transition-colors">
              Inicio Muvendi
            </Link>
            <Link to="/home#planes" className="hover:text-white transition-colors">
              Planes
            </Link>
            <Link to="/auth" className="hover:text-white transition-colors">
              Ingresar
            </Link>
          </div>
        </div>
      </footer>

      <FloatingWhatsAppButton
        label={`Preguntar por ${niche.shortName}`}
        onClick={() => handleRequestDemo(`Consulta flotante: ${niche.name}`)}
      />
    </div>
  );
}
