import { useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { printComanda } from "@/lib/printService";
import type { Table, TableOrderRequest, TableOrderRequestItem } from "@/types/database";

let tableRequestsChannelSeq = 0;

export function useTenantTablesMap(enabled = true) {
  const { tenantId } = useAuth();
  return useQuery<Table[]>({
    queryKey: ["all-tenant-tables", tenantId ?? "none"],
    enabled: enabled && !!tenantId,
    staleTime: 60000,
    queryFn: async () => {
      if (!tenantId) return [];
      const { data, error } = await supabase
        .from("tables")
        .select("*")
        .eq("tenant_id", tenantId);
      if (error) return [];
      return (data ?? []) as Table[];
    },
  });
}

export function usePendingTableRequests(enabled = true) {
  const { tenantId, hasModule } = useAuth();
  const qc = useQueryClient();
  const active = enabled && !!tenantId && (!hasModule || hasModule("usa_mesas"));

  useEffect(() => {
    if (!active || !tenantId || typeof supabase.channel !== "function") {
      return;
    }

    const channelName = `table-order-requests-${tenantId}-${++tableRequestsChannelSeq}`;
    const channel = supabase
      .channel(channelName)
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
    refetchInterval: active ? 5000 : false,
    refetchIntervalInBackground: active,
    queryFn: async () => {
      if (!tenantId) return [];
      const { data, error } = await (supabase as any)
        .from("table_order_requests")
        .select("*")
        .eq("tenant_id", tenantId)
        .eq("status", "pendiente")
        .order("created_at", { ascending: true });

      if (error) {
        const msg = (error.message || "").toLowerCase();
        if (error.code === "42P01" || msg.includes("does not exist")) {
          // Silencioso si aún no se ha ejecutado 12_app_comensal_v1.sql
          return [];
        }
        console.error("Error cargando pedidos de App Comensal:", error);
        throw error;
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
      let resolvedOrderNumber: number | null = orderNumber ?? null;

      if (!targetOrderId) {
        const { data: tableRow } = await supabase
          .from("tables")
          .select("current_order_id")
          .eq("id", request.table_id)
          .maybeSingle();
        targetOrderId = tableRow?.current_order_id ?? null;
      }

      if (!targetOrderId) {
        const { data: activeOrderRow } = await supabase
          .from("orders")
          .select("id, order_number")
          .eq("table_id", request.table_id)
          .neq("status", "cerrado")
          .neq("status", "cancelado")
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle();
        if (activeOrderRow) {
          targetOrderId = activeOrderRow.id;
          resolvedOrderNumber = activeOrderRow.order_number;
        }
      }

      // Si la mesa estaba libre, se abre automáticamente al aprobar el pedido del comensal
      if (!targetOrderId) {
        const { data: newOrder, error: createOrderErr } = await supabase
          .from("orders")
          .insert({
            table_id: request.table_id,
            waiter_id: user?.id ?? null,
            status: "en_preparacion",
            type: "mesa",
            total_amount: 0,
            tip_amount: 0,
            diner_count: 1,
            client_name: request.diner_name || null,
            general_notes: request.notes || null,
            customer_id: null,
          })
          .select("id, order_number")
          .single();
        if (createOrderErr) throw createOrderErr;

        targetOrderId = newOrder.id;
        resolvedOrderNumber = newOrder.order_number;

        const { error: occupyErr } = await supabase
          .from("tables")
          .update({
            status: "ocupada",
            current_order_id: newOrder.id,
            current_waiter_id: user?.id ?? null,
            printed_control: false,
          })
          .eq("id", request.table_id);
        if (occupyErr) throw occupyErr;
      } else if (resolvedOrderNumber == null) {
        const { data: ordRow } = await supabase
          .from("orders")
          .select("order_number")
          .eq("id", targetOrderId)
          .maybeSingle();
        resolvedOrderNumber = ordRow?.order_number ?? null;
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
          orderLabel: `MESA ${tableName || "?"} (App Comensal) - Pedido #${resolvedOrderNumber ?? "?"}`,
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
      qc.invalidateQueries({ queryKey: ["committed-stock"] });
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
