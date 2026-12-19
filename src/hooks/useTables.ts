import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import type { Table, Area } from "@/types/database";

export function useAreas() {
  const { tenantId } = useAuth();
  return useQuery<Area[]>({
    queryKey: ["areas", tenantId ?? "none"],
    enabled: !!tenantId,
    queryFn: async () => {
      if (!tenantId) return [];
      const { data, error } = await supabase
        .from("areas")
        .select("*")
        .eq("tenant_id", tenantId)
        .order("name");
      if (error) throw error;
      return data as Area[];
    },
  });
}

export function useCreateArea() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (name: string) => {
      const { data, error } = await supabase
        .from("areas")
        .insert({ name })
        .select()
        .single();
      if (error) throw error;
      return data as Area;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["areas"] }),
  });
}

export function sortTablesNaturally(tables: Table[]): Table[] {
  return [...tables].sort((a, b) =>
    (a.name || "").localeCompare(b.name || "", "es", {
      numeric: true,
      sensitivity: "base",
    })
  );
}

export function formatTableTitle(name: string): string {
  const clean = (name || "").trim();
  if (!clean) return "MESA";
  if (/^mesa\b/i.test(clean)) {
    return clean.toUpperCase();
  }
  if (/^\d+$/.test(clean) || /^[a-z]\d+$/i.test(clean) || clean.length <= 3) {
    return `MESA ${clean.toUpperCase()}`;
  }
  return clean.toUpperCase();
}

export function isTableInsideGrid(table: Table, cols = 10, rows = 8): boolean {
  const x = table.x_position;
  const y = table.y_position;
  if (x === null || y === null || !Number.isInteger(x) || !Number.isInteger(y)) {
    return false;
  }
  return x >= 0 && x < cols && y >= 0 && y < rows;
}

export function useTablesByArea(areaId: string | null) {
  return useQuery<Table[]>({
    queryKey: ["tables", areaId],
    queryFn: async () => {
      if (!areaId) return [];
      const { data, error } = await supabase
        .from("tables")
        .select("*")
        .eq("area_id", areaId);
      if (error) throw error;
      return sortTablesNaturally(data as Table[]);
    },
    enabled: !!areaId,
  });
}

export function useUpsertTable() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (table: Omit<Table, "status" | "current_order_id" | "current_waiter_id">) => {
      const { data, error } = await supabase
        .from("tables")
        .upsert(table)
        .select()
        .single();
      if (error) throw error;
      return data as Table;
    },
    onSuccess: (data) => qc.invalidateQueries({ queryKey: ["tables", data.area_id] }),
  });
}

export function useDeleteTable() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, areaId }: { id: string; areaId: string }) => {
      const { error } = await supabase.from("tables").delete().eq("id", id);
      if (error) throw error;
      return areaId;
    },
    onSuccess: (areaId) => qc.invalidateQueries({ queryKey: ["tables", areaId] }),
  });
}

export function useMoveTable() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      sourceTableId,
      targetTableId,
      orderId,
      waiterId,
      targetAreaId, // To invalidate the target area UI
      sourceAreaId, // To invalidate the source area UI
    }: {
      sourceTableId: string;
      targetTableId: string;
      orderId: string;
      waiterId: string | null;
      targetAreaId: string;
      sourceAreaId: string;
    }) => {
      // 1. Point the order to the new table
      const { error: orderErr } = await supabase
        .from("orders")
        .update({ table_id: targetTableId })
        .eq("id", orderId);
      if (orderErr) throw orderErr;

      // 2. Mark target table as occupied
      const { error: targetErr } = await supabase
        .from("tables")
        .update({
          status: "ocupada",
          current_order_id: orderId,
          current_waiter_id: waiterId,
        })
        .eq("id", targetTableId);
      if (targetErr) throw targetErr;

      // 3. Mark source table as free
      const { error: sourceErr } = await supabase
        .from("tables")
        .update({
          status: "libre",
          current_order_id: null,
          current_waiter_id: null,
        })
        .eq("id", sourceTableId);
      if (sourceErr) throw sourceErr;

      return { sourceAreaId, targetAreaId };
    },
    onSuccess: ({ sourceAreaId, targetAreaId }) => {
      qc.invalidateQueries({ queryKey: ["tables", sourceAreaId] });
      if (sourceAreaId !== targetAreaId) {
        qc.invalidateQueries({ queryKey: ["tables", targetAreaId] });
      }
      qc.invalidateQueries({ queryKey: ["orders"] });
    },
  });
}
