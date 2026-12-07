import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { format } from "date-fns";
import ExpensesPage from "@/pages/admin/ExpensesPage";
import { ExpenseFormDialog } from "@/components/admin/ExpenseFormDialog";
import type { Expense } from "@/types/database";

const currentMonth = format(new Date(), "yyyy-MM");

const mockExpensesData: Expense[] = [
  {
    id: "exp-1",
    expense_date: `${currentMonth}-05`,
    amount: 1000000,
    category_id: "cat-arriendo",
    provider: "Inmobiliaria Tueta",
    payment_method: "Transferencia",
    receipt_type: "Recibo",
    notes: "[Fijo mensual] Arriendo del local",
    cash_register_id: null,
    created_at: `${currentMonth}-05T15:00:00Z`,
    expense_categories: { id: "cat-arriendo", name: "Arriendo", created_at: "" },
  },
  {
    id: "exp-2",
    expense_date: `${currentMonth}-06`,
    amount: 15000,
    category_id: "cat-otros",
    provider: "Tienda Hielo",
    payment_method: "Efectivo",
    receipt_type: "Ticket",
    notes: "Hielo emergencia",
    cash_register_id: "reg-open-1",
    created_at: `${currentMonth}-06T16:30:00Z`,
    expense_categories: { id: "cat-otros", name: "Otros", created_at: "" },
  },
];

const mockCategoriesData = [
  { id: "cat-arriendo", name: "Arriendo", created_at: "" },
  { id: "cat-otros", name: "Otros", created_at: "" },
  { id: "cat-sin-uso", name: "Publicidad", created_at: "" },
];

const mockUpdateExpense = vi.fn();
const mockDeleteExpense = vi.fn();
const mockUpdateCashRegister = vi.fn();

const mockAuthState = {
  role: "admin" as string | null,
};

vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => mockAuthState,
}));

vi.mock("@/integrations/supabase/client", () => {
  const createChain = (table: string) => {
    const chain: any = {
      select: vi.fn(() => chain),
      order: vi.fn(() => chain),
      eq: vi.fn(() => chain),
      insert: vi.fn(async () => ({ error: null })),
      update: vi.fn((payload: any) => {
        if (table === "expenses") mockUpdateExpense(payload);
        if (table === "cash_registers") mockUpdateCashRegister(payload);
        return {
          eq: vi.fn(async () => ({ error: null })),
        };
      }),
      delete: vi.fn(() => ({
        eq: vi.fn(async (_col: string, id: string) => {
          if (table === "expenses") mockDeleteExpense(id);
          return { error: null };
        }),
      })),
      then: (resolve: any) => {
        if (table === "expenses") {
          return Promise.resolve({ data: mockExpensesData, error: null }).then(resolve);
        }
        if (table === "expense_categories") {
          return Promise.resolve({ data: mockCategoriesData, error: null }).then(resolve);
        }
        if (table === "payment_methods") {
          return Promise.resolve({
            data: [
              { id: "pm-1", name: "Efectivo", is_active: true },
              { id: "pm-2", name: "Transferencia", is_active: true },
            ],
            error: null,
          }).then(resolve);
        }
        if (table === "cash_registers") {
          return Promise.resolve({
            data: [{ id: "reg-open-1", opened_at: `${currentMonth}-06T12:00:00Z`, status: "open" }],
            error: null,
          }).then(resolve);
        }
        return Promise.resolve({ data: [], error: null }).then(resolve);
      },
    };
    return chain;
  };

  return {
    supabase: {
      from: vi.fn((table: string) => createChain(table)),
    },
  };
});

function renderWithProviders(ui: React.ReactNode) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>{ui}</MemoryRouter>
    </QueryClientProvider>
  );
}

