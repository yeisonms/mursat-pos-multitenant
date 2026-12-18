import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { CartProvider } from "@/contexts/CartContext";
import type { Category, Product, ModifierGroup, ModifierOption } from "@/types/database";

const mockCategories: Category[] = [
  {
    id: "cat-qr-only",
    tenant_id: "t-bistro",
    name: "Cervezas Artesanales",
    sort_order: 10,
    is_visible_online: true,
    show_in_app: false,
    show_in_store: false,
    show_in_qr: true,
  },
  {
    id: "cat-store-only",
    tenant_id: "t-bistro",
    name: "Combos Domicilio",
    sort_order: 20,
    is_visible_online: true,
    show_in_app: false,
    show_in_store: true,
    show_in_qr: false,
  },
];

const mockProducts: Product[] = [
  {
    id: "prod-1",
    tenant_id: "t-bistro",
    name: "IPA de Barril",
    description: "Pinta fría de 500ml",
    price: 18000,
    cost: 7000,
    category_id: "cat-qr-only",
    image_url: null,
    is_available: true,
    is_tax_included: true,
    is_favorite: false,
    is_visible_online: false,
    inventory_mode: "none",
  },
  {
    id: "prod-2",
    tenant_id: "t-bistro",
    name: "Hamburguesa Clásica",
    description: "Carne artesanal 150g",
    price: 26000,
    cost: 11000,
    category_id: "cat-store-only",
    image_url: null,
    is_available: true,
    is_tax_included: true,
    is_favorite: true,
    is_visible_online: true,
    inventory_mode: "none",
  },
];

const mockGroups: ModifierGroup[] = [
  {
    id: "grp-1",
    name: "Temperatura",
    public_name: "Elige temperatura",
    min_selection: 1,
    max_selection: 1,
  },
];

const mockOptions: ModifierOption[] = [
  {
    id: "opt-1",
    group_id: "grp-1",
    name: "Bien fría",
    price_extra: 0,
  },
  {
    id: "opt-2",
    group_id: "grp-1",
    name: "Con vaso escarchado",
    price_extra: 2000,
  },
];

const mockRpc = vi.fn();

vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({
    user: { id: "u-admin", email: "admin@bistro.co" },
    tenantId: "t-bistro",
    tenant: {
      id: "t-bistro",
      name: "Bistró Central",
      slug: "bistro-central",
      business_type: "restaurante",
      logo_url: null,
      theme_preset: "amber-bistro",
      is_active: true,
      active_modules: { usa_pedidos_web: true },
    },
  }),
}));

vi.mock("@/hooks/useCategories", () => ({
  useCategories: () => ({ data: mockCategories, isLoading: false }),
  useCreateCategory: () => ({ mutateAsync: vi.fn() }),
  useUpdateCategory: () => ({ mutateAsync: vi.fn() }),
  useDeleteCategory: () => ({ mutateAsync: vi.fn() }),
}));

const mockPrinters: any[] = [];
const mockCategoryPrinters: string[] = [];

vi.mock("@/hooks/usePrinters", () => ({
  usePrinters: () => ({ data: mockPrinters, isLoading: false }),
  useCategoryPrinters: () => ({ data: mockCategoryPrinters }),
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    rpc: (...args: any[]) => mockRpc(...args),
    from: () => ({
      select: () => ({
        eq: () => ({
          order: async () => ({ data: [], error: null }),
          maybeSingle: async () => ({ data: null, error: null }),
        }),
      }),
      delete: () => ({ eq: async () => ({ error: null }) }),
      insert: async () => ({ error: null }),
    }),
  },
}));

import CategoriesPage from "@/pages/admin/CategoriesPage";
import { MenuQrTab } from "@/components/online-store/MenuQrTab";
import StorePage from "@/pages/store/StorePage";

function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false },
    },
  });
}

