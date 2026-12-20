import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { normalizeConnectionType, normalizePaperWidth } from "@/lib/printService";
import type {
  Printer,
  PrinterConnectionType,
  PrinterPaperWidth,
} from "@/types/database";

function isMissingPrinterColumnError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const e = error as { code?: string; message?: string; details?: string };
  const code = e.code || "";
  const msg = `${e.message || ""} ${e.details || ""}`.toLowerCase();
  return (
    code === "42703" ||
    code === "PGRST204" ||
    msg.includes("paper_width") ||
    msg.includes("connection_type") ||
    msg.includes("device_name") ||
    msg.includes("auto_cut")
  );
}

function hydratePrinter(row: Record<string, unknown>): Printer {
  const width = normalizePaperWidth(row.paper_width);
  return {
    id: String(row.id),
    tenant_id: row.tenant_id ? String(row.tenant_id) : undefined,
    name: String(row.name || ""),
    ip_address: row.ip_address ? String(row.ip_address) : null,
    port: row.port !== null && row.port !== undefined ? Number(row.port) : 9100,
    paper_width: width,
    connection_type: normalizeConnectionType(row.connection_type),
    device_name: row.device_name ? String(row.device_name) : null,
    auto_cut: typeof row.auto_cut === "boolean" ? row.auto_cut : width !== "58mm",
    is_active: typeof row.is_active === "boolean" ? row.is_active : true,
  };
}

export function usePrinters() {
  const { tenantId } = useAuth();
  return useQuery<Printer[]>({
    queryKey: ["printers", tenantId ?? "none"],
    enabled: !!tenantId,
    queryFn: async () => {
      if (!tenantId) return [];
      const { data, error } = await supabase
        .from("printers")
        .select(
          "id, tenant_id, name, ip_address, port, paper_width, connection_type, device_name, auto_cut, is_active"
        )
        .eq("tenant_id", tenantId)
        .order("name", { ascending: true });

      if (!error && data) {
        return (data as Record<string, unknown>[]).map(hydratePrinter);
      }

      if (error && !isMissingPrinterColumnError(error)) {
        throw error;
      }

      // Fallback para BD sin ejecutar 14_printer_profiles_58mm_80mm.sql
      const { data: legacyData, error: legacyErr } = await supabase
        .from("printers")
        .select("id, name, ip_address, port")
        .eq("tenant_id", tenantId)
        .order("name", { ascending: true });
      if (legacyErr) throw legacyErr;
      return ((legacyData || []) as Record<string, unknown>[]).map(hydratePrinter);
    },
  });
}

export interface UpdatePrinterPayload {
  id: string;
  ip_address: string | null;
  port: number;
  paper_width?: PrinterPaperWidth;
  connection_type?: PrinterConnectionType;
  device_name?: string | null;
  auto_cut?: boolean;
}

export interface PrinterMutationResult {
  schemaPending: boolean;
}

export function useUpdatePrinter() {
  const qc = useQueryClient();
  return useMutation<PrinterMutationResult, Error, UpdatePrinterPayload>({
    mutationFn: async ({
      id,
      ip_address,
      port,
      paper_width,
      connection_type,
      device_name,
      auto_cut,
    }) => {
      const fullPayload: Record<string, unknown> = { ip_address, port };
      if (paper_width !== undefined) fullPayload.paper_width = paper_width;
      if (connection_type !== undefined) fullPayload.connection_type = connection_type;
      if (device_name !== undefined) fullPayload.device_name = device_name;
      if (auto_cut !== undefined) fullPayload.auto_cut = auto_cut;

      const { data, error } = await supabase
        .from("printers")
        .update(fullPayload)
        .eq("id", id)
        .select();

      if (!error) {
        if (!data || data.length === 0) {
          throw new Error(
            "No se actualizó ningún registro. Verifica las políticas RLS de la tabla 'printers' en Supabase."
          );
        }
        return { schemaPending: false };
      }

      if (!isMissingPrinterColumnError(error)) {
        throw error;
      }

      const { data: legacyData, error: legacyErr } = await supabase
        .from("printers")
        .update({ ip_address, port })
        .eq("id", id)
        .select();
      if (legacyErr) throw legacyErr;
      if (!legacyData || legacyData.length === 0) {
        throw new Error(
          "No se actualizó ningún registro. Verifica las políticas RLS de la tabla 'printers' en Supabase."
        );
      }
      return { schemaPending: true };
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["printers"] }),
  });
}

export interface CreatePrinterPayload {
  name: string;
  ip_address: string | null;
  port: number;
  paper_width?: PrinterPaperWidth;
  connection_type?: PrinterConnectionType;
  device_name?: string | null;
  auto_cut?: boolean;
}

export function useCreatePrinter() {
  const qc = useQueryClient();
  return useMutation<{ printer: Printer; schemaPending: boolean }, Error, CreatePrinterPayload>({
    mutationFn: async (printer) => {
      const fullPayload: Record<string, unknown> = {
        name: printer.name,
        ip_address: printer.ip_address,
        port: printer.port,
        paper_width: printer.paper_width ?? "80mm",
        connection_type: printer.connection_type ?? "network",
        device_name: printer.device_name ?? null,
        auto_cut: printer.auto_cut ?? printer.paper_width !== "58mm",
      };

      const { data, error } = await supabase
        .from("printers")
        .insert(fullPayload)
        .select()
        .single();

      if (!error && data) {
        return { printer: hydratePrinter(data as Record<string, unknown>), schemaPending: false };
      }

      if (error && !isMissingPrinterProfileOrCheckError(error)) {
        throw error;
      }

      const { data: legacyData, error: legacyErr } = await supabase
        .from("printers")
        .insert({
          name: printer.name,
          ip_address: printer.ip_address,
          port: printer.port,
        })
        .select()
        .single();
      if (legacyErr) throw legacyErr;
      return {
        printer: hydratePrinter(legacyData as Record<string, unknown>),
        schemaPending: true,
      };
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["printers"] }),
  });
}

function isMissingPrinterProfileOrCheckError(error: unknown): boolean {
  if (isMissingPrinterColumnError(error)) return true;
  if (!error || typeof error !== "object") return false;
  const e = error as { code?: string; message?: string };
  return e.code === "23514" && String(e.message || "").includes("printers_connection_type_check");
}

export function useDeletePrinter() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("printers").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["printers"] }),
  });
}

export function useCategoryPrinters(categoryId: string | null) {
  return useQuery<string[]>({
    queryKey: ["category_printers", categoryId],
    enabled: !!categoryId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("category_printers")
        .select("printer_id")
        .eq("category_id", categoryId!);
      if (error) throw error;
      return data.map((r) => r.printer_id);
    },
  });
}
