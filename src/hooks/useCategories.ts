import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import type { Category } from "@/types/database";

export function useCategories() {
  const { tenantId } = useAuth();
  return useQuery<Category[]>({
    queryKey: ["categories", tenantId ?? "none"],
    enabled: !!tenantId,
    queryFn: async () => {
      if (!tenantId) return [];
      const { data, error } = await supabase
        .from("categories")
        .select("*")
        .eq("tenant_id", tenantId)
        .order("sort_order", { ascending: true });
      if (error) throw error;
      return data;
    },
  });
}

export function useCreateCategory() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (cat: Omit<Category, "id">) => {
      const { data, error } = await supabase.from("categories").insert(cat).select().single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["categories"] }),
  });
}

export function useUpdateCategory() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...updates }: Partial<Category> & { id: string }) => {
      const { data, error } = await supabase.from("categories").update(updates).eq("id", id).select().single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["categories"] }),
  });
}

export function formatCategoryDeleteError(err: unknown): {
  title: string;
  description: string;
} {
  const e = err as { code?: string; message?: string; details?: string } | null;
  const raw = `${e?.message || ""} ${e?.details || ""}`.toLowerCase();
  const isFk = e?.code === "23503" || raw.includes("foreign key constraint");

  if (isFk) {
    return {
      title: "Esta categoría no se puede eliminar",
      description:
        "Tiene productos o registros asociados. Cambia primero la categoría de esos productos o desactiva su visibilidad en el catálogo.",
    };
  }

  return {
    title: "No se pudo eliminar la categoría",
    description: e?.message || "Ocurrió un error inesperado al eliminar la categoría.",
  };
}

export function useDeleteCategory() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("categories").delete().eq("id", id);
      if (error) {
        const formatted = formatCategoryDeleteError(error);
        const friendly = new Error(formatted.description) as Error & { title?: string };
        friendly.title = formatted.title;
        throw friendly;
      }
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["categories"] }),
  });
}
