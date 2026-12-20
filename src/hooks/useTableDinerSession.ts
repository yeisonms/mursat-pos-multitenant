import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type {
  Category,
  ModifierGroup,
  ModifierOption,
  Product,
  SelectedModifier,
  TableOrderRequest,
  TableWaiterCall,
  Tenant,
} from "@/types/database";
import type { RestaurantInfo } from "@/hooks/useRestaurantInfo";

export interface PublicTableSummary {
  id: string;
  name: string;
  status: string;
  capacity: number;
  current_order_id: string | null;
  qr_token?: string | null;
}

export interface PublicCurrentOrderSummary {
  id: string;
  order_number: number;
  status: string;
  total_amount: number;
  diner_count: number | null;
  created_at: string;
}

export interface PublicCurrentOrderItem {
  id: string;
  product_id: string;
  product_name: string;
  quantity: number;
  unit_price: number;
  notes: string | null;
  status: string;
}

export interface PublicTableSessionData {
  tenant: Tenant | null;
  info: RestaurantInfo | null;
  table: PublicTableSummary | null;
  qrCategories: Category[];
  appCategories: Category[];
  products: Product[];
  modifierGroups: ModifierGroup[];
  modifierOptions: ModifierOption[];
  productModifiers: { product_id: string; group_id: string }[];
  currentOrder: PublicCurrentOrderSummary | null;
  currentOrderItems: PublicCurrentOrderItem[];
  recentRequests: TableOrderRequest[];
  activeWaiterCall: TableWaiterCall | null;
  notFound: boolean;
}

export function useTableDinerSession(slug?: string, tableToken?: string) {
  return useQuery<PublicTableSessionData>({
    queryKey: ["public-table-session", slug || "", tableToken || ""],
    enabled: !!slug && !!tableToken,
    refetchInterval: 10000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc(
        "get_public_table_session" as any,
        {
          p_slug: (slug || "").trim().toLowerCase(),
          p_table_token: (tableToken || "").trim(),
        }
      );

      if (error) {
        throw error;
      }

      if (!data) {
        return {
          tenant: null,
          info: null,
          table: null,
          qrCategories: [],
          appCategories: [],
          products: [],
          modifierGroups: [],
          modifierOptions: [],
          productModifiers: [],
          currentOrder: null,
          currentOrderItems: [],
          recentRequests: [],
          activeWaiterCall: null,
          notFound: true,
        };
      }

      const payload = data as any;
      return {
        tenant: (payload.tenant ?? null) as Tenant | null,
        info: (payload.info ?? null) as RestaurantInfo | null,
        table: (payload.table ?? null) as PublicTableSummary | null,
        qrCategories: (payload.qr_categories ?? []) as Category[],
        appCategories: (payload.app_categories ?? []) as Category[],
        products: (payload.products ?? []) as Product[],
        modifierGroups: (payload.modifier_groups ?? []) as ModifierGroup[],
        modifierOptions: (payload.modifier_options ?? []) as ModifierOption[],
        productModifiers: (payload.product_modifiers ?? []) as {
          product_id: string;
          group_id: string;
        }[],
        currentOrder: (payload.current_order ?? null) as PublicCurrentOrderSummary | null,
        currentOrderItems: (payload.current_order_items ?? []) as PublicCurrentOrderItem[],
        recentRequests: (payload.recent_requests ?? []) as TableOrderRequest[],
        activeWaiterCall: (payload.active_waiter_call ?? null) as TableWaiterCall | null,
        notFound: false,
      };
    },
  });
}

export interface SubmitTableDinerItemInput {
  product_id: string;
  quantity: number;
  notes?: string;
  modifiers?: SelectedModifier[];
}

export function useSubmitTableDinerRequest() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      slug: string;
      tableToken: string;
      dinerName?: string;
      notes?: string;
      items: SubmitTableDinerItemInput[];
    }) => {
      const { data, error } = await supabase.rpc(
        "submit_table_diner_request" as any,
        {
          p_slug: input.slug.trim().toLowerCase(),
          p_table_token: input.tableToken.trim(),
          p_diner_name: input.dinerName?.trim() || null,
          p_notes: input.notes?.trim() || null,
          p_items: input.items,
        }
      );
      if (error) throw error;
      return data as { id: string; total_amount: number; status: string };
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["public-table-session"] });
    },
  });
}

export function useCreateTableWaiterCall() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      slug: string;
      tableToken: string;
      reason: string;
      note?: string;
      dinerName?: string;
    }) => {
      const { data, error } = await supabase.rpc(
        "create_table_waiter_call" as any,
        {
          p_slug: input.slug.trim().toLowerCase(),
          p_table_token: input.tableToken.trim(),
          p_reason: input.reason.trim() || "Atención en mesa",
          p_note: input.note?.trim() || null,
          p_diner_name: input.dinerName?.trim() || null,
        }
      );
      if (error) throw error;
      return data as {
        id: string;
        reason: string;
        note: string | null;
        status: "pendiente" | "atendido";
        already_pending: boolean;
        created_at: string;
      };
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["public-table-session"] });
    },
  });
}
