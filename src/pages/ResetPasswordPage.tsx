import { useState, useEffect, useRef } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { applyTenantTheme, TENANT_THEME_PRESETS, type TenantThemePreset } from "@/lib/themes";
import {
  parseRecoveryErrorFromUrl,
  validateNewPasswordPair,
  mapAuthRecoveryError,
} from "@/lib/passwordRecovery";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { toast } from "sonner";
import { BRAND, BRAND_ENDORSED_NAME } from "@/config/brand";
import {
  Loader2,
  Lock,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertTriangle,
  Layers,
  KeyRound,
  ArrowLeft,
} from "lucide-react";

interface PublicBrandInfo {
  id: string;
  name: string;
  slug: string;
  logo_url: string | null;
  theme_preset?: TenantThemePreset;
}

const RESET_DONE_STORAGE_KEY = "mursat_pwd_reset_done_at";

function wasPasswordJustReset(): boolean {
  try {
    const raw = sessionStorage.getItem(RESET_DONE_STORAGE_KEY);
    if (!raw) return false;
    const elapsed = Date.now() - Number(raw);
    if (elapsed >= 0 && elapsed < 60_000) return true;
    sessionStorage.removeItem(RESET_DONE_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
  return false;
}

export default function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { session, user, loading: authLoading, clearPasswordRecovery, signOut } = useAuth();

  const slug = searchParams.get("slug")?.trim().toLowerCase() || null;
  const loginPath = slug ? `/login/${slug}` : "/auth";

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [verifyingToken, setVerifyingToken] = useState(true);
  const [tokenError, setTokenError] = useState<string | null>(null);
  const [done, setDone] = useState(() => wasPasswordJustReset());
  const tokenHandledRef = useRef(false);

  const { data: brandInfo } = useQuery<PublicBrandInfo | null>({
    queryKey: ["reset-password-brand", slug],
    enabled: !!slug,
    queryFn: async () => {
      if (!slug) return null;
      const { data: rpcBrand, error: rpcErr } = await supabase.rpc(
        "get_tenant_public_brand",
        { p_slug: slug }
      );
      if (!rpcErr && rpcBrand) {
        return rpcBrand as unknown as PublicBrandInfo;
      }
      const { data: fallback } = await supabase
        .from("tenants")
        .select("id, name, slug, logo_url")
        .eq("slug", slug)
        .maybeSingle();
      return (fallback as PublicBrandInfo | null) ?? null;
    },
  });

  useEffect(() => {
    if (slug && brandInfo?.theme_preset) {
      applyTenantTheme(brandInfo.theme_preset);
      document.title = `${brandInfo.name} — Nueva Contraseña`;
    } else if (!slug) {
      applyTenantTheme("mursat-indigo");
      document.title = `${BRAND.productName} — Nueva Contraseña`;
    }
  }, [slug, brandInfo]);

  useEffect(() => {
    if (done) {
      tokenHandledRef.current = true;
      setVerifyingToken(false);
      return;
    }
    if (tokenHandledRef.current) return;

    const urlError = parseRecoveryErrorFromUrl(location.search, location.hash);
    if (urlError) {
      tokenHandledRef.current = true;
      setTokenError(urlError);
      setVerifyingToken(false);
      return;
    }

    const tokenHash = searchParams.get("token_hash");
    const typeParam = searchParams.get("type");
    const codeParam = searchParams.get("code");

    if (tokenHash && typeParam === "recovery") {
      tokenHandledRef.current = true;
      supabase.auth
        .verifyOtp({ token_hash: tokenHash, type: "recovery" })
        .then(({ error }) => {
          if (error) {
            setTokenError(mapAuthRecoveryError(error.message));
          }
          setVerifyingToken(false);
        });
      return;
    }

    if (codeParam) {
      tokenHandledRef.current = true;
      supabase.auth
        .getSession()
        .then(async ({ data }) => {
          if (!data.session) {
            const { error } = await supabase.auth.exchangeCodeForSession(codeParam);
            if (error) {
              setTokenError(mapAuthRecoveryError(error.message));
            }
          }
          setVerifyingToken(false);
        });
      return;
    }

    // Flujo implícito (#access_token=...&type=recovery) o sesión ya resuelta por detectSessionInUrl
    if (!authLoading) {
      const hasHashToken = location.hash.includes("access_token=");
      if (session || !hasHashToken) {
        tokenHandledRef.current = true;
        setVerifyingToken(false);
      } else {
        const timer = setTimeout(() => {
          tokenHandledRef.current = true;
          setVerifyingToken(false);
        }, 1200);
        return () => clearTimeout(timer);
      }
    }
  }, [authLoading, session, location.search, location.hash, searchParams]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const validationErr = validateNewPasswordPair(password, confirmPassword);
    if (validationErr) {
      toast.error(validationErr);
      return;
    }

    setSubmitting(true);
    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;

      // Marcar como completado (en memoria y sessionStorage) ANTES de cerrar sesión
      // y redirigir directo al login con aviso verde de confirmación.
      try {
        sessionStorage.setItem(RESET_DONE_STORAGE_KEY, String(Date.now()));
      } catch {
        // ignore storage errors
      }
      setDone(true);
      clearPasswordRecovery();
      toast.success("Contraseña actualizada correctamente");
      await signOut().catch(() => {});
      navigate(`${loginPath}?passwordUpdated=1`, { replace: true });
    } catch (err: any) {
      toast.error(mapAuthRecoveryError(err?.message));
    } finally {
      setSubmitting(false);
    }
  };

  const swatchHex =
    (brandInfo?.theme_preset &&
      TENANT_THEME_PRESETS[brandInfo.theme_preset]?.swatchHex) ||
    "#4F46E5";

  return (
    <main className="min-h-screen flex items-center justify-center bg-slate-50 p-4 sm:p-8">
      <div className="w-full max-w-md bg-white rounded-3xl border border-slate-200 shadow-xl p-7 sm:p-10 space-y-6">
        {/* Encabezado Marca Blanca o Mursat */}
        <div className="flex flex-col items-center text-center space-y-3">
          {brandInfo?.logo_url ? (
            <img
              src={brandInfo.logo_url}
              alt={brandInfo.name}
              className="w-16 h-16 rounded-2xl object-contain border border-slate-200 bg-white p-1 shadow-sm"
            />
          ) : !slug && BRAND.assets.logoMark ? (
            <img
              src={BRAND.assets.logoMark}
              alt={BRAND.productName}
              className="w-16 h-16 rounded-2xl object-contain border border-slate-200 bg-white p-2 shadow-sm"
            />
          ) : (
            <div
              className="w-14 h-14 rounded-2xl flex items-center justify-center text-white shadow-md"
              style={{ backgroundColor: swatchHex }}
            >
              {slug ? <KeyRound className="h-7 w-7" /> : <Layers className="h-7 w-7" />}
            </div>
          )}
          <div>
            <span className="text-[11px] font-bold uppercase tracking-widest text-slate-400">
              {brandInfo ? brandInfo.name : BRAND_ENDORSED_NAME}
            </span>
            <h1 className="text-2xl font-extrabold text-slate-900 mt-0.5">
              Restablecer Contraseña
            </h1>
          </div>
        </div>

        {verifyingToken ? (
          <div className="py-10 flex flex-col items-center gap-3 text-center">
            <Loader2 className="h-8 w-8 animate-spin text-indigo-600" />
            <p className="text-sm text-slate-500">Validando enlace de recuperación...</p>
          </div>
        ) : done ? (
          <div className="space-y-5 text-center">
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5 space-y-2">
              <CheckCircle2 className="h-10 w-10 text-emerald-600 mx-auto" />
              <h2 className="font-bold text-slate-900 text-base">
                ¡Contraseña actualizada!
              </h2>
              <p className="text-xs text-slate-600 leading-relaxed">
                Ya puedes iniciar sesión con tu nueva contraseña.
              </p>
            </div>
            <Button
              onClick={() => {
                try {
                  sessionStorage.removeItem(RESET_DONE_STORAGE_KEY);
                } catch {
                  // ignore
                }
                navigate(loginPath, { replace: true });
              }}
              className="w-full h-11 rounded-xl font-semibold text-white"
              style={{ backgroundColor: swatchHex }}
            >
              Ir a Iniciar Sesión
            </Button>
          </div>
        ) : tokenError || !session ? (
          <div className="space-y-5">
            <Alert variant="destructive" className="rounded-2xl">
              <AlertTriangle className="h-4 w-4" />
              <AlertDescription className="ml-2 text-xs leading-relaxed">
                {tokenError ||
                  "El enlace de recuperación no es válido, ya fue utilizado o expiró. Solicita un nuevo correo desde la pantalla de acceso."}
              </AlertDescription>
            </Alert>
            <Button
              onClick={() => navigate(`${loginPath}?forgot=1`, { replace: true })}
              className="w-full h-11 rounded-xl font-semibold text-white"
              style={{ backgroundColor: swatchHex }}
            >
              Solicitar nuevo enlace
            </Button>
            <Button
              variant="ghost"
              onClick={() => navigate(loginPath, { replace: true })}
              className="w-full text-xs text-slate-500 gap-1.5"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Volver a Iniciar Sesión
            </Button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {user?.email && (
              <div className="rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2.5 text-xs text-slate-600 text-center">
                Cuenta: <strong className="text-slate-900">{user.email}</strong>
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="new_password" className="text-xs font-bold text-slate-700">
                Nueva Contraseña
              </Label>
              <div className="relative">
                <Lock className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <Input
                  id="new_password"
                  type={showPassword ? "text" : "password"}
                  placeholder="Mínimo 6 caracteres"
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

            <div className="space-y-1.5">
              <Label htmlFor="confirm_password" className="text-xs font-bold text-slate-700">
                Confirmar Nueva Contraseña
              </Label>
              <div className="relative">
                <Lock className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <Input
                  id="confirm_password"
                  type={showConfirm ? "text" : "password"}
                  placeholder="Repite tu contraseña"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required
                  minLength={6}
                  className="h-11 pl-10 pr-10 rounded-xl"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirm((prev) => !prev)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                >
                  {showConfirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <Button
              type="submit"
              disabled={submitting}
              className="w-full h-11 rounded-xl font-semibold text-white shadow-md"
              style={{ backgroundColor: swatchHex }}
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                "Guardar Nueva Contraseña"
              )}
            </Button>
          </form>
        )}
      </div>
    </main>
  );
}
