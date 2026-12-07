import { describe, it, expect } from "vitest";
import {
  computeCashRegisterBreakdown,
  computeCashDifference,
} from "@/lib/cashRegister";

describe("cash register breakdown (Efectivo vs Transferencias/Crédito)", () => {
  it("separates cash sales from transfers and credit when computing expected cash in drawer", () => {
    const register = {
      id: "reg-1",
      start_amount: 100000,
      total_sold: 185000,
      total_withdrawn: 15000,
    };

    const payments = [
      { id: "p1", cash_register_id: "reg-1", amount: 50000, method: "Efectivo" },
      { id: "p2", cash_register_id: "reg-1", amount: 80000, method: "Transferencia" },
      { id: "p3", cash_register_id: "reg-1", amount: 35000, method: "Nequi" },
      { id: "p4", cash_register_id: "reg-1", amount: 20000, method: "Crédito" },
      // Pago de otra caja: debe ignorarse
      { id: "p5", cash_register_id: "reg-other", amount: 999000, method: "Efectivo" },
    ];

    const expenses = [
      { id: "e1", cash_register_id: "reg-1", amount: 15000, payment_method: "Efectivo" },
    ];

    const b = computeCashRegisterBreakdown(register, payments, expenses);

    expect(b.cashSales).toBe(50000);
    expect(b.transferSales).toBe(115000); // 80k + 35k
    expect(b.creditSales).toBe(20000);
    expect(b.nonCashSales).toBe(135000);
    expect(b.totalSales).toBe(185000);
    expect(b.cashExpenses).toBe(15000);

    // Efectivo esperado en gaveta = 100,000 (base) + 50,000 (efectivo) - 15,000 (egreso efectivo) = 135,000
    // ¡NO 100,000 + 185,000 - 15,000 = 270,000!
    expect(b.expectedCashInDrawer).toBe(135000);

    // Si el cajero cuenta exactamente $135,000 en billetes, la diferencia es $0 (cuadrado!)
    expect(computeCashDifference(135000, b.expectedCashInDrawer)).toBe(0);
    // Si cuenta $130,000, falta $5,000
    expect(computeCashDifference(130000, b.expectedCashInDrawer)).toBe(-5000);
  });

  it("ignores non-cash expenses when computing physical cash in drawer", () => {
    const register = {
      id: "reg-2",
      start_amount: 50000,
      total_sold: 40000,
      total_withdrawn: 30000,
    };

    const payments = [
      { id: "p1", cash_register_id: "reg-2", amount: 40000, method: "Efectivo" },
    ];

    const expenses = [
      { id: "e1", cash_register_id: "reg-2", amount: 10000, payment_method: "Efectivo" },
      { id: "e2", cash_register_id: "reg-2", amount: 20000, payment_method: "Transferencia" },
    ];

    const b = computeCashRegisterBreakdown(register, payments, expenses);
    expect(b.cashExpenses).toBe(10000);
    expect(b.nonCashExpenses).toBe(20000);
    expect(b.expectedCashInDrawer).toBe(80000); // 50k + 40k - 10k
  });

  it("falls back cleanly to register totals when legacy register has no payment rows", () => {
    const register = {
      id: "reg-legacy",
      start_amount: 100000,
      total_sold: 60000,
      total_withdrawn: 10000,
    };

    const b = computeCashRegisterBreakdown(register, [], []);
    expect(b.hasPaymentDetails).toBe(false);
    expect(b.cashSales).toBe(60000);
    expect(b.expectedCashInDrawer).toBe(150000);
  });
});
