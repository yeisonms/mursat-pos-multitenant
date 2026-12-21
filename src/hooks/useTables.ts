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

export function getAvailableTargetTables(
  tables: Table[],
  activeOrders: Array<{ table_id: string | null }>,
  sourceTableId: string | null
): Table[] {
  const occupiedIds = new Set(
    activeOrders.map((o) => o.table_id).filter((id): id is string => Boolean(id))
  );
  return tables.filter(
    (t) => t.id !== sourceTableId && t.status !== "reservada" && !occupiedIds.has(t.id)
  );
}

export function getTableVisualState(
  table: Table,
  isOccupied: boolean
): { state: "free" | "occupied" | "printed"; backgroundColor: string } {
  if (isOccupied && Boolean(table.printed_control)) {
    return { state: "printed", backgroundColor: "#3b82f6" };
  }
  if (isOccupied) {
    return { state: "occupied", backgroundColor: "#f97316" };
  }
  return { state: "free", backgroundColor: "#10b981" };
}

export async function syncTableOccupancyAfterChange(tableId: string): Promise<boolean> {
  const { data: openOrders, error: openErr } = await supabase
    .from("orders")
    .select("id, waiter_id")
    .eq("table_id", tableId)
    .neq("status", "cerrado")
    .neq("status", "cancelado")
    .order("created_at", { ascending: false });
  if (openErr) throw openErr;

  if (!openOrders || openOrders.length === 0) {
    const { error: freeErr } = await supabase
      .from("tables")
      .update({
        status: "libre",
        current_order_id: null,
        current_waiter_id: null,
        printed_control: false,
      })
      .eq("id", tableId);
    if (freeErr) throw freeErr;
    return true;
  }

  const nextOrder = openOrders[0];
  const { error: occErr } = await supabase
    .from("tables")
    .update({
      status: "ocupada",
      current_order_id: nextOrder.id,
      current_waiter_id: nextOrder.waiter_id ?? null,
    })
    .eq("id", tableId);
  if (occErr) throw occErr;
  return false;
}

function isMissingMoveTableRpcError(err: { code?: string; message?: string } | null): boolean {
  if (!err) return false;
  if (err.code === "42883" || err.code === "PGRST202") return true;
  const msg = (err.message || "").toLowerCase();
  return (
    msg.includes("move_table_order") &&
    (msg.includes("could not find") || msg.includes("does not exist"))
  );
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
      sourcePrintedControl,
    }: {
      sourceTableId: string;
      targetTableId: string;
      orderId: string;
      waiterId: string | null;
      targetAreaId: string;
      sourceAreaId: string;
      sourcePrintedControl?: boolean;
    }) => {
      if (!orderId) {
        throw new Error("No se encontró la orden activa para trasladar.");
      }
      if (sourceTableId === targetTableId) {
        throw new Error("No puedes trasladar un pedido a la misma mesa.");
      }

      // 1. Preferir RPC atómico en Postgres
      const { error: rpcErr } = await supabase.rpc("move_table_order" as never, {
        p_order_id: orderId,
        p_target_table_id: targetTableId,
      } as never);

      if (!rpcErr) {
        return { sourceAreaId, targetAreaId, orderId };
      }

      if (!isMissingMoveTableRpcError(rpcErr)) {
        throw rpcErr;
      }

      // 2. Fallback endurecido en cliente (solo si aún no se ha aplicado 16_move_table_atomic_and_sync.sql)
      const { data: targetOpenOrders, error: targetCheckErr } = await supabase
        .from("orders")
        .select("id")
        .eq("table_id", targetTableId)
        .neq("status", "cerrado")
        .neq("status", "cancelado");
      if (targetCheckErr) throw targetCheckErr;
      if (targetOpenOrders && targetOpenOrders.length > 0) {
        throw new Error("La mesa destino ya tiene una orden activa.");
      }

      const { count: remainingOnSource, error: srcCountErr } = await supabase
        .from("orders")
        .select("id", { count: "exact", head: true })
        .eq("table_id", sourceTableId)
        .neq("id", orderId)
        .neq("status", "cerrado")
        .neq("status", "cancelado");
      if (srcCountErr) throw srcCountErr;

      const { error: orderErr } = await supabase
        .from("orders")
        .update({ table_id: targetTableId })
        .eq("id", orderId);
      if (orderErr) throw orderErr;

      const { error: targetErr } = await supabase
        .from("tables")
        .update({
          status: "ocupada",
          current_order_id: orderId,
          current_waiter_id: waiterId,
          printed_control:
            (remainingOnSource ?? 0) === 0 ? Boolean(sourcePrintedControl) : false,
        })
        .eq("id", targetTableId);
      if (targetErr) throw targetErr;

      await syncTableOccupancyAfterChange(sourceTableId);

      return { sourceAreaId, targetAreaId, orderId };
    },
    onSuccess: ({ orderId }) => {
      qc.invalidateQueries({ queryKey: ["tables"] });
      qc.invalidateQueries({ queryKey: ["all-tenant-tables"] });
      qc.invalidateQueries({ queryKey: ["active-orders"] });
      qc.invalidateQueries({ queryKey: ["orders"] });
      qc.invalidateQueries({ queryKey: ["order", orderId] });
      qc.invalidateQueries({ queryKey: ["table-order-requests"] });
      qc.invalidateQueries({ queryKey: ["waiter-calls"] });
    },
  });
}
