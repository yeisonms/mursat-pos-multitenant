import { useEffect, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useDeliveryNotificationStore } from "@/hooks/useDeliveryNotificationStore";
import { getDeliveryPersonId, playDeliveryCompletedSound } from "@/lib/deliveryUtils";
import type { Order } from "@/types/database";

/**
 * Escucha en tiempo real (Supabase Realtime + respaldo por polling ligero)
 * cuando cualquier pedido de tipo "domicilio" pasa a estado "cerrado".
 * Notifica instantáneamente a Admin / Subadmin / Cajero con el método de pago,
 * monto cobrado y nombre del domiciliario.
 */
export function DeliveryNotificationListener() {
  const { user, role } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const qc = useQueryClient();

  const isPublicMenu = location.pathname.startsWith("/menu") || location.pathname.startsWith("/auth");
  const shouldListen = !!user && !isPublicMenu && ["admin", "subadmin", "cajero"].includes(role || "");

  const processedIdsRef = useRef<Set<string>>(new Set());
  const mountedAtIsoRef = useRef<string>(new Date().toISOString());
  const profilesCacheRef = useRef<Record<string, { full_name: string; role: string }>>({});

  useEffect(() => {
    if (!shouldListen) return;

    mountedAtIsoRef.current = new Date().toISOString();

    const ensureProfilesLoaded = async () => {
      if (Object.keys(profilesCacheRef.current).length > 0) return;
      const { data } = await supabase.from("profiles").select("id, full_name, role");
      if (data) {
        const map: Record<string, { full_name: string; role: string }> = {};
        for (const p of data) {
          map[p.id] = { full_name: p.full_name || "Sin nombre", role: p.role || "" };
        }
        profilesCacheRef.current = map;
      }
    };

    ensureProfilesLoaded();

    const handleDeliveredOrder = async (order: Order) => {
      if (order.type !== "domicilio" || order.status !== "cerrado") return;
      if (processedIdsRef.current.has(order.id)) return;
      processedIdsRef.current.add(order.id);

      // Refrescar todas las vistas de domicilios y ventas al instante
      qc.invalidateQueries({ queryKey: ["orders"] });
      qc.invalidateQueries({ queryKey: ["delivered-orders-today"] });
      qc.invalidateQueries({ queryKey: ["sales-orders"] });

      await ensureProfilesLoaded();
      const roleMap = Object.fromEntries(
        Object.entries(profilesCacheRef.current).map(([id, p]) => [id, p.role])
      );
      const driverId = getDeliveryPersonId(order, roleMap) || order.waiter_id;
      const driverName =
        (driverId && profilesCacheRef.current[driverId]?.full_name) || "Domiciliario";
      const paymentLabel = order.payment_method || "Efectivo";
      const totalWithTip = (Number(order.total_amount) || 0) + (Number(order.tip_amount) || 0);

      // Registrar en la campana de notificaciones recientes
      useDeliveryNotificationStore.getState().addNotification({
        orderId: order.id,
        orderNumber: order.order_number,
        clientName: order.client_name || "Cliente",
        driverName,
        paymentMethod: paymentLabel,
        totalAmount: totalWithTip,
        closedAt: order.closed_at || new Date().toISOString(),
      });

      // Si este mismo navegador acaba de cerrar el pedido manualmente, no duplicar el sonido/toast encima
      const locallyClosed = useDeliveryNotificationStore
        .getState()
        .locallyClosedOrderIds.includes(order.id);
      if (locallyClosed) return;

      playDeliveryCompletedSound();

      toast.success(`🛵 Domicilio #${order.order_number} entregado`, {
        description: `${driverName} • ${order.client_name || "Cliente"} • Pago: ${paymentLabel} ($${totalWithTip.toLocaleString("es-CO")})`,
        duration: 10000,
        action: {
          label: "Ver cuadre",
          onClick: () => navigate("/restaurant/delivery?tab=entregados"),
        },
      });
    };

    const channel = supabase
      .channel("delivery-completed-listener")
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "orders",
        },
        (payload) => {
          const updated = payload.new as Order;
          const previousStatus = (payload.old as Partial<Order> | undefined)?.status;
          if (
            updated?.type === "domicilio" &&
            updated?.status === "cerrado" &&
            previousStatus !== "cerrado"
          ) {
            handleDeliveredOrder(updated);
          }
        }
      )
      .subscribe();

    // Respaldo por polling ligero cada 8s por si Realtime se reconecta o aún no se ha corrido el SQL de publicación
    const pollRecentClosures = async () => {
      try {
        const { data } = await supabase
          .from("orders")
          .select("*")
          .eq("type", "domicilio")
          .eq("status", "cerrado")
          .gte("closed_at", mountedAtIsoRef.current)
          .order("closed_at", { ascending: false })
          .limit(10);

        if (data && data.length > 0) {
          for (const ord of data as Order[]) {
            await handleDeliveredOrder(ord);
          }
        }
      } catch {
        // Silencioso en segundo plano
      }
    };

    const interval = setInterval(pollRecentClosures, 8000);

    return () => {
      clearInterval(interval);
      supabase.removeChannel(channel);
    };
  }, [shouldListen, qc, navigate]);

  return null;
}
