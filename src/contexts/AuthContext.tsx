import {
  createContext,
  useContext,
  useEffect,
  useState,
  useRef,
  useMemo,
  useCallback,
  ReactNode,
} from "react";
import { Session, User } from "@supabase/supabase-js";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { applyTenantTheme } from "@/lib/themes";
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
  isSupportMode: boolean;
  modules: TenantModules;
  hasModule: (key: TenantModuleKey) => boolean;
  profileLoading: boolean;
  isPasswordRecovery: boolean;
  clearPasswordRecovery: () => void;
  refreshProfile: () => Promise<void>;
  syncProfileForUser: (userId: string) => Promise<void>;
  exitSupportMode: () => Promise<void>;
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
  isSupportMode: false,
  modules: DEFAULT_TENANT_MODULES,
  hasModule: (key) => DEFAULT_TENANT_MODULES[key],
  profileLoading: true,
  isPasswordRecovery: false,
  clearPasswordRecovery: () => {},
  refreshProfile: async () => {},
  syncProfileForUser: async () => {},
  exitSupportMode: async () => {},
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
  const [isPasswordRecovery, setIsPasswordRecovery] = useState(false);
  const isProfileLoaded = useRef(false);
  const previousTenantRef = useRef<string | null>(null);
  const previousUserRef = useRef<string | null>(null);
  const lastProfileSyncAtRef = useRef<number>(0);

  const checkProfile = useCallback(
    async (userId: string) => {
      if (!isProfileLoaded.current) {
        setProfileLoading(true);
      }
      lastProfileSyncAtRef.current = Date.now();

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

        if (
          (previousUserRef.current && previousUserRef.current !== userId) ||
          previousTenantRef.current !== nextTenantId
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

  // Aplicar dinámicamente la paleta del negocio activo (o Mursat Índigo si está en consola master)
  useEffect(() => {
    if (tenant?.theme_preset) {
      applyTenantTheme(tenant.theme_preset);
    } else {
      applyTenantTheme("mursat-indigo");
    }
  }, [tenant?.theme_preset]);

  useEffect(() => {
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (event === "PASSWORD_RECOVERY") {
        setIsPasswordRecovery(true);
      } else if (event === "SIGNED_OUT") {
        setIsPasswordRecovery(false);
      }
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
        applyTenantTheme("mursat-indigo");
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

  // Refrescar silenciosamente el estado del negocio (suscripción/bloqueo) al volver a la pestaña
  // y cada 10 minutos para que los cambios del Superadmin se apliquen sin cerrar sesión.
  useEffect(() => {
    const userId = session?.user?.id;
    if (!userId) return;

    const FOCUS_THROTTLE_MS = 60 * 1000;
    const POLL_INTERVAL_MS = 10 * 60 * 1000;

    const maybeSilentSync = () => {
      if (Date.now() - lastProfileSyncAtRef.current >= FOCUS_THROTTLE_MS) {
        checkProfile(userId);
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        maybeSilentSync();
      }
    };

    window.addEventListener("focus", maybeSilentSync);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    const intervalId = window.setInterval(() => {
      checkProfile(userId);
    }, POLL_INTERVAL_MS);

    return () => {
      window.removeEventListener("focus", maybeSilentSync);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.clearInterval(intervalId);
    };
  }, [session?.user?.id, checkProfile]);

  const syncProfileForUser = useCallback(
    async (userId: string) => {
      await checkProfile(userId);
    },
    [checkProfile]
  );

  const exitSupportMode = useCallback(async () => {
    const { error } = await supabase.rpc("exit_support_mode");
    if (error) {
      // Respaldo directo en caso de que aún no se haya ejecutado 03_saas_superadmin_plans_themes.sql
      if (session?.user?.id) {
        await supabase
          .from("profiles")
          .update({ tenant_id: null })
          .eq("id", session.user.id);
      }
    }
    queryClient.clear();
    if (session?.user?.id) {
      await checkProfile(session.user.id);
    }
  }, [session?.user?.id, queryClient, checkProfile]);

  const clearPasswordRecovery = useCallback(() => {
    setIsPasswordRecovery(false);
  }, []);

  const signOut = useCallback(async () => {
    setIsPasswordRecovery(false);
    queryClient.clear();
    applyTenantTheme("mursat-indigo");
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

  const isSupportMode = Boolean(isSuperadmin && tenantId);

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
        isSupportMode,
        modules,
        hasModule,
        profileLoading,
        isPasswordRecovery,
        clearPasswordRecovery,
        refreshProfile,
        syncProfileForUser,
        exitSupportMode,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
