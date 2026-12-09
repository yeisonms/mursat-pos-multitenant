import { useState, useEffect } from "react";
import { Link, useNavigate, useParams, useSearchParams, useLocation } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { getDefaultRouteForRole } from "@/lib/roleAccess";
import { applyTenantTheme, TENANT_THEME_PRESETS, type TenantThemePreset } from "@/lib/themes";
import {
  buildPasswordResetRedirectUrl,
  hasRecoveryParamsInUrl,
  mapAuthRecoveryError,
} from "@/lib/passwordRecovery";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { useToast } from "@/hooks/use-toast";
import {
  Loader2,
  ShieldAlert,
  ScanBarcode,
  Mail,
  Lock,
  Eye,
  EyeOff,
  ArrowRight,
  Store,
  UtensilsCrossed,
  IceCreamCone,
  Layers,
  BarChart3,
  CheckCircle2,
  ExternalLink,
  ArrowLeft,
  KeyRound,
} from "lucide-react";
import { useIsMobile } from "@/hooks/use-mobile";
import type { TenantBusinessType } from "@/types/database";
import { BRAND, BRAND_ENDORSED_NAME } from "@/config/brand";
import { BrandMark } from "@/components/BrandMark";

interface PublicBrandInfo {
  id: string;
  name: string;
  slug: string;
  business_type: TenantBusinessType;
  logo_url: string | null;
  theme_preset?: TenantThemePreset;
  is_active: boolean;
  subscription_status?: string;
}

