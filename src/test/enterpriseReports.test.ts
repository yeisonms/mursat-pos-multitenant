import { describe, it, expect } from "vitest";
import {
  computeVoidAuditSummary,
  computeProductInventoryValuation,
  computeCashierShiftComparison,
} from "@/lib/enterpriseReports";
import { getRecommendedModulesForPlan } from "@/lib/themes";
import type { CashRegisterBreakdown, CashRegisterRecord } from "@/lib/cashRegister";
import { DEFAULT_TENANT_MODULES, type Order, type Product } from "@/types/database";

function makeOrder(overrides: Partial<Order>): Order {
  return {
    id: "ord-1",
    order_number: 100,
    table_id: null,
    waiter_id: null,
    customer_id: null,
    client_name: null,
    general_notes: null,
    status: "cerrado",
    type: "recoger",
    total_amount: 50000,
    tip_amount: 0,
    diner_count: 1,
    created_at: "2026-12-10T15:00:00.000Z",
    closed_at: "2026-12-10T15:05:00.000Z",
    invoice_status: null,
    payment_method: "Efectivo",
    delivery_address: null,
    delivery_phone: null,
    delivery_fee: 0,
    rejection_reason: null,
    estimated_time: null,
    ...overrides,
  };
}

function makeProduct(overrides: Partial<Product>): Product {
  return {
    id: "prod-1",
    name: "Producto Demo",
    description: null,
    sku: "SKU-1",
    barcode: null,
    price: 20000,
    cost: 10000,
    category_id: null,
    image_url: null,
    is_available: true,
    is_tax_included: true,
    is_favorite: false,
    is_visible_online: true,
    track_inventory: true,
    inventory_mode: "direct",
    stock_quantity: 5,
    min_stock: 2,
    ...overrides,
  };
}

