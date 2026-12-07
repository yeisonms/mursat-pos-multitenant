import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Tenant } from "@/types/database";
import type { OpeningHours, RestaurantInfo } from "@/hooks/useRestaurantInfo";

const FALLBACK_HOURS: OpeningHours = {
  lunes: { enabled: true, slots: [{ open: "08:00", close: "22:00" }] },
  martes: { enabled: true, slots: [{ open: "08:00", close: "22:00" }] },
  miercoles: { enabled: true, slots: [{ open: "08:00", close: "22:00" }] },
  jueves: { enabled: true, slots: [{ open: "08:00", close: "22:00" }] },
  viernes: { enabled: true, slots: [{ open: "08:00", close: "22:00" }] },
  sabado: { enabled: true, slots: [{ open: "08:00", close: "22:00" }] },
  domingo: { enabled: true, slots: [{ open: "08:00", close: "22:00" }] },
};

export interface PublicStoreContextData {
  tenant: Tenant | null;
  info: RestaurantInfo | null;
  notFound: boolean;
}

export function usePublicStore(slug?: string) {
  return useQuery<PublicStoreContextData>({
    queryKey: ["public-store", slug || "default"],
    queryFn: async () => {
      if (slug) {
        const cleanSlug = slug.trim().toLowerCase();
        const { data: tenantData, error: tenantErr } = await supabase
          .from("tenants")
          .select("*")
          .eq("slug", cleanSlug)
          .eq("is_active", true)
          .maybeSingle();

        if (tenantErr || !tenantData) {
          return { tenant: null, info: null, notFound: true };
        }

        const tenant = tenantData as Tenant;
        const webEnabled = Boolean(
          (tenant.active_modules as Record<string, unknown> | null)?.usa_pedidos_web ?? true
        );
        if (!webEnabled) {
          return { tenant: null, info: null, notFound: true };
        }

        const { data: infoData } = await supabase
          .from("restaurant_info")
          .select("*")
          .eq("tenant_id", tenant.id)
          .limit(1)
          .maybeSingle();

        const normalizedInfo: RestaurantInfo = infoData
          ? {
              ...(infoData as unknown as RestaurantInfo),
              opening_hours: infoData.opening_hours
                ? (infoData.opening_hours as unknown as OpeningHours)
                : FALLBACK_HOURS,
            }
          : {
              id: tenant.id,
              description: tenant.name,
              restaurant_name: tenant.name,
              whatsapp: tenant.contact_phone,
              facebook_url: null,
              instagram_url: null,
              banner_url: null,
              logo_url: tenant.logo_url,
              enable_pickup: true,
              enable_delivery: true,
              opening_hours: FALLBACK_HOURS,
              default_delivery_fee: 0,
              default_tip_percentage: 0,
              nit: null,
              address: null,
              phone: tenant.contact_phone,
              tax_regime: null,
              pos_resolution: null,
              slogan: null,
              footer_message: null,
              email: tenant.contact_email,
            };

        return { tenant, info: normalizedInfo, notFound: false };
      }

      // Modo respaldo sin slug (/menu legacy)
      const { data: fallbackInfo } = await supabase
        .from("restaurant_info")
        .select("*")
        .limit(1)
        .maybeSingle();

      return {
        tenant: null,
        info: fallbackInfo
          ? {
              ...(fallbackInfo as unknown as RestaurantInfo),
              opening_hours: fallbackInfo.opening_hours
                ? (fallbackInfo.opening_hours as unknown as OpeningHours)
                : FALLBACK_HOURS,
            }
          : null,
        notFound: false,
      };
    },
  });
}
