import { useState, useMemo, useEffect } from "react";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { NavLink } from "@/components/NavLink";
import { useAuth } from "@/contexts/AuthContext";
import {
  UtensilsCrossed,
  ShoppingCart,
  DollarSign,
  Store,
  Settings,
  LogOut,
  Menu,
  TrendingDown,
  IceCreamCone,
  Package,
  BookOpen,
  Building2,
  Sparkles,
  KeyRound,
  Users,
  BookOpenCheck,
} from "lucide-react";
import { ChangePasswordDialog } from "@/components/admin/ChangePasswordDialog";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { useIsMobile } from "@/hooks/use-mobile";
import { DeliveryNotificationsBell } from "@/components/DeliveryNotificationsBell";
import { SupportModeBanner } from "@/components/SupportModeBanner";
import { SubscriptionNotice } from "@/components/SubscriptionNotice";
import { ROUTE_ROLE_GROUPS, hasAllowedRole } from "@/lib/roleAccess";
import type { TenantModuleKey } from "@/types/database";
import { BRAND, buildPanelDocumentTitle } from "@/config/brand";
import { BrandFooterCredit } from "@/components/BrandMark";
import { GuideVideoButton } from "@/components/admin/GuideVideoDialog";
import { resolveGuideTopicForPath } from "@/config/guideVideos";

interface NavSection {
  title: string;
  url: string;
  icon: typeof UtensilsCrossed;
  match: string[];
  allowedRoles?: readonly string[];
  requiredModule?: TenantModuleKey;
  superadminOnly?: boolean;
}

interface SubTabItem {
  title: string;
  url: string;
  allowedRoles?: readonly string[];
  requiredModule?: TenantModuleKey;
}

const allMainSections: NavSection[] = [
  {
    title: "Productos",
    url: "/admin/products",
    icon: Package,
    match: ["/admin/products", "/admin/categories", "/admin/modifiers"],
    allowedRoles: ROUTE_ROLE_GROUPS.CATALOG_AND_FINANCE,
  },
  {
    title: "Insumos",
    url: "/admin/insumos",
    icon: UtensilsCrossed,
    match: ["/admin/insumos", "/admin/recetas"],
    allowedRoles: ROUTE_ROLE_GROUPS.OPERATIONS_ADMIN,
    requiredModule: "usa_recetas_insumos",
  },
  {
    title: "Clientes",
    url: "/admin/customers",
    icon: Users,
    match: ["/admin/customers"],
    allowedRoles: ROUTE_ROLE_GROUPS.OPERATIONS_ADMIN,
    requiredModule: "usa_clientes",
  },
  {
    title: "Créditos",
    url: "/admin/credits",
    icon: BookOpenCheck,
    match: ["/admin/credits"],
    allowedRoles: ROUTE_ROLE_GROUPS.OPERATIONS_ADMIN,
    requiredModule: "usa_creditos",
  },
  {
    title: "Proveedores",
    url: "/admin/suppliers",
    icon: Building2,
    match: ["/admin/suppliers"],
    allowedRoles: ROUTE_ROLE_GROUPS.CATALOG_AND_FINANCE,
    requiredModule: "usa_proveedores",
  },
  {
    title: "Ventas",
    url: "/admin/sales",
    icon: DollarSign,
    match: ["/admin/sales"],
    allowedRoles: ROUTE_ROLE_GROUPS.OPERATIONS_ADMIN,
  },
  {
    title: "Gastos",
    url: "/admin/gastos",
    icon: TrendingDown,
    match: ["/admin/gastos"],
    allowedRoles: ROUTE_ROLE_GROUPS.OPERATIONS_ADMIN,
    requiredModule: "usa_finanzas_gastos",
  },
  {
    title: "POS / Caja",
    url: "/restaurant/counter",
    icon: ShoppingCart,
    match: ["/restaurant"],
  },
  {
    title: "Tienda Online",
    url: "/admin/online-store",
    icon: Store,
    match: ["/admin/online-store"],
    allowedRoles: ROUTE_ROLE_GROUPS.CATALOG_AND_FINANCE,
    requiredModule: "usa_pedidos_web",
  },
  {
    title: "Configuración",
    url: "/admin/settings",
    icon: Settings,
    match: [
      "/admin/tables",
      "/admin/settings",
      "/admin/team",
      "/admin/printers",
      "/admin/payment-methods",
      "/admin/permissions",
    ],
    allowedRoles: ROUTE_ROLE_GROUPS.ADMIN_ONLY,
  },
];

