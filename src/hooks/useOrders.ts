import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import type { Customer, Order, OrderItem } from "@/types/database";
import { printComanda } from "@/lib/printService";
import { recordOrderCreditCharge } from "@/lib/creditUtils";

export function useOrders(
  statuses: string[],
  options?: { refetchIntervalInBackground?: boolean }
) {
  const { tenantId } = useAuth();
  return useQuery<Order[]>({
    queryKey: ["orders", tenantId ?? "none", statuses],
    enabled: !!tenantId && statuses.length > 0,
    queryFn: async () => {
      if (!tenantId || statuses.length === 0) return [];
      const { data, error } = await supabase
        .from("orders")
        .select("*")
        .eq("tenant_id", tenantId)
        .in("status", statuses)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data as Order[];
    },
    refetchInterval: 10000,
    refetchIntervalInBackground: options?.refetchIntervalInBackground ?? false,
  });
}

export function useCreateOrder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      order,
      items,
      skipKitchenPrint = false,
    }: {
      order: Omit<Order, "id" | "order_number" | "created_at">;
      items: Omit<OrderItem, "id" | "order_id">[];
      skipKitchenPrint?: boolean;
    }) => {
      let { data: newOrder, error: orderError } = await supabase
        .from("orders")
        .insert(order)
        .select()
        .single();

      if (
        orderError &&
        (String(orderError.message || "").includes("delivery_person_id") ||
          orderError.code === "PGRST204")
      ) {
        const {
          delivery_person_id,
          delivery_settled,
          delivery_settled_at,
          ...legacyOrder
        } = order;
        const retry = await supabase
          .from("orders")
          .insert({
            ...legacyOrder,
            waiter_id: delivery_person_id || legacyOrder.waiter_id,
          })
          .select()
          .single();
        newOrder = retry.data;
        orderError = retry.error;
      }

      if (orderError) throw orderError;

      if (items.length > 0) {
        const orderItems = items.map(({ product_name, modifiers, ...item }) => {
          const modText = modifiers?.map((m) => m.option_name).join(", ") || "";
          const finalNotes = [modText, item.notes].filter(Boolean).join(" - ");
          return {
            order_id: newOrder.id,
            product_id: item.product_id,
            quantity: item.quantity,
            unit_price: item.unit_price,
            notes: finalNotes || null,
            modifiers: modifiers ?? [],
            status: "activo",
          };
        });
        const { error: itemsError } = await supabase
          .from("order_items")
          .insert(orderItems);
        if (itemsError) throw itemsError;

        if (!skipKitchenPrint) {
          const productIds = [...new Set(items.map((i) => i.product_id))];
          const { data: products } = await supabase
            .from("products")
            .select("id, category_id")
            .in("id", productIds);
          const categoryMap = new Map(
            (products || []).map((p) => [p.id, p.category_id])
          );

          const typeLabel =
            order.type === "domicilio"
              ? "DOMICILIO"
              : order.type === "recoger"
              ? "RECOGER"
              : "MESA";
          const orderLabel = `${typeLabel} #${newOrder.order_number}`;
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

          let waiterName: string | undefined;
          if (order.waiter_id) {
            const { data: profile } = await supabase
              .from("profiles")
              .select("full_name")
              .eq("id", order.waiter_id)
              .maybeSingle();
            waiterName = profile?.full_name || undefined;
          }

          printComanda({
            items: printItems,
            orderLabel,
            clientName: order.client_name || undefined,
            waiterName,
            orderType: order.type as "mesa" | "domicilio" | "recoger",
            deliveryAddress: order.delivery_address,
            deliveryPhone: order.delivery_phone,
            generalNotes: order.general_notes,
            totalAmount: newOrder.total_amount,
          }).catch(console.error);
        }
      }

      return newOrder as Order;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["orders"] });
    },
  });
}

/**
 * Venta Directa / POS Express en 1 solo paso (para Retail: Cosméticos, Fiestas, etc.
 * cuando usa_comandas_cocina = false).
 * Crea la orden, registra los ítems, registra el pago en el arqueo abierto y cierra
 * inmediatamente la orden en status = 'cerrado' (disparando el descuento de stock en Kardex).
 */
