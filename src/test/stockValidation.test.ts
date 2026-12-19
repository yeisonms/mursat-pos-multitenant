import { describe, it, expect } from "vitest";
import {
  applyCommittedStockToProducts,
  evaluateStockAddition,
  getCartQuantityForProduct,
  hasDirectStockControl,
  validateCartStockBeforeCheckout,
  type StockTrackedProduct,
} from "@/lib/stockValidation";
import { DEFAULT_TENANT_MODULES, type Product } from "@/types/database";
import { getRecommendedModulesForPlan } from "@/lib/themes";
import { filterLowStockProducts, formatProductDeleteError } from "@/hooks/useProducts";
import { formatCategoryDeleteError } from "@/hooks/useCategories";

const BROCHAS_PRODUCT: StockTrackedProduct = {
  id: "prod-brochas",
  name: "Set x8 Brochas Profesionales Kabuki",
  inventory_mode: "direct",
  track_inventory: true,
  stock_quantity: 2,
};

const AGOTADO_PRODUCT: StockTrackedProduct = {
  id: "prod-agotado",
  name: "Labial Mate Rojo",
  inventory_mode: "direct",
  track_inventory: true,
  stock_quantity: 0,
};

const HELADO_RECIPE_PRODUCT: StockTrackedProduct = {
  id: "prod-helado",
  name: "Ensalada de Frutas Especial",
  inventory_mode: "recipe",
  track_inventory: true,
  stock_quantity: 0,
};

