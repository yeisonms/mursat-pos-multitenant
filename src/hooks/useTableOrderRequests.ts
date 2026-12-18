import { useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { printComanda } from "@/lib/printService";
import type { TableOrderRequest, TableOrderRequestItem } from "@/types/database";

export function usePendingTableRequests(enabled = true) {
  const { tenantId, hasModule } = useAuth();
  const qc = useQueryClient();
  const active = enabled && !!tenantId && (!hasModule || hasModule("usa_mesas"));

  useEffect(() => {
    if (!active || !tenantId || typeof supabase.channel !== "function") {
      return;
    }

    const channel = supabase
      .channel(`table-order-requests-${tenantId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "table_order_requests",
          filter: `tenant_id=eq.${tenantId}`,
        },
        () => {
          qc.invalidateQueries({ queryKey: ["table-order-requests", tenantId] });
        }
      )
      .subscribe();

    return () => {
      if (typeof supabase.removeChannel === "function") {
        supabase.removeChannel(channel);
      }
    };
  }, [active, tenantId, qc]);

  return useQuery<TableOrderRequest[]>({
    queryKey: ["table-order-requests", tenantId ?? "none"],
    enabled: active,
    refetchInterval: 15000,
    queryFn: async () => {
      if (!tenantId) return [];
      const { data, error } = await (supabase as any)
        .from("table_order_requests")
        .select("*")
        .eq("tenant_id", tenantId)
        .eq("status", "pendiente")
        .order("created_at", { ascending: true });

      if (error) {
        // Silencioso si aún no se ha ejecutado 12_app_comensal_v1.sql
        return [];
      }
      return (data ?? []) as TableOrderRequest[];
    },
  });
}

export function useApproveTableRequest() {
  const qc = useQueryClient();
  const { user, tenantId, hasModule } = useAuth();

  return useMutation({
    mutationFn: async (params: {
      request: TableOrderRequest;
      tableName?: string;
      fallbackOrderId?: string | null;
      orderNumber?: number | null;
    }) => {
      const { request, tableName, fallbackOrderId, orderNumber } = params;
      let targetOrderId = request.order_id || fallbackOrderId || null;

      if (!targetOrderId) {
        const { data: tableRow } = await supabase
          .from("tables")
          .select("current_order_id")
          .eq("id", request.table_id)
          .maybeSingle();
        targetOrderId = tableRow?.current_order_id ?? null;
      }

      if (!targetOrderId) {
        throw new Error("La mesa no tiene una cuenta abierta activa para agregar este pedido.");
      }

      const items = (request.items || []) as TableOrderRequestItem[];
      if (items.length === 0) {
        throw new Error("La solicitud no contiene productos.");
      }

      const orderItemsPayload = items.map((item) => {
        const modText = item.modifiers?.map((m) => m.option_name).join(", ") || "";
        const finalNotes = [modText, item.notes].filter(Boolean).join(" - ");
        return {
          order_id: targetOrderId,
          product_id: item.product_id,
          quantity: item.quantity,
          unit_price: Number(item.unit_price) + Number(item.extras_total || 0),
          notes: finalNotes || null,
          modifiers: item.modifiers ?? [],
          status: "activo",
        };
      });

      const { error: insertErr } = await supabase
        .from("order_items")
        .insert(orderItemsPayload);
      if (insertErr) throw insertErr;

      const { data: allItems, error: sumErr } = await supabase
        .from("order_items")
        .select("quantity, unit_price")
        .eq("order_id", targetOrderId)
        .neq("status", "cancelado");
      if (sumErr) throw sumErr;

      const newTotal = (allItems ?? []).reduce(
        (sum, it) => sum + Number(it.unit_price) * Number(it.quantity),
        0
      );

      const { error: orderErr } = await supabase
        .from("orders")
        .update({
          total_amount: newTotal,
          status: "en_preparacion",
        })
        .eq("id", targetOrderId);
      if (orderErr) throw orderErr;

      const { error: reqErr } = await (supabase as any)
        .from("table_order_requests")
        .update({
          status: "aprobado",
          order_id: targetOrderId,
          processed_by: user?.id ?? null,
          processed_at: new Date().toISOString(),
        })
        .eq("id", request.id);
      if (reqErr) throw reqErr;

      if (!hasModule || hasModule("usa_comandas_cocina")) {
        const productIds = [...new Set(items.map((i) => i.product_id))];
        const { data: prodRows } = await supabase
          .from("products")
          .select("id, category_id")
          .in("id", productIds);
        const categoryMap = new Map(
          (prodRows || []).map((p: { id: string; category_id: string | null }) => [
            p.id,
            p.category_id,
          ])
        );

        const printItems = items.map((item) => {
          const modText = item.modifiers?.map((m) => m.option_name).join(", ") || "";
          const finalNotes = [modText, item.notes].filter(Boolean).join(" - ");
          return {
            product_id: item.product_id,
            product_name: item.product_name,
            quantity: item.quantity,
            notes: finalNotes || null,
            category_id: categoryMap.get(item.product_id) || null,
          };
        });

        printComanda({
          items: printItems,
          orderLabel: `MESA ${tableName || "?"} (App Comensal) - Pedido #${orderNumber ?? "?"}`,
          clientName: request.diner_name || undefined,
          orderType: "mesa",
          generalNotes: request.notes || undefined,
          totalAmount: newTotal,
        }).catch(console.error);
      }

      return { targetOrderId, newTotal };
    },
    onSuccess: (_res, vars) => {
      qc.invalidateQueries({ queryKey: ["table-order-requests", tenantId] });
      qc.invalidateQueries({ queryKey: ["table-order-requests"] });
      qc.invalidateQueries({ queryKey: ["orders"] });
      qc.invalidateQueries({ queryKey: ["active-orders"] });
      qc.invalidateQueries({ queryKey: ["order-items", vars.request.order_id] });
      qc.invalidateQueries({ queryKey: ["order-items"] });
      qc.invalidateQueries({ queryKey: ["tables"] });
    },
  });
}

export function useRejectTableRequest() {
  const qc = useQueryClient();
  const { user, tenantId } = useAuth();

  return useMutation({
    mutationFn: async (params: { requestId: string; reason?: string }) => {
      const { error } = await (supabase as any)
        .from("table_order_requests")
        .update({
          status: "rechazado",
          rejection_reason: params.reason?.trim() || "Rechazado por el personal",
          processed_by: user?.id ?? null,
          processed_at: new Date().toISOString(),
        })
        .eq("id", params.requestId);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["table-order-requests", tenantId] });
      qc.invalidateQueries({ queryKey: ["table-order-requests"] });
    },
  });
}
