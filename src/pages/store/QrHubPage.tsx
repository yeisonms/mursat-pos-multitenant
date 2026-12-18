import { useEffect } from "react";
import { useParams, useNavigate, Navigate } from "react-router-dom";
import { BookOpen, ShoppingBag, MapPin, Clock, Store, ArrowRight, Loader2 } from "lucide-react";
import { usePublicStore } from "@/hooks/usePublicStore";
import { useAuth } from "@/contexts/AuthContext";
import type { OpeningHours } from "@/hooks/useRestaurantInfo";
import { applyStoreBranding } from "@/lib/storeBranding";
import { Badge } from "@/components/ui/badge";
import { BRAND_STORE_CREDIT } from "@/config/brand";

function isOpenNow(hours: OpeningHours | null): boolean {
  if (!hours) return false;
  const dayMap: Record<number, keyof OpeningHours> = {
    0: "domingo",
    1: "lunes",
    2: "martes",
    3: "miercoles",
    4: "jueves",
    5: "viernes",
    6: "sabado",
  };
  const now = new Date();
  const day = hours[dayMap[now.getDay()]];
  if (!day?.enabled) return false;
  const currentTime = `${String(now.getHours()).padStart(2, "0")}:${String(
    now.getMinutes()
  ).padStart(2, "0")}`;
  return day.slots.some((s) => currentTime >= s.open && currentTime <= s.close);
}

export default function QrHubPage() {
  const { slug } = useParams<{ slug?: string }>();
  const navigate = useNavigate();
  const { tenant: authTenant } = useAuth();
  const { data: publicStore, isLoading } = usePublicStore(slug, "store");

  const publicTenant = publicStore?.tenant ?? null;
  const info = publicStore?.info ?? null;
  const displayBrandName =
    publicTenant?.name || info?.restaurant_name || info?.description || "Bienvenido";
  const displayLogo = info?.logo_url || publicTenant?.logo_url || null;
  const brandingSlug = publicTenant?.slug || slug || null;

  useEffect(() => {
    if (publicTenant?.name || info?.description) {
      document.title = `${displayBrandName} — Menú y Pedidos`;
    }
  }, [displayBrandName, publicTenant?.name, info?.description]);

  useEffect(() => {
    if (!brandingSlug || !displayBrandName) return;
    return applyStoreBranding({
      slug: brandingSlug,
      name: displayBrandName,
      logoUrl: displayLogo,
      themePreset: publicTenant?.theme_preset || null,
    });
  }, [brandingSlug, displayBrandName, displayLogo, publicTenant?.theme_preset]);

  if (!slug && authTenant?.slug) {
    return <Navigate to={`/t/${authTenant.slug}/inicio`} replace />;
  }

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (slug && publicStore?.notFound) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 p-6">
        <div className="max-w-md w-full bg-white rounded-3xl border border-gray-200 shadow-sm p-8 text-center space-y-3">
          <div className="w-14 h-14 rounded-2xl bg-primary/10 text-primary flex items-center justify-center mx-auto">
            <Store className="h-7 w-7" />
          </div>
          <h1 className="text-xl font-bold text-gray-900">Negocio no disponible</h1>
          <p className="text-sm text-gray-500">
            No encontramos un catálogo activo en el enlace <strong>/t/{slug}/inicio</strong>. Verifica la dirección con el comercio.
          </p>
        </div>
      </div>
    );
  }

  const isOpen = isOpenNow(info?.opening_hours ?? null);
  const cartaUrl = slug ? `/t/${slug}/carta` : "/carta";
  const storeUrl = slug ? `/t/${slug}` : "/menu";

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-between p-4 sm:p-6">
      <div className="max-w-lg w-full mx-auto my-auto space-y-6">
        {/* Identidad del comercio */}
        <div className="bg-white rounded-3xl border border-gray-200/80 shadow-sm p-6 sm:p-8 text-center space-y-3">
          {displayLogo ? (
            <img
              src={displayLogo}
              alt={displayBrandName}
              className="w-20 h-20 object-contain rounded-full border border-gray-100 shadow-sm bg-white mx-auto"
            />
          ) : (
            <div className="w-16 h-16 rounded-2xl bg-primary/10 text-primary flex items-center justify-center mx-auto">
              <Store className="h-8 w-8" />
            </div>
          )}

          <div className="space-y-1.5">
            <h1 className="text-2xl font-bold text-gray-900">{displayBrandName}</h1>
            <div className="flex items-center justify-center gap-2 flex-wrap">
              <Badge variant={isOpen ? "default" : "destructive"} className="text-xs">
                <Clock className="w-3 h-3 mr-1" />
                {isOpen ? "Abierto ahora" : "Cerrado en este momento"}
              </Badge>
            </div>
          </div>

          {info?.slogan && (
            <p className="text-sm text-gray-600 leading-relaxed">{info.slogan}</p>
          )}
          {info?.address && (
            <p className="text-xs text-gray-500 flex items-center justify-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 shrink-0" />
              <span>{info.address}</span>
            </p>
          )}
        </div>

        {/* Selector de 2 opciones */}
        <div className="space-y-3">
          <p className="text-center text-sm font-medium text-gray-600">
            ¿Qué deseas hacer hoy?
          </p>

          <button
            type="button"
            onClick={() => navigate(cartaUrl)}
            className="w-full text-left bg-white hover:bg-primary/5 border-2 border-gray-200 hover:border-primary/50 rounded-3xl p-5 shadow-sm transition-all flex items-center gap-4 group active:scale-[0.99]"
          >
            <div className="w-12 h-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
              <BookOpen className="w-6 h-6" />
            </div>
            <div className="flex-1 min-w-0">
              <h2 className="text-base font-bold text-gray-900">Ver Menú Digital</h2>
              <p className="text-xs sm:text-sm text-gray-500 mt-0.5">
                Explora productos, precios y opciones disponibles sin carrito.
              </p>
            </div>
            <ArrowRight className="w-5 h-5 text-gray-400 group-hover:text-primary group-hover:translate-x-0.5 transition-all shrink-0" />
          </button>

          <button
            type="button"
            onClick={() => navigate(storeUrl)}
            className="w-full text-left bg-primary text-primary-foreground hover:bg-primary/95 rounded-3xl p-5 shadow-md transition-all flex items-center gap-4 group active:scale-[0.99]"
          >
            <div className="w-12 h-12 rounded-2xl bg-white/15 flex items-center justify-center shrink-0">
              <ShoppingBag className="w-6 h-6" />
            </div>
            <div className="flex-1 min-w-0">
              <h2 className="text-base font-bold">Hacer Pedido Online</h2>
              <p className="text-xs sm:text-sm text-primary-foreground/85 mt-0.5">
                Arma tu carrito y pide a domicilio o para recoger en tienda.
              </p>
            </div>
            <ArrowRight className="w-5 h-5 opacity-80 group-hover:translate-x-0.5 transition-all shrink-0" />
          </button>
        </div>
      </div>

      <footer className="text-center text-xs text-gray-400 pt-6 pb-2">
        {BRAND_STORE_CREDIT}
      </footer>
    </div>
  );
}