export default function AuthPage({ mode = "portal" }: { mode?: "portal" | "console" }) {
  const isConsoleMode = mode === "console";
  const { slug } = useParams<{ slug?: string }>();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [isSignUp, setIsSignUp] = useState(false);
  const [isForgotPassword, setIsForgotPassword] = useState(false);
  const [recoverySentTo, setRecoverySentTo] = useState<string | null>(null);
  const [passwordUpdatedBanner, setPasswordUpdatedBanner] = useState(false);
  const [inactiveAlert, setInactiveAlert] = useState(false);
  const [wrongTenantAlert, setWrongTenantAlert] = useState<string | null>(null);

  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const allowInitialSetup = searchParams.get("setup") === "1";
  const { toast } = useToast();
  const {
    session,
    user,
    isActive,
    role,
    tenantId,
    isSuperadmin,
    isSupportMode,
    modules,
    profileLoading,
    isPasswordRecovery,
    syncProfileForUser,
    signOut,
  } = useAuth();
  const isMobile = useIsMobile();

  // Cargar identidad pública si el cliente entró por su enlace /login/:slug
  const { data: brandInfo, isLoading: loadingBrand } = useQuery<PublicBrandInfo | null>({
    queryKey: ["tenant-login-brand", slug],
    enabled: !!slug,
    queryFn: async () => {
      if (!slug) return null;
      const cleanSlug = slug.trim().toLowerCase();

      const { data: rpcBrand, error: rpcErr } = await supabase.rpc(
        "get_tenant_public_brand",
        { p_slug: cleanSlug }
      );
      if (!rpcErr && rpcBrand) {
        return rpcBrand as unknown as PublicBrandInfo;
      }

      const { data: fallback } = await supabase
        .from("tenants")
        .select("id, name, slug, business_type, logo_url, is_active")
        .eq("slug", cleanSlug)
        .maybeSingle();

      return (fallback as PublicBrandInfo | null) ?? null;
    },
  });

  useEffect(() => {
    if (slug && brandInfo?.theme_preset) {
      applyTenantTheme(brandInfo.theme_preset);
      document.title = `${brandInfo.name} — Iniciar Sesión`;
    } else if (!slug) {
      applyTenantTheme("mursat-indigo");
      document.title = `${BRAND.productName} — Acceso a la Plataforma`;
    }
  }, [slug, brandInfo]);

  useEffect(() => {
    if (searchParams.get("inactive") === "true") {
      setInactiveAlert(true);
    }
    if (searchParams.get("forgot") === "1") {
      setIsForgotPassword(true);
    }
    if (searchParams.get("passwordUpdated") === "1") {
      setPasswordUpdatedBanner(true);
      setIsForgotPassword(false);
      try {
        sessionStorage.removeItem("mursat_pwd_reset_done_at");
      } catch {
        // ignore
      }
    }
  }, [searchParams]);

  // Si Supabase redirigió con un enlace de recuperación de contraseña hacia /auth o /login/:slug
  useEffect(() => {
    if (isPasswordRecovery || hasRecoveryParamsInUrl(location.search, location.hash)) {
      const target = slug ? `/reset-password?slug=${encodeURIComponent(slug)}` : "/reset-password";
      navigate(`${target}${location.hash || ""}`, { replace: true });
    }
  }, [isPasswordRecovery, location.search, location.hash, slug, navigate]);

  // Redirección inteligente una vez autenticado:
  // - En /login/:slug SOLO redirige automáticamente si la sesión activa pertenece a ESE mismo negocio.
  //   Si en el navegador hay una sesión de Superadmin o de otro comercio, se queda en el formulario
  //   para permitir iniciar sesión con un usuario de esta tienda sin rebotar a /superadmin.
  useEffect(() => {
    if (!session || profileLoading || isActive !== true || isPasswordRecovery) return;

    if (slug) {
      if (loadingBrand || !brandInfo) return;
      if (tenantId === brandInfo.id) {
        const dest =
          role === "admin" && !isMobile
            ? "/admin/products"
            : getDefaultRouteForRole(role, modules);
        navigate(dest, { replace: true });
      }
      return;
    }

    if (isSuperadmin && !isSupportMode) {
      if (isConsoleMode) {
        navigate("/superadmin", { replace: true });
      }
      return;
    }
    if (!tenantId && role === "admin") {
      if (isConsoleMode) {
        navigate("/superadmin", { replace: true });
      }
      return;
    }
    const dest =
      role === "admin" && !isMobile
        ? "/admin/products"
        : getDefaultRouteForRole(role, modules);
    navigate(dest, { replace: true });
  }, [
    session,
    isActive,
    role,
    tenantId,
    isSuperadmin,
    isSupportMode,
    isConsoleMode,
    modules,
    profileLoading,
    isPasswordRecovery,
    slug,
    loadingBrand,
    brandInfo,
    navigate,
    isMobile,
  ]);

  const handleResetRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes("@")) {
      toast({
        title: "Correo requerido",
        description: "Ingresa el correo electrónico de tu cuenta para recuperar la clave.",
        variant: "destructive",
      });
      return;
    }

    setLoading(true);
    setRecoverySentTo(null);
    try {
      const redirectTo = buildPasswordResetRedirectUrl(window.location.origin, slug);
      const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
        redirectTo,
      });
      if (error) throw error;
      setRecoverySentTo(cleanEmail);
      toast({
        title: "Solicitud enviada",
        description: `Si existe una cuenta con ${cleanEmail}, recibirá un enlace de recuperación.`,
      });
    } catch (error: any) {
      toast({
        title: "No se pudo enviar el correo",
        description: mapAuthRecoveryError(error?.message),
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setInactiveAlert(false);
    setWrongTenantAlert(null);

    try {
      if (isSignUp && !slug) {
        const { error } = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: window.location.origin },
        });
        if (error) throw error;
        toast({
          title: "Cuenta registrada",
          description: "Si eres el administrador inicial de la plataforma, inicia sesión ahora.",
        });
        await supabase.auth.signOut();
      } else {
        const { data, error } = await supabase.auth.signInWithPassword({
          email,
          password,
        });
        if (error) throw error;

        const { data: profile } = await supabase
          .from("profiles")
          .select("is_active, role, tenant_id, is_superadmin")
          .eq("id", data.user.id)
          .maybeSingle();

        if (!profile?.is_active) {
          await supabase.auth.signOut();
          setInactiveAlert(true);
          return;
        }

        // Si está entrando por /login/:slug de un comercio específico, validar que pertenezca a ese comercio
        if (slug && brandInfo && !profile.is_superadmin && profile.tenant_id !== brandInfo.id) {
          await supabase.auth.signOut();
          setWrongTenantAlert(
            `Este usuario no pertenece al negocio "${brandInfo.name}". Verifica tu enlace de acceso.`
          );
          return;
        }

        // Si el Superadmin entra desde /login/:slug, activar Modo Soporte automáticamente en esa tienda
        if (slug && brandInfo && profile.is_superadmin) {
          await supabase.rpc("switch_active_tenant", { p_tenant_id: brandInfo.id });
          await syncProfileForUser(data.user.id);
          navigate("/admin/products", { replace: true });
          return;
        }

        // Sincronizar AuthContext con el nuevo usuario ANTES de navegar para evitar condición de carrera
        await syncProfileForUser(data.user.id);

        if (profile.is_superadmin) {
          navigate("/superadmin", { replace: true });
          return;
        }

        navigate("/", { replace: true });
      }
    } catch (error: any) {
      toast({
        title: "Error de autenticación",
        description: error.message || "Credenciales inválidas",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  // ===========================================================================
  // MODO A: PORTAL MARCA BLANCA DE CLIENTE (/login/:slug — ej. /login/divanas)
  // ===========================================================================
  if (slug) {
    if (loadingBrand) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-slate-50">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      );
    }

    if (!brandInfo) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-slate-50 p-6">
          <div className="max-w-md w-full bg-white rounded-3xl border border-slate-200 shadow-sm p-8 text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-600 flex items-center justify-center mx-auto">
              <Store className="h-6 w-6" />
            </div>
            <h1 className="text-xl font-bold text-slate-900">Enlace de negocio no encontrado</h1>
            <p className="text-sm text-slate-500">
              No existe un comercio registrado con el identificador <strong>{slug}</strong>.
            </p>
            <Button variant="outline" onClick={() => navigate("/auth")}>
              Ir al acceso general
            </Button>
          </div>
        </div>
      );
    }

    const BrandIcon =
      brandInfo.business_type === "retail"
        ? ScanBarcode
        : brandInfo.business_type === "heladeria"
        ? IceCreamCone
        : UtensilsCrossed;

    const swatchHex =
      TENANT_THEME_PRESETS[brandInfo.theme_preset || "mursat-indigo"]?.swatchHex || "#4F46E5";

    return (
      <main className="min-h-screen flex flex-col items-center justify-center bg-slate-50 p-4 sm:p-8">
        <div className="w-full max-w-md bg-white rounded-3xl border border-slate-200 shadow-xl p-7 sm:p-10 space-y-6">
          {/* Encabezado Marca Blanca del Negocio */}
          <div className="flex flex-col items-center text-center space-y-3">
            {brandInfo.logo_url ? (
              <img
                src={brandInfo.logo_url}
                alt={brandInfo.name}
                className="w-16 h-16 rounded-2xl object-contain border border-slate-200 bg-white p-1 shadow-sm"
              />
            ) : (
              <div
                className="w-14 h-14 rounded-2xl flex items-center justify-center text-white shadow-md"
                style={{ backgroundColor: swatchHex }}
              >
                <BrandIcon className="h-7 w-7" />
              </div>
            )}
            <div>
              <span className="text-[11px] font-bold uppercase tracking-widest text-slate-400">
                Portal de Equipo &amp; Punto de Venta
              </span>
              <h1 className="text-2xl font-extrabold text-slate-900 mt-0.5">
                {brandInfo.name}
              </h1>
            </div>
          </div>

          {/* Aviso claro si en el navegador ya existe sesión de Superadmin o de otro negocio */}
          {session && brandInfo && tenantId !== brandInfo.id && (
            <div className="rounded-2xl border border-amber-200 bg-amber-50/80 p-3.5 text-xs text-amber-950 space-y-2">
              <p className="leading-relaxed">
                Sesión activa en este navegador: <strong>{user?.email}</strong>
                {isSuperadmin ? ` (Consola ${BRAND.productName})` : " (otro comercio)"}. Si inicias sesión aquí con un usuario de{" "}
                <strong>{brandInfo.name}</strong>, se reemplazará la sesión de este navegador.{" "}
                <span className="text-amber-800">
                  Tip: usa una ventana de incógnito para probar ambos perfiles en paralelo.
                </span>
              </p>
              <div className="flex flex-wrap gap-2">
                {isSuperadmin && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => navigate("/superadmin")}
                    className="h-7 text-[11px] bg-white"
                  >
                    Ir a Consola {BRAND.productName}
                  </Button>
                )}
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={async () => {
                    await signOut();
                  }}
                  className="h-7 text-[11px] text-amber-900 hover:bg-amber-100"
                >
                  Cerrar sesión actual
                </Button>
              </div>
            </div>
          )}

          {passwordUpdatedBanner && !isForgotPassword && (
            <Alert className="rounded-2xl border-emerald-200 bg-emerald-50 text-emerald-950">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              <AlertDescription className="ml-2 text-xs leading-relaxed">
                <strong>¡Contraseña actualizada correctamente!</strong> Ya puedes iniciar sesión con tu nueva contraseña.
              </AlertDescription>
            </Alert>
          )}

          {(inactiveAlert || wrongTenantAlert) && (
            <Alert variant="destructive" className="rounded-2xl">
              <ShieldAlert className="h-4 w-4" />
              <AlertDescription className="ml-2 text-xs">
                {wrongTenantAlert ||
                  "Tu cuenta está inactiva. Solicita activación al administrador del negocio."}
              </AlertDescription>
            </Alert>
          )}

          {isForgotPassword ? (
            <div className="space-y-4">
              <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3.5 text-xs text-slate-600 flex items-start gap-2.5">
                <KeyRound className="h-4 w-4 text-slate-500 shrink-0 mt-0.5" />
                <span>
                  Ingresa tu correo y te enviaremos un enlace seguro para crear una nueva contraseña.
                </span>
              </div>

              {recoverySentTo && (
                <Alert className="rounded-2xl border-emerald-200 bg-emerald-50 text-emerald-950">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  <AlertDescription className="ml-2 text-xs leading-relaxed">
                    Si el correo <strong>{recoverySentTo}</strong> está registrado, enviamos el enlace de recuperación. Revisa tu bandeja de entrada o carpeta de <strong>Spam</strong>. Si necesitas ayuda inmediata, solicita a tu administrador restablecer tu clave desde <em>Equipo</em>.
                  </AlertDescription>
                </Alert>
              )}

              <form onSubmit={handleResetRequest} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="recovery-email" className="text-xs font-bold text-slate-700">
                    Correo de Usuario
                  </Label>
                  <div className="relative">
                    <Mail className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <Input
                      id="recovery-email"
                      type="email"
                      placeholder={`usuario@${brandInfo.slug}.com`}
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      required
                      className="h-11 pl-10 rounded-xl"
                    />
                  </div>
                </div>

                <Button
                  type="submit"
                  disabled={loading}
                  className="w-full h-11 rounded-xl font-semibold gap-2 text-white shadow-md"
                  style={{ backgroundColor: swatchHex }}
                >
                  {loading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <span>Enviar Enlace de Recuperación</span>
                  )}
                </Button>

                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => {
                    setIsForgotPassword(false);
                    setRecoverySentTo(null);
                  }}
                  className="w-full text-xs text-slate-600 gap-1.5"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Volver a Iniciar Sesión
                </Button>
              </form>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="email" className="text-xs font-bold text-slate-700">
                  Correo de Usuario
                </Label>
                <div className="relative">
                  <Mail className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <Input
                    id="email"
                    type="email"
                    placeholder={`usuario@${brandInfo.slug}.com`}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    className="h-11 pl-10 rounded-xl"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="password" className="text-xs font-bold text-slate-700">
                    Contraseña
                  </Label>
                  <button
                    type="button"
                    onClick={() => {
                      setIsForgotPassword(true);
                      setRecoverySentTo(null);
                      setWrongTenantAlert(null);
                    }}
                    className="text-xs font-semibold hover:underline"
                    style={{ color: swatchHex }}
                  >
                    ¿Olvidaste tu contraseña?
                  </button>
                </div>
                <div className="relative">
                  <Lock className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <Input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    placeholder="••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    minLength={6}
                    className="h-11 pl-10 pr-10 rounded-xl"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <Button
                type="submit"
                disabled={loading}
                className="w-full h-11 rounded-xl font-semibold gap-2 text-white shadow-md"
                style={{ backgroundColor: swatchHex }}
              >
                {loading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <>
                    <span>Ingresar a {brandInfo.name}</span>
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </Button>
            </form>
          )}

          <div className="pt-4 border-t border-slate-100 flex items-center justify-between text-xs text-slate-400">
            <span>{BRAND_ENDORSED_NAME}</span>
            <a
              href={`/t/${brandInfo.slug}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-slate-600 hover:text-slate-900 font-medium"
            >
              Ver catálogo público <ExternalLink className="h-3 w-3" />
            </a>
          </div>
        </div>
      </main>
    );
  }

  // ===========================================================================
  // MODO B: PORTAL CORPORATIVO MUVENDI (/auth)
  // ===========================================================================
  return (
    <main className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-slate-50">
      {/* Panel Corporativo Oscuro Muvendi */}
      <section className="hidden lg:flex lg:col-span-6 xl:col-span-7 relative flex-col justify-between p-12 xl:p-16 overflow-hidden bg-slate-950 text-white">
        <div className="absolute -top-32 -left-32 w-96 h-96 rounded-full bg-blue-600/25 blur-3xl pointer-events-none" />
        <div className="absolute -bottom-32 -right-32 w-96 h-96 rounded-full bg-sky-500/15 blur-3xl pointer-events-none" />

        {/* Logotipo oficial Muvendi ("Vende fácil. Controla todo") */}
        <div className="relative z-10">
          <BrandMark variant="full" size={84} tone="light" />
        </div>

        {/* Tarjetas Arquitectónicas SaaS (sin fotos de heladería) */}
        <div className="relative z-10 my-10 space-y-6 max-w-xl">
          <h2 className="text-3xl xl:text-4xl font-extrabold leading-tight tracking-tight text-white">
            Un solo ecosistema POS para múltiples industrias y comercios.
          </h2>
          <p className="text-slate-400 text-base leading-relaxed">
            Administra clientes, planes, módulos e inventarios aislados desde una arquitectura unificada en tiempo real.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-2">
            <div className="rounded-2xl bg-white/5 border border-white/10 p-4 space-y-1.5 backdrop-blur-sm">
              <div className="w-8 h-8 rounded-lg bg-indigo-500/20 text-indigo-300 flex items-center justify-center">
                <ScanBarcode className="h-4 w-4" />
              </div>
              <p className="font-bold text-sm text-white">Retail &amp; Código de Barras</p>
              <p className="text-xs text-slate-400">
                Escaneo láser instantáneo, SKU, stock 1 a 1 y cobro express en un solo paso.
              </p>
            </div>

            <div className="rounded-2xl bg-white/5 border border-white/10 p-4 space-y-1.5 backdrop-blur-sm">
              <div className="w-8 h-8 rounded-lg bg-emerald-500/20 text-emerald-300 flex items-center justify-center">
                <UtensilsCrossed className="h-4 w-4" />
              </div>
              <p className="font-bold text-sm text-white">Restaurantes &amp; Recetas</p>
              <p className="text-xs text-slate-400">
                Salas, mesas, comandas térmicas, descuento por insumos y domicilios.
              </p>
            </div>

            <div className="rounded-2xl bg-white/5 border border-white/10 p-4 space-y-1.5 backdrop-blur-sm">
              <div className="w-8 h-8 rounded-lg bg-amber-500/20 text-amber-300 flex items-center justify-center">
                <BarChart3 className="h-4 w-4" />
              </div>
              <p className="font-bold text-sm text-white">Finanzas &amp; P&amp;G Real</p>
              <p className="text-xs text-slate-400">
                Arqueos de caja, costo promedio ponderado (CPP), gastos y utilidad neta.
              </p>
            </div>

            <div className="rounded-2xl bg-white/5 border border-white/10 p-4 space-y-1.5 backdrop-blur-sm">
              <div className="w-8 h-8 rounded-lg bg-sky-500/20 text-sky-300 flex items-center justify-center">
                <CheckCircle2 className="h-4 w-4" />
              </div>
              <p className="font-bold text-sm text-white">Aislamiento Multi-Tenant</p>
              <p className="text-xs text-slate-400">
                Datos, usuarios, impresoras y tiendas online `/t/:slug` 100% independientes.
              </p>
            </div>
          </div>
        </div>

        <div className="relative z-10 text-xs text-slate-500">
          © {new Date().getFullYear()} {BRAND.productName} · {BRAND.tagline}
        </div>
      </section>

      {/* Formulario de Autenticación */}
      <section className="lg:col-span-6 xl:col-span-5 flex flex-col items-center justify-center p-6 sm:p-10 lg:p-14">
        {/* Header Móvil */}
        <div className="lg:hidden flex flex-col items-center text-center mb-6">
          <BrandMark variant="full" size={64} />
        </div>

        <div className="w-full max-w-md bg-white rounded-3xl border border-slate-200 shadow-xl p-7 sm:p-10">
          <div className="mb-7">
            {isConsoleMode && (
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider bg-blue-50 text-[#0052CC] border border-blue-200 mb-3">
                Consola Privada Superadmin
              </span>
            )}
            <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
              {isForgotPassword
                ? "Recuperar Contraseña"
                : isSignUp
                ? "Crear cuenta inicial"
                : isConsoleMode
                ? "Acceso Administración"
                : "Iniciar Sesión"}
            </h2>
            <p className="mt-1.5 text-sm text-slate-500">
              {isForgotPassword
                ? "Te enviaremos un enlace a tu correo para asignar una nueva contraseña."
                : isSignUp
                ? `Registro en plataforma ${BRAND.productName}`
                : isConsoleMode
                ? "Ingresa con tu cuenta de administración para gestionar negocios, planes y módulos."
                : "Ingresa con tu correo y contraseña para abrir el punto de venta y panel de tu negocio."}
            </p>
          </div>

          {!isConsoleMode && session && isSuperadmin && !isSupportMode && !isForgotPassword && (
            <div className="mb-5 rounded-2xl border border-blue-200 bg-blue-50/70 p-3.5 text-xs text-slate-800 space-y-2">
              <p className="leading-relaxed">
                Tienes sesión de administración activa (<strong>{user?.email}</strong>). Puedes ir a
                tu consola o iniciar sesión aquí con la cuenta de cualquier comercio.
              </p>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  onClick={() => navigate("/superadmin")}
                  className="h-7 text-[11px] bg-[#0066FF] hover:bg-[#0052CC] text-white"
                >
                  Ir a Consola {BRAND.productName}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={async () => {
                    await signOut();
                  }}
                  className="h-7 text-[11px] bg-white"
                >
                  Cerrar sesión
                </Button>
              </div>
            </div>
          )}

          {passwordUpdatedBanner && !isForgotPassword && (
            <Alert className="mb-6 rounded-2xl border-emerald-200 bg-emerald-50 text-emerald-950">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              <AlertDescription className="ml-2 text-xs leading-relaxed">
                <strong>¡Contraseña actualizada correctamente!</strong> Ya puedes iniciar sesión con tu nueva contraseña.
              </AlertDescription>
            </Alert>
          )}

          {inactiveAlert && (
            <Alert variant="destructive" className="mb-6 rounded-2xl">
              <ShieldAlert className="h-4 w-4" />
              <AlertDescription className="ml-2 text-xs">
                Cuenta pendiente de activación por el administrador.
              </AlertDescription>
            </Alert>
          )}

          {isForgotPassword ? (
            <div className="space-y-5">
              {recoverySentTo && (
                <Alert className="rounded-2xl border-emerald-200 bg-emerald-50 text-emerald-950">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  <AlertDescription className="ml-2 text-xs leading-relaxed">
                    Si el correo <strong>{recoverySentTo}</strong> existe, recibirás un enlace de recuperación. Revisa tu bandeja de entrada o <strong>Spam</strong>.
                  </AlertDescription>
                </Alert>
              )}

              <form onSubmit={handleResetRequest} className="space-y-5">
                <div className="space-y-2">
                  <Label htmlFor="recovery-email-corp" className="text-xs font-bold text-slate-700">
                    Correo Electrónico
                  </Label>
                  <div className="relative">
                    <Mail className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <Input
                      id="recovery-email-corp"
                      type="email"
                      placeholder="usuario@empresa.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      required
                      className="h-12 pl-10 rounded-xl"
                    />
                  </div>
                </div>

                <Button
                  type="submit"
                  disabled={loading}
                  className="w-full h-12 text-sm font-semibold rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white shadow-md shadow-indigo-600/20 gap-2"
                >
                  {loading ? (
                    <Loader2 className="h-5 w-5 animate-spin" />
                  ) : (
                    <span>Enviar Enlace de Recuperación</span>
                  )}
                </Button>

                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => {
                    setIsForgotPassword(false);
                    setRecoverySentTo(null);
                  }}
                  className="w-full text-xs text-slate-600 gap-1.5"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Volver a Iniciar Sesión
                </Button>
              </form>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-5">
              <div className="space-y-2">
                <Label htmlFor="email" className="text-xs font-bold text-slate-700">
                  Correo Electrónico
                </Label>
                <div className="relative">
                  <Mail className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <Input
                    id="email"
                    type="email"
                    placeholder="usuario@empresa.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    className="h-12 pl-10 rounded-xl"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label htmlFor="password" className="text-xs font-bold text-slate-700">
                    Contraseña
                  </Label>
                  {!isSignUp && (
                    <button
                      type="button"
                      onClick={() => {
                        setIsForgotPassword(true);
                        setRecoverySentTo(null);
                        setInactiveAlert(false);
                      }}
                      className="text-xs font-semibold text-indigo-600 hover:underline"
                    >
                      ¿Olvidaste tu contraseña?
                    </button>
                  )}
                </div>
                <div className="relative">
                  <Lock className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <Input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    placeholder="••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    minLength={6}
                    className="h-12 pl-10 pr-11 rounded-xl"
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-slate-400 hover:text-slate-700"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <Button
                type="submit"
                disabled={loading}
                className="w-full h-12 text-sm font-semibold rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white shadow-md shadow-indigo-600/20 gap-2"
              >
                {loading ? (
                  <Loader2 className="h-5 w-5 animate-spin" />
                ) : (
                  <>
                    <span>{isSignUp ? "Registrarse" : "Continuar"}</span>
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </Button>
            </form>
          )}

          {!isForgotPassword && (
            <div className="mt-7 pt-5 border-t border-slate-100 space-y-3">
              {allowInitialSetup ? (
                <div className="text-center text-xs text-slate-500">
                  <span>{isSignUp ? "¿Ya tienes cuenta?" : "¿Configuración inicial?"}</span>
                  <button
                    type="button"
                    onClick={() => {
                      setIsSignUp(!isSignUp);
                      setInactiveAlert(false);
                    }}
                    className="text-blue-600 font-bold hover:underline ml-1.5"
                  >
                    {isSignUp ? "Iniciar sesión" : "Crear cuenta"}
                  </button>
                </div>
              ) : (
                <div className="flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
                  <span>
                    {isConsoleMode
                      ? "Portal exclusivo de administración"
                      : "Te llevamos directo a tu negocio al entrar."}
                  </span>
                  <Link
                    to="/home"
                    className="text-[#0066FF] font-semibold hover:underline shrink-0"
                  >
                    ← Volver a muvendi.app
                  </Link>
                </div>
              )}
            </div>
          )}
        </div>
      </section>
    </main>
  );
}
