import { useState } from "react";
import {
  Bell,
  CheckCheck,
  ExternalLink,
  Trash2,
  Truck,
  AlertTriangle,
  Package,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import { format } from "date-fns";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Badge } from "@/components/ui/badge";
import { useDeliveryNotificationStore } from "@/hooks/useDeliveryNotificationStore";
import { useLowStockSupplies, SUPPLY_CATEGORY_SHORT } from "@/hooks/useInventory";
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

export function DeliveryNotificationsBell({ variant = "dark" }: Props) {
  const { role } = useAuth();
  const navigate = useNavigate();
  const isAllowed = ["admin", "subadmin", "cajero"].includes(role || "");
  const { notifications, markAllAsRead, clearAll } = useDeliveryNotificationStore();
  const { data: lowStockItems = [] } = useLowStockSupplies(isAllowed);

  const [open, setOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<"stock" | "deliveries">("stock");

  if (!isAllowed) {
    return null;
  }

  const unreadDeliveries = notifications.filter((n) => !n.read).length;
  const lowStockCount = lowStockItems.length;
  const hasOutOfStock = lowStockItems.some((item) => Number(item.current_stock) <= 0);
  const totalBadgeCount = lowStockCount + unreadDeliveries;

  const badgeColorClass = hasOutOfStock
    ? "bg-destructive text-destructive-foreground"
    : lowStockCount > 0
    ? "bg-amber-500 text-white"
    : "bg-emerald-500 text-white";

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
    if (nextOpen) {
      if (lowStockCount > 0 && unreadDeliveries === 0) {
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
        <div className="grid grid-cols-2 border-b border-border bg-background">
          <button
            type="button"
            onClick={() => setActiveTab("stock")}
            className={cn(
              "flex items-center justify-center gap-1.5 py-2.5 text-xs font-semibold border-b-2 transition-colors",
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

          <button
            type="button"
            onClick={() => setActiveTab("deliveries")}
            className={cn(
              "flex items-center justify-center gap-1.5 py-2.5 text-xs font-semibold border-b-2 transition-colors",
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
        </div>

        {/* Body */}
        {activeTab === "stock" ? (
          <>
            <ScrollArea className="max-h-80">
              {lowStockItems.length === 0 ? (
                <div className="py-8 px-4 text-center text-xs text-muted-foreground space-y-1">
                  <Package className="h-6 w-6 mx-auto text-emerald-600/60 mb-1" />
                  <p className="font-medium text-foreground">Inventario al día</p>
                  <p className="text-[11px]">
                    Todos los insumos activos están por encima de su stock mínimo.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-border">
                  {lowStockItems.map((item) => {
                    const isOut = Number(item.current_stock) <= 0;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setOpen(false);
                          navigate("/admin/insumos?filter=low-stock");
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
                          <span>{SUPPLY_CATEGORY_SHORT[item.category] || item.category}</span>
                          <span>
                            Quedan{" "}
                            <strong
                              className={isOut ? "text-destructive" : "text-amber-700"}
                            >
                              {formatQty(item.current_stock)} {item.unit}
                            </strong>{" "}
                            (mín. {formatQty(item.min_stock)})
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
                  navigate("/admin/insumos?filter=low-stock");
                }}
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Ir a Inventario y Reposición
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
