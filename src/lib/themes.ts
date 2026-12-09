// Import relativo (sin alias "@/") porque este archivo también lo usa api/store-manifest.ts
import { BRAND } from "../config/brand";

export type TenantThemePreset =
  | "mursat-indigo"
  | "rose-beauty"
  | "emerald-fresh"
  | "amber-bistro"
  | "slate-minimal";

export type PlanCode = "emprendedor" | "pro" | "empresarial";

export type SubscriptionStatus = "trial" | "active" | "past_due" | "suspended";

export interface ThemePresetDefinition {
  id: TenantThemePreset;
  name: string;
  subtitle: string;
  swatchHex: string;
  vars: Record<string, string>;
}

export const TENANT_THEME_PRESETS: Record<TenantThemePreset, ThemePresetDefinition> = {
  "mursat-indigo": {
    id: "mursat-indigo",
    name: "Índigo Tecnológico",
    subtitle: "Tecnológico y moderno (por defecto)",
    swatchHex: "#4F46E5",
    vars: {
      "--primary": "243 75% 59%",
      "--ring": "243 75% 59%",
      "--navbar": "222 47% 12%",
      "--accent": "226 100% 96%",
      "--accent-foreground": "243 75% 46%",
      "--pastel-pink": "226 100% 95%",
      "--pastel-pink-foreground": "243 75% 46%",
    },
  },
  "rose-beauty": {
    id: "rose-beauty",
    name: "Rosa Boutique",
    subtitle: "Ideal para cosméticos, belleza, fiestas o heladerías",
    swatchHex: "#DB2777",
    vars: {
      "--primary": "333 71% 51%",
      "--ring": "333 71% 51%",
      "--navbar": "335 42% 18%",
      "--accent": "332 100% 96%",
      "--accent-foreground": "333 71% 40%",
      "--pastel-pink": "332 100% 94%",
      "--pastel-pink-foreground": "333 71% 40%",
    },
  },
  "emerald-fresh": {
    id: "emerald-fresh",
    name: "Esmeralda Natural",
    subtitle: "Ideal para mercados, tiendas saludables y fruterías",
    swatchHex: "#059669",
    vars: {
      "--primary": "160 84% 39%",
      "--ring": "160 84% 39%",
      "--navbar": "164 48% 15%",
      "--accent": "152 81% 94%",
      "--accent-foreground": "161 94% 26%",
      "--pastel-pink": "152 81% 93%",
      "--pastel-pink-foreground": "161 94% 26%",
    },
  },
  "amber-bistro": {
    id: "amber-bistro",
    name: "Ámbar Gastronómico",
    subtitle: "Ideal para restaurantes, cafeterías y comidas rápidas",
    swatchHex: "#EA580C",
    vars: {
      "--primary": "21 90% 48%",
      "--ring": "21 90% 48%",
      "--navbar": "20 38% 15%",
      "--accent": "33 100% 94%",
      "--accent-foreground": "21 90% 38%",
      "--pastel-pink": "33 100% 93%",
      "--pastel-pink-foreground": "21 90% 38%",
    },
  },
  "slate-minimal": {
    id: "slate-minimal",
    name: "Grafito Minimal",
    subtitle: "Sobrio y elegante para boutiques, licores o accesorios",
    swatchHex: "#0F172A",
    vars: {
      "--primary": "222 47% 16%",
      "--ring": "222 47% 24%",
      "--navbar": "222 47% 10%",
      "--accent": "210 40% 94%",
      "--accent-foreground": "222 47% 14%",
      "--pastel-pink": "210 40% 93%",
      "--pastel-pink-foreground": "222 47% 14%",
    },
  },
};

export function applyTenantTheme(preset?: string | null): void {
  if (typeof document === "undefined") return;
  const key = (preset && preset in TENANT_THEME_PRESETS
    ? preset
    : "mursat-indigo") as TenantThemePreset;
  const def = TENANT_THEME_PRESETS[key];
  const root = document.documentElement;
  for (const [cssVar, val] of Object.entries(def.vars)) {
    root.style.setProperty(cssVar, val);
  }
}

export interface SaasPlanDefinition {
  code: PlanCode;
  name: string;
  suggestedMonthlyCop: number;
  tagline: string;
  features: string[];
}

/**
 * Tres planes comerciales base (ficticios/editables) para Mursat Solutions.
 * El precio mensual real cobrado a cada cliente sigue siendo 100% editable por tienda.
 */
export const SAAS_PLANS: Record<PlanCode, SaasPlanDefinition> = {
  emprendedor: {
    code: "emprendedor",
    name: "Plan Emprendedor",
    suggestedMonthlyCop: 59900,
    tagline: "Caja rápida POS e inventario esencial para 1 punto de venta",
    features: [
      "Mostrador / Caja Rápida con Código de Barras",
      "Control de Stock Directo y alertas de agotados",
      "Arqueos de caja y reporte de ventas",
    ],
  },
  pro: {
    code: "pro",
    name: "Plan Profesional",
    suggestedMonthlyCop: 99900,
    tagline: "Operación completa con Tienda Online QR, Finanzas P&G y Recetas/Mesas",
    features: [
      "Todo el Plan Emprendedor",
      "Tienda Online /t/:slug y Código QR",
      "Mesas, Comandas o Recetas de Insumos",
      "Gastos Operativos y Estado de Resultados (P&G)",
    ],
  },
  empresarial: {
    code: "empresarial",
    name: "Plan Empresarial",
    suggestedMonthlyCop: 159900,
    tagline: "Todos los módulos ilimitados, múltiples impresoras y soporte VIP",
    features: [
      "Todos los módulos activos sin límite",
      "Impresión térmica multi-estación en tiempo real",
      "Importación / exportación masiva Excel",
      `Soporte prioritario ${BRAND.companyName}`,
    ],
  },
};

export const SUBSCRIPTION_STATUS_META: Record<
  SubscriptionStatus,
  { label: string; badgeClass: string }
> = {
  trial: {
    label: "En Prueba",
    badgeClass: "bg-sky-500/15 text-sky-700 border-sky-500/30",
  },
  active: {
    label: "Activo",
    badgeClass: "bg-emerald-500/15 text-emerald-700 border-emerald-500/30",
  },
  past_due: {
    label: "Pago Pendiente",
    badgeClass: "bg-amber-500/15 text-amber-700 border-amber-500/30",
  },
  suspended: {
    label: "Suspendido",
    badgeClass: "bg-destructive/15 text-destructive border-destructive/30",
  },
};
