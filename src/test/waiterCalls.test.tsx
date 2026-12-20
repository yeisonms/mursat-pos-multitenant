import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { CartProvider } from "@/contexts/CartContext";
import { useAudioStore } from "@/hooks/useAudioStore";
import {
  DEFAULT_WAITER_CALL_ROLES,
  resolveWaiterCallRoles,
  shouldRoleReceiveWaiterCalls,
} from "@/lib/waiterCalls";
import type { Table, TableWaiterCall } from "@/types/database";

const mockTables: Table[] = [
  {
    id: "table-7",
    tenant_id: "t-bistro",
    name: "7",
    area_id: "area-1",
    capacity: 4,
    status: "libre",
    x_position: 0,
    y_position: 0,
    shape: "square",
    size_label: "small",
    current_order_id: null,
    current_waiter_id: null,
    qr_token: "tok-7",
  },
];

const mockWaiterCall: TableWaiterCall = {
  id: "wc-1",
  tenant_id: "t-bistro",
  table_id: "table-7",
  diner_name: "Ana",
  reason: "Servilletas / cubiertos",
  note: "2 juegos",
  status: "pendiente",
  attended_by: null,
  attended_at: null,
  created_at: "2026-12-20T01:40:00Z",
};

const emptyRequests: any[] = [];
const emptySupplies: any[] = [];
const emptyProducts: any[] = [];
const mockRpc = vi.fn();
const mockChannel = vi.fn();
const mockRemoveChannel = vi.fn();
const mockFrom = vi.fn();
const mockAttendMutateAsync = vi.fn().mockResolvedValue(undefined);
const mockAttendMutate = vi.fn();

let currentRole = "mesero";
let currentSettings: Record<string, unknown> | null = null;
let currentPendingCalls: TableWaiterCall[] = [mockWaiterCall];
let dinerActiveCall: TableWaiterCall | null = null;

vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({
    user: { id: "u-staff", email: "mesero@bistro.co" },
    role: currentRole,
    isSuperadmin: false,
    tenantId: "t-bistro",
    tenant: {
      id: "t-bistro",
      name: "Bistró Central",
      slug: "bistro-central",
      settings: currentSettings,
    },
    hasModule: () => true,
  }),
}));

vi.mock("@/hooks/useTableOrderRequests", () => ({
  usePendingTableRequests: () => ({ data: emptyRequests }),
  useTenantTablesMap: () => ({ data: mockTables }),
}));

vi.mock("@/hooks/useWaiterCalls", () => ({
  usePendingWaiterCalls: (enabled = true) => ({
    data: enabled ? currentPendingCalls : [],
  }),
  useAttendWaiterCall: () => ({
    mutateAsync: mockAttendMutateAsync,
    mutate: mockAttendMutate,
    isPending: false,
  }),
}));

vi.mock("@/hooks/useInventory", () => ({
  useLowStockSupplies: () => ({ data: emptySupplies }),
  SUPPLY_CATEGORY_SHORT: {},
}));

vi.mock("@/hooks/useProducts", () => ({
  useLowStockProducts: () => ({ data: emptyProducts }),
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    rpc: (...args: any[]) => mockRpc(...args),
    channel: (...args: any[]) => mockChannel(...args),
    removeChannel: (...args: any[]) => mockRemoveChannel(...args),
    from: (...args: any[]) => mockFrom(...args),
  },
}));

import TableDinerPage from "@/pages/store/TableDinerPage";
import { TableRequestNotificationListener } from "@/components/TableRequestNotificationListener";
import { DeliveryNotificationsBell } from "@/components/DeliveryNotificationsBell";

