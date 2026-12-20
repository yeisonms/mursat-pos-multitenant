import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { recipeAppliesToOrderType } from "@/hooks/useInventory";
import type { RecipeOrderTypeScope } from "@/types/database";

export interface OrderItemRow {
  id: string;
  order_id: string;
  product_id: string;
  quantity: number;
  unit_price: number;
  unit_cost?: number | null;
  notes: string | null;
  status?: string;
  cancellation_reason?: string | null;
  product_name?: string;
  modifiers?: any[];
}

export function useOrderItems(orderId: string | null) {
  return useQuery<OrderItemRow[]>({
    queryKey: ["order-items", orderId],
    enabled: !!orderId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("order_items")
        .select("*, products:product_id(name)")
        .eq("order_id", orderId!);
      if (error) throw error;
      return (data ?? []).map((item: any) => ({
        id: item.id,
        order_id: item.order_id,
        product_id: item.product_id,
        quantity: item.quantity,
        unit_price: item.unit_price,
        unit_cost: item.unit_cost != null ? Number(item.unit_cost) : null,
        notes: item.notes,
        status: item.status ?? "activo",
        cancellation_reason: item.cancellation_reason ?? null,
        product_name: item.products?.name ?? "Producto",
        modifiers: item.modifiers ?? [],
      }));
    },
    refetchInterval: 5000,
  });
}

export function useAddOrderItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      orderId,
      productId,
      quantity,
      unitPrice,
    }: {
      orderId: string;
      productId: string;
      quantity: number;
      unitPrice: number;
    }) => {
      const { error } = await supabase.from("order_items").insert({
        order_id: orderId,
        product_id: productId,
        quantity,
        unit_price: unitPrice,
      });
      if (error) throw error;
    },
    onSuccess: (_d, vars) => {
      qc.invalidateQueries({ queryKey: ["order-items", vars.orderId] });
      qc.invalidateQueries({ queryKey: ["orders"] });
    },
  });
}

export async function computeItemSupplyQuantities(params: {
  productId: string;
  quantity: number;
  modifiers: any[];
  orderType: "mesa" | "domicilio" | "recoger";
}): Promise<Map<string, number>> {
  const totals = new Map<string, number>();

  // 1. Verificar si el producto tiene track_inventory activo y cargar su receta
  const [{ data: product }, { data: prodRecipes }] = await Promise.all([
    supabase
      .from("products")
      .select("track_inventory")
      .eq("id", params.productId)
      .maybeSingle(),
    supabase
      .from("product_recipes")
      .select("supply_item_id, quantity_per_unit, waste_percentage, applies_to_order_type")
      .eq("product_id", params.productId),
  ]);

  if (product?.track_inventory !== false && prodRecipes && prodRecipes.length > 0) {
    for (const r of prodRecipes) {
      const scope = (r.applies_to_order_type || "all") as RecipeOrderTypeScope;
      if (!recipeAppliesToOrderType(scope, params.orderType)) continue;
      const qty =
        Number(r.quantity_per_unit) *
        (1 + Number(r.waste_percentage || 0) / 100) *
        Number(params.quantity);
      if (qty > 0) {
        totals.set(r.supply_item_id, (totals.get(r.supply_item_id) || 0) + qty);
      }
    }
  }

  // 2. Cargar recetas de opciones de modificadores seleccionadas
  const optionIds = Array.isArray(params.modifiers)
    ? params.modifiers
        .map((m: any) => m?.option_id)
        .filter((id): id is string => typeof id === "string" && id.length > 0)
    : [];

  if (optionIds.length > 0) {
    const { data: modRecipes } = await supabase
      .from("modifier_option_recipes")
      .select("modifier_option_id, supply_item_id, quantity_per_selection")
      .in("modifier_option_id", optionIds);

    if (modRecipes && modRecipes.length > 0) {
      // Contar cuántas veces se eligió cada option_id
      const counts = new Map<string, number>();
      for (const id of optionIds) {
        counts.set(id, (counts.get(id) || 0) + 1);
      }
      for (const mr of modRecipes) {
        const times = counts.get(mr.modifier_option_id) || 1;
        const qty =
          Number(mr.quantity_per_selection) * times * Number(params.quantity);
        if (qty > 0) {
          totals.set(mr.supply_item_id, (totals.get(mr.supply_item_id) || 0) + qty);
        }
      }
    }
  }

  return totals;
}

