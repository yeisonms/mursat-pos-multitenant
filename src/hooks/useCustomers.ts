import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import type { Customer, Order } from "@/types/database";

function isMissingAddressColumnError(err: unknown): boolean {
  const e = err as { code?: string; message?: string } | null;
  const msg = String(e?.message || "").toLowerCase();
  return (
    e?.code === "PGRST204" ||
    e?.code === "42703" ||
    (msg.includes("address") &&
      (msg.includes("column") || msg.includes("schema cache") || msg.includes("could not find")))
  );
}

export function formatCustomerDeleteError(err: unknown): {
  title: string;
  description: string;
  isCreditConstraint: boolean;
} {
  const e = err as { code?: string; message?: string; details?: string } | null;
  const raw = `${e?.message || ""} ${e?.details || ""}`.toLowerCase();
  const isFk = e?.code === "23503" || raw.includes("foreign key constraint");

  if (isFk && raw.includes("credit_transactions")) {
    return {
      title: "Este cliente no se puede eliminar",
      description:
        "Tiene créditos o abonos registrados a su nombre. Por seguridad contable, primero revisa o elimina sus movimientos en el módulo de Créditos.",
      isCreditConstraint: true,
    };
  }

  if (isFk) {
    return {
      title: "Este cliente no se puede eliminar",
      description:
        "Tiene movimientos o pedidos vinculados en el sistema que impiden borrarlo.",
      isCreditConstraint: false,
    };
  }

  return {
    title: "No se pudo eliminar el cliente",
    description: e?.message || "Ocurrió un error inesperado al intentar eliminarlo.",
    isCreditConstraint: false,
  };
}

export function useCustomers() {
  const { tenantId } = useAuth();
  return useQuery<Customer[]>({
    queryKey: ["customers", "all", tenantId ?? "none"],
    enabled: !!tenantId,
    queryFn: async () => {
      if (!tenantId) return [];
      const { data, error } = await supabase
        .from("customers")
        .select("*")
        .eq("tenant_id", tenantId)
        .order("name", { ascending: true });
      if (error) throw error;
      return (data ?? []) as Customer[];
    },
  });
}

export function useSearchCustomers(search: string) {
  const { tenantId } = useAuth();
  return useQuery({
    queryKey: ["customers", "search", tenantId ?? "none", search],
    queryFn: async () => {
      const clean = search.trim().replace(/,/g, " ");
      if (!clean || !tenantId) return [];
      const { data, error } = await supabase
        .from("customers")
        .select("*")
        .eq("tenant_id", tenantId)
        .or(`name.ilike.%${clean}%,phone.ilike.%${clean}%,address.ilike.%${clean}%`)
        .order("name", { ascending: true })
        .limit(15);

      if (error && isMissingAddressColumnError(error)) {
        const fallback = await supabase
          .from("customers")
          .select("*")
          .eq("tenant_id", tenantId)
          .or(`name.ilike.%${clean}%,phone.ilike.%${clean}%`)
          .order("name", { ascending: true })
          .limit(15);
        if (fallback.error) throw fallback.error;
        return (fallback.data ?? []) as Customer[];
      }
      if (error) throw error;
      return (data ?? []) as Customer[];
    },
    enabled: search.trim().length >= 1 && !!tenantId,
  });
}

export function useCustomerOrders(customer: Customer | null) {
  const { tenantId } = useAuth();
  return useQuery<Order[]>({
    queryKey: ["customers", "orders", tenantId ?? "none", customer?.id ?? "none"],
    enabled: !!customer?.id && !!tenantId,
    queryFn: async () => {
      if (!customer || !tenantId) return [];
      const cleanName = customer.name.trim();
      let query = supabase
        .from("orders")
        .select("*")
        .eq("tenant_id", tenantId)
        .order("created_at", { ascending: false })
        .limit(100);

      if (cleanName) {
        query = query.or(
          `customer_id.eq.${customer.id},client_name.ilike.${cleanName.replace(/,/g, " ")}`
        );
      } else {
        query = query.eq("customer_id", customer.id);
      }

      const { data, error } = await query;
      if (error) throw error;
      return (data ?? []) as Order[];
    },
  });
}

export function useCreateCustomer() {
  const queryClient = useQueryClient();
  const { tenantId } = useAuth();
  return useMutation({
    mutationFn: async (customer: Omit<Customer, "id">) => {
      const payload: Record<string, unknown> = {
        ...(tenantId ? { tenant_id: tenantId } : {}),
        name: customer.name.trim(),
        phone: customer.phone?.trim() || null,
        address: customer.address?.trim() || null,
        notes: customer.notes?.trim() || null,
      };

      const { data, error } = await supabase
        .from("customers")
        .insert(payload)
        .select()
        .single();

      if (error && isMissingAddressColumnError(error)) {
        const { address: _omit, ...fallbackPayload } = payload;
        const retry = await supabase
          .from("customers")
          .insert(fallbackPayload)
          .select()
          .single();
        if (retry.error) throw retry.error;
        return retry.data as Customer;
      }

      if (error) throw error;
      return data as Customer;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["customers"] });
    },
  });
}

export function useUpdateCustomer() {
  const queryClient = useQueryClient();
  const { tenantId } = useAuth();
  return useMutation({
    mutationFn: async ({
      id,
      ...updates
    }: Partial<Omit<Customer, "id">> & { id: string }) => {
      const patch: Record<string, unknown> = {
        ...(updates.name !== undefined ? { name: updates.name.trim() } : {}),
        ...(updates.phone !== undefined ? { phone: updates.phone?.trim() || null } : {}),
        ...(updates.address !== undefined ? { address: updates.address?.trim() || null } : {}),
        ...(updates.notes !== undefined ? { notes: updates.notes?.trim() || null } : {}),
      };

      let query = supabase.from("customers").update(patch).eq("id", id);
      if (tenantId) query = query.eq("tenant_id", tenantId);
      const { data, error } = await query.select().single();

      if (error && isMissingAddressColumnError(error)) {
        const { address: _omit, ...fallbackPatch } = patch;
        let retryQuery = supabase.from("customers").update(fallbackPatch).eq("id", id);
        if (tenantId) retryQuery = retryQuery.eq("tenant_id", tenantId);
        const retry = await retryQuery.select().single();
        if (retry.error) throw retry.error;
        return retry.data as Customer;
      }

      if (error) throw error;
      return data as Customer;
    },
    onSuccess: (saved) => {
      queryClient.invalidateQueries({ queryKey: ["customers"] });
      if (saved?.id) {
        queryClient.invalidateQueries({ queryKey: ["customer-by-id", saved.id] });
      }
    },
  });
}

export function useDeleteCustomer() {
  const queryClient = useQueryClient();
  const { tenantId } = useAuth();
  return useMutation({
    mutationFn: async (id: string) => {
      let query = supabase.from("customers").delete().eq("id", id);
      if (tenantId) query = query.eq("tenant_id", tenantId);
      const { error } = await query;
      if (error) {
        const formatted = formatCustomerDeleteError(error);
        const friendly = new Error(formatted.description) as Error & {
          code?: string;
          isCreditConstraint?: boolean;
          title?: string;
        };
        friendly.code = error.code;
        friendly.title = formatted.title;
        friendly.isCreditConstraint = formatted.isCreditConstraint;
        throw friendly;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["customers"] });
    },
  });
}
