import { useEffect } from "react";
import { Outlet, useNavigate } from "react-router-dom";
import { ShieldCheck, LogOut, ArrowRight } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { applyTenantTheme } from "@/lib/themes";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { BRAND, BRAND_CONSOLE_NAME } from "@/config/brand";

export default function SuperadminLayout() {
  const { user, tenant, isSupportMode, signOut } = useAuth();
  const navigate = useNavigate();

  // Garantizar que la Consola Master de Muvendi use siempre su identidad corporativa
  useEffect(() => {
    applyTenantTheme("mursat-indigo");
    document.title = BRAND_CONSOLE_NAME;
    return () => {
      if (tenant?.theme_preset) {
        applyTenantTheme(tenant.theme_preset);
      }
    };
  }, [tenant?.theme_preset]);

  const handleLogout = async () => {
    await signOut();
    navigate("/admin-muvendi", { replace: true });
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {/* Corporate Dark Command Header */}
      <header className="bg-slate-950 text-white border-b border-slate-800 sticky top-0 z-40 shadow-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-white p-1.5 flex items-center justify-center shadow-lg shrink-0 overflow-hidden">
              <img
                src={BRAND.assets.logoMark}
                alt={BRAND.productName}
                className="w-full h-full object-contain"
              />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-bold text-base sm:text-lg tracking-tight text-white truncate">
                  {BRAND.productName}
                </span>
                <Badge className="bg-blue-500/20 text-sky-300 border border-sky-400/30 hover:bg-blue-500/20 text-[10px] uppercase tracking-wider font-semibold px-2 py-0">
                  <ShieldCheck className="h-3 w-3 mr-1" />
                  Superadmin
                </Badge>
              </div>
              <p className="text-[11px] text-slate-400 hidden sm:block">
                {BRAND.tagline} · Consola Central Multi-Negocio
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {isSupportMode && tenant && (
              <Button
                size="sm"
                variant="secondary"
                onClick={() => navigate("/admin/products")}
                className="hidden md:inline-flex bg-indigo-600 hover:bg-indigo-500 text-white border-0 h-9 text-xs gap-1.5"
              >
                Volver a soporte: {tenant.name}
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            )}
            <span className="text-xs text-slate-400 hidden lg:inline truncate max-w-[200px]">
              {user?.email}
            </span>
            <Button
              variant="ghost"
              size="sm"
              onClick={handleLogout}
              className="text-slate-300 hover:text-white hover:bg-slate-800 h-9 px-3 gap-1.5"
            >
              <LogOut className="h-4 w-4" />
              <span className="text-xs font-medium">Salir</span>
            </Button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-8">
        <Outlet />
      </main>
    </div>
  );
}
