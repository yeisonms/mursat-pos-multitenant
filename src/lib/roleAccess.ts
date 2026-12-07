export type AppRole =
  | "admin"
  | "subadmin"
  | "cajero"
  | "mesero"
  | "domiciliario"
  | "cocina";

export const ROLE_LABELS: Record<string, string> = {
  admin: "Administrador",
  subadmin: "Sub-Administrador",
  cajero: "Cajero",
  mesero: "Mesero",
  domiciliario: "Domiciliario",
  cocina: "Cocina",
};

/**
 * Grupos de roles autorizados por área (fuente única de verdad para rutas y menús).
 */
export const ROUTE_ROLE_GROUPS = {
  /** Configuración crítica del sistema: equipo, permisos, mesas, impresoras, métodos de pago */
  ADMIN_ONLY: ["admin"] as readonly AppRole[],
  /** Gestión comercial y financiera sensible: catálogo, recetas, rentabilidad P&G, tienda online */
  CATALOG_AND_FINANCE: ["admin", "subadmin"] as readonly AppRole[],
  /** Operación administrativa diaria: insumos/kardex, ventas/arqueos, gastos de caja */
  OPERATIONS_ADMIN: ["admin", "subadmin", "cajero"] as readonly AppRole[],
  /** Personal operativo general: POS (mostrador/mesas/domicilio) y Guía de Utilización */
  ALL_STAFF: [
    "admin",
    "subadmin",
    "cajero",
    "mesero",
    "domiciliario",
    "cocina",
  ] as readonly AppRole[],
};

export function hasAllowedRole(
  role: string | null | undefined,
  allowedRoles?: readonly string[]
): boolean {
  if (!allowedRoles || allowedRoles.length === 0) return true;
  if (!role) return false;
  return allowedRoles.includes(role);
}

export function getDefaultRouteForRole(role: string | null | undefined): string {
  switch (role) {
    case "admin":
    case "subadmin":
    case "cajero":
      return "/restaurant/counter";
    case "domiciliario":
      return "/restaurant/delivery";
    case "mesero":
    case "cocina":
    default:
      return "/restaurant/tables";
  }
}

export function getAdminIndexRouteForRole(role: string | null | undefined): string {
  if (role === "admin" || role === "subadmin") return "/admin/products";
  if (role === "cajero") return "/admin/insumos";
  return getDefaultRouteForRole(role);
}
