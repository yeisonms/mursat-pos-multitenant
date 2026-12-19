import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";

/**
 * Devuelve un mapa `{ [product_id]: committed_qty }` con las unidades que están
 * actualmente en órdenes abiertas (aún sin cobrar / sin descontar del Kardex)
 * para el negocio activo.
 */
export function useCommittedStock(enabled = true) {
  const { tenantId } = useAuth();
  return useQuery<Record<string, number>>({
    queryKey: ["committed-stock", tenantId ?? "none"],
    enabled: enabled && !!tenantId,
    staleTime: 5000,
    refetchInterval: enabled && !!tenantId ? 10000 : false,
    queryFn: async () => {
      if (!tenantId || typeof supabase.rpc !== "function") {
        return {};
      }
      const { data, error } = await supabase.rpc(
        "get_open_order_committed_stock" as any
      );
      if (error || !Array.isArray(data)) {
        // Fallback silencioso si aún no se ha ejecutado 13_committed_stock_availability.sql
        return {};
      }
      const map: Record<string, number> = {};
      for (const row of data as { product_id?: string; committed_qty?: number }[]) {
        if (row?.product_id) {
          map[row.product_id] = Number(row.committed_qty ?? 0);
        }
      }
      return map;
    },
  });
}
