import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import ProtectedRoute from "@/components/ProtectedRoute";
import {
  ROUTE_ROLE_GROUPS,
  hasAllowedRole,
  getDefaultRouteForRole,
  getAdminIndexRouteForRole,
} from "@/lib/roleAccess";

const mockAuthState = {
  session: { user: { id: "u-1" } } as any,
  user: { id: "u-1" } as any,
  loading: false,
  isActive: true,
  role: "admin" as string | null,
  profileLoading: false,
  signOut: vi.fn(),
};

vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => mockAuthState,
}));

describe("roleAccess helpers and ProtectedRoute guards", () => {
  beforeEach(() => {
    mockAuthState.session = { user: { id: "u-1" } } as any;
    mockAuthState.loading = false;
    mockAuthState.profileLoading = false;
    mockAuthState.isActive = true;
    mockAuthState.role = "admin";
  });

  it("evaluates role access matrix accurately for each role", () => {
    expect(hasAllowedRole("admin", ROUTE_ROLE_GROUPS.ADMIN_ONLY)).toBe(true);
    expect(hasAllowedRole("subadmin", ROUTE_ROLE_GROUPS.ADMIN_ONLY)).toBe(false);
    expect(hasAllowedRole("subadmin", ROUTE_ROLE_GROUPS.CATALOG_AND_FINANCE)).toBe(true);
    expect(hasAllowedRole("cajero", ROUTE_ROLE_GROUPS.CATALOG_AND_FINANCE)).toBe(false);
    expect(hasAllowedRole("cajero", ROUTE_ROLE_GROUPS.OPERATIONS_ADMIN)).toBe(true);
    expect(hasAllowedRole("mesero", ROUTE_ROLE_GROUPS.OPERATIONS_ADMIN)).toBe(false);
    expect(hasAllowedRole("domiciliario", ROUTE_ROLE_GROUPS.OPERATIONS_ADMIN)).toBe(false);
    expect(hasAllowedRole(null, ROUTE_ROLE_GROUPS.OPERATIONS_ADMIN)).toBe(false);
    // Sin restricción de roles -> permitido para cualquier autenticado
    expect(hasAllowedRole("mesero", undefined)).toBe(true);
  });

  it("computes default routes and admin index routes per role", () => {
    expect(getDefaultRouteForRole("admin")).toBe("/restaurant/counter");
    expect(getDefaultRouteForRole("cajero")).toBe("/restaurant/counter");
    expect(getDefaultRouteForRole("domiciliario")).toBe("/restaurant/delivery");
    expect(getDefaultRouteForRole("mesero")).toBe("/restaurant/tables");

    expect(getAdminIndexRouteForRole("admin")).toBe("/admin/products");
    expect(getAdminIndexRouteForRole("subadmin")).toBe("/admin/products");
    expect(getAdminIndexRouteForRole("cajero")).toBe("/admin/insumos");
    expect(getAdminIndexRouteForRole("mesero")).toBe("/restaurant/tables");
  });

  it("allows admin to render ADMIN_ONLY protected routes", () => {
    mockAuthState.role = "admin";
    render(
      <MemoryRouter>
        <ProtectedRoute allowedRoles={ROUTE_ROLE_GROUPS.ADMIN_ONLY}>
          <div>Panel de Configuración Privada</div>
        </ProtectedRoute>
      </MemoryRouter>
    );

    expect(screen.getByText("Panel de Configuración Privada")).toBeInTheDocument();
  });

  it("blocks mesero from accessing OPERATIONS_ADMIN routes directly by URL", () => {
    mockAuthState.role = "mesero";
    render(
      <MemoryRouter>
        <ProtectedRoute allowedRoles={ROUTE_ROLE_GROUPS.OPERATIONS_ADMIN}>
          <div>Reporte Financiero Secreto</div>
        </ProtectedRoute>
      </MemoryRouter>
    );

    expect(screen.queryByText("Reporte Financiero Secreto")).not.toBeInTheDocument();
    expect(screen.getByText("Acceso restringido")).toBeInTheDocument();
    expect(screen.getByText("Mesero")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Ir a mi área de trabajo/i })).toBeInTheDocument();
  });

  it("blocks cajero from CATALOG_AND_FINANCE routes but allows OPERATIONS_ADMIN", () => {
    mockAuthState.role = "cajero";
    const { rerender } = render(
      <MemoryRouter>
        <ProtectedRoute allowedRoles={ROUTE_ROLE_GROUPS.CATALOG_AND_FINANCE}>
          <div>Editor de Recetas</div>
        </ProtectedRoute>
      </MemoryRouter>
    );

    expect(screen.queryByText("Editor de Recetas")).not.toBeInTheDocument();
    expect(screen.getByText("Acceso restringido")).toBeInTheDocument();

    rerender(
      <MemoryRouter>
        <ProtectedRoute allowedRoles={ROUTE_ROLE_GROUPS.OPERATIONS_ADMIN}>
          <div>Insumos y Arqueo</div>
        </ProtectedRoute>
      </MemoryRouter>
    );

    expect(screen.getByText("Insumos y Arqueo")).toBeInTheDocument();
  });
});
