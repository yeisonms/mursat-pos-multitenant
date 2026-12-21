import type { QueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { voidOrderCreditCharges } from "@/lib/creditUtils";
import { computeItemSupplyQuantities } from "@/hooks/useOrderItems";
import { useDeliveryNotificationStore } from "@/hooks/useDeliveryNotificationStore";
import type { Order } from "@/types/database";

export const OPEN_ORDER_STATUSES = [
  "pendiente",
  "pendiente_online",
  "en_preparacion",
  "listo",
] as const;

export const CLOSED_ORDER_STATUSES = ["cerrado", "entregado"] as const;

export function isOpenOrderStatus(status?: string | null): boolean {
  if (!status) return false;
  return (OPEN_ORDER_STATUSES as readonly string[]).includes(status);
}

export function isClosedOrderStatus(status?: string | null): boolean {
  if (!status) return false;
  return (CLOSED_ORDER_STATUSES as readonly string[]).includes(status);
}

export function isCancellableOrderStatus(status?: string | null): boolean {
  return isOpenOrderStatus(status) || isClosedOrderStatus(status);
}

export function canCancelOpenOrderByRole(
  role?: string | null,
  isSuperadmin?: boolean
): boolean {
  if (isSuperadmin) return true;
  if (!role) return false;
  return ["admin", "subadmin", "cajero"].includes(role);
}

export function canVoidClosedOrderByRole(
  role?: string | null,
  isSuperadmin?: boolean
): boolean {
  if (isSuperadmin) return true;
  return role === "admin" || role === "subadmin";
}

export function canCancelOrVoidOrder(params: {
  status?: string | null;
  role?: string | null;
  isSuperadmin?: boolean;
}): boolean {
  if (isOpenOrderStatus(params.status)) {
    return canCancelOpenOrderByRole(params.role, params.isSuperadmin);
  }
  if (isClosedOrderStatus(params.status)) {
    return canVoidClosedOrderByRole(params.role, params.isSuperadmin);
  }
  return false;
}

export function validateOrderCancellationReason(reason: string): {
  valid: boolean;
  cleanReason: string;
  error?: string;
} {
  const cleanReason = reason.trim();
  if (cleanReason.length < 3) {
    return {
      valid: false,
      cleanReason,
      error: "Ingresa el motivo de la cancelación o anulación (mínimo 3 caracteres).",
    };
  }
  return { valid: true, cleanReason };
}

export function formatOrderCancellationReason(
  reason: string,
  options: { isOpenOrder: boolean; wasPrepared?: boolean }
): string {
  const cleanReason = reason.trim();
  if (options.isOpenOrder && options.wasPrepared) {
    return `[Merma / Preparado] ${cleanReason}`;
  }
  return cleanReason;
}

export function getCancellationReasonPresets(
  orderType: Order["type"],
  isOpenOrder: boolean
): string[] {
  if (!isOpenOrder) {
    return [
      "Devolución del cliente",
      "Error de cobro / medio de pago",
      "Venta duplicada",
    ];
  }
  if (orderType === "domicilio") {
    return [
      "Cancelado por el cliente",
      "Cliente no respondió / dirección errada",
      "Sin cobertura o demora",
      "Pedido duplicado",
    ];
  }
  return [
    "Cancelado por el cliente",
    "Error al tomar el pedido",
    "Pedido duplicado",
  ];
}

export async function invalidateOrderCancellationQueries(
  qc: QueryClient
): Promise<void> {
  await Promise.all([
    qc.invalidateQueries({ queryKey: ["orders"] }),
    qc.invalidateQueries({ queryKey: ["active-orders"] }),
    qc.invalidateQueries({ queryKey: ["delivered-orders-today"] }),
    qc.invalidateQueries({ queryKey: ["tables"] }),
    qc.invalidateQueries({ queryKey: ["sales-orders"] }),
    qc.invalidateQueries({ queryKey: ["sales-orders-payments"] }),
    qc.invalidateQueries({ queryKey: ["sales-order-payments"] }),
    qc.invalidateQueries({ queryKey: ["order-items"] }),
    qc.invalidateQueries({ queryKey: ["products"] }),
    qc.invalidateQueries({ queryKey: ["supply_items"] }),
    qc.invalidateQueries({ queryKey: ["inventory_movements"] }),
    qc.invalidateQueries({ queryKey: ["product_kardex_movements"] }),
    qc.invalidateQueries({ queryKey: ["committed-stock"] }),
    qc.invalidateQueries({ queryKey: ["cash-registers"] }),
    qc.invalidateQueries({ queryKey: ["cash-register-payments"] }),
    qc.invalidateQueries({ queryKey: ["credit-transactions"] }),
    qc.invalidateQueries({ queryKey: ["credit-balance"] }),
    qc.invalidateQueries({ queryKey: ["profitability-orders"] }),
    qc.invalidateQueries({ queryKey: ["profitability-movements"] }),
    qc.invalidateQueries({ queryKey: ["void-audit-orders"] }),
  ]);
}

export interface CancelOrVoidOrderParams {
  order: Pick<
    Order,
    | "id"
    | "order_number"
    | "status"
    | "type"
    | "table_id"
    | "total_amount"
    | "inventory_deducted"
  >;
  reason: string;
  wasPrepared?: boolean;
  tenantId?: string | null;
  queryClient?: QueryClient;
}

export interface CancelOrVoidOrderResult {
  mode: "open_cancelled" | "closed_voided";
  releasedTable: boolean;
}

export async function cancelOrVoidOrder(
  params: CancelOrVoidOrderParams
): Promise<CancelOrVoidOrderResult> {
  const { order, wasPrepared = false, tenantId, queryClient } = params;

  const validation = validateOrderCancellationReason(params.reason);
  if (!validation.valid) {
    throw new Error(validation.error || "Motivo inválido.");
  }
  const cleanReason = validation.cleanReason;

  if (!isCancellableOrderStatus(order.status)) {
    throw new Error("Esta orden ya fue cancelada o no admite anulación.");
  }

  if (order.type === "domicilio") {
    useDeliveryNotificationStore.getState().markLocallyClosed(order.id);
  }

  const isOpen = isOpenOrderStatus(order.status);
  let releasedTable = false;

  if (isOpen) {
    // 1. Obtener ítems activos de la orden
    const { data: activeItemsData, error: fetchItemsErr } = await supabase
      .from("order_items")
      .select("id, product_id, quantity, modifiers, status")
      .eq("order_id", order.id)
      .neq("status", "cancelado");
    if (fetchItemsErr) throw fetchItemsErr;

    const activeItems = (activeItemsData ?? []) as {
      id: string;
      product_id: string | null;
      quantity: number;
      modifiers: any;
      status: string | null;
    }[];

    // 2. Si fueron preparados y el inventario no se había descontado, registrar merma
    if (wasPrepared && !order.inventory_deducted && activeItems.length > 0) {
      const orderType = (order.type || "mesa") as "mesa" | "domicilio" | "recoger";
      for (const item of activeItems) {
        if (!item.product_id) continue;
        const { error: wasteRpcErr } = await supabase.rpc(
          "register_order_item_waste",
          {
            p_order_item_id: item.id,
            p_reason: cleanReason,
          }
        );

        if (wasteRpcErr) {
          const totals = await computeItemSupplyQuantities({
            productId: item.product_id,
            quantity: Number(item.quantity || 1),
            modifiers: Array.isArray(item.modifiers) ? item.modifiers : [],
            orderType,
          });
          for (const [supplyId, qty] of totals.entries()) {
            await supabase.rpc("register_inventory_movement", {
              p_supply_item_id: supplyId,
              p_movement_type: "merma_desperdicio",
              p_quantity: Math.round(qty * 1000) / 1000,
              p_notes: `Merma por cancelación (${item.quantity}x) en orden #${order.order_number}: ${cleanReason}`,
            });
          }
        }
      }
    }

    // 3. Marcar ítems activos como cancelados preservando el motivo
    if (activeItems.length > 0) {
      const taggedItemReason = wasPrepared
        ? `[Preparado / Merma] ${cleanReason}`
        : `[No preparado] ${cleanReason}`;
      const { error: cancelItemsErr } = await supabase
        .from("order_items")
        .update({
          status: "cancelado",
          cancellation_reason: taggedItemReason,
        })
        .in(
          "id",
          activeItems.map((i) => i.id)
        );
      if (cancelItemsErr) throw cancelItemsErr;
    }

    // 4. Limpieza defensiva de pagos huérfanos y cargos de crédito
    const { error: delPayErr } = await supabase
      .from("payments")
      .delete()
      .eq("order_id", order.id);
    if (delPayErr) throw delPayErr;

    await voidOrderCreditCharges(order.id, tenantId);

    // 5. Actualizar estado de la orden sin alterar total_amount para Auditoría
    const formattedReason = formatOrderCancellationReason(cleanReason, {
      isOpenOrder: true,
      wasPrepared,
    });
    const { error: ordErr } = await supabase
      .from("orders")
      .update({
        status: "cancelado",
        rejection_reason: formattedReason,
      })
      .eq("id", order.id);
    if (ordErr) throw ordErr;

    // 6. Sincronizar mesa: liberar si no quedan órdenes abiertas o apuntar a la siguiente
    if (order.table_id) {
      const { count: remainingCount, error: countErr } = await supabase
        .from("orders")
        .select("id", { count: "exact", head: true })
        .eq("table_id", order.table_id)
        .neq("status", "cerrado")
        .neq("status", "cancelado");

      if (!countErr && remainingCount === 0) {
        await supabase
          .from("tables")
          .update({
            status: "libre",
            current_order_id: null,
            current_waiter_id: null,
            printed_control: false,
          })
          .eq("id", order.table_id);
        releasedTable = true;
      } else if (!countErr && (remainingCount ?? 0) > 0) {
        const { data: nextOpen } = await supabase
          .from("orders")
          .select("id, waiter_id")
          .eq("table_id", order.table_id)
          .neq("status", "cerrado")
          .neq("status", "cancelado")
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle();

        if (nextOpen) {
          await supabase
            .from("tables")
            .update({
              status: "ocupada",
              current_order_id: nextOpen.id,
              current_waiter_id: nextOpen.waiter_id ?? null,
            })
            .eq("id", order.table_id);
        }
      }
    }

    if (queryClient) {
      await invalidateOrderCancellationQueries(queryClient);
    }

    return { mode: "open_cancelled", releasedTable };
  }

  // Rama venta cerrada / entregada: mantiene flujo existente
  const { error: delPayErr } = await supabase
    .from("payments")
    .delete()
    .eq("order_id", order.id);
  if (delPayErr) throw delPayErr;

  await voidOrderCreditCharges(order.id, tenantId);

  const { error: ordErr } = await supabase
    .from("orders")
    .update({
      status: "cancelado",
      rejection_reason: cleanReason,
    })
    .eq("id", order.id);
  if (ordErr) throw ordErr;

  if (queryClient) {
    await invalidateOrderCancellationQueries(queryClient);
  }

  return { mode: "closed_voided", releasedTable: false };
}
