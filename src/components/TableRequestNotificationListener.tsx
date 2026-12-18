import { useEffect, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { playDeliveryCompletedSound } from "@/lib/deliveryUtils";
import type { TableOrderRequest } from "@/types/database";

/**
 * Escucha en tiempo real nuevas solicitudes enviadas desde la App Comensal (/t/:slug/mesa/:token)
 * dentro del tenant activo y alerta al personal del restaurante.
 */
export function TableRequestNotificationListener() {
  const { user, tenantId, hasModule } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const notifiedIdsRef = useRef<Set<string>>(new Set());

  const isPublicRoute =
    location.pathname.startsWith("/home") ||
    location.pathname.startsWith("/menu") ||
    location.pathname.startsWith("/carta") ||
    location.pathname.startsWith("/inicio") ||
    location.pathname.startsWith("/t/") ||
    location.pathname.startsWith("/login/") ||
    location.pathname.startsWith("/auth") ||
    location.pathname.startsWith("/admin-muvendi") ||
    location.pathname.startsWith("/reset-password") ||
    location.pathname.startsWith("/superadmin");

  const shouldListen =
    !!user &&
    !!tenantId &&
    !isPublicRoute &&
    (!hasModule || hasModule("usa_mesas"));

  useEffect(() => {
    if (!shouldListen || !tenantId || typeof supabase.channel !== "function") {
      return;
    }

    const channel = supabase
      .channel(`table-diner-requests-listener-${tenantId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "table_order_requests",
          filter: `tenant_id=eq.${tenantId}`,
        },
        (payload) => {
          const req = payload.new as TableOrderRequest | undefined;
          if (!req || req.tenant_id !== tenantId || req.status !== "pendiente") return;
          if (notifiedIdsRef.current.has(req.id)) return;
          notifiedIdsRef.current.add(req.id);

          qc.invalidateQueries({ queryKey: ["table-order-requests", tenantId] });
          playDeliveryCompletedSound();

          const itemsCount = (req.items || []).reduce(
            (sum, it) => sum + Number(it.quantity || 0),
            0
          );
          toast.info("🍽️ Nuevo pedido de App Comensal", {
            description: `${itemsCount} producto(s) · $${Number(req.total_amount || 0).toLocaleString("es-CO")}`,
            duration: 10000,
            action: {
              label: "Ver mesas",
              onClick: () => navigate("/restaurant/tables"),
            },
          });
        }
      )
      .subscribe();

    return () => {
      if (typeof supabase.removeChannel === "function") {
        supabase.removeChannel(channel);
      }
    };
  }, [shouldListen, tenantId, qc, navigate]);

  return null;
}
