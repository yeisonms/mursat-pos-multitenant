import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, act } from "@testing-library/react";
import type { Table, Area } from "@/types/database";

const mockRpc = vi.fn();
const mockFrom = vi.fn();
const mockToastSuccess = vi.fn();
const mockToastError = vi.fn();

vi.mock("sonner", () => ({
  toast: {
    success: (...args: any[]) => mockToastSuccess(...args),
    error: (...args: any[]) => mockToastError(...args),
  },
}));

vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({ tenantId: "tenant-2krnales" }),
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    rpc: (...args: any[]) => mockRpc(...args),
    from: (...args: any[]) => mockFrom(...args),
  },
}));

import {
  getAvailableTargetTables,
  getTableVisualState,
  useMoveTable,
} from "@/hooks/useTables";
import { MoveTableDialog } from "@/components/restaurant/MoveTableDialog";

const areaLocal: Area = { id: "area-1", name: "Local" };

const makeTable = (overrides: Partial<Table>): Table => ({
  id: "t-default",
  tenant_id: "tenant-2krnales",
  name: "1",
  area_id: "area-1",
  capacity: 4,
  status: "libre",
  x_position: 0,
  y_position: 0,
  shape: "square",
  size_label: "small",
  current_order_id: null,
  current_waiter_id: null,
  printed_control: false,
  ...overrides,
});

function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
}

describe("getAvailableTargetTables", () => {
  it("incluye Mesa 2 (status fantasma 'ocupada' sin órdenes) y excluye Mesa 5 (origen con status 'libre')", () => {
    const tables: Table[] = [
      makeTable({ id: "t-1", name: "1", status: "libre" }),
      makeTable({ id: "t-2", name: "2", status: "ocupada" }), // fantasma sin órdenes
      makeTable({ id: "t-5", name: "5", status: "libre", printed_control: true }), // origen corrupto
      makeTable({ id: "t-7", name: "7", status: "libre" }), // con orden abierta real
      makeTable({ id: "t-9", name: "9", status: "reservada" }),
    ];

    const activeOrders = [
      { table_id: "t-5" },
      { table_id: "t-7" },
    ];

    const available = getAvailableTargetTables(tables, activeOrders, "t-5");
    expect(available.map((t) => t.name)).toEqual(["1", "2"]);
  });
});

describe("getTableVisualState", () => {
  it("separa visualmente libre, ocupada y control impreso sin pintar azul una mesa vacía", () => {
    const table = makeTable({ id: "t-5", name: "5", printed_control: false });
    const printedTable = makeTable({ id: "t-5", name: "5", printed_control: true });

    expect(getTableVisualState(table, false)).toEqual({
      state: "free",
      backgroundColor: "#10b981",
    });
    expect(getTableVisualState(table, true)).toEqual({
      state: "occupied",
      backgroundColor: "#f97316",
    });
    expect(getTableVisualState(printedTable, true)).toEqual({
      state: "printed",
      backgroundColor: "#3b82f6",
    });
    // Si quedó printed_control = true pero no hay órdenes abiertas, debe verse LIBRE (verde)
    expect(getTableVisualState(printedTable, false)).toEqual({
      state: "free",
      backgroundColor: "#10b981",
    });
  });
});

