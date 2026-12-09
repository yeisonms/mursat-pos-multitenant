import { Package, Grid3X3, ShoppingCart, LayoutGrid, Settings, Store } from "lucide-react";
import { NavLink } from "@/components/NavLink";
import { useAuth } from "@/contexts/AuthContext";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar";
import { BRAND } from "@/config/brand";

const menuItems = [
  { title: "Productos", url: "/admin/products", icon: Package },
  { title: "Categorías", url: "/admin/categories", icon: Grid3X3 },
  { title: "Pedidos", url: "/restaurant/counter", icon: ShoppingCart },
  { title: "Mesas", url: "/admin/tables", icon: LayoutGrid },
  { title: "Configuración", url: "/admin/settings", icon: Settings },
];

export function AppSidebar() {
  const { state } = useSidebar();
  const { tenant } = useAuth();
  const collapsed = state === "collapsed";
  const brandName = tenant?.name || BRAND.productName;

  return (
    <Sidebar collapsible="icon">
      <SidebarContent>
        {!collapsed && (
          <div className="px-4 py-5 border-b border-border bg-pastel-pink/30">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-pastel-pink flex items-center justify-center text-primary shrink-0">
                <Store className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <h2 className="font-headline text-base font-bold tracking-tight text-primary leading-tight truncate">
                  {brandName}
                </h2>
                <p className="text-xs text-muted-foreground mt-0.5">Panel Administrativo</p>
              </div>
            </div>
          </div>
        )}

        <SidebarGroup>
          <SidebarGroupLabel>Menú</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {menuItems.map((item) => (
                <SidebarMenuItem key={item.title}>
                  <SidebarMenuButton asChild tooltip={item.title}>
                    <NavLink
                      to={item.url}
                      className="flex items-center gap-3 px-3 py-2 rounded-md text-muted-foreground hover:bg-secondary hover:text-foreground transition-colors"
                      activeClassName="bg-primary/10 text-primary font-medium"
                    >
                      <item.icon className="h-4 w-4 shrink-0" />
                      <span>{item.title}</span>
                    </NavLink>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
    </Sidebar>
  );
}
