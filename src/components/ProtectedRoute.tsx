import { useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import {
  ShieldAlert,
  ArrowLeft,
  Loader2,
  Building2,
  LogOut,
  MessageCircle,
  RefreshCw,
  Clock,
  CreditCard,
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import {
  hasAllowedRole,
  getDefaultRouteForRole,
  ROLE_LABELS,
} from "@/lib/roleAccess";
import {
  buildSupportBillingWhatsappUrl,
  evaluateTenantSubscription,
  formatIsoDateEsCo,
} from "@/lib/subscription";
import { SAAS_PLANS, type PlanCode } from "@/lib/themes";
import type { TenantModuleKey } from "@/types/database";
import { BRAND } from "@/config/brand";

interface ProtectedRouteProps {
  children: React.ReactNode;
  allowedRoles?: readonly string[];
  requiredModule?: TenantModuleKey;
  requireSuperadmin?: boolean;
  allowWithoutTenant?: boolean;
}

export default function ProtectedRoute({
  children,
  allowedRoles,
  requiredModule,
  requireSuperadmin = false,
  allowWithoutTenant = false,
}: ProtectedRouteProps) {
  const {
    session,
    loading,
    isActive,
    profileLoading,
    role,
    tenantId,
    tenant,
    isSuperadmin,
    modules,
    hasModule,
    refreshProfile,
    signOut,
  } = useAuth();
  const navigate = useNavigate();
  const [checkingAccess, setCheckingAccess] = useState(false);

  if (loading || profileLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!session) {
    return <Navigate to={requireSuperadmin ? "/admin-muvendi" : "/auth"} replace />;
  }

  if (isActive === false) {
    return (
      <Navigate
        to={requireSuperadmin ? "/admin-muvendi?inactive=true" : "/auth?inactive=true"}
        replace
      />
    );
  }

  // Si la ruta exige Superadmin (Consola Mursat Solutions)
  if (requireSuperadmin) {
    const canBootstrapFirstTenant = role === "admin" && !tenantId;
    if (!isSuperadmin && !canBootstrapFirstTenant) {
      const fallbackRoute = getDefaultRouteForRole(role, modules);
      return <Navigate to={fallbackRoute} replace />;
    }
    return <>{children}</>;
  }

  // Si es Superadmin puro (sin estar en Modo Soporte dentro de una tienda), mantenerlo en /superadmin
  if (!allowWithoutTenant && isSuperadmin && !tenantId) {
    return <Navigate to="/superadmin" replace />;
  }

  // Si el negocio (tenant) fue pausado manualmente o venció su prueba/gracia de pago
  const subscriptionEval = tenant
    ? evaluateTenantSubscription(tenant, { role, isSuperadmin })
    : null;

  if (tenant && subscriptionEval?.isBlocked && !isSuperadmin) {
    const planKey = (
      tenant.plan_code && tenant.plan_code in SAAS_PLANS ? tenant.plan_code : "pro"
    ) as PlanCode;
    const planName = SAAS_PLANS[planKey].name;
    const monthlyPrice =
      typeof tenant.monthly_price === "number" && !Number.isNaN(tenant.monthly_price)
        ? tenant.monthly_price
        : SAAS_PLANS[planKey].suggestedMonthlyCop;
    const whatsappUrl = buildSupportBillingWhatsappUrl(tenant, subscriptionEval);

    const isTrialExpired = subscriptionEval.blockReason === "trial_expired";
    const isSubExpired = subscriptionEval.blockReason === "subscription_expired";

    const HeadingIcon = isTrialExpired
      ? Clock
      : isSubExpired
      ? CreditCard
      : Building2;

    const iconWrapClass = isTrialExpired
      ? "bg-amber-500/15 text-amber-600"
      : "bg-red-500/15 text-red-600";

    const headingText = isTrialExpired
      ? "Tu período de prueba finalizó"
      : isSubExpired
      ? "Suscripción vencida — Acceso pausado"
      : "Negocio temporalmente inactivo";

    const descriptionNode = isTrialExpired ? (
      <>
        La prueba gratuita de <strong className="text-foreground">{tenant.name}</strong>{" "}
        finalizó el {formatIsoDateEsCo(subscriptionEval.endsAt)}. Activa tu plan para
        continuar vendiendo y gestionando tu negocio.
      </>
    ) : isSubExpired ? (
      <>
        La suscripción de <strong className="text-foreground">{tenant.name}</strong>{" "}
        venció el {formatIsoDateEsCo(subscriptionEval.endsAt)} y finalizó el período de
        gracia de 3 días.
      </>
    ) : (
      <>
        El acceso operativo para{" "}
        <strong className="text-foreground">{tenant.name}</strong> se encuentra pausado
        manualmente. Contacta a soporte de <strong>{BRAND.productName}</strong> para
        reactivarlo.
      </>
    );

    const primaryCtaLabel = isTrialExpired
      ? "Activar mi plan por WhatsApp"
      : isSubExpired
      ? "Enviar comprobante por WhatsApp"
      : "Contactar soporte por WhatsApp";

    const handleVerifyAccess = async () => {
      if (!refreshProfile) return;
      setCheckingAccess(true);
      try {
        await refreshProfile();
      } finally {
        setCheckingAccess(false);
      }
    };

    return (
      <div className="min-h-screen flex items-center justify-center p-6 bg-background">
        <div className="max-w-md w-full bg-card rounded-2xl border border-border/70 shadow-premium p-8 text-center space-y-5">
          <div
            className={`w-14 h-14 rounded-2xl flex items-center justify-center mx-auto ${iconWrapClass}`}
          >
            <HeadingIcon className="h-7 w-7" />
          </div>
          <div className="space-y-2">
            <h1 className="font-headline text-2xl font-bold text-foreground">
              {headingText}
            </h1>
            <p className="text-sm text-muted-foreground leading-relaxed">
              {descriptionNode}
            </p>
          </div>

          <div className="rounded-xl bg-muted/50 border border-border/60 p-3.5 text-xs space-y-1.5 text-left">
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Plan</span>
              <strong className="text-foreground">{planName}</strong>
            </div>
            {monthlyPrice > 0 && (
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Mensualidad</span>
                <strong className="text-foreground">
                  ${Math.round(monthlyPrice).toLocaleString("es-CO")} COP
                </strong>
              </div>
            )}
            {subscriptionEval.endsAt && (
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Vencimiento</span>
                <strong className="text-foreground">
                  {formatIsoDateEsCo(subscriptionEval.endsAt)}
                </strong>
              </div>
            )}
          </div>

          <p className="text-xs text-muted-foreground">
            Tus productos, ventas, clientes e inventario siguen guardados de forma segura.
          </p>

          <div className="flex flex-col gap-2.5 pt-1">
            <Button
              asChild
              className="w-full rounded-xl gap-2 bg-emerald-600 hover:bg-emerald-700 text-white"
            >
              <a href={whatsappUrl} target="_blank" rel="noreferrer">
                <MessageCircle className="h-4 w-4" />
                {primaryCtaLabel}
              </a>
            </Button>

            {refreshProfile && (
              <Button
                type="button"
                variant="secondary"
                disabled={checkingAccess}
                onClick={handleVerifyAccess}
                className="w-full rounded-xl gap-2"
              >
                {checkingAccess ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <RefreshCw className="h-4 w-4" />
                )}
                Ya pagué, verificar acceso
              </Button>
            )}

            <Button
              type="button"
              variant="outline"
              onClick={async () => {
                await signOut();
                navigate(tenant.slug ? `/login/${tenant.slug}` : "/auth", { replace: true });
              }}
              className="w-full rounded-xl gap-2"
            >
              <LogOut className="h-4 w-4" />
              Cerrar sesión
            </Button>
          </div>
        </div>
      </div>
    );
  }

  const fallbackRoute = getDefaultRouteForRole(role, modules);

  if (requiredModule && hasModule && !hasModule(requiredModule)) {
    return <Navigate to={fallbackRoute} replace />;
  }

  if (!isSuperadmin && !hasAllowedRole(role, allowedRoles)) {
    const roleLabel = role ? ROLE_LABELS[role] || role : "Sin rol asignado";

    return (
      <div className="min-h-[70vh] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-card rounded-2xl border border-border/70 shadow-premium p-8 text-center space-y-5">
          <div className="w-14 h-14 rounded-2xl bg-destructive/10 text-destructive flex items-center justify-center mx-auto">
            <ShieldAlert className="h-7 w-7" />
          </div>
          <div className="space-y-1.5">
            <h1 className="font-headline text-2xl font-bold text-foreground">
              Acceso restringido
            </h1>
            <p className="text-sm text-muted-foreground leading-relaxed">
              Tu rol actual (<strong className="text-foreground">{roleLabel}</strong>) no
              tiene permisos para acceder a esta sección del sistema.
            </p>
          </div>
          <div className="pt-1 flex flex-col sm:flex-row gap-2 justify-center">
            <Button
              type="button"
              onClick={() => navigate(fallbackRoute, { replace: true })}
              className="rounded-xl gap-2"
            >
              <ArrowLeft className="h-4 w-4" />
              Ir a mi área de trabajo
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