describe("App Comensal V2.0 — Llamar al mesero", () => {
  const playSpy = vi.fn().mockResolvedValue(undefined);
  const pauseSpy = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    currentRole = "mesero";
    currentSettings = null;
    currentPendingCalls = [mockWaiterCall];
    dinerActiveCall = null;
    useAudioStore.getState().clearSilenced();
    HTMLMediaElement.prototype.play = playSpy;
    HTMLMediaElement.prototype.pause = pauseSpy;

    mockRpc.mockImplementation(async (fnName: string) => {
      if (fnName === "get_public_table_session") {
        return {
          data: {
            tenant: {
              id: "t-bistro",
              name: "Bistró Central",
              slug: "bistro-central",
              business_type: "restaurante",
              logo_url: null,
              theme_preset: "amber-bistro",
              is_active: true,
              active_modules: { usa_mesas: true },
            },
            info: { id: "t-bistro", restaurant_name: "Bistró Central" },
            table: mockTables[0],
            qr_categories: [],
            app_categories: [],
            products: [],
            modifier_groups: [],
            modifier_options: [],
            product_modifiers: [],
            current_order: null,
            current_order_items: [],
            recent_requests: [],
            active_waiter_call: dinerActiveCall,
          },
          error: null,
        };
      }
      if (fnName === "create_table_waiter_call") {
        return {
          data: {
            id: "wc-new",
            reason: "Servilletas / cubiertos",
            note: "Traer 2 servilletas",
            status: "pendiente",
            already_pending: false,
            created_at: "2026-12-20T01:45:00Z",
          },
          error: null,
        };
      }
      return { data: null, error: null };
    });
  });

  afterEach(() => {
    useAudioStore.getState().clearSilenced();
  });

  it("resuelve defaults y evalúa los switches por rol correctamente", () => {
    expect(resolveWaiterCallRoles(null)).toEqual(DEFAULT_WAITER_CALL_ROLES);
    expect(shouldRoleReceiveWaiterCalls("mesero", null)).toBe(true);
    expect(shouldRoleReceiveWaiterCalls("admin", null)).toBe(true);
    expect(shouldRoleReceiveWaiterCalls("subadmin", null)).toBe(true);
    expect(shouldRoleReceiveWaiterCalls("cajero", null)).toBe(false);

    const custom = {
      waiter_call_roles: { mesero: true, admin: false, cajero: true },
    };
    expect(shouldRoleReceiveWaiterCalls("admin", custom)).toBe(false);
    expect(shouldRoleReceiveWaiterCalls("cajero", custom)).toBe(true);
  });

  it("TableDinerPage permite confirmar llamado con motivo rápido y refleja estado pendiente", async () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const { unmount } = render(
      <QueryClientProvider client={qc}>
        <CartProvider>
          <MemoryRouter initialEntries={["/t/bistro-central/mesa/tok-7"]}>
            <Routes>
              <Route path="/t/:slug/mesa/:tableToken" element={<TableDinerPage />} />
            </Routes>
          </MemoryRouter>
        </CartProvider>
      </QueryClientProvider>
    );

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /Llamar al mesero/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: /Llamar al mesero/i }));
    fireEvent.click(screen.getByRole("button", { name: "Servilletas / cubiertos" }));
    fireEvent.change(screen.getByPlaceholderText(/2 vasos con agua/i), {
      target: { value: "Traer 2 servilletas" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Confirmar y llamar/i }));

    await waitFor(() => {
      expect(mockRpc).toHaveBeenCalledWith("create_table_waiter_call", {
        p_slug: "bistro-central",
        p_table_token: "tok-7",
        p_reason: "Servilletas / cubiertos",
        p_note: "Traer 2 servilletas",
        p_diner_name: null,
      });
    });
    unmount();

    dinerActiveCall = mockWaiterCall;
    const qc2 = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc2}>
        <CartProvider>
          <MemoryRouter initialEntries={["/t/bistro-central/mesa/tok-7"]}>
            <Routes>
              <Route path="/t/:slug/mesa/:tableToken" element={<TableDinerPage />} />
            </Routes>
          </MemoryRouter>
        </CartProvider>
      </QueryClientProvider>
    );

    await waitFor(() => {
      expect(screen.getByText(/Mesero notificado/i)).toBeInTheDocument();
    });
  });

  it("reproduce /waiter-call.wav solo para roles habilitados y permite atender en 1 clic", async () => {
    const qc = new QueryClient();
    const { unmount } = render(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={["/admin/products"]}>
          <TableRequestNotificationListener />
        </MemoryRouter>
      </QueryClientProvider>
    );

    const waiterAudio = document.querySelector('audio[src="/waiter-call.wav"]');
    expect(waiterAudio).toBeInTheDocument();
    await waitFor(() => {
      expect(playSpy).toHaveBeenCalled();
    });
    expect(screen.getByText(/MESA 7 llama al mesero/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Atender ya/i }));
    await waitFor(() => {
      expect(mockAttendMutateAsync).toHaveBeenCalledWith("wc-1");
    });
    unmount();

    // Cajero deshabilitado por defecto -> no debe renderizar audio de llamado ni tarjeta
    vi.clearAllMocks();
    currentRole = "cajero";
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter initialEntries={["/admin/products"]}>
          <TableRequestNotificationListener />
        </MemoryRouter>
      </QueryClientProvider>
    );
    expect(document.querySelector('audio[src="/waiter-call.wav"]')).not.toBeInTheDocument();
    expect(screen.queryByText(/MESA 7 llama al mesero/i)).not.toBeInTheDocument();
  });

  it("muestra llamados a mesero en la campana superior dentro de la pestaña Mesas", async () => {
    const qc = new QueryClient();
    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={["/admin/products"]}>
          <DeliveryNotificationsBell variant="dark" />
        </MemoryRouter>
      </QueryClientProvider>
    );

    const bellBtn = screen.getByRole("button");
    expect(bellBtn.textContent).toContain("1");
    fireEvent.click(bellBtn);

    await waitFor(() => {
      expect(screen.getByText(/MESA 7 llama al mesero/i)).toBeInTheDocument();
    });
    expect(screen.getByRole("button", { name: "Atender" })).toBeInTheDocument();
  });

  it("crea nombres de canal Realtime únicos al montar usePendingWaiterCalls en varios componentes", async () => {
    const channelObj = {
      on: vi.fn().mockReturnThis(),
      subscribe: vi.fn().mockReturnThis(),
    };
    mockChannel.mockReturnValue(channelObj);
    mockFrom.mockReturnValue({
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      order: vi.fn().mockResolvedValue({ data: [], error: null }),
    });

    const { usePendingWaiterCalls: realUsePendingWaiterCalls } =
      await vi.importActual<typeof import("@/hooks/useWaiterCalls")>(
        "@/hooks/useWaiterCalls"
      );

    function Probe() {
      realUsePendingWaiterCalls(true);
      return null;
    }

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const { unmount } = render(
      <QueryClientProvider client={qc}>
        <Probe />
        <Probe />
      </QueryClientProvider>
    );

    await waitFor(() => {
      expect(mockChannel).toHaveBeenCalledTimes(2);
    });

    const firstTopic = mockChannel.mock.calls[0][0] as string;
    const secondTopic = mockChannel.mock.calls[1][0] as string;
    expect(firstTopic).toMatch(/^table-waiter-calls-t-bistro-\d+$/);
    expect(secondTopic).toMatch(/^table-waiter-calls-t-bistro-\d+$/);
    expect(firstTopic).not.toBe(secondTopic);

    unmount();
    expect(mockRemoveChannel).toHaveBeenCalledTimes(2);
  });
});
