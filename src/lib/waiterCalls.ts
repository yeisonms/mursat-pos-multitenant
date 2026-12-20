import type { WaiterCallNotifyRoles } from "@/types/database";

export const DEFAULT_WAITER_CALL_ROLES: WaiterCallNotifyRoles = {
  mesero: true,
  admin: true,
  cajero: false,
};

export const WAITER_CALL_QUICK_REASONS = [
  "Atención en mesa",
  "Servilletas / cubiertos",
  "Ayuda con el pedido",
  "Otro",
] as const;

export function resolveWaiterCallRoles(
  settings?: Record<string, unknown> | null
): WaiterCallNotifyRoles {
  const raw = settings?.waiter_call_roles as Partial<WaiterCallNotifyRoles> | undefined;
  return {
    mesero:
      typeof raw?.mesero === "boolean"
        ? raw.mesero
        : DEFAULT_WAITER_CALL_ROLES.mesero,
    admin:
      typeof raw?.admin === "boolean"
        ? raw.admin
        : DEFAULT_WAITER_CALL_ROLES.admin,
    cajero:
      typeof raw?.cajero === "boolean"
        ? raw.cajero
        : DEFAULT_WAITER_CALL_ROLES.cajero,
  };
}

export function shouldRoleReceiveWaiterCalls(
  role: string | null | undefined,
  settings?: Record<string, unknown> | null,
  isSuperadmin = false
): boolean {
  const roles = resolveWaiterCallRoles(settings);
  if (role === "mesero") return roles.mesero;
  if (role === "admin" || role === "subadmin" || isSuperadmin) return roles.admin;
  if (role === "cajero") return roles.cajero;
  return false;
}