describe("stockValidation — Control de stock en POS y Tienda Online", () => {
  it("activa bloquear_venta_sin_stock por defecto en Opción A", () => {
    expect(DEFAULT_TENANT_MODULES.bloquear_venta_sin_stock).toBe(true);
    expect(getRecommendedModulesForPlan("emprendedor", "retail").bloquear_venta_sin_stock).toBe(true);
    expect(getRecommendedModulesForPlan("pro", "heladeria").bloquear_venta_sin_stock).toBe(true);
  });

  it("solo aplica control de stock directo a productos inventory_mode='direct' con seguimiento activo", () => {
    expect(hasDirectStockControl(BROCHAS_PRODUCT)).toBe(true);
    expect(hasDirectStockControl(HELADO_RECIPE_PRODUCT)).toBe(false);
    expect(
      hasDirectStockControl({
        ...BROCHAS_PRODUCT,
        track_inventory: false,
      })
    ).toBe(false);

    const recipeCheck = evaluateStockAddition({
      product: HELADO_RECIPE_PRODUCT,
      requestedTotalForProduct: 20,
      blockOutOfStock: true,
    });
    expect(recipeCheck.allowed).toBe(true);
    expect(recipeCheck.status).toBe("untracked");
  });

  it("en modo estricto bloquea vender 6 unidades cuando solo hay 2 disponibles", () => {
    const okCheck = evaluateStockAddition({
      product: BROCHAS_PRODUCT,
      requestedTotalForProduct: 2,
      blockOutOfStock: true,
    });
    expect(okCheck.allowed).toBe(true);
    expect(okCheck.status).toBe("ok");

    const blockedCheck = evaluateStockAddition({
      product: BROCHAS_PRODUCT,
      requestedTotalForProduct: 6,
      blockOutOfStock: true,
    });
    expect(blockedCheck.allowed).toBe(false);
    expect(blockedCheck.status).toBe("blocked");
    expect(blockedCheck.message).toContain("quedan 2 unidades");

    const soldOutCheck = evaluateStockAddition({
      product: AGOTADO_PRODUCT,
      requestedTotalForProduct: 1,
      blockOutOfStock: true,
    });
    expect(soldOutCheck.allowed).toBe(false);
    expect(soldOutCheck.message).toContain("agotado");
  });

  it("en modo flexible permite la venta pero emite advertencia con saldo negativo resultante", () => {
    const warnCheck = evaluateStockAddition({
      product: BROCHAS_PRODUCT,
      requestedTotalForProduct: 6,
      blockOutOfStock: false,
    });
    expect(warnCheck.allowed).toBe(true);
    expect(warnCheck.status).toBe("warning");
    expect(warnCheck.remainingAfter).toBe(-4);
    expect(warnCheck.message).toContain("-4 und");
  });

  it("suma correctamente múltiples líneas del mismo producto en el carrito y valida antes de cobrar", () => {
    const cart = [
      { product_id: "prod-brochas", quantity: 1 },
      { product_id: "prod-brochas", quantity: 2 },
    ];
    expect(getCartQuantityForProduct(cart, "prod-brochas")).toBe(3);
    expect(getCartQuantityForProduct(cart, "prod-brochas", 1)).toBe(1);

    const map = new Map<string, StockTrackedProduct>([
      [BROCHAS_PRODUCT.id, BROCHAS_PRODUCT],
      [HELADO_RECIPE_PRODUCT.id, HELADO_RECIPE_PRODUCT],
    ]);

    const strictSummary = validateCartStockBeforeCheckout({
      cart,
      productsById: map,
      blockOutOfStock: true,
    });
    expect(strictSummary.valid).toBe(false);
    expect(strictSummary.blockedItems).toHaveLength(1);

    const flexibleSummary = validateCartStockBeforeCheckout({
      cart,
      productsById: map,
      blockOutOfStock: false,
    });
    expect(flexibleSummary.valid).toBe(true);
    expect(flexibleSummary.warningItems).toHaveLength(1);
  });

  it("ordena alertas de productos retail en stock bajo poniendo agotados/negativos primero", () => {
    const base: Omit<Product, "id" | "name" | "stock_quantity" | "min_stock" | "inventory_mode"> = {
      category_id: null,
      description: null,
      price: 20000,
      cost: 10000,
      is_tax_included: true,
      image_url: null,
      is_available: true,
      is_favorite: false,
      is_visible_online: true,
      track_inventory: true,
    };
    const items: Product[] = [
      { ...base, id: "p-ok", name: "Sérum OK", inventory_mode: "direct", stock_quantity: 10, min_stock: 3 },
      { ...base, id: "p-low", name: "Protector Solar", inventory_mode: "direct", stock_quantity: 2, min_stock: 5 },
      { ...base, id: "p-zero", name: "Esponja", inventory_mode: "direct", stock_quantity: 0, min_stock: 4 },
      { ...base, id: "p-neg", name: "Brochas", inventory_mode: "direct", stock_quantity: -6, min_stock: 2 },
      { ...base, id: "p-rec", name: "Helado Receta", inventory_mode: "recipe", stock_quantity: 0, min_stock: 5 },
    ];

    const alerts = filterLowStockProducts(items);
    expect(alerts.map((a) => a.id)).toEqual(["p-neg", "p-zero", "p-low"]);
  });

  it("formatea errores 23503 al eliminar productos con ventas o categorías con productos en español claro", () => {
    const prodSalesErr = formatProductDeleteError({
      code: "23503",
      message:
        'update or delete on table "products" violates foreign key constraint "order_items_product_id_fkey" on table "order_items"',
    });
    expect(prodSalesErr.isFk).toBe(true);
    expect(prodSalesErr.title).toContain("no se puede eliminar");
    expect(prodSalesErr.description).toContain("ventas registradas");

    const catErr = formatCategoryDeleteError({
      code: "23503",
      message: 'violates foreign key constraint "products_category_id_fkey"',
    });
    expect(catErr.title).toContain("categoría no se puede eliminar");
    expect(catErr.description).toContain("productos");
  });

  it("resta el stock comprometido en órdenes abiertas solo a productos con control directo", () => {
    const water: StockTrackedProduct = {
      id: "prod-water",
      name: "Agua Embotellada 600ml",
      inventory_mode: "direct",
      track_inventory: true,
      stock_quantity: 23,
    };
    const committedMap = {
      "prod-water": 23,
      "prod-helado": 5,
    };

    const adjusted = applyCommittedStockToProducts(
      [water, HELADO_RECIPE_PRODUCT],
      committedMap
    );
    expect(adjusted[0].stock_quantity).toBe(0);
    expect(adjusted[1].stock_quantity).toBe(0);

    const check = evaluateStockAddition({
      product: adjusted[0],
      requestedTotalForProduct: 1,
      blockOutOfStock: true,
    });
    expect(check.allowed).toBe(false);
    expect(check.status).toBe("blocked");
    expect(check.message).toContain("agotado");

    const partial = applyCommittedStockToProducts([water], { "prod-water": 20 });
    expect(partial[0].stock_quantity).toBe(3);

    const overCommitted = applyCommittedStockToProducts([water], { "prod-water": 30 });
    expect(overCommitted[0].stock_quantity).toBe(0);
  });
});
