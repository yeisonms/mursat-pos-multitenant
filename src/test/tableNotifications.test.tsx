import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useAudioStore } from "@/hooks/useAudioStore";
import type { Table, TableOrderRequest } from "@/types/database";

const mockTables: Table[] = [
  {
    id: "table-4",
    tenant_id: "t-bistro",
    name: "4",
    area_id: "area-1",
    capacity: 4,
    status: "libre",
    x_position: 0,
    y_position: 0,
    shape: "square",
    size_label: "small",
    current_order_id: null,
    current_waiter_id: null,
    qr_token: "tok-4",
  },
];

const mockPendingRequests: TableOrderRequest[] = [
  {
    id: "req-42",
    tenant_id: "t-bistro",
    table_id: "table-4",
    order_id: null,
    diner_name: "Carlos",
    notes: null,
    items: [
      {
        product_id: "p1",
        product_name: "Limonada",
        quantity: 2,
        unit_price: 9000,
      },
    ],
    total_amount: 18000,
    status: "pendiente",
    rejection_reason: null,
    processed_by: null,
    processed_at: null,
    created_at: "2026-12-19T17:00:00Z",
  },
];

const emptySupplies: any[] = [];
const emptyProducts: any[] = [];
let activePending: TableOrderRequest[] = mockPendingRequests;

vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({
    user: { id: "u1", email: "admin@bistro.co" },
    role: "admin",
    tenantId: "t-bistro",
    hasModule: () => true,
  }),
}));

const emptyWaiterCalls: any[] = [];

vi.mock("@/hooks/useWaiterCalls", () => ({
  usePendingWaiterCalls: () => ({ data: emptyWaiterCalls }),
  useAttendWaiterCall: () => ({ mutateAsync: vi.fn(), mutate: vi.fn(), isPending: false }),
}));

vi.mock("@/hooks/useTableOrderRequests", () => ({
  usePendingTableRequests: () => ({ data: activePending }),
  useTenantTablesMap: () => ({ data: mockTables }),
}));

vi.mock("@/hooks/useInventory", () => ({
  useLowStockSupplies: () => ({ data: emptySupplies }),
  SUPPLY_CATEGORY_SHORT: {},
}));

vi.mock("@/hooks/useProducts", () => ({
  useLowStockProducts: () => ({ data: emptyProducts }),
}));

import { TableRequestNotificationListener } from "@/components/TableRequestNotificationListener";
import { DeliveryNotificationsBell } from "@/components/DeliveryNotificationsBell";

describe("Alertas sonoras y campana global de App Comensal", () => {
  const playSpy = vi.fn().mockResolvedValue(undefined);
  const pauseSpy = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    activePending = mockPendingRequests;
    useAudioStore.getState().clearSilenced();
    HTMLMediaElement.prototype.play = playSpy;
    HTMLMediaElement.prototype.pause = pauseSpy;
  });

  afterEach(() => {
    useAudioStore.getState().clearSilenced();
  });

  it("reproduce /bell.mp3 y muestra tarjeta flotante en /admin/products, y pausa al silenciar", async () => {
    const qc = new QueryClient();
    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={["/admin/products"]}>
          <TableRequestNotificationListener />
        </MemoryRouter>
      </QueryClientProvider>
    );

    const audio = document.querySelector("audio");
    expect(audio).toBeInTheDocument();
    expect(audio?.getAttribute("src")).toBe("/bell.mp3");

    await waitFor(() => {
      expect(playSpy).toHaveBeenCalled();
    });

    expect(screen.getByText(/Pedido pendiente en MESA 4/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Ir a Mesas/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Silenciar/i }));

    await waitFor(() => {
      expect(pauseSpy).toHaveBeenCalled();
    });
  });

  it("muestra pedidos de mesa en la campana superior y navega a /restaurant/tables?mesa=table-4", async () => {
    const qc = new QueryClient();
    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={["/admin/products"]}>
          <Routes>
            <Route path="/admin/products" element={<DeliveryNotificationsBell variant="dark" />} />
            <Route path="/restaurant/tables" element={<div>Mapa Mesas Destino</div>} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    );

    const bellButton = screen.getByRole("button");
    expect(bellButton.textContent).toContain("1");

    fireEvent.click(bellButton);

    await waitFor(() => {
      expect(screen.getByText(/MESA 4 · Carlos/i)).toBeInTheDocument();
    });
    expect(screen.getByText(/2x Limonada/i)).toBeInTheDocument();

    fireEvent.click(screen.getByText(/MESA 4 · Carlos/i));

    await waitFor(() => {
      expect(screen.getByText("Mapa Mesas Destino")).toBeInTheDocument();
    });
  });
});
