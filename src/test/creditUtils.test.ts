import { describe, it, expect } from "vitest";
import {
  extractCreditAmountFromSplits,
  computeCustomerCreditSummaries,
  buildCreditReminderWhatsAppUrl,
} from "@/lib/creditUtils";
import {
  formatWhatsAppPhone,
  buildDriverOnWayWhatsAppUrl,
} from "@/lib/deliveryUtils";
import { formatCustomerDeleteError } from "@/hooks/useCustomers";
import type { CreditTransaction, Customer } from "@/types/database";

describe("creditUtils & WhatsApp helpers (multi-tenant white-label)", () => {
  it("extracts credit amount accurately from single and mixed payments", () => {
    // Pago único en crédito
    expect(extractCreditAmountFromSplits(undefined, "Crédito", 48000)).toBe(48000);
    expect(extractCreditAmountFromSplits(undefined, "Fiado", 32000)).toBe(32000);
    expect(extractCreditAmountFromSplits(undefined, "Efectivo", 48000)).toBe(0);

    // Pago mixto (efectivo + crédito)
    expect(
      extractCreditAmountFromSplits(
        [
          { method: "Efectivo", amount: 20000 },
          { method: "Crédito", amount: 35000 },
        ],
        "Efectivo",
        55000
      )
    ).toBe(35000);
  });

  it("computes customer credit balances, debtor ordering and daily KPIs", () => {
    const customers: Customer[] = [
      { id: "c1", name: "Ana Gómez", phone: "3001234567", address: "Calle 10 #5-20", notes: null },
      { id: "c2", name: "Carlos Ruiz", phone: "3109876543", address: null, notes: null },
    ];

    const transactions: CreditTransaction[] = [
      {
        id: "t1",
        customer_id: "c1",
        order_id: "o1",
        payment_id: null,
        cash_register_id: null,
        type: "charge",
        amount: 50000,
        payment_method: "Crédito",
        notes: "Pedido #101",
        transaction_date: "2026-12-08T15:00:00.000Z",
        created_by: null,
        created_at: "2026-12-08T15:00:00.000Z",
        updated_at: "2026-12-08T15:00:00.000Z",
      },
      {
        id: "t2",
        customer_id: "c1",
        order_id: null,
        payment_id: "pay-1",
        cash_register_id: "reg-1",
        type: "payment",
        amount: 20000,
        payment_method: "Efectivo",
        notes: "Abono parcial",
        transaction_date: "2026-12-08T16:00:00.000Z",
        created_by: null,
        created_at: "2026-12-08T16:00:00.000Z",
        updated_at: "2026-12-08T16:00:00.000Z",
      },
      {
        id: "t3",
        customer_id: "c2",
        order_id: "o2",
        payment_id: null,
        cash_register_id: null,
        type: "charge",
        amount: 80000,
        payment_method: "Crédito",
        notes: "Pedido #102",
        transaction_date: "2026-12-07T18:00:00.000Z",
        created_by: null,
        created_at: "2026-12-07T18:00:00.000Z",
        updated_at: "2026-12-07T18:00:00.000Z",
      },
    ];

    const refDate = new Date("2026-12-08T17:00:00.000Z");
    const { summaries, kpis } = computeCustomerCreditSummaries(customers, transactions, refDate);

    // Carlos debe $80.000 y Ana debe $30.000 -> Carlos aparece primero
    expect(summaries).toHaveLength(2);
    expect(summaries[0].customer.id).toBe("c2");
    expect(summaries[0].balance).toBe(80000);
    expect(summaries[1].customer.id).toBe("c1");
    expect(summaries[1].balance).toBe(30000);

    expect(kpis.totalReceivable).toBe(110000);
    expect(kpis.debtorsCount).toBe(2);
    expect(kpis.todayCharges).toBe(50000);
    expect(kpis.todayPayments).toBe(20000);
  });

  it("formats Colombian WhatsApp phones and generates 100% white-label collection & delivery links", () => {
    expect(formatWhatsAppPhone("300 123 4567")).toBe("573001234567");
    expect(formatWhatsAppPhone("+57 315-999-8877")).toBe("573159998877");
    expect(formatWhatsAppPhone("123")).toBeNull();

    const reminderUrl = buildCreditReminderWhatsAppUrl({
      phone: "300 123 4567",
      customerName: "Ana Gómez",
      balance: 30000,
      restaurantName: "Heladería Polar",
      recentCharges: [
        {
          transaction_date: "2026-12-08T15:00:00.000Z",
          amount: 50000,
          orderNumber: 101,
        },
      ],
    });

    expect(reminderUrl).not.toBeNull();
    expect(reminderUrl).toContain("https://wa.me/573001234567?text=");
    const decodedReminder = decodeURIComponent(reminderUrl!);
    expect(decodedReminder).toContain("Heladería Polar");
    expect(decodedReminder).not.toContain("Sinvergüencería");
    expect(decodedReminder).not.toContain("Tueta");
    expect(decodedReminder).toContain("Pedido #101");

    const onWayUrl = buildDriverOnWayWhatsAppUrl({
      phone: "3109876543",
      orderNumber: 45,
      clientName: "Carlos Ruiz",
      deliveryAddress: "Cra 15 #22-10",
      totalAmount: 42000,
      restaurantName: "Aura Café",
      items: [{ quantity: 2, product_name: "Capuchino" }],
    });
    expect(onWayUrl).not.toBeNull();
    const decodedOnWay = decodeURIComponent(onWayUrl!);
    expect(decodedOnWay).toContain("Aura Café");
    expect(decodedOnWay).toContain("Pedido #45");
    expect(decodedOnWay).toContain("Cra 15 #22-10");
    expect(decodedOnWay).toContain("2x Capuchino");
  });

  it("translates PostgreSQL foreign key violation on credit_transactions into a user-friendly Spanish message", () => {
    const formatted = formatCustomerDeleteError({
      code: "23503",
      message:
        'update or delete on table "customers" violates foreign key constraint "credit_transactions_customer_id_fkey" on table "credit_transactions"',
    });
    expect(formatted.isCreditConstraint).toBe(true);
    expect(formatted.title).toContain("no se puede eliminar");
    expect(formatted.description).toContain("créditos o abonos");
    expect(formatted.description).not.toContain("foreign key constraint");
  });
});
