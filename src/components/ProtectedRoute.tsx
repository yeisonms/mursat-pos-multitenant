import { Navigate, useNavigate } from "react-router-dom";
import { ShieldAlert, ArrowLeft, Loader2, Building2, LogOut } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import {
  hasAllowedRole,
  getDefaultRouteForRole,
  ROLE_LABELS,
} from "@/lib/roleAccess";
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
    signOut,
  } = useAuth();
  const navigate = useNavigate();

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

  // Si el negocio (tenant) fue pausado o suspendido por Mursat Solutions
  if (
    tenant &&
    (tenant.is_active === false || tenant.subscription_status === "suspended") &&
    !isSuperadmin
  ) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 bg-background">
        <div className="max-w-md w-full bg-card rounded-2xl border border-border/70 shadow-premium p-8 text-center space-y-5">
          <div className="w-14 h-14 rounded-2xl bg-amber-500/15 text-amber-600 flex items-center justify-center mx-auto">
            <Building2 className="h-7 w-7" />
          </div>
          <div className="space-y-1.5">
            <h1 className="font-headline text-2xl font-bold text-foreground">
              Negocio temporalmente inactivo
            </h1>
            <p className="text-sm text-muted-foreground leading-relaxed">
              El acceso operativo para <strong className="text-foreground">{tenant.name}</strong> se
              encuentra pausado o con suscripción vencida. Contacta a soporte de{" "}
              <strong>{BRAND.productName}</strong>.
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            onClick={async () => {
              await signOut();
              navigate(tenant.slug ? `/login/${tenant.slug}` : "/auth", { replace: true });
            }}
            className="rounded-xl gap-2"
          >
            <LogOut className="h-4 w-4" />
            Cerrar sesión
          </Button>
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