describe("Fase 3: ExpensesPage & ExpenseFormDialog (edit, delete, sync, roles)", () => {
  beforeEach(() => {
    mockAuthState.role = "admin";
    mockUpdateExpense.mockClear();
    mockDeleteExpense.mockClear();
    mockUpdateCashRegister.mockClear();
  });

  it("renders expenses with accurate local dates, origin badges, search filter, and cash-register warning on delete", async () => {
    renderWithProviders(<ExpensesPage />);

    // Esperar a que carguen los gastos
    expect(await screen.findByText("Inmobiliaria Tueta")).toBeInTheDocument();
    expect(screen.getByText("Tienda Hielo")).toBeInTheDocument();

    // Fecha formateada sin desfase UTC (-1 día)
    const monthNum = currentMonth.split("-")[1];
    const yearNum = currentMonth.split("-")[0];
    expect(screen.getByText(`05/${monthNum}/${yearNum}`)).toBeInTheDocument();
    expect(screen.getByText(`06/${monthNum}/${yearNum}`)).toBeInTheDocument();

    // Badges de origen
    expect(screen.getByText("Independiente")).toBeInTheDocument();
    expect(screen.getByText("De caja")).toBeInTheDocument();

    // Filtrar por búsqueda
    const searchInput = screen.getByPlaceholderText(/Proveedor, nota o categoría/i);
    fireEvent.change(searchInput, { target: { value: "Hielo" } });
    expect(screen.queryByText("Inmobiliaria Tueta")).not.toBeInTheDocument();
    expect(screen.getByText("Tienda Hielo")).toBeInTheDocument();

    // Al pulsar Eliminar en el gasto de caja, abre diálogo confirmando devolución a caja
    const deleteBtn = screen.getByTitle("Eliminar gasto");
    fireEvent.click(deleteBtn);

    expect(await screen.findByText("¿Eliminar este gasto?")).toBeInTheDocument();
    expect(
      screen.getByText(/se devolverá automáticamente al efectivo esperado de esa caja/i)
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Sí, eliminar/i }));
    await waitFor(() => {
      expect(mockDeleteExpense).toHaveBeenCalledWith("exp-2");
    });
  });

  it("restricts cajero from editing/deleting standalone fixed expenses like Arriendo", async () => {
    mockAuthState.role = "cajero";
    renderWithProviders(<ExpensesPage />);

    expect(await screen.findByText("Inmobiliaria Tueta")).toBeInTheDocument();
    // El gasto independiente muestra "Solo admin", mientras el de caja sí tiene botones
    expect(screen.getByText("Solo admin")).toBeInTheDocument();
    expect(screen.getAllByTitle("Editar gasto")).toHaveLength(1);
    expect(screen.getAllByTitle("Eliminar gasto")).toHaveLength(1);
  });

  it("prefills ExpenseFormDialog in edit mode, saves changes, and syncs cash_registers.total_withdrawn", async () => {
    const onOpenChange = vi.fn();
    renderWithProviders(
      <ExpenseFormDialog
        open={true}
        onOpenChange={onOpenChange}
        editingExpense={mockExpensesData[1]}
      />
    );

    expect(await screen.findByText("Editar Gasto")).toBeInTheDocument();

    const amountInput = screen.getByDisplayValue("15000") as HTMLInputElement;
    expect(screen.getByDisplayValue("Tienda Hielo")).toBeInTheDocument();

    fireEvent.change(amountInput, { target: { value: "18000" } });
    fireEvent.click(screen.getByRole("button", { name: /Guardar Cambios/i }));

    await waitFor(() => {
      expect(mockUpdateExpense).toHaveBeenCalledWith(
        expect.objectContaining({
          amount: 18000,
          category_id: "cat-otros",
          cash_register_id: "reg-open-1",
        })
      );
      expect(mockUpdateCashRegister).toHaveBeenCalled();
    });
  });

  it("does not wipe user input in ExpenseFormDialog when open registers resolve asynchronously", async () => {
    renderWithProviders(
      <ExpenseFormDialog open={true} onOpenChange={() => {}} />
    );

    expect(await screen.findByText("Nuevo Gasto")).toBeInTheDocument();

    const amountInput = screen.getByPlaceholderText("0") as HTMLInputElement;
    const providerInput = screen.getByPlaceholderText(
      "Nombre del proveedor"
    ) as HTMLInputElement;

    fireEvent.change(amountInput, { target: { value: "25000" } });
    fireEvent.change(providerInput, { target: { value: "Frutería Central" } });

    await waitFor(() => {
      expect(amountInput.value).toBe("25000");
      expect(providerInput.value).toBe("Frutería Central");
    });
  });
});