describe("Carta QR y visibilidad de categorías", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    // Mock IntersectionObserver para jsdom
    globalThis.IntersectionObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
    } as any;

    mockRpc.mockImplementation(async (fnName: string) => {
      if (fnName === "get_public_qr_menu_data") {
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
              active_modules: { usa_pedidos_web: true },
            },
            info: {
              id: "t-bistro",
              restaurant_name: "Bistró Central",
              description: "Bistró Central",
              enable_pickup: true,
              enable_delivery: true,
            },
            categories: [mockCategories[0]],
            products: [mockProducts[0]],
            modifier_groups: mockGroups,
            modifier_options: mockOptions,
            product_modifiers: [{ product_id: "prod-1", group_id: "grp-1" }],
          },
          error: null,
        };
      }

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
            active_modules: { usa_pedidos_web: true },
          },
          info: {
            id: "t-bistro",
            restaurant_name: "Bistró Central",
            description: "Bistró Central",
            enable_pickup: true,
            enable_delivery: true,
          },
          categories: [mockCategories[1]],
          products: [mockProducts[1]],
          modifier_groups: [],
          modifier_options: [],
          product_modifiers: [],
        },
        error: null,
      };
    });
  });

  it("muestra las 3 plataformas en CategoriesPage (App comensal, Tienda Online y Carta QR) y badges en la tabla", () => {
    const qc = createQueryClient();
    render(
      <QueryClientProvider client={qc}>
        <CategoriesPage />
      </QueryClientProvider>
    );

    expect(screen.getByText("Cervezas Artesanales")).toBeInTheDocument();
    expect(screen.getByText("Combos Domicilio")).toBeInTheDocument();
    expect(screen.getAllByText("Tienda").length).toBe(2);
    expect(screen.getAllByText("Carta QR").length).toBe(2);
    expect(screen.getAllByText("App Comensal").length).toBe(2);

    fireEvent.click(screen.getByRole("button", { name: /Nueva Categoría/i }));

    expect(screen.getByLabelText("App comensal")).toBeInTheDocument();
    expect(screen.getByLabelText("Tienda Online")).toBeInTheDocument();
    expect(screen.getByLabelText("Carta QR")).toBeInTheDocument();
  });

  it("muestra el QR único con selector y los enlaces directos en MenuQrTab", () => {
    render(<MenuQrTab info={{ logo_url: null }} />);

    expect(screen.getByText("QR Único del Negocio")).toBeInTheDocument();
    expect(screen.getByText("Tienda Online (Pedidos Web)")).toBeInTheDocument();
    expect(screen.getByText("Carta QR (Solo lectura)")).toBeInTheDocument();

    expect(
      screen.getByDisplayValue(`${window.location.origin}/t/bistro-central/inicio`)
    ).toBeInTheDocument();
    expect(
      screen.getByDisplayValue(`${window.location.origin}/t/bistro-central`)
    ).toBeInTheDocument();
    expect(
      screen.getByDisplayValue(`${window.location.origin}/t/bistro-central/carta`)
    ).toBeInTheDocument();

    expect(
      screen.getAllByRole("button", { name: /Descargar Código QR/i })
    ).toHaveLength(3);
  });

  it("renderiza /t/:slug/carta en modo solo lectura sin carrito ni botones de compra", async () => {
    const qc = createQueryClient();
    render(
      <QueryClientProvider client={qc}>
        <CartProvider>
          <MemoryRouter initialEntries={["/t/bistro-central/carta"]}>
            <Routes>
              <Route path="/t/:slug/carta" element={<StorePage mode="qr" />} />
            </Routes>
          </MemoryRouter>
        </CartProvider>
      </QueryClientProvider>
    );

    await waitFor(() => {
      expect(screen.getByText("IPA de Barril")).toBeInTheDocument();
    });

    expect(screen.getByText("Carta Digital")).toBeInTheDocument();
    expect(screen.getByPlaceholderText("Buscar en la carta...")).toBeInTheDocument();
    expect(screen.queryByText("Retirar")).not.toBeInTheDocument();
    expect(screen.queryByText("Domicilio")).not.toBeInTheDocument();
    expect(screen.queryByText("Lo antes posible")).not.toBeInTheDocument();
    expect(screen.queryByText("Combos Domicilio")).not.toBeInTheDocument();

    // Abrir modal de producto en modo solo lectura
    fireEvent.click(screen.getByText("IPA de Barril"));

    await waitFor(() => {
      expect(screen.getByText("Elige temperatura")).toBeInTheDocument();
    });
    expect(screen.getByText("Bien fría")).toBeInTheDocument();
    expect(screen.getByText("Con vaso escarchado")).toBeInTheDocument();
    expect(
      screen.getByText(/Consulta disponibilidad y realiza tu pedido con nuestro personal/i)
    ).toBeInTheDocument();
    expect(screen.queryByText(/Agregar a mi pedido/i)).not.toBeInTheDocument();
  });

  it("mantiene el flujo normal con carrito y botón Agregar en Tienda Online", async () => {
    const qc = createQueryClient();
    render(
      <QueryClientProvider client={qc}>
        <CartProvider>
          <MemoryRouter initialEntries={["/t/bistro-central"]}>
            <Routes>
              <Route path="/t/:slug" element={<StorePage />} />
            </Routes>
          </MemoryRouter>
        </CartProvider>
      </QueryClientProvider>
    );

    await waitFor(() => {
      expect(screen.getByText("Hamburguesa Clásica")).toBeInTheDocument();
    });

    expect(screen.queryByText("Carta Digital")).not.toBeInTheDocument();
    expect(screen.getByText("Lo antes posible")).toBeInTheDocument();

    fireEvent.click(screen.getByText("Hamburguesa Clásica"));

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /Agregar a mi pedido/i })).toBeInTheDocument();
    });
  });
});
