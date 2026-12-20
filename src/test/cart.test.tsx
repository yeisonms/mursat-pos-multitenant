import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { useEffect } from "react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { CartProvider, useCart, type CartItem } from "@/contexts/CartContext";
import CartPanel from "@/components/store/CartPanel";
import CheckoutPage from "@/pages/store/CheckoutPage";

vi.mock("@/hooks/usePublicStore", () => ({
  usePublicStore: () => ({
    data: {
      tenant: {
        id: "t-test",
        name: "Tienda Prueba",
        slug: "tienda-prueba",
        logo_url: null,
        theme_preset: null,
      },
      info: {
        restaurant_name: "Tienda Prueba",
        description: "Tienda de pruebas",
        default_delivery_fee: 5000,
      },
    },
    isLoading: false,
  }),
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    rpc: vi.fn(),
  },
}));

const burgerWithCheese: Omit<CartItem, "id"> = {
  product_id: "prod-burger",
  product_name: "Hamburguesa Clásica",
  image_url: null,
  quantity: 1,
  unit_price: 20000,
  extras_total: 3000,
  notes: "Sin cebolla",
  modifiers: [
    {
      group_id: "g-1",
      group_name: "Extras",
      option_id: "o-1",
      option_name: "Queso extra",
      price_extra: 3000,
    },
  ],
};

const burgerPlain: Omit<CartItem, "id"> = {
  product_id: "prod-burger",
  product_name: "Hamburguesa Clásica",
  image_url: null,
  quantity: 2,
  unit_price: 20000,
  extras_total: 0,
  notes: "Bien cocida",
  modifiers: [],
};

const lemonadeItem: Omit<CartItem, "id"> = {
  product_id: "prod-lemonade",
  product_name: "Limonada Natural",
  image_url: null,
  quantity: 1,
  unit_price: 8000,
  extras_total: 0,
  notes: "",
  modifiers: [],
};

function SeedCart({ itemsToAdd }: { itemsToAdd: Omit<CartItem, "id">[] }) {
  const { addItem } = useCart();
  useEffect(() => {
    itemsToAdd.forEach((item) => addItem(item));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return null;
}

describe("CartContext removeItem", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("removes only the targeted item (even when sharing product_id) and updates itemCount and subtotal", () => {
    function CartActionHarness() {
      const { items, itemCount, subtotal, removeItem } = useCart();
      return (
        <div>
          <div data-testid="length">{items.length}</div>
          <div data-testid="count">{itemCount}</div>
          <div data-testid="subtotal">{subtotal}</div>
          <button
            type="button"
            data-testid="remove-first"
            onClick={() => items[0] && removeItem(items[0].id)}
          >
            Remove first
          </button>
          <ul data-testid="notes">
            {items.map((item) => (
              <li key={item.id}>{item.notes || "sin-nota"}</li>
            ))}
          </ul>
        </div>
      );
    }

    render(
      <CartProvider>
        <SeedCart itemsToAdd={[burgerWithCheese, burgerPlain, lemonadeItem]} />
        <CartActionHarness />
      </CartProvider>
    );

    expect(screen.getByTestId("length")).toHaveTextContent("3");
    expect(screen.getByTestId("count")).toHaveTextContent("4");
    expect(screen.getByTestId("subtotal")).toHaveTextContent("71000");

    fireEvent.click(screen.getByTestId("remove-first"));

    expect(screen.getByTestId("length")).toHaveTextContent("2");
    expect(screen.getByTestId("count")).toHaveTextContent("3");
    expect(screen.getByTestId("subtotal")).toHaveTextContent("48000");
    expect(screen.getByTestId("notes")).not.toHaveTextContent("Sin cebolla");
    expect(screen.getByTestId("notes")).toHaveTextContent("Bien cocida");
    expect(screen.getByTestId("notes")).toHaveTextContent("sin-nota");
  });
});

describe("CartPanel delete button", () => {
  it("removes only the selected item and shows empty state after removing the last item", () => {
    render(
      <MemoryRouter>
        <CartProvider>
          <SeedCart itemsToAdd={[burgerWithCheese, lemonadeItem]} />
          <CartPanel
            open
            onClose={vi.fn()}
            slug="tienda-prueba"
            deliveryFeeAmount={5000}
          />
        </CartProvider>
      </MemoryRouter>
    );

    expect(screen.getByText("Hamburguesa Clásica")).toBeInTheDocument();
    expect(screen.getByText("Limonada Natural")).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: "Eliminar Hamburguesa Clásica" })
    );

    expect(screen.queryByText("Hamburguesa Clásica")).not.toBeInTheDocument();
    expect(screen.getByText("Limonada Natural")).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: "Eliminar Limonada Natural" })
    );

    expect(screen.queryByText("Limonada Natural")).not.toBeInTheDocument();
    expect(screen.getByText("Tu carrito está vacío.")).toBeInTheDocument();
  });
});

describe("CheckoutPage delete button", () => {
  it("removes only the clicked item and keeps the remaining items in the summary", () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={["/t/tienda-prueba/checkout"]}>
          <CartProvider>
            <SeedCart itemsToAdd={[burgerWithCheese, lemonadeItem]} />
            <Routes>
              <Route path="/t/:slug/checkout" element={<CheckoutPage />} />
            </Routes>
          </CartProvider>
        </MemoryRouter>
      </QueryClientProvider>
    );

    expect(screen.getByText("Hamburguesa Clásica")).toBeInTheDocument();
    expect(screen.getByText("Limonada Natural")).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: "Eliminar Hamburguesa Clásica" })
    );

    expect(screen.queryByText("Hamburguesa Clásica")).not.toBeInTheDocument();
    expect(screen.getByText("Limonada Natural")).toBeInTheDocument();
  });
});