export function useCreateExpressSale() {
  const qc = useQueryClient();
  const { tenantId } = useAuth();
  return useMutation({
    mutationFn: async ({
      waiterId,
      clientName,
      customerId,
      generalNotes,
      items,
      subtotal,
      tipAmount,
      grandTotal,
      paymentMethod,
      discountAmount,
      discountLabel,
      paymentSplits,
      creditAmount,
      creditCustomer,
      creditNotes,
    }: {
      waiterId: string | null;
      clientName?: string | null;
      customerId?: string | null;
      generalNotes?: string | null;
      items: Omit<OrderItem, "id" | "order_id">[];
      subtotal: number;
      tipAmount: number;
      grandTotal: number;
      paymentMethod: string;
      discountAmount?: number;
      discountLabel?: string;
      paymentSplits?: { method: string; amount: number }[];
      creditAmount?: number;
      creditCustomer?: Customer | null;
      creditNotes?: string;
    }) => {
      if (items.length === 0) {
        throw new Error("Agrega al menos un producto para cobrar.");
      }

      const effectiveDiscount = Math.max(0, Number(discountAmount || 0));
      const netSubtotal = Math.max(0, Number(subtotal) - effectiveDiscount);
      const discountNote =
        effectiveDiscount > 0
          ? `[Descuento: -$${effectiveDiscount.toLocaleString("es-CO")}${
              discountLabel ? ` (${discountLabel})` : ""
            }]`
          : "";
      const combinedNotes = [generalNotes?.trim(), discountNote].filter(Boolean).join(" · ") || null;

      // 1. Buscar arqueo de caja abierto del negocio
      let regQuery = supabase
        .from("cash_registers")
        .select("id")
        .eq("status", "open")
        .order("opened_at", { ascending: false })
        .limit(1);
      if (tenantId) regQuery = regQuery.eq("tenant_id", tenantId);
      const { data: openRegisters } = await regQuery;
      const openRegisterId = openRegisters?.[0]?.id ?? null;

      const resolvedCustomerId = creditCustomer?.id || customerId || null;
      const resolvedClientName =
        creditCustomer?.name || clientName?.trim() || "Cliente Mostrador";

      // 2. Crear orden inicialmente en 'pendiente' (asigna order_number consecutivo por tenant)
      const { data: createdOrder, error: createErr } = await supabase
        .from("orders")
        .insert({
          table_id: null,
          waiter_id: waiterId,
          customer_id: resolvedCustomerId,
          client_name: resolvedClientName,
          general_notes: combinedNotes,
          status: "pendiente",
          type: "recoger",
          total_amount: netSubtotal,
          tip_amount: tipAmount,
          payment_method: paymentMethod,
        })
        .select()
        .single();

      if (createErr || !createdOrder) {
        throw createErr || new Error("No se pudo crear la venta");
      }

      // 3. Insertar ítems de la venta antes de cerrar para que el trigger de inventario los descuente
      const orderItems = items.map(({ product_name, modifiers, ...item }) => {
        const modText = modifiers?.map((m) => m.option_name).join(", ") || "";
        const finalNotes = [modText, item.notes].filter(Boolean).join(" - ");
        return {
          order_id: createdOrder.id,
          product_id: item.product_id,
          quantity: item.quantity,
          unit_price: item.unit_price,
          notes: finalNotes || null,
          modifiers: modifiers ?? [],
          status: "activo",
        };
      });

      const { error: itemsErr } = await supabase
        .from("order_items")
        .insert(orderItems);
      if (itemsErr) throw itemsErr;

      // 4. Registrar uno o varios ingresos en caja (soporta Pago Mixto)
      const paymentRows =
        paymentSplits && paymentSplits.length > 0
          ? paymentSplits.map((sp) => ({
              order_id: createdOrder.id,
              cash_register_id: openRegisterId,
              amount: sp.amount,
              method: sp.method,
            }))
          : [
              {
                order_id: createdOrder.id,
                cash_register_id: openRegisterId,
                amount: grandTotal,
                method: paymentMethod,
              },
            ];
      const { error: payErr } = await supabase.from("payments").insert(paymentRows);
      if (payErr) throw payErr;

      // 5. Cerrar inmediatamente la orden -> dispara sync_order_inventory_on_status_change()
      const nowIso = new Date().toISOString();
      const { data: closedOrder, error: closeErr } = await supabase
        .from("orders")
        .update({
          status: "cerrado",
          total_amount: netSubtotal,
          tip_amount: tipAmount,
          closed_at: nowIso,
          payment_method: paymentMethod,
        })
        .eq("id", createdOrder.id)
        .select()
        .single();

      if (closeErr) throw closeErr;
      const finalOrder = (closedOrder || createdOrder) as Order;

      // 6. Si tiene porción a crédito, registrar el cargo en cartera del cliente
      if (creditCustomer && (creditAmount ?? 0) > 0) {
        await recordOrderCreditCharge({
          tenantId,
          customer: creditCustomer,
          orderId: finalOrder.id,
          orderNumber: finalOrder.order_number,
          cashRegisterId: openRegisterId,
          creditAmount: creditAmount!,
          notes: creditNotes,
          createdBy: waiterId,
        });
      }

      return finalOrder;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["orders"] });
      qc.invalidateQueries({ queryKey: ["sales-orders"] });
      qc.invalidateQueries({ queryKey: ["products"] });
      qc.invalidateQueries({ queryKey: ["supply_items"] });
      qc.invalidateQueries({ queryKey: ["inventory_movements"] });
      qc.invalidateQueries({ queryKey: ["cash-registers"] });
      qc.invalidateQueries({ queryKey: ["credit-transactions"] });
      qc.invalidateQueries({ queryKey: ["credit-balance"] });
    },
  });
}

export function useFavoriteProducts() {
  const { tenantId } = useAuth();
  return useQuery({
    queryKey: ["products", "favorites", tenantId ?? "none"],
    enabled: !!tenantId,
    queryFn: async () => {
      if (!tenantId) return [];
      const { data, error } = await supabase
        .from("products")
        .select("*")
        .eq("tenant_id", tenantId)
        .eq("is_favorite", true)
        .eq("is_available", true)
        .order("name");
      if (error) throw error;
      return data;
    },
  });
}

export function useSearchProducts(search: string) {
  const { tenantId } = useAuth();
  return useQuery({
    queryKey: ["products", "search", tenantId ?? "none", search],
    queryFn: async () => {
      const safe = search.trim().replace(/[%_,]/g, "");
      if (!safe || !tenantId) return [];
      const { data, error } = await supabase
        .from("products")
        .select("*")
        .eq("tenant_id", tenantId)
        .eq("is_available", true)
        .or(`name.ilike.%${safe}%,barcode.ilike.%${safe}%,sku.ilike.%${safe}%`)
        .limit(30);
      if (error) throw error;
      return data;
    },
    enabled: search.trim().length >= 2 && !!tenantId,
  });
}
