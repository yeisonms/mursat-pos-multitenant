// Import relativo (sin alias "@/") porque este archivo también lo usa api/store-manifest.ts
import { BRAND } from "../config/brand";
import type { TenantBusinessType, TenantModules } from "../types/database";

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
  subtitle: string;
  idealFor: string;
  suggestedMonthlyCop: number;
  quarterlyCop: number;
  annualCop: number;
  /** Límite máximo de usuarios del negocio (null = ilimitados). */
  maxUsers: number | null;
  tagline: string;
  features: string[];
}

/**
 * Tres planes comerciales oficiales de Muvendi (fuente única para Landing y Consola Superadmin).
 * El precio mensual cobrado a cada cliente sigue siendo editable por tienda en /superadmin.
 */
export const SAAS_PLANS: Record<PlanCode, SaasPlanDefinition> = {
  emprendedor: {
    code: "emprendedor",
    name: "Plan Esencial",
    subtitle: "Retail y Caja Rápida",
    idealFor: "Cosméticos, piñaterías, minimercados y mostrador 1 paso",
    suggestedMonthlyCop: 59900,
    quarterlyCop: 159000,
    annualCop: 575000,
    maxUsers: 3,
    tagline: "Caja rápida 1 paso, inventario 1 a 1 y reporte real de ganancias para hasta 3 usuarios.",
    features: [
      "Hasta 3 usuarios · 1 sede (dispositivos ilimitados)",
      "Cobro en 1 paso + lector láser de código de barras + pagos mixtos",
      "Control de inventario 1 a 1, alertas de mínimo y costo real de compra",
      "Directorio de clientes e historial de compras",
      "Arqueo de caja, gastos y reporte de ganancias netas reales",
      "Integración lista con transferYA (cuenta aparte)",
    ],
  },
  pro: {
    code: "pro",
    name: "Plan Pro",
    subtitle: "Restaurantes, Heladerías y Web",
    idealFor: "Heladerías, cafés, restaurantes y tiendas con catálogo web",
    suggestedMonthlyCop: 89900,
    quarterlyCop: 235000,
    annualCop: 830000,
    maxUsers: 8,
    tagline: "Operación completa con Tienda Online QR, Fiados, Mesas/Recetas y hasta 8 usuarios.",
    features: [
      "Hasta 8 usuarios · 1 sede (dispositivos ilimitados)",
      "Todo Plan Esencial + cuentas abiertas",
      "Control unitario + Recetas de insumos, empaques y desperdicios",
      "Mesas, división de cuenta, comandas térmicas y domicilios WhatsApp",
      "Tu Tienda Online 24/7 con tu logo, Código QR y cero comisiones",
      "Módulo de Clientes + Fiados (abonos y cobro WhatsApp) + Proveedores",
      "Combo preferencial Muvendi × transferYA disponible por +$20.000/mes",
    ],
  },
  empresarial: {
    code: "empresarial",
    name: "Plan Empresarial",
    subtitle: "Control Total y Alto Flujo",
    idealFor: "Negocios de alto flujo, varios turnos, auditoría y conciliación bancaria",
    suggestedMonthlyCop: 159900,
    quarterlyCop: 422000,
    annualCop: 1535000,
    maxUsers: null,
    tagline:
      "Conciliación transferYA incluida, auditoría de anulaciones, valorización de inventario y usuarios ilimitados.",
    features: [
      "Usuarios ilimitados + permisos exactos por cada empleado",
      "Todo Plan Pro sin límites de funciones",
      "Conciliación automática Muvendi × transferYA INCLUIDA sin costo extra",
      "Auditoría de anulaciones y devoluciones con motivo, responsable y Excel",
      "Valorización total de inventario (dinero invertido vs. valor de venta)",
      "Comparativo de arqueos por cajero y turno + Múltiples impresoras",
      "Carga y descarga masiva en Excel + Soporte VIP con acompañamiento",
    ],
  },
};

/** Devuelve el límite máximo de usuarios del plan (null = ilimitados). */
export function getPlanMaxUsers(planCode?: string | null): number | null {
  const key = (planCode && planCode in SAAS_PLANS ? planCode : "pro") as PlanCode;
  return SAAS_PLANS[key].maxUsers;
}

/**
 * Módulos recomendados al crear o cambiar de plan en Superadmin.
 * Siempre quedan editables manualmente por si un comercio contrata un add-on.
 */
export function getRecommendedModulesForPlan(
  planCode: PlanCode,
  businessType: TenantBusinessType = "retail"
): TenantModules {
  if (planCode === "emprendedor") {
    return {
      usa_mesas: false,
      usa_comandas_cocina: false,
      usa_domicilios: false,
      usa_recetas_insumos: false,
      usa_codigo_barras: true,
      usa_stock_directo: true,
      usa_pedidos_web: false,
      usa_finanzas_gastos: true,
      usa_conciliacion_transferencias: false,
      usa_clientes: true,
      usa_creditos: false,
      usa_proveedores: false,
      auto_impresion_recibo: false,
      bloquear_venta_sin_stock: true,
      usa_control_empresarial: false,
    };
  }

  const isRetail = businessType === "retail";
  const isFood = businessType === "restaurante" || businessType === "heladeria";
  const isMixto = businessType === "mixto";

  if (planCode === "pro") {
    return {
      usa_mesas: isFood || isMixto,
      usa_comandas_cocina: !isRetail,
      usa_domicilios: true,
      usa_recetas_insumos: isFood || isMixto,
      usa_codigo_barras: isRetail || isMixto,
      usa_stock_directo: true,
      usa_pedidos_web: true,
      usa_finanzas_gastos: true,
      usa_conciliacion_transferencias: false,
      usa_clientes: true,
      usa_creditos: true,
      usa_proveedores: true,
      auto_impresion_recibo: false,
      bloquear_venta_sin_stock: true,
      usa_control_empresarial: false,
    };
  }

  // empresarial
  return {
    usa_mesas: !isRetail,
    usa_comandas_cocina: !isRetail,
    usa_domicilios: true,
    usa_recetas_insumos: !isRetail,
    usa_codigo_barras: true,
    usa_stock_directo: true,
    usa_pedidos_web: true,
    usa_finanzas_gastos: true,
    usa_conciliacion_transferencias: true,
    usa_clientes: true,
    usa_creditos: true,
    usa_proveedores: true,
    auto_impresion_recibo: false,
    bloquear_venta_sin_stock: true,
    usa_control_empresarial: true,
  };
}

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