describe("MoveTableDialog", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("muestra Mesa 2 disponible, oculta Mesa 5 y traslada usando order.id explícito", async () => {
    const table1 = makeTable({ id: "t-1", name: "1", status: "libre" });
    const table2 = makeTable({ id: "t-2", name: "2", status: "ocupada" }); // fantasma
    const table5 = makeTable({
      id: "t-5",
      name: "5",
      status: "libre",
      current_order_id: null, // puntero roto
      printed_control: true,
    });
    const table7 = makeTable({ id: "t-7", name: "7", status: "libre" });

    mockRpc.mockResolvedValue({
      data: {
        order_id: "ord-55",
        source_table_id: "t-5",
        target_table_id: "t-2",
      },
      error: null,
    });

    mockFrom.mockImplementation((tableName: string) => {
      if (tableName === "areas") {
        return {
          select: () => ({
            eq: () => ({
              order: async () => ({ data: [areaLocal], error: null }),
            }),
          }),
        };
      }
      if (tableName === "tables") {
        return {
          select: () => ({
            eq: async () => ({ data: [table1, table2, table5, table7], error: null }),
          }),
        };
      }
      if (tableName === "orders") {
        return {
          select: () => ({
            in: () => ({
              neq: () => ({
                neq: async () => ({
                  data: [
                    { id: "ord-55", table_id: "t-5" },
                    { id: "ord-77", table_id: "t-7" },
                  ],
                  error: null,
                }),
              }),
            }),
          }),
        };
      }
      throw new Error(`Tabla inesperada: ${tableName}`);
    });

    const onOpenChange = vi.fn();
    const onMoved = vi.fn();
    const qc = createQueryClient();

    render(
      <QueryClientProvider client={qc}>
        <MoveTableDialog
          open={true}
          onOpenChange={onOpenChange}
          sourceTable={table5}
          order={{ id: "ord-55", order_number: 105, waiter_id: "waiter-santiago" }}
          onMoved={onMoved}
        />
      </QueryClientProvider>
    );

    expect(await screen.findByText("Trasladar Mesa 5")).toBeInTheDocument();
    expect(screen.getByText(/Orden #105/)).toBeInTheDocument();

    // Esperar a que carguen las mesas disponibles reales
    const mesa2Btn = await screen.findByRole("button", { name: "2" });
    expect(screen.getByRole("button", { name: "1" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "5" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "7" })).not.toBeInTheDocument();

    fireEvent.click(mesa2Btn);

    await waitFor(() => {
      expect(mockRpc).toHaveBeenCalledWith("move_table_order", {
        p_order_id: "ord-55",
        p_target_table_id: "t-2",
      });
    });

    await waitFor(() => {
      expect(onMoved).toHaveBeenCalledWith({
        targetTable: table2,
        orderId: "ord-55",
      });
      expect(onOpenChange).toHaveBeenCalledWith(false);
    });
    expect(mockToastSuccess).toHaveBeenCalledWith("Pedido trasladado a Mesa 2");
  });
});

describe("useMoveTable", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("rechaza trasladar a la misma mesa sin llamar a Supabase", async () => {
    const qc = createQueryClient();
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <QueryClientProvider client={qc}>{children}</QueryClientProvider>
    );

    const { result } = renderHook(() => useMoveTable(), { wrapper });

    await expect(
      act(async () => {
        await result.current.mutateAsync({
          sourceTableId: "t-5",
          targetTableId: "t-5",
          orderId: "ord-55",
          waiterId: "w-1",
          sourceAreaId: "area-1",
          targetAreaId: "area-1",
        });
      })
    ).rejects.toThrow("No puedes trasladar un pedido a la misma mesa.");

    expect(mockRpc).not.toHaveBeenCalled();
    expect(mockFrom).not.toHaveBeenCalled();
  });

  it("propaga errores de negocio del RPC sin caer al fallback", async () => {
    mockRpc.mockResolvedValue({
      data: null,
      error: { code: "P0001", message: "La mesa destino ya tiene una orden activa" },
    });

    const qc = createQueryClient();
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <QueryClientProvider client={qc}>{children}</QueryClientProvider>
    );

    const { result } = renderHook(() => useMoveTable(), { wrapper });

    await expect(
      act(async () => {
        await result.current.mutateAsync({
          sourceTableId: "t-5",
          targetTableId: "t-2",
          orderId: "ord-55",
          waiterId: "w-1",
          sourceAreaId: "area-1",
          targetAreaId: "area-1",
        });
      })
    ).rejects.toThrow("La mesa destino ya tiene una orden activa");

    expect(mockFrom).not.toHaveBeenCalled();
  });

  it("usa fallback endurecido cuando el RPC no existe y preserva otras órdenes abiertas en origen", async () => {
    mockRpc.mockResolvedValue({
      data: null,
      error: { code: "PGRST202", message: "Could not find the function public.move_table_order" },
    });

    const tableUpdates: Array<{ tableId: string; payload: Record<string, any> }> = [];
    const orderUpdates: Array<{ orderId: string; payload: Record<string, any> }> = [];

    mockFrom.mockImplementation((tableName: string) => {
      if (tableName === "orders") {
        return {
          select: (_cols: string, opts?: { count?: string; head?: boolean }) => {
            if (opts?.head) {
              // Conteo de órdenes restantes en origen: queda 1 cuenta abierta
              return {
                eq: () => ({
                  neq: () => ({
                    neq: () => ({
                      neq: async () => ({ count: 1, error: null }),
                    }),
                  }),
                }),
              };
            }
            return {
              eq: (_col: string, val: string) => ({
                neq: () => ({
                  neq: () => {
                    // Chequeo de destino libre
                    if (val === "t-2") {
                      return Promise.resolve({ data: [], error: null });
                    }
                    // syncTableOccupancyAfterChange(sourceTableId): devuelve la orden restante
                    return {
                      order: async () => ({
                        data: [{ id: "ord-other", waiter_id: "w-other" }],
                        error: null,
                      }),
                    };
                  },
                }),
              }),
            };
          },
          update: (payload: Record<string, any>) => ({
            eq: async (_col: string, id: string) => {
              orderUpdates.push({ orderId: id, payload });
              return { error: null };
            },
          }),
        };
      }
      if (tableName === "tables") {
        return {
          update: (payload: Record<string, any>) => ({
            eq: async (_col: string, id: string) => {
              tableUpdates.push({ tableId: id, payload });
              return { error: null };
            },
          }),
        };
      }
      throw new Error(`Tabla inesperada: ${tableName}`);
    });

    const qc = createQueryClient();
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <QueryClientProvider client={qc}>{children}</QueryClientProvider>
    );

    const { result } = renderHook(() => useMoveTable(), { wrapper });

    await act(async () => {
      await result.current.mutateAsync({
        sourceTableId: "t-5",
        targetTableId: "t-2",
        orderId: "ord-55",
        waiterId: "w-1",
        sourceAreaId: "area-1",
        targetAreaId: "area-1",
        sourcePrintedControl: true,
      });
    });

    expect(orderUpdates).toEqual([
      { orderId: "ord-55", payload: { table_id: "t-2" } },
    ]);
    // Como quedaba otra cuenta en origen, NO transfiere printed_control a destino
    // y mantiene ocupada la mesa origen apuntando a ord-other
    expect(tableUpdates).toEqual([
      {
        tableId: "t-2",
        payload: {
          status: "ocupada",
          current_order_id: "ord-55",
          current_waiter_id: "w-1",
          printed_control: false,
        },
      },
      {
        tableId: "t-5",
        payload: {
          status: "ocupada",
          current_order_id: "ord-other",
          current_waiter_id: "w-other",
        },
      },
    ]);
  });

  it("en fallback libera mesa origen y transfiere printed_control cuando se mueve la única orden", async () => {
    mockRpc.mockResolvedValue({
      data: null,
      error: { code: "42883", message: "function move_table_order does not exist" },
    });

    const tableUpdates: Array<{ tableId: string; payload: Record<string, any> }> = [];

    mockFrom.mockImplementation((tableName: string) => {
      if (tableName === "orders") {
        return {
          select: (_cols: string, opts?: { count?: string; head?: boolean }) => {
            if (opts?.head) {
              return {
                eq: () => ({
                  neq: () => ({
                    neq: () => ({
                      neq: async () => ({ count: 0, error: null }),
                    }),
                  }),
                }),
              };
            }
            return {
              eq: (_col: string, val: string) => ({
                neq: () => ({
                  neq: () => {
                    if (val === "t-2") {
                      return Promise.resolve({ data: [], error: null });
                    }
                    return {
                      order: async () => ({ data: [], error: null }),
                    };
                  },
                }),
              }),
            };
          },
          update: () => ({
            eq: async () => ({ error: null }),
          }),
        };
      }
      if (tableName === "tables") {
        return {
          update: (payload: Record<string, any>) => ({
            eq: async (_col: string, id: string) => {
              tableUpdates.push({ tableId: id, payload });
              return { error: null };
            },
          }),
        };
      }
      throw new Error(`Tabla inesperada: ${tableName}`);
    });

    const qc = createQueryClient();
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <QueryClientProvider client={qc}>{children}</QueryClientProvider>
    );

    const { result } = renderHook(() => useMoveTable(), { wrapper });

    await act(async () => {
      await result.current.mutateAsync({
        sourceTableId: "t-5",
        targetTableId: "t-2",
        orderId: "ord-55",
        waiterId: "w-1",
        sourceAreaId: "area-1",
        targetAreaId: "area-1",
        sourcePrintedControl: true,
      });
    });

    expect(tableUpdates).toEqual([
      {
        tableId: "t-2",
        payload: {
          status: "ocupada",
          current_order_id: "ord-55",
          current_waiter_id: "w-1",
          printed_control: true,
        },
      },
      {
        tableId: "t-5",
        payload: {
          status: "libre",
          current_order_id: null,
          current_waiter_id: null,
          printed_control: false,
        },
      },
    ]);
  });

  it("en fallback bloquea el traslado si la mesa destino ya tiene una orden abierta", async () => {
    mockRpc.mockResolvedValue({
      data: null,
      error: { code: "PGRST202", message: "Could not find the function public.move_table_order" },
    });

    mockFrom.mockImplementation((tableName: string) => {
      if (tableName === "orders") {
        return {
          select: () => ({
            eq: () => ({
              neq: () => ({
                neq: async () => ({ data: [{ id: "ord-existing" }], error: null }),
              }),
            }),
          }),
        };
      }
      throw new Error(`No debería escribir en ${tableName}`);
    });

    const qc = createQueryClient();
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <QueryClientProvider client={qc}>{children}</QueryClientProvider>
    );

    const { result } = renderHook(() => useMoveTable(), { wrapper });

    await expect(
      act(async () => {
        await result.current.mutateAsync({
          sourceTableId: "t-5",
          targetTableId: "t-2",
          orderId: "ord-55",
          waiterId: "w-1",
          sourceAreaId: "area-1",
          targetAreaId: "area-1",
        });
      })
    ).rejects.toThrow("La mesa destino ya tiene una orden activa.");
  });
});
