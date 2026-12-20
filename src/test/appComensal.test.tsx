import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { CartProvider } from "@/contexts/CartContext";
import type { Area, Category, Product, Table, TableOrderRequest } from "@/types/database";

const mockTenant = {
  id: "t-bistro",
  name: "Bistró Central",
  slug: "bistro-central",
  business_type: "restaurante" as const,
  logo_url: null,
  theme_preset: "amber-bistro" as const,
  is_active: true,
  active_modules: { usa_mesas: true, usa_pedidos_web: true, usa_comandas_cocina: true },
};

const mockAreas: Area[] = [{ id: "area-1", tenant_id: "t-bistro", name: "Salón" }];

const mockTables: Table[] = [
  {
    id: "table-4",
    tenant_id: "t-bistro",
    name: "4",
    area_id: "area-1",
    capacity: 4,
    status: "ocupada",
    x_position: 0,
    y_position: 0,
    shape: "square",
    size_label: "small",
    current_order_id: "ord-100",
    current_waiter_id: null,
    qr_token: "tok-mesa-4",
  },
];

const mockQrCategories: Category[] = [
  {
    id: "cat-menu",
    tenant_id: "t-bistro",
    name: "Entradas",
    sort_order: 1,
    is_visible_online: true,
    show_in_app: false,
    show_in_store: true,
    show_in_qr: true,
  },
];

const mockAppCategories: Category[] = [
  {
    id: "cat-app",
    tenant_id: "t-bistro",
    name: "Bebidas Mesa",
    sort_order: 2,
    is_visible_online: true,
    show_in_app: true,
    show_in_store: false,
    show_in_qr: true,
  },
];

const mockProducts: Product[] = [
  {
    id: "prod-qr",
    tenant_id: "t-bistro",
    name: "Empanadas x3",
    description: "Con ají casero",
    price: 12000,
    cost: 4000,
    category_id: "cat-menu",
    image_url: null,
    is_available: true,
    is_tax_included: true,
    is_favorite: false,
    is_visible_online: true,
    inventory_mode: "none",
  },
  {
    id: "prod-app",
    tenant_id: "t-bistro",
    name: "Limonada Cerezada",
    description: "Vaso grande 400ml",
    price: 9000,
    cost: 2500,
    category_id: "cat-app",
    image_url: null,
    is_available: true,
    is_tax_included: true,
    is_favorite: false,
    is_visible_online: false,
    inventory_mode: "none",
  },
];

const mockPendingRequests: TableOrderRequest[] = [
  {
    id: "req-1",
    tenant_id: "t-bistro",
    table_id: "table-4",
    order_id: "ord-100",
    diner_name: "Laura",
    notes: "Sin pitillo",
    items: [
      {
        product_id: "prod-app",
        product_name: "Limonada Cerezada",
        quantity: 2,
        unit_price: 9000,
        extras_total: 0,
      },
    ],
    total_amount: 18000,
    status: "pendiente",
    rejection_reason: null,
    processed_by: null,
    processed_at: null,
    created_at: "2026-12-17T12:00:00Z",
  },
];

const mockRpc = vi.fn();
const mockApproveMutate = vi.fn();
const mockRejectMutate = vi.fn();
const mockAuthValue = {
  user: { id: "u-admin", email: "admin@bistro.co" },
  role: "admin",
  tenantId: "t-bistro",
  tenant: mockTenant,
  hasModule: () => true,
};

let tableSessionIsOpen = true;

vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => mockAuthValue,
}));

vi.mock("@/hooks/use-mobile", () => ({
  useIsMobile: () => false,
}));

vi.mock("@/hooks/useRestaurantInfo", () => ({
  useRestaurantInfo: () => ({ info: { default_tip_percentage: 0 } }),
}));

