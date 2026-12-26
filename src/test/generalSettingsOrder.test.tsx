import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import GeneralSettingsPage from "@/pages/admin/GeneralSettingsPage";
import { DEFAULT_TENANT_MODULES, type Tenant, type TenantModules } from "@/types/database";

const mockUpdate = vi.fn();
const mockRefreshProfile = vi.fn().mockResolvedValue(undefined);
const mockUpload = vi.fn();
const mockRemove = vi.fn();

const mockRestaurantInfo = {
  id: "info-1",
  tenant_id: "t-bistro",
  restaurant_name: "Bistró Central",
  nit: "900.123.456-7",
  address: "Calle 10 #20-30",
  phone: "3001234567",
  tax_regime: "Régimen Simple",
  pos_resolution: "Res. 123",
  slogan: "Sabores únicos",
  footer_message: "Gracias por su compra",
  logo_url: null,
};

let mockIsSuperadmin = false;
let mockModules: TenantModules = { ...DEFAULT_TENANT_MODULES };
let mockTenant: Tenant = {
  id: "t-bistro",
  name: "Bistró Central",
  slug: "bistro-central",
  business_type: "restaurante",
  logo_url: null,
  contact_phone: "3001234567",
  contact_email: "hola@bistro.co",
  currency_code: "COP",
  locale: "es-CO",
  timezone: "America/Bogota",
  is_active: true,
  plan_code: "pro",
  theme_preset: "mursat-indigo",
  transferya_merchant_id: null,
  last_order_number: 10,
  active_modules: DEFAULT_TENANT_MODULES,
  settings: null,
};

vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({
    tenant: mockTenant,
    isSuperadmin: mockIsSuperadmin,
    modules: mockModules,
    refreshProfile: mockRefreshProfile,
  }),
}));

vi.mock("@/hooks/useRestaurantInfo", () => ({
  useRestaurantInfo: () => ({
    info: mockRestaurantInfo,
    isLoading: false,
    update: mockUpdate,
    isUpdating: false,
  }),
}));

vi.mock("@/hooks/useProductImage", () => ({
  useProductImageUpload: () => ({
    upload: mockUpload,
    remove: mockRemove,
    uploading: false,
  }),
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: vi.fn(() => ({
      update: vi.fn(() => ({
        eq: vi.fn().mockResolvedValue({ error: null }),
      })),
    })),
  },
}));

vi.mock("@/components/admin/ChangePasswordDialog", () => ({
  ChangePasswordDialog: () => null,
}));

function renderPage() {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <GeneralSettingsPage />
    </QueryClientProvider>
  );
}

function expectInOrder(elements: HTMLElement[]) {
  for (let i = 0; i < elements.length - 1; i++) {
    const position = elements[i].compareDocumentPosition(elements[i + 1]);
    expect(Boolean(position & Node.DOCUMENT_POSITION_FOLLOWING)).toBe(true);
  }
}

describe("GeneralSettingsPage — orden de secciones", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockIsSuperadmin = false;
    mockModules = { ...DEFAULT_TENANT_MODULES, usa_mesas: true };
    mockTenant = {
      ...mockTenant,
      active_modules: mockModules,
    };
  });

  it("cliente con mesas ve las secciones 1→2→3→4, sin transferYA ni módulos de superadmin", () => {
    renderPage();

    const s1 = screen.getByText("Identidad Visual y Logo del Negocio");
    const s2 = screen.getByText("Datos del Ticket / Factura");
    const s3 = screen.getByText("Seguridad de Acceso");
    const s4 = screen.getByText("Alertas de Llamado a Mesero (App Comensal)");

    expectInOrder([s1, s2, s3, s4]);
    expect(
      screen.queryByText("Integración transferYA (Conciliación de Transferencias)")
    ).not.toBeInTheDocument();
    expect(screen.queryByText("Módulos y Modo de Operación")).not.toBeInTheDocument();
  });

  it("cliente retail sin mesas oculta Alertas de Llamado a Mesero y transferYA, y conserva el orden 1→2→3", () => {
    mockModules = { ...DEFAULT_TENANT_MODULES, usa_mesas: false };
    mockTenant = { ...mockTenant, business_type: "retail", active_modules: mockModules };

    renderPage();

    const s1 = screen.getByText("Identidad Visual y Logo del Negocio");
    const s2 = screen.getByText("Datos del Ticket / Factura");
    const s3 = screen.getByText("Seguridad de Acceso");

    expectInOrder([s1, s2, s3]);
    expect(
      screen.queryByText("Alertas de Llamado a Mesero (App Comensal)")
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText("Integración transferYA (Conciliación de Transferencias)")
    ).not.toBeInTheDocument();
  });

  it("superadmin ve Integración transferYA (con badge Solo Superadmin) y Módulos y Modo de Operación al final", () => {
    mockIsSuperadmin = true;

    renderPage();

    const s1 = screen.getByText("Identidad Visual y Logo del Negocio");
    const s2 = screen.getByText("Datos del Ticket / Factura");
    const s3 = screen.getByText("Seguridad de Acceso");
    const s4 = screen.getByText("Alertas de Llamado a Mesero (App Comensal)");
    const transferYa = screen.getByText("Integración transferYA (Conciliación de Transferencias)");
    const modulos = screen.getByText("Módulos y Modo de Operación");

    expectInOrder([s1, s2, s3, s4, transferYa, modulos]);
    expect(screen.getByText("Solo Superadmin")).toBeInTheDocument();
  });

  it("permite guardar datos fiscales invocando update con los datos del formulario", () => {
    renderPage();

    const saveButton = screen.getByRole("button", { name: /Guardar Datos Fiscales/i });
    fireEvent.click(saveButton);

    expect(mockUpdate).toHaveBeenCalledTimes(1);
    expect(mockUpdate).toHaveBeenCalledWith({
      restaurant_name: "Bistró Central",
      nit: "900.123.456-7",
      address: "Calle 10 #20-30",
      phone: "3001234567",
      tax_regime: "Régimen Simple",
      pos_resolution: "Res. 123",
      slogan: "Sabores únicos",
      footer_message: "Gracias por su compra",
    });
  });
});
