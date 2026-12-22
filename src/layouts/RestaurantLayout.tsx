import { useState, useMemo, useEffect } from "react";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { NavLink } from "@/components/NavLink";
import { useAuth } from "@/contexts/AuthContext";
import {
  LogOut,
  ArrowLeft,
  Menu,
  RefreshCw,
  UtensilsCrossed,
  Monitor,
  Truck,
  DollarSign,
  IceCreamCone,
  BookOpen,
  Store,
  Sparkles,
  KeyRound,
  Users,
  BookOpenCheck,
} from "lucide-react";
import { ChangePasswordDialog } from "@/components/admin/ChangePasswordDialog";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { useIsMobile } from "@/hooks/use-mobile";
import { DateTimeHeader } from "@/components/ui/DateTimeHeader";
import { DeliveryNotificationsBell } from "@/components/DeliveryNotificationsBell";
import { usePendingTableRequests } from "@/hooks/useTableOrderRequests";
import { usePendingWaiterCalls } from "@/hooks/useWaiterCalls";
import { shouldRoleReceiveWaiterCalls } from "@/lib/waiterCalls";
import { SupportModeBanner } from "@/components/SupportModeBanner";
import { SubscriptionNotice } from "@/components/SubscriptionNotice";
import {
  ROUTE_ROLE_GROUPS,
  hasAllowedRole,
  getAdminIndexRouteForRole,
} from "@/lib/roleAccess";
import type { TenantModuleKey } from "@/types/database";
import { BRAND, buildPanelDocumentTitle } from "@/config/brand";
import { BrandFooterCredit } from "@/components/BrandMark";

interface MobileNavItem {
  title: string;
  url: string;
  icon: typeof Monitor;
  emoji: string;
  allowedRoles?: readonly string[];
  requiredModule?: TenantModuleKey;
}

const allDesktopTabs: {
  title: string;
  url: string;
  icon: typeof Monitor;
  requiredModule?: TenantModuleKey;
}[] = [
  { title: "Mostrador", url: "/restaurant/counter", icon: Monitor },
  { title: "Mesas", url: "/restaurant/tables", icon: UtensilsCrossed, requiredModule: "usa_mesas" },
  { title: "Domicilio", url: "/restaurant/delivery", icon: Truck, requiredModule: "usa_domicilios" },
];

const allMobileNavItems: MobileNavItem[] = [
  { title: "Mesas", url: "/restaurant/tables", icon: UtensilsCrossed, emoji: "🍽️", requiredModule: "usa_mesas" },
  { title: "Mostrador", url: "/restaurant/counter", icon: Monitor, emoji: "🛍️" },
  { title: "Domicilios", url: "/restaurant/delivery", icon: Truck, emoji: "🛵", requiredModule: "usa_domicilios" },
  { title: "Clientes", url: "/admin/customers", icon: Users, emoji: "👥", allowedRoles: ROUTE_ROLE_GROUPS.OPERATIONS_ADMIN, requiredModule: "usa_clientes" },
  { title: "Créditos", url: "/admin/credits", icon: BookOpenCheck, emoji: "📒", allowedRoles: ROUTE_ROLE_GROUPS.OPERATIONS_ADMIN, requiredModule: "usa_creditos" },
  { title: "Proveedores", url: "/admin/suppliers", icon: Store, emoji: "🏭", allowedRoles: ROUTE_ROLE_GROUPS.CATALOG_AND_FINANCE, requiredModule: "usa_proveedores" },
  { title: "Ventas", url: "/admin/sales", icon: DollarSign, emoji: "💰", allowedRoles: ROUTE_ROLE_GROUPS.OPERATIONS_ADMIN },
  { title: "Guía de Uso", url: "/admin/guia", icon: BookOpen, emoji: "📖" },
];

