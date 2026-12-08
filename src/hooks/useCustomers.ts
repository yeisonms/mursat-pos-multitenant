import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import type { Customer, Order } from "@/types/database";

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
      if (!search || search.length < 1 || !tenantId) return [];
      const { data, error } = await supabase
        .from("customers")
        .select("*")
        .eq("tenant_id", tenantId)
        .or(`name.ilike.%${search}%,phone.ilike.%${search}%`)
        .limit(10);
      if (error) throw error;
      return data as Customer[];
    },
    enabled: search.length >= 1 && !!tenantId,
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
  return useMutation({
    mutationFn: async (customer: Omit<Customer, "id">) => {
      const { data, error } = await supabase
        .from("customers")
        .insert({
          name: customer.name.trim(),
          phone: customer.phone?.trim() || null,
          notes: customer.notes?.trim() || null,
        })
        .select()
        .single();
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
  return useMutation({
    mutationFn: async ({
      id,
      ...updates
    }: Partial<Omit<Customer, "id">> & { id: string }) => {
      const { data, error } = await supabase
        .from("customers")
        .update({
          ...(updates.name !== undefined ? { name: updates.name.trim() } : {}),
          ...(updates.phone !== undefined ? { phone: updates.phone?.trim() || null } : {}),
          ...(updates.notes !== undefined ? { notes: updates.notes?.trim() || null } : {}),
        })
        .eq("id", id)
        .select()
        .single();
      if (error) throw error;
      return data as Customer;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["customers"] });
    },
  });
}

export function useDeleteCustomer() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("customers").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["customers"] });
    },
  });
}
