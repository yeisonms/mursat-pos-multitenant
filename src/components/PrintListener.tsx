import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { executePrintJob, type PrintJobPayload } from "@/lib/printService";
import { toast } from "sonner";

export const PRINT_MODE_KEY = "tueta_print_mode";

export function getPrintModeKey(tenantId?: string | null): string {
  return tenantId ? `mursat_print_mode_${tenantId}` : PRINT_MODE_KEY;
}

/**
 * PrintListener — Demonio en segundo plano aislado por tenant_id que procesa
 * trabajos de impresión térmica desde Supabase Realtime.
 */
export default function PrintListener() {
  const { user, tenantId } = useAuth();
  const isMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(
    navigator.userAgent
  );
  const storageKey = getPrintModeKey(tenantId);

  const [isPrintModeEnabled, setIsPrintModeEnabled] = useState(
    () =>
      localStorage.getItem(storageKey) === "enabled" ||
      (!tenantId && localStorage.getItem(PRINT_MODE_KEY) === "enabled")
  );

  // Re-evaluar clave al cambiar el tenant activo
  useEffect(() => {
    setIsPrintModeEnabled(
      localStorage.getItem(storageKey) === "enabled" ||
        (!tenantId && localStorage.getItem(PRINT_MODE_KEY) === "enabled")
    );
  }, [storageKey, tenantId]);

  useEffect(() => {
    const handleStorage = (e: StorageEvent) => {
      if (e.key === storageKey || e.key === PRINT_MODE_KEY) {
        setIsPrintModeEnabled(e.newValue === "enabled");
      }
    };
    const handleCustom = (e: Event) => {
      const newValue = (e as CustomEvent<string>).detail;
      setIsPrintModeEnabled(newValue === "enabled");
    };
    window.addEventListener("storage", handleStorage);
    window.addEventListener("tueta_print_mode_changed", handleCustom);
    return () => {
      window.removeEventListener("storage", handleStorage);
      window.removeEventListener("tueta_print_mode_changed", handleCustom);
    };
  }, [storageKey]);

  useEffect(() => {
    if (!user || !tenantId || isMobile || !isPrintModeEnabled) {
      return;
    }

    const MAX_JOB_AGE_MS = 5 * 60 * 1000;

    const purgeOldJobs = async () => {
      try {
        const cutoffIso = new Date(Date.now() - MAX_JOB_AGE_MS).toISOString();
        let query = supabase
          .from("print_jobs")
          .update({ status: "expired" })
          .eq("status", "pending")
          .lt("created_at", cutoffIso);

        if (tenantId) {
          query = query.eq("tenant_id", tenantId);
        }

        await query;
      } catch (err) {
        console.error("Error en purgeOldJobs:", err);
      }
    };
    purgeOldJobs();

    const realtimeFilter = tenantId ? `tenant_id=eq.${tenantId}` : undefined;

    const channel = supabase
      .channel(`print-jobs-listener-${tenantId || "default"}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "print_jobs",
          ...(realtimeFilter ? { filter: realtimeFilter } : {}),
        },
        async (payload) => {
          if (tenantId && payload.new.tenant_id && payload.new.tenant_id !== tenantId) {
            return;
          }

          const jobTime = payload.new.created_at
            ? new Date(payload.new.created_at).getTime()
            : Date.now();
          if (Date.now() - jobTime > MAX_JOB_AGE_MS) {
            await supabase
              .from("print_jobs")
              .update({ status: "expired" })
              .eq("id", payload.new.id);
            return;
          }

          const { data: claimData, error: claimError } = await supabase
            .from("print_jobs")
            .update({ status: "printed" })
            .eq("id", payload.new.id)
            .eq("status", "pending")
            .select("id")
            .maybeSingle();

          if (claimError || !claimData) {
            return;
          }

          try {
            const printOptions = payload.new.payload as PrintJobPayload;
            await executePrintJob(printOptions, tenantId);
          } catch (error) {
            console.error("Error procesando trabajo de impresión:", error);
            toast.error("Fallo de Impresión", {
              description: "No se pudo enviar el ticket a la impresora física.",
            });
          }
        }
      )
      .subscribe((status) => {
        if (status === "SUBSCRIBED") {
          toast.success("Modo Impresión Activo", {
            description: "Este equipo imprimirá los tickets de tu negocio.",
            duration: 3000,
          });
        }
      });

    const pollPendingJobs = async () => {
      try {
        const cutoffIso = new Date(Date.now() - MAX_JOB_AGE_MS).toISOString();
        let query = supabase
          .from("print_jobs")
          .select("*")
          .eq("status", "pending")
          .gte("created_at", cutoffIso)
          .order("created_at", { ascending: true })
          .limit(5);

        if (tenantId) {
          query = query.eq("tenant_id", tenantId);
        }

        const { data: pendingJobs, error: fetchErr } = await query;
        if (fetchErr || !pendingJobs || pendingJobs.length === 0) return;

        for (const job of pendingJobs) {
          const { data: claimData, error: claimError } = await supabase
            .from("print_jobs")
            .update({ status: "printed" })
            .eq("id", job.id)
            .eq("status", "pending")
            .select("id")
            .maybeSingle();

          if (claimError || !claimData) continue;

          try {
            await executePrintJob(job.payload as PrintJobPayload, tenantId);
          } catch (err) {
            console.error("Error procesando trabajo pendiente:", err);
          }
        }
      } catch {
        // Silencioso en segundo plano
      }
    };

    pollPendingJobs();
    const pollInterval = setInterval(pollPendingJobs, 4000);

    return () => {
      clearInterval(pollInterval);
      supabase.removeChannel(channel);
    };
  }, [user, tenantId, isMobile, isPrintModeEnabled]);

  // Listener paralelo aislado por tenant_id para reimpresiones manuales (cola_impresion)
  useEffect(() => {
    if (!user || !tenantId || isMobile || !isPrintModeEnabled) return;

    const realtimeFilter = tenantId ? `tenant_id=eq.${tenantId}` : undefined;

    const colaChannel = supabase
      .channel(`cola-impresion-listener-${tenantId || "default"}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "cola_impresion",
          ...(realtimeFilter ? { filter: realtimeFilter } : {}),
        },
        async (payload) => {
          if (tenantId && payload.new.tenant_id && payload.new.tenant_id !== tenantId) {
            return;
          }

          try {
            const orderId = payload.new.pedido_id;
            const { data: order, error: orderErr } = await supabase
              .from("orders")
              .select("*")
              .eq("id", orderId)
              .single();

            if (orderErr || !order) return;

            const { data: itemsData, error: itemsErr } = await supabase
              .from("order_items")
              .select(
                `
                *,
                products (
                  name,
                  category_id
                )
              `
              )
              .eq("order_id", orderId)
              .neq("status", "cancelado");

            if (itemsErr || !itemsData || itemsData.length === 0) return;

            let waiterName: string | undefined;
            if (order.waiter_id) {
              const { data: profile } = await supabase
                .from("profiles")
                .select("full_name")
                .eq("id", order.waiter_id)
                .maybeSingle();
              waiterName = profile?.full_name || undefined;
            }

            const typeLabel =
              order.type === "domicilio"
                ? "DOMICILIO"
                : order.type === "recoger"
                ? "MOSTRADOR"
                : "MESA";
            const orderLabel = `${typeLabel} #${order.order_number}`;

            const printItems = itemsData.map((row: any) => ({
              product_id: row.product_id,
              product_name: row.products?.name || "Producto",
              quantity: row.quantity,
              notes: row.notes || null,
              category_id: row.products?.category_id || null,
              modifiers: row.modifiers || [],
            }));

            await executePrintJob(
              {
                items: printItems,
                orderLabel,
                clientName: order.client_name || undefined,
                waiterName,
                orderType: order.type as "mesa" | "domicilio" | "recoger",
                deliveryAddress: order.delivery_address,
                deliveryPhone: order.delivery_phone,
                generalNotes: order.general_notes,
                totalAmount: order.total_amount,
              },
              tenantId
            );
          } catch (err) {
            console.error("Error en reimpresión paralela:", err);
            toast.error("Error de Reimpresión", {
              description: "Fallo al enviar a las impresoras configuradas.",
            });
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(colaChannel);
    };
  }, [user, tenantId, isMobile, isPrintModeEnabled]);

  return null;
}
