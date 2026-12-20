import { useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import type { TableWaiterCall } from "@/types/database";

let waiterCallsChannelSeq = 0;

export function usePendingWaiterCalls(enabled = true) {
  const { tenantId, hasModule } = useAuth();
  const qc = useQueryClient();
  const active = enabled && !!tenantId && (!hasModule || hasModule("usa_mesas"));

  useEffect(() => {
    if (!active || !tenantId || typeof supabase.channel !== "function") {
      return;
    }

    const channelName = `table-waiter-calls-${tenantId}-${++waiterCallsChannelSeq}`;
    const channel = supabase
      .channel(channelName)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "table_waiter_calls",
          filter: `tenant_id=eq.${tenantId}`,
        },
        () => {
          qc.invalidateQueries({ queryKey: ["table-waiter-calls", tenantId] });
        }
      )
      .subscribe();

    return () => {
      if (typeof supabase.removeChannel === "function") {
        supabase.removeChannel(channel);
      }
    };
  }, [active, tenantId, qc]);

  return useQuery<TableWaiterCall[]>({
    queryKey: ["table-waiter-calls", tenantId ?? "none"],
    enabled: active,
    refetchInterval: active ? 5000 : false,
    refetchIntervalInBackground: active,
    queryFn: async () => {
      if (!tenantId) return [];
      const { data, error } = await (supabase as any)
        .from("table_waiter_calls")
        .select("*")
        .eq("tenant_id", tenantId)
        .eq("status", "pendiente")
        .order("created_at", { ascending: true });

      if (error) {
        const msg = (error.message || "").toLowerCase();
        if (error.code === "42P01" || msg.includes("does not exist")) {
          // Silencioso si aún no se ha ejecutado 15_waiter_calls.sql
          return [];
        }
        console.error("Error cargando llamados a mesero:", error);
        throw error;
      }
      return (data ?? []) as TableWaiterCall[];
    },
  });
}

export function useAttendWaiterCall() {
  const qc = useQueryClient();
  const { user, tenantId } = useAuth();

  return useMutation({
    mutationFn: async (callId: string) => {
      const { error } = await (supabase as any)
        .from("table_waiter_calls")
        .update({
          status: "atendido",
          attended_by: user?.id ?? null,
          attended_at: new Date().toISOString(),
        })
        .eq("id", callId);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["table-waiter-calls", tenantId] });
      qc.invalidateQueries({ queryKey: ["table-waiter-calls"] });
      qc.invalidateQueries({ queryKey: ["public-table-session"] });
    },
  });
}
