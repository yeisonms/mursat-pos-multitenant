import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { isValidEmail, extractEdgeFunctionError } from "@/lib/utils";

export interface TeamMember {
  id: string;
  email: string;
  full_name: string | null;
  role: "admin" | "subadmin" | "mesero" | "domiciliario" | "cajero" | "cocina";
  is_active: boolean;
  last_sign_in_at: string | null;
  created_at: string;
}

export function useTeam() {
  return useQuery<TeamMember[]>({
    queryKey: ["team-members"],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("get_admin_users");
      if (error) throw error;
      return data as TeamMember[];
    },
  });
}

export function useCurrentUserRole() {
  return useQuery<string | null>({
    queryKey: ["current-user-role"],
    queryFn: async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return null;
      const { data, error } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", user.id)
        .single();
      if (error) return null;
      return data?.role ?? null;
    },
  });
}

export function useUpdateTeamMember() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, role, is_active, full_name }: { id: string; role?: string; is_active?: boolean; full_name?: string }) => {
      const updates: Record<string, unknown> = {};
      if (role !== undefined) updates.role = role;
      if (is_active !== undefined) updates.is_active = is_active;
      if (full_name !== undefined) updates.full_name = full_name;
      const { error } = await supabase.from("profiles").update(updates).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["team-members"] });
    },
  });
}

export function useCreateTeamMember() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (payload: { email: string; password?: string; full_name: string; role: string; is_active: boolean }) => {
      const cleanEmail = payload.email.trim().toLowerCase();
      if (!isValidEmail(cleanEmail)) {
        throw new Error("El correo electrónico no tiene un formato válido (sin comas ni espacios).");
      }
      const { data: { session } } = await supabase.auth.getSession();

      const { data, error } = await supabase.functions.invoke("create-user", {
        body: { ...payload, email: cleanEmail },
        headers: {
          Authorization: `Bearer ${session?.access_token}`,
        },
      });
      if (error || data?.error) {
        throw new Error(
          await extractEdgeFunctionError(error, data, "No se pudo crear el usuario")
        );
      }
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["team-members"] });
    },
  });
}