export default function RestaurantLayout() {
  const location = useLocation();
  const navigate = useNavigate();
  const { signOut, user, role, tenant, isSuperadmin, modules, hasModule } = useAuth();
  const isMobile = useIsMobile();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [changePasswordOpen, setChangePasswordOpen] = useState(false);
  const { data: pendingTableRequests = [] } = usePendingTableRequests(hasModule("usa_mesas"));
  const canReceiveWaiterCalls =
    hasModule("usa_mesas") && shouldRoleReceiveWaiterCalls(role, tenant?.settings, isSuperadmin);
  const { data: pendingWaiterCalls = [] } = usePendingWaiterCalls(canReceiveWaiterCalls);
  const pendingTableCount = pendingTableRequests.length + pendingWaiterCalls.length;

  const brandName = tenant?.name || BRAND.productName;
  const BrandIcon =
    tenant?.business_type === "heladeria"
      ? IceCreamCone
      : tenant?.business_type === "retail"
      ? Store
      : tenant?.business_type === "mixto"
      ? Sparkles
      : UtensilsCrossed;

  useEffect(() => {
    document.title = buildPanelDocumentTitle(tenant?.name);
  }, [tenant?.name]);

  const desktopTabs = useMemo(
    () =>
      allDesktopTabs.filter(
        (t) => !t.requiredModule || hasModule(t.requiredModule)
      ),
    [hasModule]
  );

  const visibleMobileItems = useMemo(
    () =>
      allMobileNavItems.filter((item) => {
        if (item.requiredModule && !hasModule(item.requiredModule)) return false;
        if (!isSuperadmin && item.allowedRoles && (!role || !item.allowedRoles.includes(role))) {
          return false;
        }
        return true;
      }),
    [role, isSuperadmin, hasModule]
  );

  if (isMobile) {
    return (
      <div className="min-h-screen flex flex-col w-full bg-background">
        <SupportModeBanner />
        <SubscriptionNotice />
        <header className="bg-navbar text-navbar-foreground h-14 flex items-center px-4 justify-between shrink-0 z-50 shadow-sm">
          <div className="flex items-center gap-3 min-w-0">
            <Sheet open={drawerOpen} onOpenChange={setDrawerOpen}>
              <SheetTrigger asChild>
                <Button variant="ghost" size="icon" className="text-navbar-foreground hover:bg-white/10 shrink-0">
                  <Menu className="h-5 w-5" />
                </Button>
              </SheetTrigger>
              <SheetContent side="left" className="w-72 p-0 flex flex-col">
                <div className="px-5 py-5 border-b border-border bg-pastel-pink/35 flex items-center gap-2.5">
                  {tenant?.logo_url ? (
                    <img
                      src={tenant.logo_url}
                      alt={brandName}
                      className="w-8 h-8 rounded-xl object-cover border border-border bg-white"
                    />
                  ) : (
                    <div className="w-8 h-8 rounded-xl bg-pastel-pink flex items-center justify-center text-primary">
                      <BrandIcon className="h-4 w-4" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="font-headline text-sm font-bold text-primary truncate">{brandName}</p>
                    <p className="text-xs text-muted-foreground">Punto de Venta</p>
                  </div>
                </div>
                <nav className="flex-1 py-2">
                  {visibleMobileItems.map((item) => {
                    const isActive = location.pathname.startsWith(item.url);
                    return (
                      <button
                        key={item.url}
                        onClick={() => {
                          navigate(item.url);
                          setDrawerOpen(false);
                        }}
                        className={`w-full flex items-center gap-3 px-5 py-3.5 text-left text-base transition-colors ${
                          isActive
                            ? "bg-primary text-primary-foreground font-semibold rounded-lg mx-2 w-auto"
                            : "text-foreground hover:bg-muted"
                        }`}
                      >
                        <span className="text-lg">{item.emoji}</span>
                        <span className="flex-1">{item.title}</span>
                        {item.url === "/restaurant/tables" && pendingTableCount > 0 && (
                          <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-amber-500 text-white text-[11px] font-bold flex items-center justify-center animate-pulse">
                            {pendingTableCount}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </nav>
                <div className="border-t border-border px-5 py-4 space-y-2">
                  <div className="text-sm font-medium truncate">{user?.email ?? ""}</div>
                  <button
                    onClick={() => {
                      setDrawerOpen(false);
                      setChangePasswordOpen(true);
                    }}
                    className="flex items-center gap-2 text-sm text-muted-foreground hover:text-primary"
                  >
                    <KeyRound className="h-4 w-4" />
                    Cambiar contraseña
                  </button>
                  <button
                    onClick={async () => {
                      await signOut();
                      navigate("/auth", { replace: true });
                    }}
                    className="flex items-center gap-2 text-sm text-muted-foreground hover:text-destructive"
                  >
                    <LogOut className="h-4 w-4" />
                    Salir
                  </button>
                  <BrandFooterCredit className="pt-2" />
                </div>
              </SheetContent>
            </Sheet>
            <h1 className="font-headline text-lg font-bold tracking-tight truncate">{brandName}</h1>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <DeliveryNotificationsBell variant="dark" />
            <Button variant="ghost" size="icon" className="text-white hover:bg-white/10" onClick={() => window.location.reload()}>
              <RefreshCw className="h-5 w-5" />
            </Button>
          </div>
        </header>
        <main className="flex-1 overflow-auto">
          <Outlet />
        </main>
        <ChangePasswordDialog
          open={changePasswordOpen}
          onOpenChange={setChangePasswordOpen}
        />
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col w-full bg-background">
      <SupportModeBanner />
      <SubscriptionNotice />
      <DateTimeHeader />

      <header className="bg-navbar text-navbar-foreground shadow-sm">
        <div className="flex items-center h-12 px-4 justify-between">
          <div className="flex items-center gap-4 min-w-0">
            {(isSuperadmin || hasAllowedRole(role, ROUTE_ROLE_GROUPS.OPERATIONS_ADMIN)) && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => navigate(getAdminIndexRouteForRole(role, modules))}
                className="text-navbar-foreground/85 hover:bg-white/10 hover:text-navbar-foreground rounded-full shrink-0"
              >
                <ArrowLeft className="h-4 w-4 mr-1" />
                <span className="text-xs">Admin</span>
              </Button>
            )}
            <div className="flex items-center gap-2 min-w-0">
              <BrandIcon className="h-4 w-4 text-pastel-pink shrink-0" />
              <span className="font-headline text-lg font-bold tracking-tight truncate max-w-[220px]">
                {brandName}
              </span>
            </div>
            <nav className="flex items-center gap-1 ml-4">
              {desktopTabs.map((tab) => {
                const isActive = location.pathname.startsWith(tab.url);
                return (
                  <NavLink
                    key={tab.url}
                    to={tab.url}
                    className={`px-5 py-1.5 rounded-full text-sm font-medium transition-colors ${
                      isActive
                        ? "text-primary-foreground bg-primary shadow-sm"
                        : "text-navbar-foreground/75 hover:text-navbar-foreground hover:bg-white/10"
                    }`}
                    activeClassName=""
                  >
                    {tab.title === "Mostrador" && !hasModule("usa_comandas_cocina")
                      ? "Caja Rápida (POS)"
                      : tab.title}
                    {tab.url === "/restaurant/tables" && pendingTableCount > 0 && (
                      <span className="ml-1.5 inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-amber-500 text-white text-[10px] font-extrabold animate-pulse">
                        {pendingTableCount}
                      </span>
                    )}
                  </NavLink>
                );
              })}
            </nav>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => navigate("/admin/guia")}
              title="Guía de Utilización del Sistema"
              className="text-navbar-foreground/85 hover:text-pastel-pink hover:bg-white/10 rounded-full"
            >
              <BookOpen className="h-4 w-4 mr-1" />
              <span className="text-xs">Guía</span>
            </Button>
            <DeliveryNotificationsBell variant="dark" />
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setChangePasswordOpen(true)}
              title="Cambiar mi contraseña"
              className="text-navbar-foreground/85 hover:text-pastel-pink hover:bg-white/10 rounded-full h-8 w-8"
            >
              <KeyRound className="h-4 w-4" />
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={async () => {
                await signOut();
                navigate("/auth", { replace: true });
              }}
              className="text-navbar-foreground/85 hover:text-pastel-pink hover:bg-white/10 rounded-full"
            >
              <LogOut className="h-4 w-4 mr-1" />
              <span className="text-xs">Salir</span>
            </Button>
          </div>
        </div>
      </header>
      <main className="flex-1 overflow-auto">
        <Outlet />
      </main>
      <ChangePasswordDialog
        open={changePasswordOpen}
        onOpenChange={setChangePasswordOpen}
      />
    </div>
  );
}