vi.mock("@/hooks/useOpenTable", () => ({
  useOpenTable: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));

vi.mock("@/hooks/useOrders", () => ({
  useFavoriteProducts: () => ({ data: [] }),
}));

let mockTablesOverride: Table[] | null = null;

vi.mock("@/hooks/useTables", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/hooks/useTables")>();
  return {
    ...actual,
    useAreas: () => ({ data: mockAreas, isLoading: false }),
    useCreateArea: () => ({ mutateAsync: vi.fn(), isPending: false }),
    useTablesByArea: () => ({ data: mockTablesOverride ?? mockTables }),
    useUpsertTable: () => ({ mutateAsync: vi.fn(), isPending: false }),
    useDeleteTable: () => ({ mutateAsync: vi.fn(), isPending: false }),
    useMoveTable: () => ({ mutateAsync: vi.fn(), isPending: false }),
  };
});

const emptyWaiterCalls: any[] = [];

vi.mock("@/hooks/useWaiterCalls", () => ({
  usePendingWaiterCalls: () => ({ data: emptyWaiterCalls }),
  useAttendWaiterCall: () => ({ mutateAsync: vi.fn(), mutate: vi.fn(), isPending: false }),
}));

vi.mock("@/hooks/useTableOrderRequests", () => ({
  usePendingTableRequests: () => ({ data: mockPendingRequests }),
  useTenantTablesMap: () => ({ data: mockTables }),
  useApproveTableRequest: () => ({ mutateAsync: mockApproveMutate, isPending: false }),
  useRejectTableRequest: () => ({ mutateAsync: mockRejectMutate, isPending: false }),
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    rpc: (...args: any[]) => mockRpc(...args),
    from: (tableName: string) => ({
      select: () => ({
        eq: () => {
          const resultPromise = Promise.resolve({
            data: tableName === "tables" ? mockTables : [],
            error: null,
          });
          return Object.assign(resultPromise, {
            single: async () => ({ data: { full_name: "Admin Bistró" }, error: null }),
            order: async () => ({ data: [], error: null }),
          });
        },
        in: () => ({
          neq: () => ({
            neq: () => ({
              order: async () => ({
                data:
                  tableName === "orders"
                    ? [
                        {
                          id: "ord-100",
                          order_number: 12,
                          table_id: "table-4",
                          status: "en_preparacion",
                          total_amount: 0,
                          diner_count: 2,
                        },
                      ]
                    : [],
                error: null,
              }),
            }),
          }),
        }),
      }),
    }),
  },
}));

import {
  sortTablesNaturally,
  formatTableTitle,
  isTableInsideGrid,
} from "@/hooks/useTables";
import QrHubPage from "@/pages/store/QrHubPage";
import TableDinerPage from "@/pages/store/TableDinerPage";
import TablesPage from "@/pages/admin/TablesPage";
import TablesMapPage from "@/pages/restaurant/TablesMapPage";

function createQueryClient() {
  return new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
}

