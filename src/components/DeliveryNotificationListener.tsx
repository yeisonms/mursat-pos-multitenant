import { useEffect, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useDeliveryNotificationStore } from "@/hooks/useDeliveryNotificationStore";
import { getDeliveryPersonId, playDeliveryCompletedSound } from "@/lib/deliveryUtils";
import type { Order, Product, SupplyItem } from "@/types/database";

/**
 * Escucha en tiempo real (aislado por tenant_id) cierres de domicilios y alertas
 * de stock bajo tanto en insumos (recetas) como en productos directos (retail).
 */
export function DeliveryNotificationListener() {
  const { user, role, tenantId, isSuperadmin, hasModule } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const qc = useQueryClient();

  const isPublicPage =
    location.pathname.startsWith("/t/") ||
    location.pathname.startsWith("/login/") ||
    location.pathname.startsWith("/superadmin") ||
    location.pathname.startsWith("/menu") ||
    location.pathname.startsWith("/carta") ||
    location.pathname.startsWith("/inicio") ||
    location.pathname.startsWith("/reset-password") ||
    location.pathname.startsWith("/auth");
  const shouldListen =
    !!user &&
    !!tenantId &&
    !isPublicPage &&
    (isSuperadmin || ["admin", "subadmin", "cajero"].includes(role || ""));

  const processedIdsRef = useRef<Set<string>>(new Set());
  const mountedAtIsoRef = useRef<string>(new Date().toISOString());
  const profilesCacheRef = useRef<Record<string, { full_name: string; role: string }>>({});
  const supplyStatusRef = useRef<Map<string, "ok" | "low" | "out">>(new Map());
  const supplyBaselineReadyRef = useRef(false);
  const productStatusRef = useRef<Map<string, "ok" | "low" | "out">>(new Map());
  const productBaselineReadyRef = useRef(false);

  useEffect(() => {
    profilesCacheRef.current = {};
    supplyStatusRef.current.clear();
    supplyBaselineReadyRef.current = false;
    productStatusRef.current.clear();
    productBaselineReadyRef.current = false;
  }, [tenantId]);

  useEffect(() => {
    if (!shouldListen) return;

    mountedAtIsoRef.current = new Date().toISOString();

    const ensureProfilesLoaded = async () => {
      if (Object.keys(profilesCacheRef.current).length > 0) return;
      const { data } = await supabase
        .from("profiles")
        .select("id, full_name, role")
        .eq("tenant_id", tenantId);
      if (data) {
        const map: Record<string, { full_name: string; role: string }> = {};
        for (const p of data) {
          map[p.id] = { full_name: p.full_name || "Sin nombre", role: p.role || "" };
        }
        profilesCacheRef.current = map;
      }
    };

    ensureProfilesLoaded();

    const getLevel = (stockVal: number, minVal: number): "ok" | "low" | "out" => {
      if (stockVal <= 0) return "out";
      if (stockVal <= minVal) return "low";
      return "ok";
    };

    const checkLowStockTransitions = async () => {
      try {
        // 1. Alertas de insumos (si el negocio usa módulo de recetas/insumos)
        if (!hasModule || hasModule("usa_recetas_insumos")) {
          const { data } = await supabase
            .from("supply_items")
            .select("*")
            .eq("tenant_id", tenantId)
            .eq("is_active", true);

          if (data) {
            const items = data as SupplyItem[];
            if (!supplyBaselineReadyRef.current) {
              for (const item of items) {
                supplyStatusRef.current.set(
                  item.id,
                  getLevel(Number(item.current_stock || 0), Number(item.min_stock || 0))
                );
              }
              supplyBaselineReadyRef.current = true;
            } else {
              let anyChanged = false;
              for (const item of items) {
                const prevLevel = supplyStatusRef.current.get(item.id) ?? "ok";
                const nextLevel = getLevel(
                  Number(item.current_stock || 0),
                  Number(item.min_stock || 0)
                );
                if (prevLevel !== nextLevel) {
                  anyChanged = true;
                  supplyStatusRef.current.set(item.id, nextLevel);

                  if (nextLevel === "out" && prevLevel !== "out") {
                    toast.error(`Insumo agotado: ${item.name}`, {
                      description: `Stock actual: ${Number(item.current_stock)} ${item.unit} (mín. ${Number(item.min_stock)} ${item.unit})`,
                      duration: 9000,
                      action: {
                        label: "Ver inventario",
                        onClick: () => navigate("/admin/insumos?filter=low-stock"),
                      },
                    });
                  } else if (nextLevel === "low" && prevLevel === "ok") {
                    toast.warning(`Stock bajo: ${item.name}`, {
                      description: `Quedan ${Number(item.current_stock)} ${item.unit} (mínimo: ${Number(item.min_stock)} ${item.unit})`,
                      duration: 8000,
                      action: {
                        label: "Ver inventario",
                        onClick: () => navigate("/admin/insumos?filter=low-stock"),
                      },
                    });
                  }
                }
              }
              if (anyChanged) {
                qc.invalidateQueries({ queryKey: ["supply_items"] });
              }
            }
          }
        }

        // 2. Alertas de productos retail con stock directo (usa_stock_directo)
        if (!hasModule || hasModule("usa_stock_directo")) {
          const { data: prodData, error: prodErr } = await supabase
            .from("products")
            .select("id, name, stock_quantity, min_stock, inventory_mode, track_inventory, is_available")
            .eq("tenant_id", tenantId)
            .eq("is_available", true)
            .eq("inventory_mode", "direct");

          if (!prodErr && prodData) {
            const prods = (prodData as Product[]).filter((p) => p.track_inventory !== false);
            if (!productBaselineReadyRef.current) {
              for (const p of prods) {
                productStatusRef.current.set(
                  p.id,
                  getLevel(Number(p.stock_quantity ?? 0), Number(p.min_stock ?? 0))
                );
              }
              productBaselineReadyRef.current = true;
            } else {
              let prodChanged = false;
              for (const p of prods) {
                const prev = productStatusRef.current.get(p.id) ?? "ok";
                const next = getLevel(
                  Number(p.stock_quantity ?? 0),
                  Number(p.min_stock ?? 0)
                );
                if (prev !== next) {
                  prodChanged = true;
                  productStatusRef.current.set(p.id, next);
                  if (next === "out" && prev !== "out") {
                    toast.error(`Producto agotado: ${p.name}`, {
                      description: `Stock disponible: ${Number(p.stock_quantity ?? 0)} und`,
                      duration: 9000,
                      action: {
                        label: "Ver productos",
                        onClick: () => navigate("/admin/products"),
                      },
                    });
                  } else if (next === "low" && prev === "ok") {
                    toast.warning(`Stock bajo en producto: ${p.name}`, {
                      description: `Quedan ${Number(p.stock_quantity ?? 0)} und (mín. ${Number(p.min_stock ?? 0)})`,
                      duration: 8000,
                      action: {
                        label: "Ver productos",
                        onClick: () => navigate("/admin/products"),
                      },
                    });
                  }
                }
              }
              if (prodChanged) {
                qc.invalidateQueries({ queryKey: ["products"] });
              }
            }
          }
        }
      } catch {
        // Silencioso en segundo plano
      }
    };

    checkLowStockTransitions();

    const handleDeliveredOrder = async (order: Order) => {
      if (tenantId && order.tenant_id && order.tenant_id !== tenantId) return;
      if (order.type !== "domicilio" || order.status !== "cerrado") return;
      if (processedIdsRef.current.has(order.id)) return;
      processedIdsRef.current.add(order.id);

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
      const totalWithTip =
        (Number(order.total_amount) || 0) + (Number(order.tip_amount) || 0);

      useDeliveryNotificationStore.getState().addNotification({
        orderId: order.id,
        orderNumber: order.order_number,
        clientName: order.client_name || "Cliente",
        driverName,
        paymentMethod: paymentLabel,
        totalAmount: totalWithTip,
        closedAt: order.closed_at || new Date().toISOString(),
      });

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

    const realtimeFilter = tenantId ? `tenant_id=eq.${tenantId}` : undefined;

    const channel = supabase
      .channel(`delivery-completed-listener-${tenantId || "default"}`)
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "orders",
          ...(realtimeFilter ? { filter: realtimeFilter } : {}),
        },
        (payload) => {
          const updated = payload.new as Order;
          if (tenantId && updated?.tenant_id && updated.tenant_id !== tenantId) return;
          const previousStatus = (payload.old as Partial<Order> | undefined)?.status;
          if (updated?.status === "cerrado" && previousStatus !== "cerrado") {
            qc.invalidateQueries({ queryKey: ["supply_items"] });
            qc.invalidateQueries({ queryKey: ["products"] });
            qc.invalidateQueries({ queryKey: ["inventory_movements"] });
            setTimeout(() => checkLowStockTransitions(), 600);
          }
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

    const pollRecentClosures = async () => {
      try {
        let query = supabase
          .from("orders")
          .select("*")
          .eq("type", "domicilio")
          .eq("status", "cerrado")
          .gte("closed_at", mountedAtIsoRef.current)
          .order("closed_at", { ascending: false })
          .limit(10);

        if (tenantId) {
          query = query.eq("tenant_id", tenantId);
        }

        const { data } = await query;
        if (data && data.length > 0) {
          for (const ord of data as Order[]) {
            await handleDeliveredOrder(ord);
          }
        }
      } catch {
        // Silencioso en segundo plano
      }
    };

    const interval = setInterval(() => {
      pollRecentClosures();
      checkLowStockTransitions();
    }, 10000);

    return () => {
      clearInterval(interval);
      supabase.removeChannel(channel);
    };
  }, [shouldListen, tenantId, qc, navigate, hasModule]);

  return null;
}