const settingsSubTabs: SubTabItem[] = [
  { title: "General y Módulos", url: "/admin/settings" },
  { title: "Salas y Mesas", url: "/admin/tables", requiredModule: "usa_mesas" },
  { title: "M. Pago", url: "/admin/payment-methods" },
  { title: "Equipo", url: "/admin/team" },
  { title: "Permisos", url: "/admin/permissions" },
  { title: "Impresoras", url: "/admin/printers" },
];

const subTabs: Record<string, SubTabItem[]> = {
  "/admin/products": [
    { title: "Productos y Stock", url: "/admin/products" },
    { title: "Categorías", url: "/admin/categories" },
    { title: "Modificadores", url: "/admin/modifiers" },
  ],
  "/admin/categories": [
    { title: "Productos y Stock", url: "/admin/products" },
    { title: "Categorías", url: "/admin/categories" },
    { title: "Modificadores", url: "/admin/modifiers" },
  ],
  "/admin/modifiers": [
    { title: "Productos y Stock", url: "/admin/products" },
    { title: "Categorías", url: "/admin/categories" },
    { title: "Modificadores", url: "/admin/modifiers" },
  ],
  "/admin/insumos": [
    { title: "Insumos y Kardex", url: "/admin/insumos", requiredModule: "usa_recetas_insumos" },
    { title: "Recetas", url: "/admin/recetas", allowedRoles: ROUTE_ROLE_GROUPS.CATALOG_AND_FINANCE, requiredModule: "usa_recetas_insumos" },
  ],
  "/admin/recetas": [
    { title: "Insumos y Kardex", url: "/admin/insumos", requiredModule: "usa_recetas_insumos" },
    { title: "Recetas", url: "/admin/recetas", allowedRoles: ROUTE_ROLE_GROUPS.CATALOG_AND_FINANCE, requiredModule: "usa_recetas_insumos" },
  ],
  "/admin/sales": [{ title: "Ventas, Arqueos y Rentabilidad", url: "/admin/sales" }],
  "/admin/customers": [{ title: "Directorio y Gestión de Clientes", url: "/admin/customers" }],
  "/admin/credits": [{ title: "Créditos y Cartera de Clientes", url: "/admin/credits" }],
  "/admin/suppliers": [{ title: "Proveedores y Cuentas por Pagar", url: "/admin/suppliers" }],
  "/admin/gastos": [{ title: "Gastos Operativos", url: "/admin/gastos" }],
  "/admin/online-store": [{ title: "Tienda Online y QR", url: "/admin/online-store" }],
  "/admin/settings": settingsSubTabs,
  "/admin/tables": settingsSubTabs,
  "/admin/team": settingsSubTabs,
  "/admin/printers": settingsSubTabs,
  "/admin/payment-methods": settingsSubTabs,
  "/admin/permissions": settingsSubTabs,
  "/admin/tenants": [{ title: "Clientes / Negocios Multi-Tenant", url: "/admin/tenants" }],
  "/admin/guia": [{ title: "Guía de Utilización", url: "/admin/guia" }],
};

