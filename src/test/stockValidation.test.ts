import { describe, it, expect } from "vitest";
import {
  evaluateStockAddition,
  getCartQuantityForProduct,
  hasDirectStockControl,
  validateCartStockBeforeCheckout,
  type StockTrackedProduct,
} from "@/lib/stockValidation";
import { DEFAULT_TENANT_MODULES } from "@/types/database";
import { getRecommendedModulesForPlan } from "@/lib/themes";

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
});