export function useCancelOrderItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      itemId,
      reason,
      orderId,
      wasPrepared = false,
      cancelQuantity,
    }: {
      itemId: string;
      reason: string;
      orderId: string;
      wasPrepared?: boolean;
      cancelQuantity?: number;
    }) => {
      const taggedReason = wasPrepared
        ? `[Preparado / Merma] ${reason}`
        : `[No preparado] ${reason}`;

      // 1. Obtener el ítem original para saber si es cancelación total o parcial
      const { data: originalItem, error: fetchErr } = await supabase
        .from("order_items")
        .select("*")
        .eq("id", itemId)
        .single();
      if (fetchErr || !originalItem) throw fetchErr || new Error("Ítem no encontrado");

      const qtyToCancel = Math.min(
        originalItem.quantity,
        Math.max(1, Math.round(cancelQuantity ?? originalItem.quantity))
      );
      const isPartial = qtyToCancel < originalItem.quantity;

      let canceledRow = originalItem;

      if (isPartial) {
        // Reducir cantidad del ítem activo
        const { error: updErr } = await supabase
          .from("order_items")
          .update({ quantity: originalItem.quantity - qtyToCancel })
          .eq("id", itemId);
        if (updErr) throw updErr;

        // Registrar fila cancelada por la cantidad exacta anulada para trazabilidad
        const { data: splitCanceled, error: insErr } = await supabase
          .from("order_items")
          .insert({
            order_id: orderId,
            product_id: originalItem.product_id,
            quantity: qtyToCancel,
            unit_price: originalItem.unit_price,
            notes: originalItem.notes,
            modifiers: originalItem.modifiers ?? [],
            status: "cancelado",
            cancellation_reason: taggedReason,
          })
          .select()
          .single();
        if (insErr) throw insErr;
        if (splitCanceled) canceledRow = splitCanceled;
      } else {
        const { data: updatedItem, error } = await supabase
          .from("order_items")
          .update({ status: "cancelado", cancellation_reason: taggedReason })
          .eq("id", itemId)
          .select()
          .single();
        if (error) throw error;
        if (updatedItem) canceledRow = updatedItem;
      }

      const { data: orderData } = await supabase
        .from("orders")
        .select("total_amount, order_number, type, inventory_deducted")
        .eq("id", orderId)
        .single();

      if (canceledRow && orderData) {
        const discount = qtyToCancel * originalItem.unit_price;
        await supabase
          .from("orders")
          .update({ total_amount: Math.max(0, orderData.total_amount - discount) })
          .eq("id", orderId);

        const orderType = (orderData.type || "mesa") as "mesa" | "domicilio" | "recoger";
        const alreadyDeducted = Boolean(orderData.inventory_deducted);

        // Caso 1: Orden abierta (aún no había descontado stock) y el producto SÍ fue preparado -> registrar merma
        if (wasPrepared && !alreadyDeducted && canceledRow.product_id) {
          const { error: wasteRpcErr } = await supabase.rpc("register_order_item_waste", {
            p_order_item_id: canceledRow.id,
            p_reason: reason,
          });

          // Respaldo automático usando register_inventory_movement (ya desplegada en schema_limpio)
          if (wasteRpcErr) {
            const totals = await computeItemSupplyQuantities({
              productId: canceledRow.product_id,
              quantity: qtyToCancel,
              modifiers: Array.isArray(canceledRow.modifiers) ? canceledRow.modifiers : [],
              orderType,
            });

            for (const [supplyId, qty] of totals.entries()) {
              await supabase.rpc("register_inventory_movement", {
                p_supply_item_id: supplyId,
                p_movement_type: "merma_desperdicio",
                p_quantity: Math.round(qty * 1000) / 1000,
                p_notes: `Merma por cancelación (${qtyToCancel}x) en orden #${orderData.order_number}: ${reason}`,
              });
            }
          }
        }

        // Caso 2: Orden que ya había descontado stock y el ítem NO fue preparado -> reintegrar stock útil
        if (!wasPrepared && alreadyDeducted && canceledRow.product_id) {
          const totals = await computeItemSupplyQuantities({
            productId: canceledRow.product_id,
            quantity: qtyToCancel,
            modifiers: Array.isArray(canceledRow.modifiers) ? canceledRow.modifiers : [],
            orderType,
          });

          for (const [supplyId, qty] of totals.entries()) {
            await supabase.rpc("register_inventory_movement", {
              p_supply_item_id: supplyId,
              p_movement_type: "reversion_cancelacion",
              p_quantity: Math.round(qty * 1000) / 1000,
              p_notes: `Reversión por ítem no preparado (${qtyToCancel}x) en orden #${orderData.order_number}: ${reason}`,
            });
          }
        }
      }

      return orderId;
    },
    onSuccess: (_d, vars) => {
      qc.invalidateQueries({ queryKey: ["order-items", vars.orderId] });
      qc.invalidateQueries({ queryKey: ["orders"] });
      qc.invalidateQueries({ queryKey: ["supply_items"] });
      qc.invalidateQueries({ queryKey: ["inventory_movements"] });
    },
  });
}
