import { describe, it, expect } from "vitest";
import {
  computeProfitabilityReport,
  computeSalesRanking,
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

  it("ranks best-selling and most profitable products and flavors accurately from Kardex costs", () => {
    const orderItems = [
      {
        id: "oi-1",
        order_id: "o1",
        product_id: "p-cono",
        quantity: 3,
        unit_price: 6000,
        status: "activo",
        modifiers: [
          { group_id: "g1", group_name: "Sabor de Helado", option_id: "opt-fresa", option_name: "Fresa", price_extra: 0 },
        ],
        products: { id: "p-cono", name: "Cono 1 Bola", cost: 0, categories: { name: "Conos" } },
      },
      {
        id: "oi-2",
        order_id: "o2",
        product_id: "p-ensalada",
        quantity: 1,
        unit_price: 16000,
        status: "activo",
        modifiers: [
          { group_id: "g1", group_name: "Sabor de Helado", option_id: "opt-fresa", option_name: "Fresa", price_extra: 0 },
          { group_id: "g2", group_name: "Toppings", option_id: "opt-chispas", option_name: "Chispas", price_extra: 2000 },
        ],
        products: { id: "p-ensalada", name: "Ensalada de Frutas", cost: 0, categories: { name: "Ensaladas" } },
      },
      // Cancelado: no debe contar en el ranking
      {
        id: "oi-cancel",
        order_id: "o2",
        product_id: "p-cono",
        quantity: 5,
        unit_price: 6000,
        status: "cancelado",
        modifiers: [],
        products: { id: "p-cono", name: "Cono 1 Bola", cost: 0, categories: { name: "Conos" } },
      },
    ];

    const movements = [
      { id: "m1", movement_type: "venta_salida", total_cost: 6000, created_at: "2026-12-06T12:00:00Z", reference_order_item_id: "oi-1" },
      { id: "m2", movement_type: "venta_salida", total_cost: 5000, created_at: "2026-12-06T12:05:00Z", reference_order_item_id: "oi-2" },
    ];

    const ranking = computeSalesRanking(orderItems, movements);

    expect(ranking.totalUnitsSold).toBe(4);
    expect(ranking.products[0].productName).toBe("Cono 1 Bola");
    expect(ranking.products[0].unitsSold).toBe(3);
    expect(ranking.products[0].revenue).toBe(18000);
    expect(ranking.products[0].cost).toBe(6000);
    expect(ranking.products[0].grossProfit).toBe(12000);
    expect(ranking.products[0].marginPct).toBeCloseTo(66.67, 1);

    expect(ranking.products[1].productName).toBe("Ensalada de Frutas");
    expect(ranking.products[1].grossProfit).toBe(11000);

    // Sabores: Fresa elegido 4 veces (3 en Cono + 1 en Ensalada), Chispas 1 vez (+2000)
    expect(ranking.flavors[0].optionName).toBe("Fresa");
    expect(ranking.flavors[0].timesSelected).toBe(4);
    expect(ranking.flavors[0].sharePct).toBe(80);
    expect(ranking.flavors[1].optionName).toBe("Chispas");
    expect(ranking.flavors[1].extraRevenue).toBe(2000);
  });

  it("uses products.cost fallback for closed orders without Kardex movements (hamburger scenario)", () => {
    const orders = [
      {
        id: "o-h1",
        total_amount: 15000,
        status: "cerrado",
        inventory_deducted: false,
        created_at: "2026-12-10T12:00:00Z",
      },
      {
        id: "o-h2",
        total_amount: 15000,
        status: "cerrado",
        inventory_deducted: false,
        created_at: "2026-12-10T13:00:00Z",
      },
    ];

    const orderItems = [
      {
        id: "oi-h1",
        order_id: "o-h1",
        product_id: "p-ham",
        quantity: 1,
        unit_price: 15000,
        unit_cost: null,
        status: "activo",
        products: { id: "p-ham", name: "Hamburguesa Clásica", cost: 10000 },
      },
      {
        id: "oi-h2",
        order_id: "o-h2",
        product_id: "p-ham",
        quantity: 1,
        unit_price: 15000,
        unit_cost: null,
        status: "activo",
        products: { id: "p-ham", name: "Hamburguesa Clásica", cost: 10000 },
      },
    ];

    const report = computeProfitabilityReport(orders, [], [], {}, orderItems);

    expect(report.netSales).toBe(30000);
    expect(report.kardexNetCogs).toBe(0);
    expect(report.fallbackCogs).toBe(20000);
    expect(report.catalogFallbackCogs).toBe(20000);
    expect(report.snapshotFallbackCogs).toBe(0);
    expect(report.netCogs).toBe(20000);
    expect(report.grossProfit).toBe(10000);
    expect(report.grossMarginPct).toBeCloseTo(33.3333, 2);
    expect(report.fallbackCostedItemsCount).toBe(2);
    expect(report.uncostedItemsCount).toBe(0);
  });

  it("enforces priority hierarchy (Kardex > snapshot unit_cost > catalog cost) without double counting", () => {
    const orders = [
      {
        id: "o-mix",
        total_amount: 100000,
        status: "cerrado",
        inventory_deducted: true,
        created_at: "2026-12-11T12:00:00Z",
      },
      {
        id: "o-cancel",
        total_amount: 50000,
        status: "cancelado",
        inventory_deducted: false,
        created_at: "2026-12-11T12:30:00Z",
      },
    ];

    const orderItems = [
      // A: Kardex real (6000) debe ganar sobre unit_cost (9000) y products.cost (10000)
      {
        id: "oi-kardex",
        order_id: "o-mix",
        product_id: "p-a",
        quantity: 1,
        unit_price: 25000,
        unit_cost: 9000,
        status: "activo",
        products: { id: "p-a", name: "Producto Con Receta", cost: 10000 },
      },
      // B: Sin Kardex, con snapshot unit_cost (10000 * 2) aunque products.cost haya subido a 12500
      {
        id: "oi-snap",
        order_id: "o-mix",
        product_id: "p-b",
        quantity: 2,
        unit_price: 20000,
        unit_cost: 10000,
        status: "activo",
        products: { id: "p-b", name: "Hamburguesa Histórica", cost: 12500 },
      },
      // C: Sin Kardex y unit_cost=null, usa products.cost (8000)
      {
        id: "oi-cat",
        order_id: "o-mix",
        product_id: "p-c",
        quantity: 1,
        unit_price: 20000,
        unit_cost: null,
        status: "activo",
        products: { id: "p-c", name: "Perro Ficha", cost: 8000 },
      },
      // D: Sin Kardex, unit_cost=null y products.cost=0 -> sin costo
      {
        id: "oi-none",
        order_id: "o-mix",
        product_id: "p-d",
        quantity: 1,
        unit_price: 15000,
        unit_cost: null,
        status: "activo",
        products: { id: "p-d", name: "Adición Sin Costo", cost: 0 },
      },
      // Ítem cancelado en orden cerrada: NO debe sumarse a fallbackCogs
      {
        id: "oi-cancelled-item",
        order_id: "o-mix",
        product_id: "p-b",
        quantity: 1,
        unit_price: 20000,
        unit_cost: 10000,
        status: "cancelado",
        products: { id: "p-b", name: "Hamburguesa Histórica", cost: 12500 },
      },
      // Ítem en orden cancelada: NO debe sumarse a fallbackCogs
      {
        id: "oi-cancelled-order",
        order_id: "o-cancel",
        product_id: "p-b",
        quantity: 3,
        unit_price: 20000,
        unit_cost: 10000,
        status: "activo",
        products: { id: "p-b", name: "Hamburguesa Histórica", cost: 12500 },
      },
    ];

    const movements = [
      {
        id: "m-kardex",
        movement_type: "venta_salida",
        total_cost: 6000,
        created_at: "2026-12-11T12:00:00Z",
        reference_order_item_id: "oi-kardex",
        supply_item_id: "sup-1",
      },
    ];

    const report = computeProfitabilityReport(orders, movements, [], {}, orderItems);

    expect(report.kardexNetCogs).toBe(6000);
    expect(report.kardexRecipeCogs).toBe(6000);
    expect(report.kardexDirectCogs).toBe(0);
    expect(report.snapshotFallbackCogs).toBe(20000);
    expect(report.catalogFallbackCogs).toBe(8000);
    expect(report.fallbackCogs).toBe(28000);
    expect(report.netCogs).toBe(34000);
    expect(report.kardexCostedItemsCount).toBe(1);
    expect(report.fallbackCostedItemsCount).toBe(2);
    expect(report.uncostedItemsCount).toBe(1);
    expect(report.uncostedProductNames).toEqual(["Adición Sin Costo"]);

    const ranking = computeSalesRanking(
      orderItems.filter((oi) => oi.order_id === "o-mix"),
      movements
    );
    const byId = new Map(ranking.products.map((p) => [p.productId, p]));
    expect(byId.get("p-a")?.costSource).toBe("kardex");
    expect(byId.get("p-a")?.cost).toBe(6000);
    expect(byId.get("p-b")?.costSource).toBe("snapshot");
    expect(byId.get("p-b")?.cost).toBe(20000);
    expect(byId.get("p-c")?.costSource).toBe("estimated");
    expect(byId.get("p-c")?.cost).toBe(8000);
    expect(byId.get("p-d")?.costSource).toBe("none");
    expect(byId.get("p-d")?.cost).toBe(0);
  });
});
