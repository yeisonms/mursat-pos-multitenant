import { Bell, CheckCheck, ExternalLink, Trash2, Truck } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { format } from "date-fns";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useDeliveryNotificationStore } from "@/hooks/useDeliveryNotificationStore";
import { getPaymentBadgeClasses } from "@/lib/deliveryUtils";
import { useAuth } from "@/contexts/AuthContext";
import { cn } from "@/lib/utils";

interface Props {
  variant?: "dark" | "light";
}

export function DeliveryNotificationsBell({ variant = "dark" }: Props) {
  const { role } = useAuth();
  const navigate = useNavigate();
  const { notifications, markAllAsRead, clearAll } = useDeliveryNotificationStore();

  if (!["admin", "subadmin", "cajero"].includes(role || "")) {
    return null;
  }

  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <Popover
      onOpenChange={(open) => {
        if (open && unreadCount > 0) {
          markAllAsRead();
        }
      }}
    >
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
          title="Entregas de domicilios recientes"
        >
          <Bell className="h-4 w-4" />
          {unreadCount > 0 && (
            <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-emerald-500 text-white text-[10px] font-bold flex items-center justify-center shadow-sm animate-in zoom-in">
              {unreadCount > 9 ? "9+" : unreadCount}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 sm:w-96 p-0 overflow-hidden">
        <div className="px-4 py-3 border-b border-border bg-muted/40 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Truck className="h-4 w-4 text-primary" />
            <span className="text-xs font-bold uppercase tracking-wide">
              Domicilios Entregados
            </span>
          </div>
          {notifications.length > 0 && (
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

        <ScrollArea className="max-h-80">
          {notifications.length === 0 ? (
            <div className="py-8 px-4 text-center text-xs text-muted-foreground space-y-1">
              <CheckCheck className="h-6 w-6 mx-auto text-muted-foreground/50 mb-1" />
              <p>Aún no hay notificaciones nuevas en esta sesión.</p>
              <p className="text-[11px]">
                Cuando un domiciliario cierre un pedido en su celular, aparecerá aquí al instante.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-border">
              {notifications.map((n) => (
                <button
                  key={n.id}
                  onClick={() => navigate("/restaurant/delivery?tab=entregados")}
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
            onClick={() => navigate("/restaurant/delivery?tab=entregados")}
          >
            <ExternalLink className="h-3.5 w-3.5" />
            Ir al Panel de Control y Cuadre
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
