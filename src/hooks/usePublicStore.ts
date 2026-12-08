import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type {
  Category,
  ModifierGroup,
  ModifierOption,
  Product,
  Tenant,
} from "@/types/database";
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

export interface PublicStoreCatalog {
  categories: Category[];
  products: Product[];
  modifierGroups: ModifierGroup[];
  modifierOptions: ModifierOption[];
  productModifiers: { product_id: string; group_id: string }[];
}

export interface PublicStoreContextData {
  tenant: Tenant | null;
  info: RestaurantInfo | null;
  catalog: PublicStoreCatalog | null;
  notFound: boolean;
}

function buildFallbackInfo(tenant: Tenant, infoData: any): RestaurantInfo {
  if (infoData) {
    return {
      ...(infoData as unknown as RestaurantInfo),
      opening_hours: infoData.opening_hours
        ? (infoData.opening_hours as unknown as OpeningHours)
        : FALLBACK_HOURS,
    };
  }
  return {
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
}

export function usePublicStore(slug?: string) {
  return useQuery<PublicStoreContextData>({
    queryKey: ["public-store", slug || "default"],
    queryFn: async () => {
      if (slug) {
        const cleanSlug = slug.trim().toLowerCase();

        // Camino principal (seguro tanto para anon como para authenticated): RPC SECURITY DEFINER
        const { data: rpcData, error: rpcErr } = await supabase.rpc(
          "get_public_storefront_data" as any,
          { p_slug: cleanSlug }
        );

        if (!rpcErr) {
          if (!rpcData) {
            return { tenant: null, info: null, catalog: null, notFound: true };
          }
          const payload = rpcData as any;
          const tenant = payload.tenant as Tenant;
          return {
            tenant,
            info: buildFallbackInfo(tenant, payload.info),
            catalog: {
              categories: (payload.categories ?? []) as Category[],
              products: (payload.products ?? []) as Product[],
              modifierGroups: (payload.modifier_groups ?? []) as ModifierGroup[],
              modifierOptions: (payload.modifier_options ?? []) as ModifierOption[],
              productModifiers: (payload.product_modifiers ?? []) as {
                product_id: string;
                group_id: string;
              }[],
            },
            notFound: false,
          };
        }

        // Respaldo solo si aún no se ha ejecutado 04_strict_tenant_rls_fix.sql
        const { data: tenantData, error: tenantErr } = await supabase
          .from("tenants")
          .select("*")
          .eq("slug", cleanSlug)
          .eq("is_active", true)
          .maybeSingle();

        if (tenantErr || !tenantData) {
          return { tenant: null, info: null, catalog: null, notFound: true };
        }

        const tenant = tenantData as Tenant;
        const webEnabled = Boolean(
          (tenant.active_modules as Record<string, unknown> | null)?.usa_pedidos_web ?? true
        );
        if (!webEnabled) {
          return { tenant: null, info: null, catalog: null, notFound: true };
        }

        const { data: infoData } = await supabase
          .from("restaurant_info")
          .select("*")
          .eq("tenant_id", tenant.id)
          .limit(1)
          .maybeSingle();

        return {
          tenant,
          info: buildFallbackInfo(tenant, infoData),
          catalog: null,
          notFound: false,
        };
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
        catalog: null,
        notFound: false,
      };
    },
  });
}
