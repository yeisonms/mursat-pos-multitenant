import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import PaymentMethodsPage from "@/pages/admin/PaymentMethodsPage";
import { TransferReconciliationDialog } from "@/components/restaurant/TransferReconciliationDialog";
import { DEFAULT_TENANT_MODULES, type PaymentMethod, type Tenant } from "@/types/database";

const mockRefreshProfile = vi.fn().mockResolvedValue(undefined);

const mockMethods: PaymentMethod[] = [
  {
    id: "pm-credit",
    name: "Crédito",
    is_active: false,
    created_at: "2026-01-01T00:00:00Z",
  },
  {
    id: "pm-cash",
    name: "Efectivo",
    is_active: true,
    created_at: "2026-01-02T00:00:00Z",
  },
];

let mockIsSuperadmin = false;
let mockCreditsEnabled = false;
let mockTenant: Tenant = {
  id: "t-luna",
  name: "Cosméticos Luna",
  slug: "cosmeticos-luna",
  business_type: "retail",
  logo_url: null,
  contact_phone: "3001112233",
  contact_email: "hola@luna.co",
  currency_code: "COP",
  locale: "es-CO",
  timezone: "America/Bogota",
  is_active: true,
  plan_code: "emprendedor",
  theme_preset: "mursat-indigo",
  transferya_merchant_id: null,
  last_order_number: 5,
  active_modules: { ...DEFAULT_TENANT_MODULES, usa_creditos: false },
  settings: null,
};

vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({
    tenantId: mockTenant.id,
    tenant: mockTenant,
    isSuperadmin: mockIsSuperadmin,
    hasModule: (key: string) => (key === "usa_creditos" ? mockCreditsEnabled : true),
    refreshProfile: mockRefreshProfile,
  }),
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: {
      getSession: vi.fn().mockResolvedValue({
        data: { session: { access_token: "test-token" } },
      }),
    },
    from: vi.fn((table: string) => {
      if (table === "payment_methods") {
        return {
          select: vi.fn(() => ({
            eq: vi.fn(() => ({
              order: vi.fn().mockResolvedValue({ data: mockMethods, error: null }),
            })),
          })),
          update: vi.fn(() => ({
            eq: vi.fn().mockResolvedValue({ error: null }),
          })),
          insert: vi.fn().mockResolvedValue({ error: null }),
          upsert: vi.fn().mockResolvedValue({ error: null }),
        };
      }
      return {
        update: vi.fn(() => ({
          eq: vi.fn().mockResolvedValue({ error: null }),
        })),
      };
    }),
  },
}));

function renderWithQuery(ui: React.ReactElement) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>);
}

describe("PaymentMethodsPage — enfoque comercial vs. Superadmin", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockIsSuperadmin = false;
    mockCreditsEnabled = false;
    mockTenant = {
      ...mockTenant,
      name: "Cosméticos Luna",
      plan_code: "emprendedor",
      active_modules: { ...DEFAULT_TENANT_MODULES, usa_creditos: false },
    };
  });

  it("cliente en Plan Esencial (code emprendedor) ve mensaje comercial, badge de Plan Pro y botón de WhatsApp sin referencias a Superadmin", async () => {
    renderWithQuery(<PaymentMethodsPage />);

    expect(await screen.findByText("Disponible en Plan Pro")).toBeInTheDocument();
    expect(screen.getByText(/¿Vendes fiado o a crédito\?/i)).toBeInTheDocument();
    expect(screen.queryByText(/Superadmin/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Módulos y Tema/i)).not.toBeInTheDocument();
    expect(screen.queryByText("Módulo apagado")).not.toBeInTheDocument();

    const ctaLink = screen.getByRole("link", {
      name: /Mejorar plan \/ Solicitar módulo/i,
    });
    const href = ctaLink.getAttribute("href") || "";
    expect(href).toContain("https://wa.me/573144886484?text=");
    expect(decodeURIComponent(href)).toContain("Cosméticos Luna");
    expect(decodeURIComponent(href)).toContain("Plan Esencial");

    const switches = screen.getAllByRole("switch");
    expect(switches[0]).toBeDisabled();
    expect(switches[1]).not.toBeDisabled();
  });

  it("cliente en Plan Pro sin módulo habilitado ve badge No habilitado y enlace Solicitar activación", async () => {
    mockTenant = { ...mockTenant, plan_code: "pro" };

    renderWithQuery(<PaymentMethodsPage />);

    expect(await screen.findByText("No habilitado")).toBeInTheDocument();
    expect(
      screen.getByText(/no está habilitado actualmente en tu negocio/i)
    ).toBeInTheDocument();
    expect(screen.queryByText(/Superadmin/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Módulos y Tema/i)).not.toBeInTheDocument();

    const ctaLink = screen.getByRole("link", { name: /Solicitar activación/i });
    const href = ctaLink.getAttribute("href") || "";
    expect(href).toContain("https://wa.me/573144886484?text=");
    expect(decodeURIComponent(href)).toContain("Plan Pro");
  });

  it("Superadmin conserva aviso interno con badge Solo Superadmin, Módulo apagado y botón de activación", async () => {
    mockIsSuperadmin = true;

    renderWithQuery(<PaymentMethodsPage />);

    expect(await screen.findByText("Solo Superadmin")).toBeInTheDocument();
    expect(screen.getByText("Módulo apagado")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Activar módulo Créditos ahora/i })
    ).toBeInTheDocument();
  });
});

