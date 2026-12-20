import { useMemo, useState } from "react";
import {
  Bell,
  BellRing,
  Check,
  CheckCheck,
  ExternalLink,
  Trash2,
  Truck,
  AlertTriangle,
  Package,
  UtensilsCrossed,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import { format } from "date-fns";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Badge } from "@/components/ui/badge";
import { useDeliveryNotificationStore } from "@/hooks/useDeliveryNotificationStore";
import { useLowStockSupplies, SUPPLY_CATEGORY_SHORT } from "@/hooks/useInventory";
import { useLowStockProducts } from "@/hooks/useProducts";
import { usePendingTableRequests, useTenantTablesMap } from "@/hooks/useTableOrderRequests";
import { usePendingWaiterCalls, useAttendWaiterCall } from "@/hooks/useWaiterCalls";
import { shouldRoleReceiveWaiterCalls } from "@/lib/waiterCalls";
import { formatTableTitle } from "@/hooks/useTables";
import { getPaymentBadgeClasses } from "@/lib/deliveryUtils";
import { useAuth } from "@/contexts/AuthContext";
import { cn } from "@/lib/utils";

interface Props {
  variant?: "dark" | "light";
}

function formatQty(value: number): string {
  const num = Number(value || 0);
  return Number.isInteger(num)
    ? num.toLocaleString("es-CO")
    : num.toLocaleString("es-CO", { maximumFractionDigits: 3 });
}

interface UnifiedLowStockAlert {
  id: string;
  kind: "product" | "supply";
  name: string;
  subtitle: string;
  currentStock: number;
  minStock: number;
  unit: string;
  targetUrl: string;
}

