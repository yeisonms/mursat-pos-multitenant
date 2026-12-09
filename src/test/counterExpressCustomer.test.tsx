import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import CounterPage from "@/pages/restaurant/CounterPage";

const mockAuthState = {
  user: { id: "user-1", email: "cajero@aura.com" },
  tenantId: "tenant-aura",
  tenant: {
    id: "tenant-aura",
    name: "Aura Cosméticos",
    slug: "aura-cosmeticos",
    business_type: "retail",
    logo_url: null,
  },
  hasModule: (mod: string) => {
    if (mod === "usa_comandas_cocina") return false; // Modo Caja Rápida (Express Retail)
    if (mod === "usa_clientes") return mockAuthState._clientes;
    if (mod === "usa_creditos") return true;
    return false;
  },
  _clientes: true,
  _mobile: false,
};

vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => mockAuthState,
}));

vi.mock("@/hooks/use-mobile", () => ({
  useIsMobile: () => mockAuthState._mobile,
}));

vi.mock("@/integrations/supabase/client", () => {
  const createChain = () => {
    const chain: any = {
      select: () => chain,
      eq: () => chain,
      neq: () => chain,
      in: () => chain,
      or: () => chain,
      order: () => chain,
      limit: () => chain,
      maybeSingle: () => Promise.resolve({ data: null, error: null }),
      single: () => Promise.resolve({ data: null, error: null }),
      then: (resolve: (res: { data: any[]; error: null }) => void) =>
        Promise.resolve({ data: [], error: null }).then(resolve),
    };
    return chain;
  };
  return {
    supabase: {
      from: () => createChain(),
      channel: () => ({
        on: () => ({ subscribe: () => ({}) }),
        subscribe: () => ({}),
      }),
      removeChannel: () => Promise.resolve("ok"),
    },
  };
});

function renderCounter() {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>
        <CounterPage />
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe("CounterPage — Caja Rápida conectada con Clientes y Créditos", () => {
  beforeEach(() => {
    mockAuthState._clientes = true;
    (mockAuthState as any)._mobile = false;
  });

  it("renders Express POS desktop view with CustomerCombobox when usa_clientes is enabled (no ReferenceError)", () => {
    renderCounter();
    expect(screen.getByText(/Caja Rápida — Venta Directa/i)).toBeInTheDocument();
    const combobox = screen.getByRole("combobox");
    expect(combobox).toBeInTheDocument();
    expect(combobox).toHaveTextContent(/Cliente \(opcional\)/i);
  });

  it("falls back to plain customer input when usa_clientes module is disabled", () => {
    mockAuthState._clientes = false;
    renderCounter();
    expect(screen.getByText(/Caja Rápida — Venta Directa/i)).toBeInTheDocument();
    expect(screen.queryByRole("combobox")).toBeNull();
    expect(screen.getByPlaceholderText("Cliente (opcional)...")).toBeInTheDocument();
  });

  it("renders Express POS mobile view cleanly without crashing", () => {
    (mockAuthState as any)._mobile = true;
    renderCounter();
    expect(screen.getByRole("button", { name: /Nueva Venta/i })).toBeInTheDocument();
  });
});