describe("enterpriseReports — Plan Empresarial ($159.900)", () => {
  it("calcula auditoría de anulaciones con tasa %, responsables, canales y motivos", () => {
    const orders: Order[] = [
      makeOrder({ id: "o1", order_number: 101, status: "cerrado", total_amount: 40000 }),
      makeOrder({
        id: "o2",
        order_number: 102,
        status: "cancelado",
        type: "recoger",
        waiter_id: "u-ana",
        total_amount: 32000,
        rejection_reason: "Error en digitación",
        created_at: "2026-12-10T16:00:00.000Z",
      }),
      makeOrder({
        id: "o3",
        order_number: 103,
        status: "cancelado",
        type: "domicilio",
        delivery_person_id: "u-luis",
        total_amount: 48000,
        rejection_reason: "Error en digitación",
        created_at: "2026-12-10T17:00:00.000Z",
      }),
      makeOrder({
        id: "o4",
        order_number: 104,
        status: "cancelado",
        type: "mesa",
        waiter_id: null,
        total_amount: 20000,
        rejection_reason: "   ",
        created_at: "2026-12-10T14:00:00.000Z",
      }),
    ];

    const profiles = { "u-ana": "Ana Gómez", "u-luis": "Luis Pérez" };
    const summary = computeVoidAuditSummary(orders, profiles);

    expect(summary.totalOrdersCount).toBe(4);
    expect(summary.voidCount).toBe(3);
    expect(summary.voidRatePercent).toBeCloseTo(75, 1);
    expect(summary.totalVoidedAmount).toBe(100000);
    // Ordenado cronológicamente descendente
    expect(summary.cancelledOrders.map((o) => o.order_number)).toEqual([103, 102, 104]);

    // Motivo principal y fallback
    expect(summary.byReason[0]).toEqual({
      reason: "Error en digitación",
      count: 2,
      amount: 80000,
    });
    expect(summary.byReason[1]).toEqual({
      reason: "Sin motivo registrado",
      count: 1,
      amount: 20000,
    });

    // Canales y responsables
    expect(summary.byChannel[0].channel).toBe("domicilio");
    expect(summary.byResponsible[0]).toEqual({
      id: "u-luis",
      name: "Luis Pérez",
      count: 1,
      amount: 48000,
    });
    expect(summary.byResponsible.find((r) => r.id === "sin_asignar")?.name).toBe(
      "Sin responsable"
    );
  });

  it("calcula valorización total de inventario directo (CPP vs venta), omite recetas y detecta stock negativo/sin costo", () => {
    const products: Product[] = [
      makeProduct({
        id: "d1",
        name: "Protector Solar",
        inventory_mode: "direct",
        stock_quantity: 10,
        cost: 25000,
        price: 50000,
      }),
      makeProduct({
        id: "d2",
        name: "Labial Sin Costo",
        inventory_mode: "direct",
        stock_quantity: 4,
        cost: 0,
        price: 20000,
      }),
      makeProduct({
        id: "d3",
        name: "Brocha Negativa",
        inventory_mode: "direct",
        stock_quantity: -3,
        cost: 15000,
        price: 30000,
      }),
      makeProduct({
        id: "r1",
        name: "Copa Helado (Receta)",
        inventory_mode: "recipe",
        stock_quantity: 99,
        cost: 5000,
        price: 16000,
      }),
      makeProduct({
        id: "n1",
        name: "Servicio Domicilio",
        inventory_mode: "none",
        track_inventory: false,
        stock_quantity: 50,
        cost: 0,
        price: 5000,
      }),
    ];

    const val = computeProductInventoryValuation(products);

    // Solo los 3 productos de inventario directo
    expect(val.trackedProductsCount).toBe(3);
    // Stock negativo se acota a 0 para no restar valor físico
    expect(val.totalUnits).toBe(14);
    expect(val.totalCostValue).toBe(250000);
    expect(val.totalRetailValue).toBe(580000);
    expect(val.projectedProfit).toBe(330000);
    expect(val.projectedMarginPercent).toBeCloseTo((330000 / 580000) * 100, 1);
    expect(val.missingCostCount).toBe(1);
    expect(val.outOfStockCount).toBe(1);
    expect(val.rows[0].productId).toBe("d1");
  });

  it("agrupa comparativo de arqueos por cajero con ventas, egresos, promedio y faltantes", () => {
    const registers: CashRegisterRecord[] = [
      {
        id: "reg-1",
        opened_at: "2026-12-09T08:00:00.000Z",
        closed_at: "2026-12-09T16:00:00.000Z",
        opened_by: "u-ana",
        start_amount: 100000,
        end_amount: 395000,
        total_sold: 300000,
        total_withdrawn: 0,
        difference: -5000,
        status: "closed",
      },
      {
        id: "reg-2",
        opened_at: "2026-12-10T08:00:00.000Z",
        closed_at: "2026-12-10T16:00:00.000Z",
        opened_by: "u-ana",
        start_amount: 100000,
        end_amount: 502000,
        total_sold: 400000,
        total_withdrawn: 20000,
        difference: 2000,
        status: "closed",
      },
      {
        id: "reg-3",
        opened_at: "2026-12-10T16:00:00.000Z",
        closed_at: null,
        opened_by: "u-luis",
        start_amount: 100000,
        end_amount: null,
        total_sold: 900000,
        total_withdrawn: 50000,
        difference: null,
        status: "open",
      },
    ];

    const mkBreakdown = (
      cashSales: number,
      nonCashSales: number,
      totalExpenses: number
    ): CashRegisterBreakdown => ({
      startAmount: 100000,
      cashSales,
      creditPaymentCash: 0,
      transferSales: nonCashSales,
      creditPaymentTransfer: 0,
      totalTransfersReceived: nonCashSales,
      totalCreditPayments: 0,
      creditSales: 0,
      nonCashSales,
      totalSales: cashSales + nonCashSales,
      cashExpenses: totalExpenses,
      nonCashExpenses: 0,
      totalExpenses,
      expectedCashInDrawer: 100000 + cashSales - totalExpenses,
      paymentsByMethod: [],
      hasPaymentDetails: true,
    });

    const breakdownById = new Map<string, CashRegisterBreakdown>([
      ["reg-1", mkBreakdown(200000, 100000, 0)],
      ["reg-2", mkBreakdown(300000, 100000, 20000)],
      ["reg-3", mkBreakdown(600000, 300000, 50000)],
    ]);

    const cmp = computeCashierShiftComparison(registers, breakdownById, {
      "u-ana": "Ana Gómez",
      "u-luis": "Luis Pérez",
    });

    expect(cmp.totalShifts).toBe(3);
    expect(cmp.totalSales).toBe(1600000);
    expect(cmp.totalNetDifference).toBe(-3000);
    expect(cmp.totalShortagesCount).toBe(1);

    // Ordenado por ventas descendente: Luis (900k) luego Ana (700k)
    expect(cmp.rows[0].cashierName).toBe("Luis Pérez");
    expect(cmp.rows[0].shiftsCount).toBe(1);
    expect(cmp.rows[0].closedShiftsCount).toBe(0);
    expect(cmp.rows[0].netDifference).toBe(0);

    expect(cmp.rows[1]).toMatchObject({
      cashierName: "Ana Gómez",
      shiftsCount: 2,
      closedShiftsCount: 2,
      totalSales: 700000,
      cashSales: 500000,
      nonCashSales: 200000,
      totalExpenses: 20000,
      netDifference: -3000,
      shortagesCount: 1,
      avgSalesPerShift: 350000,
    });
  });

  it("mantiene usa_control_empresarial apagado en Esencial y Pro, y encendido solo en Empresarial", () => {
    expect(DEFAULT_TENANT_MODULES.usa_control_empresarial).toBe(false);
    expect(getRecommendedModulesForPlan("emprendedor", "retail").usa_control_empresarial).toBe(false);
    expect(getRecommendedModulesForPlan("pro", "retail").usa_control_empresarial).toBe(false);
    expect(getRecommendedModulesForPlan("pro", "heladeria").usa_control_empresarial).toBe(false);
    expect(getRecommendedModulesForPlan("empresarial", "retail").usa_control_empresarial).toBe(true);
    expect(getRecommendedModulesForPlan("empresarial", "restaurante").usa_control_empresarial).toBe(true);
  });
});
