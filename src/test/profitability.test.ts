import { describe, it, expect } from "vitest";
import {
  computeProfitabilityReport,
  isInventoryPurchaseCategory,
} from "@/lib/profitability";

describe("profitability calculations (P&G)", () => {
  it("detects inventory purchase expense categories to avoid double-counting", () => {
    expect(isInventoryPurchaseCategory("Frutas e Insumos")).toBe(true);
    expect(isInventoryPurchaseCategory("Empaques y Desechables")).toBe(true);
    expect(isInventoryPurchaseCategory("Arriendo")).toBe(false);
    expect(isInventoryPurchaseCategory("Nómina")).toBe(false);
    expect(isInventoryPurchaseCategory("Servicios")).toBe(false);
  });

  it("computes real net profit, gross margin, waste, and break-even accurately", () => {
    const orders = [
      {
        id: "o1",
        total_amount: 1000000,
        delivery_fee: 20000,
        tip_amount: 0,
        status: "cerrado",
        inventory_deducted: true,
        created_at: "2026-12-02T14:00:00Z",
      },
      {
        id: "o2",
        total_amount: 2000000,
        delivery_fee: 0,
        tip_amount: 10000,
        status: "cerrado",
        inventory_deducted: true,
        created_at: "2026-12-05T18:00:00Z",
      },
      // Cancelada: NO debe sumar a ventas
      {
        id: "o3",
        total_amount: 500000,
        delivery_fee: 0,
        tip_amount: 0,
        status: "cancelado",
        inventory_deducted: false,
        created_at: "2026-12-05T19:00:00Z",
      },
    ];

    const movements = [
      { id: "m1", movement_type: "venta_salida", total_cost: 950000, created_at: "2026-12-02T14:00:00Z" },
      { id: "m2", movement_type: "reversion_cancelacion", total_cost: 50000, created_at: "2026-12-02T14:10:00Z" },
      { id: "m3", movement_type: "merma_desperdicio", total_cost: 100000, created_at: "2026-12-03T10:00:00Z" },
      // Compra de inventario: informativa, no se resta directo de ganancia
      { id: "m4", movement_type: "compra_entrada", total_cost: 1500000, created_at: "2026-12-01T08:00:00Z" },
    ];

    const expenses = [
      {
        id: "e1",
        amount: 800000,
        category_id: "c-arr",
        expense_date: "2026-12-01",
        expense_categories: { name: "Arriendo" },
      },
      {
        id: "e2",
        amount: 600000,
        category_id: "c-nom",
        expense_date: "2026-12-05",
        expense_categories: { name: "Nómina" },
      },
      // Compra registrada en Gastos bajo Frutas e Insumos -> debe excluirse por defecto
      {
        id: "e3",
        amount: 300000,
        category_id: "c-ins",
        expense_date: "2026-12-04",
        expense_categories: { name: "Frutas e Insumos" },
      },
    ];

    const report = computeProfitabilityReport(orders, movements, expenses, {
      excludeInventoryPurchaseExpenses: true,
    });

    // Ventas = 3,000,000
    expect(report.closedOrdersCount).toBe(2);
    expect(report.netSales).toBe(3000000);
    // Costo ventas = 950,000 - 50,000 = 900,000; Merma = 100,000; Directos = 1,000,000
    expect(report.netCogs).toBe(900000);
    expect(report.wasteCost).toBe(100000);
    expect(report.grossProfit).toBe(2000000);
    expect(report.grossMarginPct).toBeCloseTo(66.6667, 2);
    // Gastos operativos = 800,000 + 600,000 = 1,400,000 (300,000 excluidos)
    expect(report.operatingExpensesTotal).toBe(1400000);
    expect(report.excludedInventoryExpensesTotal).toBe(300000);
    // Ganancia Neta = 2,000,000 - 1,400,000 = 600,000 (20%)
    expect(report.netProfit).toBe(600000);
    expect(report.netMarginPct).toBeCloseTo(20, 2);
    // Punto de equilibrio = 1,400,000 / (2/3) = 2,100,000
    expect(report.breakEvenSales).toBeCloseTo(2100000, 0);
    expect(report.breakEvenGap).toBeCloseTo(900000, 0);
    // Compras inventario informativas
    expect(report.inventoryPurchasesTotal).toBe(1500000);
  });

  it("includes all expenses when double-counting exclusion is turned off", () => {
    const report = computeProfitabilityReport(
      [
        {
          id: "o1",
          total_amount: 1000000,
          status: "cerrado",
          inventory_deducted: true,
          created_at: "2026-12-01T10:00:00Z",
        },
      ],
      [],
      [
        {
          id: "e1",
          amount: 250000,
          category_id: "c1",
          expense_date: "2026-12-01",
          expense_categories: { name: "Frutas e Insumos" },
        },
      ],
      { excludeInventoryPurchaseExpenses: false }
    );

    expect(report.operatingExpensesTotal).toBe(250000);
    expect(report.excludedInventoryExpensesTotal).toBe(0);
    expect(report.netProfit).toBe(750000);
  });
});