describe("QR Único y App Comensal V1", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    tableSessionIsOpen = true;
    mockTablesOverride = null;

    mockRpc.mockImplementation(async (fnName: string) => {
      if (fnName === "get_public_table_session") {
        return {
          data: {
            tenant: mockTenant,
            info: {
              id: "t-bistro",
              restaurant_name: "Bistró Central",
              description: "Bistró Central",
              slogan: "Cocina artesanal",
              address: "Cra 10 # 20-30",
            },
            table: mockTables[0],
            qr_categories: mockQrCategories,
            app_categories: mockAppCategories,
            products: mockProducts,
            modifier_groups: [],
            modifier_options: [],
            product_modifiers: [],
            current_order: tableSessionIsOpen
              ? {
                  id: "ord-100",
                  order_number: 12,
                  status: "en_preparacion",
                  total_amount: 12000,
                  diner_count: 2,
                  created_at: "2026-12-17T11:50:00Z",
                }
              : null,
            current_order_items: tableSessionIsOpen
              ? [
                  {
                    id: "oi-1",
                    product_id: "prod-qr",
                    product_name: "Empanadas x3",
                    quantity: 1,
                    unit_price: 12000,
                    notes: null,
                    status: "activo",
                  },
                ]
              : [],
            recent_requests: tableSessionIsOpen ? mockPendingRequests : [],
          },
          error: null,
        };
      }

      if (fnName === "submit_table_diner_request") {
        return {
          data: { id: "req-new", total_amount: 9000, status: "pendiente" },
          error: null,
        };
      }

      return {
        data: {
          tenant: mockTenant,
          info: {
            id: "t-bistro",
            restaurant_name: "Bistró Central",
            description: "Bistró Central",
            slogan: "Cocina artesanal",
            address: "Cra 10 # 20-30",
            enable_pickup: true,
            enable_delivery: true,
          },
          categories: mockQrCategories,
          products: mockProducts,
          modifier_groups: [],
          modifier_options: [],
          product_modifiers: [],
        },
        error: null,
      };
    });
  });

  it("QrHubPage redirige /t/:slug/inicio directamente hacia /t/:slug (Tienda Online)", () => {
    const qc = createQueryClient();
    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={["/t/bistro-central/inicio"]}>
          <Routes>
            <Route path="/t/:slug/inicio" element={<QrHubPage />} />
            <Route path="/t/:slug" element={<div>Tienda Online Directa</div>} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    );

    expect(screen.getByText("Tienda Online Directa")).toBeInTheDocument();
  });

  it("TableDinerPage permite ver menú o pedir directo en mesa libre y también con mesa abierta", async () => {
    tableSessionIsOpen = false;
    const qcFree = createQueryClient();
    const { unmount } = render(
      <QueryClientProvider client={qcFree}>
        <CartProvider>
          <MemoryRouter initialEntries={["/t/bistro-central/mesa/tok-mesa-4"]}>
            <Routes>
              <Route path="/t/:slug/mesa/:tableToken" element={<TableDinerPage />} />
            </Routes>
          </MemoryRouter>
        </CartProvider>
      </QueryClientProvider>
    );

    await waitFor(() => {
      expect(screen.getByText("Mesa 4")).toBeInTheDocument();
    });
    expect(screen.getByText("Disponible para pedir")).toBeInTheDocument();

    // Con la mesa libre, el cliente puede pedir directamente sin esperar al mesero
    fireEvent.click(screen.getByText("Pedir a mi Mesa"));
    expect(screen.queryByText(/Mesa pendiente de apertura/i)).not.toBeInTheDocument();
    expect(screen.getByText("Limonada Cerezada")).toBeInTheDocument();
    fireEvent.click(screen.getByText("Limonada Cerezada"));
    fireEvent.click(screen.getByRole("button", { name: /Agregar a mi pedido/i }));

    fireEvent.click(screen.getByRole("button", { name: /Ver mi ronda \(1\)/i }));
    expect(
      screen.getByText(/Tu pedido llegará a caja para confirmar y abrir la cuenta de tu mesa/i)
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Enviar pedido a Mesa 4/i }));

    await waitFor(() => {
      expect(mockRpc).toHaveBeenCalledWith(
        "submit_table_diner_request",
        expect.objectContaining({
          p_slug: "bistro-central",
          p_table_token: "tok-mesa-4",
        })
      );
    });
    unmount();

    // Ahora con mesa abierta: verificar también Cuenta #12, Menú solo lectura y Mi Cuenta
    tableSessionIsOpen = true;
    const qcOpen = createQueryClient();
    render(
      <QueryClientProvider client={qcOpen}>
        <CartProvider>
          <MemoryRouter initialEntries={["/t/bistro-central/mesa/tok-mesa-4"]}>
            <Routes>
              <Route path="/t/:slug/mesa/:tableToken" element={<TableDinerPage />} />
            </Routes>
          </MemoryRouter>
        </CartProvider>
      </QueryClientProvider>
    );

    await waitFor(() => {
      expect(screen.getByText("Cuenta #12")).toBeInTheDocument();
    });

    // Ir a Menú (solo lectura)
    fireEvent.click(screen.getByText("Ver Menú Digital"));
    expect(screen.getByText("Empanadas x3")).toBeInTheDocument();
    fireEvent.click(screen.getByText("Empanadas x3"));
    expect(
      screen.getByText(/Consulta disponibilidad y realiza tu pedido con nuestro personal/i)
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Cerrar" }));

    // Cambiar a pestaña Pedir y armar ronda
    fireEvent.click(screen.getByRole("button", { name: "Pedir" }));
    expect(screen.getByText("Limonada Cerezada")).toBeInTheDocument();
    fireEvent.click(screen.getByText("Limonada Cerezada"));
    fireEvent.click(screen.getByRole("button", { name: /Agregar a mi pedido/i }));

    fireEvent.click(screen.getByRole("button", { name: /Ver mi ronda \(1\)/i }));
    fireEvent.click(screen.getByRole("button", { name: /Enviar pedido a Mesa 4/i }));

    await waitFor(() => {
      expect(mockRpc).toHaveBeenCalledWith(
        "submit_table_diner_request",
        expect.objectContaining({
          p_slug: "bistro-central",
          p_table_token: "tok-mesa-4",
        })
      );
    });

    // Queda en Mi Cuenta mostrando cuenta abierta y rondas
    await waitFor(() => {
      expect(screen.getByText(/Cuenta actual · Mesa 4/i)).toBeInTheDocument();
    });
    expect(screen.getByText(/Pendiente de confirmación/i)).toBeInTheDocument();
  });

  it("TablesPage muestra la sección de QR de Mesa al seleccionar una mesa", () => {
    const qc = createQueryClient();
    render(
      <QueryClientProvider client={qc}>
        <TablesPage />
      </QueryClientProvider>
    );

    expect(screen.getByRole("button", { name: /QRs de Mesas/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "4" }));

    expect(screen.getByText(/QR de Mesa \(App Comensal\)/i)).toBeInTheDocument();
    expect(
      screen.getByDisplayValue(`${window.location.origin}/t/bistro-central/mesa/tok-mesa-4`)
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Descargar/i })).toBeInTheDocument();
  });

  it("TablesMapPage muestra solicitudes pendientes de App Comensal y permite aprobar o rechazar", async () => {
    const qc = createQueryClient();
    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter>
          <TablesMapPage />
        </MemoryRouter>
      </QueryClientProvider>
    );

    expect(screen.getByText(/pedido\(s\) pendiente\(s\) de App Comensal/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Revisar Mesa 4/i }));

    expect(screen.getByText(/Pedidos desde App Comensal \(1\)/i)).toBeInTheDocument();
    expect(screen.getByText(/2x Limonada Cerezada/i)).toBeInTheDocument();

    const approveBtn = await screen.findByRole("button", {
      name: /Aprobar y enviar a cocina/i,
    });
    fireEvent.click(approveBtn);
    await waitFor(() => {
      expect(mockApproveMutate).toHaveBeenCalledTimes(1);
    });

    fireEvent.click(screen.getByRole("button", { name: /Rechazar/i }));
    await waitFor(() => {
      expect(mockRejectMutate).toHaveBeenCalledWith({ requestId: "req-1" });
    });
  });

  it("sortTablesNaturally, formatTableTitle e isTableInsideGrid manejan orden numérico y nombres limpios", () => {
    const sample = ["10", "2", "1", "12", "3"].map((name, idx) => ({
      ...mockTables[0],
      id: `t-${idx}`,
      name,
    }));
    expect(sortTablesNaturally(sample).map((t) => t.name)).toEqual([
      "1",
      "2",
      "3",
      "10",
      "12",
    ]);

    expect(formatTableTitle("Mesa 1")).toBe("MESA 1");
    expect(formatTableTitle("4")).toBe("MESA 4");
    expect(formatTableTitle("Terraza 1")).toBe("TERRAZA 1");

    expect(isTableInsideGrid({ ...mockTables[0], x_position: 0, y_position: 0 })).toBe(true);
    expect(isTableInsideGrid({ ...mockTables[0], x_position: 40, y_position: 40 })).toBe(false);
  });

  it("TablesPage alerta sobre mesas fuera de cuadrícula y ordena QRs visibles sin duplicar MESA", () => {
    mockTablesOverride = [
      { ...mockTables[0], id: "ghost-1", name: "Mesa 1", x_position: 40, y_position: 40, qr_token: "g1" },
      { ...mockTables[0], id: "m-10", name: "10", x_position: 2, y_position: 0, qr_token: "t10" },
      { ...mockTables[0], id: "m-2", name: "2", x_position: 1, y_position: 0, qr_token: "t2" },
      { ...mockTables[0], id: "m-1", name: "1", x_position: 0, y_position: 0, qr_token: "t1" },
    ];

    const qc = createQueryClient();
    render(
      <QueryClientProvider client={qc}>
        <TablesPage />
      </QueryClientProvider>
    );

    expect(screen.getByText(/Se encontraron 1 mesa\(s\) fuera de la cuadrícula/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Ubicar/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Eliminar/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /QRs de Mesas/i }));

    const cards = document.querySelectorAll("[data-table-qr-card]");
    const titles = Array.from(cards).map((c) => c.getAttribute("data-table-name"));
    expect(titles).toEqual(["MESA 1", "MESA 2", "MESA 10"]);
    expect(screen.queryByText(/MESA Mesa 1/i)).not.toBeInTheDocument();
    expect(screen.getByText(/Se omitieron 1 mesa\(s\) fuera de la cuadrícula/i)).toBeInTheDocument();
  });

  it("TableDinerPage muestra badge Agotado y Quedan X para productos con control directo", async () => {
    mockRpc.mockImplementationOnce(async () => ({
      data: {
        tenant: mockTenant,
        info: {
          id: "t-bistro",
          restaurant_name: "Bistró Central",
          description: "Bistró Central",
        },
        table: mockTables[0],
        qr_categories: mockQrCategories,
        app_categories: mockAppCategories,
        products: [
          {
            ...mockProducts[1],
            id: "prod-agua-0",
            name: "Agua Agotada",
            inventory_mode: "direct",
            track_inventory: true,
            stock_quantity: 0,
          },
          {
            ...mockProducts[1],
            id: "prod-agua-3",
            name: "Agua Poca",
            inventory_mode: "direct",
            track_inventory: true,
            stock_quantity: 3,
          },
        ],
        modifier_groups: [],
        modifier_options: [],
        product_modifiers: [],
        current_order: null,
        current_order_items: [],
        recent_requests: [],
      },
      error: null,
    }));

    const qc = createQueryClient();
    render(
      <QueryClientProvider client={qc}>
        <CartProvider>
          <MemoryRouter initialEntries={["/t/bistro-central/mesa/tok-mesa-4"]}>
            <Routes>
              <Route path="/t/:slug/mesa/:tableToken" element={<TableDinerPage />} />
            </Routes>
          </MemoryRouter>
        </CartProvider>
      </QueryClientProvider>
    );

    await waitFor(() => {
      expect(screen.getByText("Mesa 4")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText("Pedir a mi Mesa"));

    expect(screen.getByText("Agua Agotada")).toBeInTheDocument();
    expect(screen.getByText("Agotado")).toBeInTheDocument();
    expect(screen.getByText("Agua Poca")).toBeInTheDocument();
    expect(screen.getByText("Quedan 3")).toBeInTheDocument();

    // Intentar abrir producto agotado en modo Pedir no debe abrir modal
    fireEvent.click(screen.getByText("Agua Agotada"));
    expect(screen.queryByRole("button", { name: /Agregar a mi pedido/i })).not.toBeInTheDocument();
  });
});
