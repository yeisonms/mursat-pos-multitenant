import { describe, it, expect } from "vitest";
import { buildSalesExportData } from "@/lib/salesExport";
import type { Order } from "@/types/database";

describe("salesExport Excel builder", () => {
  it("builds accurate summary totals, payment breakdown, and detail rows", () => {
    const orders: Order[] = [
      {
        id: "o1",
        order_number: 1,
        table_id: "t1",
        waiter_id: "u1",
        customer_id: null,
        client_name: "Ana",
        general_notes: null,
        status: "cerrado",
        type: "mesa",
        total_amount: 18000,
        tip_amount: 2000,
        diner_count: 2,
        created_at: "2026-12-06T15:00:00Z",
        closed_at: "2026-12-06T15:30:00Z",
        invoice_status: "no_facturado",
        payment_method: "Efectivo",
        delivery_address: null,
        delivery_phone: null,
        delivery_fee: 0,
        rejection_reason: null,
        estimated_time: null,
      },
      {
        id: "o2",
        order_number: 2,
        table_id: null,
        waiter_id: "u2",
        customer_id: null,
        client_name: "Carlos",
        general_notes: null,
        status: "cerrado",
        type: "domicilio",
        total_amount: 25000,
        tip_amount: 0,
        diner_count: 1,
        created_at: "2026-12-06T16:00:00Z",
        closed_at: "2026-12-06T16:25:00Z",
        invoice_status: "no_facturado",
        payment_method: "Nequi",
        delivery_address: "Calle 10",
        delivery_phone: "3001234567",
        delivery_fee: 4000,
        rejection_reason: null,
        estimated_time: 30,
      },
    ];

    const data = buildSalesExportData({
      orders,
      profileMap: { u1: "Laura", u2: "Mateo" },
      tableMap: { t1: "Mesa 1" },
      periodLabel: "2026-12-06",
    });

    expect(data.totals.totalMoney).toBe(43000);
    expect(data.totals.efectivo).toBe(18000);
    expect(data.totals.transferencia).toBe(25000);
    expect(data.totals.credito).toBe(0);
    // Header + 2 detail rows
    expect(data.detailRows).toHaveLength(3);
    expect(data.detailRows[1][0]).toBe(1);
    expect(data.detailRows[1][5]).toBe("Mesa 1");
    expect(data.detailRows[1][7]).toBe("Laura");
    expect(data.detailRows[2][4]).toBe("Domicilio");
    expect(data.detailRows[2][12]).toBe(25000);
  });
});
