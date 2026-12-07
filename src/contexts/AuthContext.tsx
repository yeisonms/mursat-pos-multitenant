import { createContext, useContext, useEffect, useState, useRef, useMemo, useCallback, ReactNode } from "react";
import { Session, User } from "@supabase/supabase-js";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import {
  DEFAULT_TENANT_MODULES,
  type Tenant,
  type TenantModuleKey,
  type TenantModules,
} from "@/types/database";

export function resolveTenantModules(
  raw?: Partial<TenantModules> | null
): TenantModules {
  return {
    ...DEFAULT_TENANT_MODULES,
    ...(raw ?? {}),
  };
}

export interface AuthContextType {
  session: Session | null;
  user: User | null;
  loading: boolean;
  isActive: boolean | null;
  role: string | null;
  tenantId: string | null;
  tenant: Tenant | null;
  isSuperadmin: boolean;
  modules: TenantModules;
  hasModule: (key: TenantModuleKey) => boolean;
  profileLoading: boolean;
  refreshProfile: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  session: null,
  user: null,
  loading: true,
  isActive: null,
  role: null,
  tenantId: null,
  tenant: null,
  isSuperadmin: false,
  modules: DEFAULT_TENANT_MODULES,
  hasModule: (key) => DEFAULT_TENANT_MODULES[key],
  profileLoading: true,
  refreshProfile: async () => {},
  signOut: async () => {},
});

export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [isActive, setIsActive] = useState<boolean | null>(null);
  const [role, setRole] = useState<string | null>(null);
  const [tenantId, setTenantId] = useState<string | null>(null);
  const [tenant, setTenant] = useState<Tenant | null>(null);
  const [isSuperadmin, setIsSuperadmin] = useState<boolean>(false);
  const [profileLoading, setProfileLoading] = useState(true);
  const isProfileLoaded = useRef(false);
  const previousTenantRef = useRef<string | null>(null);
  const previousUserRef = useRef<string | null>(null);

  const checkProfile = useCallback(
    async (userId: string) => {
      if (!isProfileLoaded.current) {
        setProfileLoading(true);
      }

      // Intentar carga completa Multi-Tenant (profiles + join a tenants)
      const { data, error } = await supabase
        .from("profiles")
        .select("is_active, role, tenant_id, is_superadmin, tenants:tenant_id(*)")
        .eq("id", userId)
        .maybeSingle();

      if (!error && data) {
        const rawData = data as Record<string, unknown>;
        const nextTenantId = (rawData.tenant_id as string | null) ?? null;
        const joinedTenant = Array.isArray(rawData.tenants)
          ? ((rawData.tenants[0] as Tenant | undefined) ?? null)
          : ((rawData.tenants as Tenant | null) ?? null);

        // Si cambió de usuario o de tenant activo, limpiar caché de React Query para evitar fugas en memoria
        if (
          (previousUserRef.current && previousUserRef.current !== userId) ||
          (previousTenantRef.current && previousTenantRef.current !== nextTenantId)
        ) {
          queryClient.clear();
        }
        previousUserRef.current = userId;
        previousTenantRef.current = nextTenantId;

        setIsActive(Boolean(rawData.is_active));
        setRole((rawData.role as string | null) ?? null);
        setTenantId(nextTenantId);
        setTenant(joinedTenant);
        setIsSuperadmin(Boolean(rawData.is_superadmin));
      } else {
        // Respaldo compatible si aún no se ha corrido 02_multitenant_core_upgrade.sql
        const fallback = await supabase
          .from("profiles")
          .select("is_active, role")
          .eq("id", userId)
          .maybeSingle();

        setIsActive(fallback.data?.is_active ?? false);
        setRole(fallback.data?.role ?? null);
        setTenantId(null);
        setTenant(null);
        setIsSuperadmin(false);
      }

      isProfileLoaded.current = true;
      setProfileLoading(false);
    },
    [queryClient]
  );

  useEffect(() => {
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      setLoading(false);
      if (nextSession?.user) {
        setTimeout(() => checkProfile(nextSession.user.id), 0);
      } else {
        isProfileLoaded.current = false;
        previousUserRef.current = null;
        previousTenantRef.current = null;
        setIsActive(null);
        setRole(null);
        setTenantId(null);
        setTenant(null);
        setIsSuperadmin(false);
        setProfileLoading(false);
      }
    });

    supabase.auth.getSession().then(({ data: { session: initialSession } }) => {
      setSession(initialSession);
      setLoading(false);
      if (initialSession?.user) {
        checkProfile(initialSession.user.id);
      } else {
        setProfileLoading(false);
      }
    });

    return () => subscription.unsubscribe();
  }, [checkProfile]);

  const refreshProfile = useCallback(async () => {
    if (session?.user?.id) {
      await checkProfile(session.user.id);
    }
  }, [session?.user?.id, checkProfile]);

  const signOut = useCallback(async () => {
    queryClient.clear();
    await supabase.auth.signOut();
  }, [queryClient]);

  const modules = useMemo(
    () => resolveTenantModules(tenant?.active_modules),
    [tenant?.active_modules]
  );

  const hasModule = useCallback(
    (key: TenantModuleKey) => Boolean(modules[key]),
    [modules]
  );

  return (
    <AuthContext.Provider
      value={{
        session,
        user: session?.user ?? null,
        loading,
        isActive,
        role,
        tenantId,
        tenant,
        isSuperadmin,
        modules,
        hasModule,
        profileLoading,
        refreshProfile,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
