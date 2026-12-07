import { Navigate, useNavigate } from "react-router-dom";
import { ShieldAlert, ArrowLeft, Loader2 } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import {
  hasAllowedRole,
  getDefaultRouteForRole,
  ROLE_LABELS,
} from "@/lib/roleAccess";

interface ProtectedRouteProps {
  children: React.ReactNode;
  allowedRoles?: readonly string[];
}

export default function ProtectedRoute({
  children,
  allowedRoles,
}: ProtectedRouteProps) {
  const { session, loading, isActive, profileLoading, role } = useAuth();
  const navigate = useNavigate();

  if (loading || profileLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!session) {
    return <Navigate to="/auth" replace />;
  }

  if (isActive === false) {
    return <Navigate to="/auth?inactive=true" replace />;
  }

  if (!hasAllowedRole(role, allowedRoles)) {
    const fallbackRoute = getDefaultRouteForRole(role);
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