describe("TransferReconciliationDialog — mensajes cliente vs. Superadmin", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockIsSuperadmin = false;
    mockTenant = { ...mockTenant, name: "Cosméticos Luna", plan_code: "empresarial" };
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("cliente con MISSING_TENANT_MERCHANT_ID ve aviso de vinculación con soporte técnico sin rutas de /superadmin ni Merchant ID", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 400,
        json: async () => ({
          error: "Cuenta sin vincular.",
          code: "MISSING_TENANT_MERCHANT_ID",
        }),
      })
    );

    renderWithQuery(
      <TransferReconciliationDialog open onOpenChange={vi.fn()} defaultShiftDate="2026-12-25" />
    );

    expect(await screen.findByText(/aún no está vinculada/i)).toBeInTheDocument();
    expect(screen.getByText(/soporte técnico/i)).toBeInTheDocument();
    expect(screen.queryByText(/\/superadmin/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Módulos y Tema/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Merchant ID/i)).not.toBeInTheDocument();
  });

  it("cliente con MISSING_TRANSFERYA_CONFIG no ve nombres de variables de entorno", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 500,
        json: async () => ({
          error: "Configuración incompleta.",
          code: "MISSING_TRANSFERYA_CONFIG",
        }),
      })
    );

    renderWithQuery(
      <TransferReconciliationDialog open onOpenChange={vi.fn()} defaultShiftDate="2026-12-25" />
    );

    expect(
      await screen.findByText(/requiere configuración de soporte técnico/i)
    ).toBeInTheDocument();
    expect(
      screen.queryByText(/TRANSFERYA_SUPABASE_SERVICE_ROLE_KEY/i)
    ).not.toBeInTheDocument();
  });

  it("cliente con reconciliationTableMissing no ve nombre del script SQL ni Supabase", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({
          shift: {
            date: "2026-12-25",
            startIso: "2026-12-25T05:00:00Z",
            endIso: "2026-12-26T04:59:59Z",
            cutoffLabel: "25/12/2026",
            devicesCount: 1,
            totalProcessedNotifications: 0,
          },
          reconciliationTableMissing: true,
          summary: {
            totalOrders: 0,
            totalAmount: 0,
            verifiedCount: 0,
            verifiedAmount: 0,
            pendingCount: 0,
            pendingAmount: 0,
            unmatchedNotificationsCount: 0,
            unmatchedNotificationsAmount: 0,
          },
          orders: [],
          unmatchedNotifications: [],
        }),
      })
    );

    renderWithQuery(
      <TransferReconciliationDialog open onOpenChange={vi.fn()} defaultShiftDate="2026-12-25" />
    );

    expect(
      await screen.findByText(/habilitar el historial guardado de revisiones manuales/i)
    ).toBeInTheDocument();
    expect(
      screen.queryByText(/setup-transfer-reconciliation\.sql/i)
    ).not.toBeInTheDocument();
    expect(screen.queryByText(/Supabase/i)).not.toBeInTheDocument();
  });

  it("Superadmin con MISSING_TENANT_MERCHANT_ID conserva el acceso a /superadmin → Módulos y Tema", async () => {
    mockIsSuperadmin = true;
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 400,
        json: async () => ({
          error: "Falta configurar el Merchant ID.",
          code: "MISSING_TENANT_MERCHANT_ID",
        }),
      })
    );

    renderWithQuery(
      <TransferReconciliationDialog open onOpenChange={vi.fn()} defaultShiftDate="2026-12-25" />
    );

    await waitFor(() => {
      expect(screen.getByText(/\/superadmin → Módulos y Tema/i)).toBeInTheDocument();
    });
  });
});
