import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import {
  isLowStock,
  filterLowStockSupplies,
  recipeAppliesToOrderType,
  calculateRecipeEstimatedCost,
  calculateWeightedAverageCost,
  type ProductRecipeDraft,
} from "@/hooks/useInventory";
import { ProductRecipeEditor } from "@/components/admin/ProductRecipeEditor";
import type { SupplyItem } from "@/types/database";

const mockSupplies: SupplyItem[] = [
  {
    id: "sup-vaso",
    sku: "EMP-01",
    name: "Vaso Ensalada 12oz",
    category: "empaque",
    unit: "und",
    current_stock: 200,
    min_stock: 50,
    unit_cost: 350,
    is_active: true,
    created_at: "2026-12-04T00:00:00Z",
    updated_at: "2026-12-04T00:00:00Z",
  },
  {
    id: "sup-servilleta",
    sku: "EMP-02",
    name: "Servilletas",
    category: "empaque",
    unit: "und",
    current_stock: 40,
    min_stock: 100,
    unit_cost: 25,
    is_active: true,
    created_at: "2026-12-04T00:00:00Z",
    updated_at: "2026-12-04T00:00:00Z",
  },
  {
    id: "sup-fruta",
    sku: "FRU-01",
    name: "Mezcla Fruta Picada",
    category: "fruta",
    unit: "g",
    current_stock: 15000,
    min_stock: 2000,
    unit_cost: 12,
    is_active: true,
    created_at: "2026-12-04T00:00:00Z",
    updated_at: "2026-12-04T00:00:00Z",
  },
];

describe("Inventory & Recipes domain logic", () => {
  it("detects low stock only on active supply items when current_stock <= min_stock", () => {
    expect(isLowStock({ current_stock: 200, min_stock: 50, is_active: true })).toBe(false);
    expect(isLowStock({ current_stock: 50, min_stock: 50, is_active: true })).toBe(true);
    expect(isLowStock({ current_stock: 10, min_stock: 50, is_active: true })).toBe(true);
    expect(isLowStock({ current_stock: 0, min_stock: 50, is_active: false })).toBe(false);
  });

  it("evaluates recipe channel scope accurately for mesa, recoger and domicilio", () => {
    expect(recipeAppliesToOrderType("all", "mesa")).toBe(true);
    expect(recipeAppliesToOrderType("all", "domicilio")).toBe(true);
    expect(recipeAppliesToOrderType("llevar_domicilio", "mesa")).toBe(false);
    expect(recipeAppliesToOrderType("llevar_domicilio", "recoger")).toBe(true);
    expect(recipeAppliesToOrderType("llevar_domicilio", "domicilio")).toBe(true);
    expect(recipeAppliesToOrderType("mesa", "mesa")).toBe(true);
    expect(recipeAppliesToOrderType("mesa", "recoger")).toBe(false);
  });

  it("calculates estimated recipe cost for Ensalada de Frutas", () => {
    const map = new Map(mockSupplies.map((s) => [s.id, s]));
    const rows: ProductRecipeDraft[] = [
      { supply_item_id: "sup-vaso", quantity_per_unit: 1, waste_percentage: 0, applies_to_order_type: "llevar_domicilio" },
      { supply_item_id: "sup-servilleta", quantity_per_unit: 2, waste_percentage: 0, applies_to_order_type: "all" },
      { supply_item_id: "sup-fruta", quantity_per_unit: 250, waste_percentage: 0, applies_to_order_type: "all" },
    ];
    // 1*350 + 2*25 + 250*12 = 350 + 50 + 3000 = 3400
    expect(calculateRecipeEstimatedCost(rows, map)).toBe(3400);
  });

  it("renders ProductRecipeEditor and applies calculated cost", () => {
    const onApplyCost = vi.fn();
    const rows: ProductRecipeDraft[] = [
      { supply_item_id: "sup-vaso", quantity_per_unit: 1, waste_percentage: 0, applies_to_order_type: "all" },
      { supply_item_id: "sup-fruta", quantity_per_unit: 200, waste_percentage: 0, applies_to_order_type: "all" },
    ];

    render(
      <ProductRecipeEditor
        supplies={mockSupplies}
        rows={rows}
        onChange={() => {}}
        trackInventory={true}
        onTrackInventoryChange={() => {}}
        onApplyCalculatedCost={onApplyCost}
      />
    );

    expect(screen.getByText(/Receta \/ Insumos que descuenta/i)).toBeInTheDocument();
    const applyBtn = screen.getByText("Usar como costo");
    fireEvent.click(applyBtn);
    // 1*350 + 200*12 = 2750
    expect(onApplyCost).toHaveBeenCalledWith(2750);
  });

  it("sorts low-stock alerts with out-of-stock supplies first and excludes optimal or inactive items", () => {
    const outItem: SupplyItem = {
      ...mockSupplies[0],
      id: "sup-agotado",
      name: "Cono Agotado",
      current_stock: 0,
      min_stock: 20,
      is_active: true,
    };
    const inactiveLow: SupplyItem = {
      ...mockSupplies[1],
      id: "sup-inactivo",
      name: "Insumo Inactivo",
      current_stock: 0,
      min_stock: 10,
      is_active: false,
    };

    const result = filterLowStockSupplies([
      mockSupplies[0], // 200 > 50 (optimal)
      mockSupplies[1], // 40 <= 100 (low)
      outItem,         // 0 <= 20 (out)
      inactiveLow,     // inactive
    ]);

    expect(result.map((s) => s.id)).toEqual(["sup-agotado", "sup-servilleta"]);
  });

  it("calculates weighted average cost (CPP) accurately for new purchases", () => {
    // Ejemplo real: 4410g a $20/g + compra de 1000g a $30/g => (88200 + 30000) / 5410 = 21.8484
    expect(calculateWeightedAverageCost(4410, 20, 1000, 30)).toBe(21.8484);

    // Ejemplo exacto redondo: 1000g a $20 + 1000g a $30 => $25
    expect(calculateWeightedAverageCost(1000, 20, 1000, 30)).toBe(25);

    // Si el stock anterior era 0 o negativo, adopta directamente el nuevo costo de compra
    expect(calculateWeightedAverageCost(0, 20, 500, 80)).toBe(80);
    expect(calculateWeightedAverageCost(-50, 20, 500, 80)).toBe(80);
  });
});