export default function AdminLayout() {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, signOut, role, tenant, tenantId, isSuperadmin, hasModule } = useAuth();
  const isMobile = useIsMobile();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [changePasswordOpen, setChangePasswordOpen] = useState(false);
  const currentPath = location.pathname;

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

  const canSeeSuperadmin = isSuperadmin || (role === "admin" && !tenantId);

  const visibleSections = useMemo(
    () =>
      allMainSections.filter((s) => {
        if (s.superadminOnly) return canSeeSuperadmin;
        if (s.requiredModule && !hasModule(s.requiredModule)) return false;
        if (!isSuperadmin && s.allowedRoles && (!role || !s.allowedRoles.includes(role))) {
          return false;
        }
        return true;
      }),
    [role, isSuperadmin, canSeeSuperadmin, hasModule]
  );

  const mobileNavItems = useMemo(() => {
    const items: {
      title: string;
      url: string;
      emoji: string;
      allowedRoles?: readonly string[];
      requiredModule?: TenantModuleKey;
      superadminOnly?: boolean;
    }[] = [
      { title: "Mostrador / Caja", url: "/restaurant/counter", emoji: "🛍️" },
      { title: "Mesas", url: "/restaurant/tables", emoji: "🍽️", requiredModule: "usa_mesas" },
      { title: "Domicilios", url: "/restaurant/delivery", emoji: "🛵", requiredModule: "usa_domicilios" },
      { title: "Productos", url: "/admin/products", emoji: "🏷️", allowedRoles: ROUTE_ROLE_GROUPS.CATALOG_AND_FINANCE },
      { title: "Insumos", url: "/admin/insumos", emoji: "📦", allowedRoles: ROUTE_ROLE_GROUPS.OPERATIONS_ADMIN, requiredModule: "usa_recetas_insumos" },
      { title: "Clientes", url: "/admin/customers", emoji: "👥", allowedRoles: ROUTE_ROLE_GROUPS.OPERATIONS_ADMIN, requiredModule: "usa_clientes" },
      { title: "Créditos", url: "/admin/credits", emoji: "📒", allowedRoles: ROUTE_ROLE_GROUPS.OPERATIONS_ADMIN, requiredModule: "usa_creditos" },
      { title: "Proveedores", url: "/admin/suppliers", emoji: "🏭", allowedRoles: ROUTE_ROLE_GROUPS.CATALOG_AND_FINANCE, requiredModule: "usa_proveedores" },
      { title: "Ventas", url: "/admin/sales", emoji: "💰", allowedRoles: ROUTE_ROLE_GROUPS.OPERATIONS_ADMIN },
      { title: "Configuración", url: "/admin/settings", emoji: "⚙️", allowedRoles: ROUTE_ROLE_GROUPS.ADMIN_ONLY },
      { title: "Guía de Uso", url: "/admin/guia", emoji: "📖" },
    ];

    return items.filter((item) => {
      if (item.superadminOnly) return canSeeSuperadmin;
      if (item.requiredModule && !hasModule(item.requiredModule)) return false;
      if (!isSuperadmin && item.allowedRoles && (!role || !item.allowedRoles.includes(role))) {
        return false;
      }
      return true;
    });
  }, [role, isSuperadmin, canSeeSuperadmin, hasModule]);

  const handleLogout = async () => {
    await signOut();
    navigate("/auth", { replace: true });
  };

  const currentTabs = (subTabs[currentPath] || []).filter((tab) => {
    if (tab.requiredModule && !hasModule(tab.requiredModule)) return false;
    return isSuperadmin || hasAllowedRole(role, tab.allowedRoles);
  });

  const currentSection = allMainSections.find((s) =>
    s.match.some((m) => currentPath.startsWith(m))
  );
  const pageTitle = currentPath.startsWith("/admin/guia")
    ? "Guía de Utilización"
    : currentSection?.title ?? "Admin";
  const contextualTopic = resolveGuideTopicForPath(currentPath, location.search);

  if (isMobile) {
    return (
      <div className="min-h-screen flex flex-col w-full bg-background">
        <SupportModeBanner />
        <SubscriptionNotice />
        <header className="bg-navbar text-navbar-foreground h-14 flex items-center px-4 justify-between shrink-0 z-50">
          <div className="flex items-center gap-3">
            <Sheet open={drawerOpen} onOpenChange={setDrawerOpen}>
              <SheetTrigger asChild>
                <Button variant="ghost" size="icon" className="text-navbar-foreground hover:bg-white/10">
                  <Menu className="h-5 w-5" />
                </Button>
              </SheetTrigger>
              <SheetContent side="left" className="w-72 p-0 flex flex-col">
                <div className="px-5 py-5 border-b border-border bg-pastel-pink/35">
                  <div className="flex items-center gap-2.5">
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
                      <p className="font-headline text-base font-bold text-primary leading-tight truncate">
                        {brandName}
                      </p>
                      <p className="text-xs text-muted-foreground">Panel de gestión</p>
                    </div>
                  </div>
                </div>
                <nav className="flex-1 py-2 overflow-y-auto">
                  {mobileNavItems.map((item) => {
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
                        {item.title}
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
                    onClick={handleLogout}
                    className="flex items-center gap-2 text-sm text-muted-foreground hover:text-destructive"
                  >
                    <LogOut className="h-4 w-4" />
                    Salir
                  </button>
                  <BrandFooterCredit className="pt-2" />
                </div>
              </SheetContent>
            </Sheet>
            <h1 className="text-lg font-bold truncate">{pageTitle}</h1>
          </div>
          <DeliveryNotificationsBell variant="dark" />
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
      <header className="bg-card/90 backdrop-blur-xl border-b border-border/70 shadow-premium-soft sticky top-0 z-40">
        <div className="flex items-center h-16 px-6 gap-4 justify-between">
          <div className="flex items-center gap-5 min-w-0">
            <div className="flex items-center gap-2.5 shrink-0">
              {tenant?.logo_url ? (
                <img
                  src={tenant.logo_url}
                  alt={brandName}
                  className="w-9 h-9 rounded-xl object-cover border border-border bg-white shadow-sm"
                />
              ) : (
                <div className="w-9 h-9 rounded-xl bg-pastel-pink flex items-center justify-center text-primary shadow-sm">
                  <BrandIcon className="h-5 w-5" />
                </div>
              )}
              <span className="font-headline text-xl font-bold text-primary tracking-tight max-w-[200px] truncate">
                {brandName}
              </span>
            </div>
            <nav className="flex items-center gap-1 overflow-x-auto no-scrollbar">
              {visibleSections.map((section) => {
                const isActive = section.match.some((m) => currentPath.startsWith(m));
                return (
                  <NavLink
                    key={section.url}
                    to={section.url}
                    className={`flex items-center gap-2 px-3.5 py-2 rounded-full transition-all font-medium text-sm whitespace-nowrap ${
                      isActive
                        ? "text-primary bg-pastel-pink/75 font-semibold shadow-sm"
                        : "text-muted-foreground hover:text-primary hover:bg-secondary/80"
                    }`}
                    activeClassName=""
                  >
                    <section.icon className={`h-4 w-4 ${isActive ? "text-primary" : ""}`} />
                    <span>{section.title}</span>
                  </NavLink>
                );
              })}
            </nav>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {contextualTopic && (
              <GuideVideoButton
                topicId={contextualTopic}
                label="Video"
                size="sm"
                variant="ghost"
                className="rounded-full text-xs text-primary hover:bg-pastel-pink/60 gap-1.5"
              />
            )}
            <NavLink
              to="/admin/guia"
              title="Guía de Utilización del Sistema"
              className={`flex items-center gap-1.5 px-3 py-2 rounded-full transition-all text-sm font-medium ${
                currentPath.startsWith("/admin/guia")
                  ? "text-primary bg-pastel-pink/75 font-semibold shadow-sm"
                  : "text-muted-foreground hover:text-primary hover:bg-secondary/80"
              }`}
              activeClassName=""
            >
              <BookOpen className="h-4 w-4" />
              <span className="hidden xl:inline">Guía</span>
            </NavLink>
            <DeliveryNotificationsBell variant="light" />
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setChangePasswordOpen(true)}
              title="Cambiar mi contraseña"
              className="text-muted-foreground hover:text-primary hover:bg-secondary/80 rounded-xl h-10 w-10"
            >
              <KeyRound className="h-4 w-4" />
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={handleLogout}
              className="text-muted-foreground hover:text-destructive hover:bg-destructive/10 rounded-xl h-10 px-4"
            >
              <LogOut className="h-4 w-4 mr-2" />
              <span className="text-sm font-medium">Salir</span>
            </Button>
          </div>
        </div>
      </header>

      {currentTabs.length > 0 && (
        <div className="bg-background/80 backdrop-blur-md border-b border-border/50 sticky top-16 z-30">
          <div className="flex items-center h-12 px-6 gap-2 overflow-x-auto no-scrollbar">
            {currentTabs.map((tab) => {
              const isActive = currentPath === tab.url;
              return (
                <NavLink
                  key={tab.url}
                  to={tab.url}
                  className={`px-4 h-full flex items-center text-sm font-medium transition-all relative whitespace-nowrap ${
                    isActive
                      ? "text-primary"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                  activeClassName=""
                >
                  {tab.title}
                  {isActive && (
                    <span className="absolute bottom-0 left-0 w-full h-0.5 bg-primary rounded-t-full" />
                  )}
                </NavLink>
              );
            })}
          </div>
        </div>
      )}

      <main className="flex-1 overflow-auto p-6">
        <Outlet />
      </main>
      <ChangePasswordDialog
        open={changePasswordOpen}
        onOpenChange={setChangePasswordOpen}
      />
    </div>
  );
}