export function DeliveryNotificationsBell({ variant = "dark" }: Props) {
  const { role, tenant, isSuperadmin, hasModule } = useAuth();
  const navigate = useNavigate();
  const isAllowed = ["admin", "subadmin", "cajero"].includes(role || "");
  const usesMesas = hasModule("usa_mesas");
  const canSeeMesas = usesMesas && ["admin", "subadmin", "cajero", "mesero"].includes(role || "");
  const canSeeWaiterCalls =
    usesMesas && shouldRoleReceiveWaiterCalls(role, tenant?.settings, isSuperadmin);
  const usesRecipes = hasModule("usa_recetas_insumos");
  const usesDirectStock = hasModule("usa_stock_directo") || hasModule("usa_codigo_barras");
  const { notifications, markAllAsRead, clearAll } = useDeliveryNotificationStore();
  const { data: lowStockSupplies = [] } = useLowStockSupplies(isAllowed && usesRecipes);
  const { data: lowStockProducts = [] } = useLowStockProducts(isAllowed && usesDirectStock);
  const { data: pendingTableRequests = [] } = usePendingTableRequests(canSeeMesas);
  const { data: pendingWaiterCalls = [] } = usePendingWaiterCalls(canSeeWaiterCalls);
  const attendWaiterCall = useAttendWaiterCall();
  const { data: tenantTables = [] } = useTenantTablesMap(canSeeMesas || canSeeWaiterCalls);

  const [open, setOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<"tables" | "stock" | "deliveries">(
    canSeeMesas && !isAllowed ? "tables" : "stock"
  );

  const tableNameById = useMemo(
    () => new Map(tenantTables.map((t) => [t.id, formatTableTitle(t.name)])),
    [tenantTables]
  );

  const lowStockAlerts = useMemo<UnifiedLowStockAlert[]>(() => {
    const productAlerts: UnifiedLowStockAlert[] = lowStockProducts.map((p) => ({
      id: `product-${p.id}`,
      kind: "product",
      name: p.name,
      subtitle: p.sku ? `Producto · SKU ${p.sku}` : "Producto · Stock directo",
      currentStock: Number(p.stock_quantity ?? 0),
      minStock: Number(p.min_stock ?? 0),
      unit: "und",
      targetUrl: "/admin/products?filter=low-stock",
    }));

    const supplyAlerts: UnifiedLowStockAlert[] = lowStockSupplies.map((s) => ({
      id: `supply-${s.id}`,
      kind: "supply",
      name: s.name,
      subtitle: SUPPLY_CATEGORY_SHORT[s.category] || s.category,
      currentStock: Number(s.current_stock ?? 0),
      minStock: Number(s.min_stock ?? 0),
      unit: s.unit,
      targetUrl: "/admin/insumos?filter=low-stock",
    }));

    return [...productAlerts, ...supplyAlerts].sort((a, b) => {
      const aOut = a.currentStock <= 0 ? 0 : 1;
      const bOut = b.currentStock <= 0 ? 0 : 1;
      if (aOut !== bOut) return aOut - bOut;
      const aGap = a.currentStock - a.minStock;
      const bGap = b.currentStock - b.minStock;
      if (aGap !== bGap) return aGap - bGap;
      return a.name.localeCompare(b.name);
    });
  }, [lowStockProducts, lowStockSupplies]);

  if (!isAllowed && !canSeeMesas) {
    return null;
  }

  const unreadDeliveries = isAllowed ? notifications.filter((n) => !n.read).length : 0;
  const lowStockCount = isAllowed ? lowStockAlerts.length : 0;
  const pendingWaiterCount = canSeeWaiterCalls ? pendingWaiterCalls.length : 0;
  const pendingTableCount = (canSeeMesas ? pendingTableRequests.length : 0) + pendingWaiterCount;
  const hasOutOfStock = isAllowed && lowStockAlerts.some((item) => item.currentStock <= 0);
  const totalBadgeCount = lowStockCount + unreadDeliveries + pendingTableCount;

  const stockDestinationUrl =
    lowStockProducts.length > 0 || !usesRecipes
      ? "/admin/products?filter=low-stock"
      : "/admin/insumos?filter=low-stock";
  const stockDestinationLabel =
    stockDestinationUrl.startsWith("/admin/products")
      ? "Ir a Productos y Stock Bajo"
      : "Ir a Inventario y Reposición";

  const badgeColorClass =
    hasOutOfStock || pendingTableCount > 0
      ? pendingTableCount > 0 && !hasOutOfStock
        ? "bg-amber-500 text-white"
        : "bg-destructive text-destructive-foreground"
      : lowStockCount > 0
      ? "bg-amber-500 text-white"
      : "bg-emerald-500 text-white";

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
    if (nextOpen) {
      if (pendingTableCount > 0) {
        setActiveTab("tables");
      } else if (!isAllowed) {
        setActiveTab("tables");
      } else if (lowStockCount > 0 && unreadDeliveries === 0) {
        setActiveTab("stock");
      } else if (unreadDeliveries > 0 && lowStockCount === 0) {
        setActiveTab("deliveries");
      } else if (lowStockCount > 0) {
        setActiveTab("stock");
      } else {
        setActiveTab("deliveries");
      }

      if (unreadDeliveries > 0) {
        markAllAsRead();
      }
    }
  };

  const tabCols =
    isAllowed && canSeeMesas ? "grid-cols-3" : isAllowed ? "grid-cols-2" : "grid-cols-1";

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className={cn(
            "relative h-9 w-9 rounded-full",
            variant === "dark"
              ? "text-white hover:bg-white/10 hover:text-white"
              : "text-muted-foreground hover:text-foreground hover:bg-secondary/60"
          )}
          title="Notificaciones de inventario y domicilios"
        >
          <Bell className="h-4 w-4" />
          {totalBadgeCount > 0 && (
            <span
              className={cn(
                "absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-bold flex items-center justify-center shadow-sm animate-in zoom-in",
                badgeColorClass
              )}
            >
              {totalBadgeCount > 9 ? "9+" : totalBadgeCount}
            </span>
          )}
        </Button>
      </PopoverTrigger>

      <PopoverContent align="end" className="w-80 sm:w-96 p-0 overflow-hidden rounded-2xl">
        {/* Header */}
        <div className="px-4 py-3 border-b border-border bg-muted/40 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Bell className="h-4 w-4 text-primary" />
            <span className="text-xs font-bold uppercase tracking-wide">
              Notificaciones
            </span>
          </div>
          {activeTab === "deliveries" && notifications.length > 0 && (
            <Button
              variant="ghost"
              size="sm"
              className="h-6 px-2 text-[11px] text-muted-foreground hover:text-destructive gap-1"
              onClick={clearAll}
            >
              <Trash2 className="h-3 w-3" />
              Limpiar
            </Button>
          )}
        </div>

        {/* Tab Switcher */}
        <div className={cn("grid border-b border-border bg-background", tabCols)}>
          {canSeeMesas && (
            <button
              type="button"
              onClick={() => setActiveTab("tables")}
              className={cn(
                "flex items-center justify-center gap-1 py-2.5 text-xs font-semibold border-b-2 transition-colors",
                activeTab === "tables"
                  ? "border-primary text-primary bg-pastel-pink/25"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              )}
            >
              <UtensilsCrossed className="h-3.5 w-3.5" />
              <span>Mesas</span>
              {pendingTableCount > 0 && (
                <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold leading-none bg-amber-100 text-amber-800">
                  {pendingTableCount}
                </span>
              )}
            </button>
          )}

          {isAllowed && (
            <button
              type="button"
              onClick={() => setActiveTab("stock")}
              className={cn(
                "flex items-center justify-center gap-1 py-2.5 text-xs font-semibold border-b-2 transition-colors",
                activeTab === "stock"
                  ? "border-primary text-primary bg-pastel-pink/25"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              )}
            >
              <AlertTriangle className="h-3.5 w-3.5" />
              <span>Stock Bajo</span>
              {lowStockCount > 0 && (
                <span
                  className={cn(
                    "px-1.5 py-0.5 rounded-full text-[10px] font-bold leading-none",
                    hasOutOfStock
                      ? "bg-destructive/15 text-destructive"
                      : "bg-amber-100 text-amber-800"
                  )}
                >
                  {lowStockCount}
                </span>
              )}
            </button>
          )}

          {isAllowed && (
            <button
              type="button"
              onClick={() => setActiveTab("deliveries")}
              className={cn(
                "flex items-center justify-center gap-1 py-2.5 text-xs font-semibold border-b-2 transition-colors",
                activeTab === "deliveries"
                  ? "border-primary text-primary bg-pastel-pink/25"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              )}
            >
              <Truck className="h-3.5 w-3.5" />
              <span>Domicilios</span>
              {notifications.length > 0 && (
                <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold leading-none bg-emerald-100 text-emerald-800">
                  {notifications.length}
                </span>
              )}
            </button>
          )}
        </div>

        {/* Body */}
        {activeTab === "tables" ? (
          <>
            <ScrollArea className="max-h-80">
              {pendingTableRequests.length === 0 && (!canSeeWaiterCalls || pendingWaiterCalls.length === 0) ? (
                <div className="py-8 px-4 text-center text-xs text-muted-foreground space-y-1">
                  <UtensilsCrossed className="h-6 w-6 mx-auto text-muted-foreground/50 mb-1" />
                  <p className="font-medium text-foreground">Sin alertas de mesas</p>
                  <p className="text-[11px]">
                    Cuando un comensal llame al mesero o envíe un pedido desde el QR de mesa, aparecerá aquí al instante.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-border">
                  {canSeeWaiterCalls &&
                    pendingWaiterCalls.map((call) => {
                      const tableLabel = tableNameById.get(call.table_id) || "MESA";
                      return (
                        <div
                          key={`call-${call.id}`}
                          className="px-4 py-3 bg-sky-50/70 space-y-2"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setOpen(false);
                                navigate(`/restaurant/tables?mesa=${call.table_id}`);
                              }}
                              className="text-left min-w-0 flex-1"
                            >
                              <div className="flex items-center gap-1.5">
                                <BellRing className="h-3.5 w-3.5 text-sky-600 shrink-0" />
                                <span className="font-bold text-xs text-sky-950 truncate">
                                  {tableLabel} llama al mesero
                                </span>
                              </div>
                              <p className="text-[11px] text-sky-800 mt-0.5 truncate">
                                {call.reason}
                                {call.note ? ` · ${call.note}` : ""}
                              </p>
                            </button>
                            <Button
                              type="button"
                              size="sm"
                              className="h-7 px-2.5 text-[11px] bg-sky-600 hover:bg-sky-700 text-white gap-1 shrink-0"
                              disabled={attendWaiterCall.isPending}
                              onClick={async () => {
                                try {
                                  await attendWaiterCall.mutateAsync(call.id);
                                  toast.success(`${tableLabel} marcada como atendida`);
                                } catch {
                                  toast.error("No se pudo marcar como atendida");
                                }
                              }}
                            >
                              <Check className="h-3 w-3" />
                              Atender
                            </Button>
                          </div>
                        </div>
                      );
                    })}

                  {pendingTableRequests.map((req) => {
                    const tableLabel = tableNameById.get(req.table_id) || "MESA";
                    const itemsSummary = (req.items || [])
                      .map((it) => `${it.quantity}x ${it.product_name}`)
                      .join(", ");
                    return (
                      <button
                        key={req.id}
                        type="button"
                        onClick={() => {
                          setOpen(false);
                          navigate(`/restaurant/tables?mesa=${req.table_id}`);
                        }}
                        className="w-full text-left px-4 py-3 hover:bg-amber-50/70 transition-colors space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-xs text-foreground truncate">
                            {tableLabel}
                            {req.diner_name ? ` · ${req.diner_name}` : ""}
                          </span>
                          <Badge className="text-[10px] rounded-full shrink-0 bg-amber-100 text-amber-800 hover:bg-amber-100 border border-amber-300">
                            Pendiente
                          </Badge>
                        </div>
                        <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
                          <span className="truncate">{itemsSummary}</span>
                          <span className="font-bold text-foreground shrink-0">
                            ${Number(req.total_amount || 0).toLocaleString("es-CO")}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </ScrollArea>

            <div className="p-2 border-t border-border bg-muted/20">
              <Button
                variant="outline"
                size="sm"
                className="w-full h-8 text-xs font-semibold gap-1.5"
                onClick={() => {
                  setOpen(false);
                  navigate("/restaurant/tables");
                }}
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Ir al Mapa de Mesas
              </Button>
            </div>
          </>
        ) : activeTab === "stock" ? (
          <>
            <ScrollArea className="max-h-80">
              {lowStockAlerts.length === 0 ? (
                <div className="py-8 px-4 text-center text-xs text-muted-foreground space-y-1">
                  <Package className="h-6 w-6 mx-auto text-emerald-600/60 mb-1" />
                  <p className="font-medium text-foreground">Inventario al día</p>
                  <p className="text-[11px]">
                    {usesRecipes && usesDirectStock
                      ? "Todos los productos e insumos activos están por encima de su stock mínimo."
                      : !usesRecipes
                      ? "Todos los productos activos están por encima de su stock mínimo."
                      : "Todos los insumos activos están por encima de su stock mínimo."}
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-border">
                  {lowStockAlerts.map((item) => {
                    const isOut = item.currentStock <= 0;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setOpen(false);
                          navigate(item.targetUrl);
                        }}
                        className="w-full text-left px-4 py-3 hover:bg-muted/50 transition-colors space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-xs text-foreground truncate">
                            {item.name}
                          </span>
                          <Badge
                            variant={isOut ? "destructive" : "secondary"}
                            className={cn(
                              "text-[10px] rounded-full shrink-0",
                              !isOut &&
                                "bg-amber-100 text-amber-800 hover:bg-amber-100 border border-amber-300"
                            )}
                          >
                            {isOut ? "Agotado" : "Stock Bajo"}
                          </Badge>
                        </div>
                        <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                          <span className="truncate">{item.subtitle}</span>
                          <span className="shrink-0 ml-2">
                            Quedan{" "}
                            <strong
                              className={isOut ? "text-destructive" : "text-amber-700"}
                            >
                              {formatQty(item.currentStock)} {item.unit}
                            </strong>{" "}
                            (mín. {formatQty(item.minStock)})
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </ScrollArea>

            <div className="p-2 border-t border-border bg-muted/20">
              <Button
                variant="outline"
                size="sm"
                className="w-full h-8 text-xs font-semibold gap-1.5"
                onClick={() => {
                  setOpen(false);
                  navigate(stockDestinationUrl);
                }}
              >
                <ExternalLink className="h-3.5 w-3.5" />
                {stockDestinationLabel}
              </Button>
            </div>
          </>
        ) : (
          <>
            <ScrollArea className="max-h-80">
              {notifications.length === 0 ? (
                <div className="py-8 px-4 text-center text-xs text-muted-foreground space-y-1">
                  <CheckCheck className="h-6 w-6 mx-auto text-muted-foreground/50 mb-1" />
                  <p>Aún no hay entregas nuevas en esta sesión.</p>
                  <p className="text-[11px]">
                    Cuando un domiciliario cierre un pedido en su celular, aparecerá aquí al instante.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-border">
                  {notifications.map((n) => (
                    <button
                      key={n.id}
                      type="button"
                      onClick={() => {
                        setOpen(false);
                        navigate("/restaurant/delivery?tab=entregados");
                      }}
                      className="w-full text-left px-4 py-3 hover:bg-muted/50 transition-colors space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-xs text-foreground">
                          ✅ Pedido #{n.orderNumber} — {n.clientName}
                        </span>
                        <span className="text-[11px] text-muted-foreground shrink-0">
                          {format(new Date(n.closedAt), "HH:mm")}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2 pt-0.5">
                        <span className="text-xs text-muted-foreground truncate">
                          🛵 {n.driverName}
                        </span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span
                            className={cn(
                              "px-2 py-0.5 rounded-full text-[10px] font-semibold border capitalize",
                              getPaymentBadgeClasses(n.paymentMethod)
                            )}
                          >
                            {n.paymentMethod}
                          </span>
                          <span className="text-xs font-bold text-foreground">
                            ${n.totalAmount.toLocaleString("es-CO")}
                          </span>
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </ScrollArea>

            <div className="p-2 border-t border-border bg-muted/20">
              <Button
                variant="outline"
                size="sm"
                className="w-full h-8 text-xs font-semibold gap-1.5"
                onClick={() => {
                  setOpen(false);
                  navigate("/restaurant/delivery?tab=entregados");
                }}
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Ir al Panel de Control y Cuadre
              </Button>
            </div>
          </>
        )}
      </PopoverContent>
    </Popover>
  );
}
