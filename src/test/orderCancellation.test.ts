import { describe, it, expect } from "vitest";
import {
  isOpenOrderStatus,
  isClosedOrderStatus,
  isCancellableOrderStatus,
  canCancelOpenOrderByRole,
  canVoidClosedOrderByRole,
  canCancelOrVoidOrder,
  validateOrderCancellationReason,
  formatOrderCancellationReason,
  getCancellationReasonPresets,
} from "@/lib/orderCancellation";

describe("orderCancellation — Cancelación de órdenes en curso y anulación de ventas", () => {
  it("clasifica correctamente los estados abiertos, cerrados y cancelables", () => {
    for (const s of ["pendiente", "pendiente_online", "en_preparacion", "listo"]) {
      expect(isOpenOrderStatus(s)).toBe(true);
      expect(isClosedOrderStatus(s)).toBe(false);
      expect(isCancellableOrderStatus(s)).toBe(true);
    }

    for (const s of ["cerrado", "entregado"]) {
      expect(isOpenOrderStatus(s)).toBe(false);
      expect(isClosedOrderStatus(s)).toBe(true);
      expect(isCancellableOrderStatus(s)).toBe(true);
    }

    expect(isOpenOrderStatus("cancelado")).toBe(false);
    expect(isClosedOrderStatus("cancelado")).toBe(false);
    expect(isCancellableOrderStatus("cancelado")).toBe(false);
    expect(isCancellableOrderStatus(null)).toBe(false);
  });

  it("aplica la matriz de permisos por rol para órdenes abiertas y ventas cerradas", () => {
    // Órdenes abiertas: admin, subadmin, cajero y superadmin
    expect(canCancelOpenOrderByRole("admin", false)).toBe(true);
    expect(canCancelOpenOrderByRole("subadmin", false)).toBe(true);
    expect(canCancelOpenOrderByRole("cajero", false)).toBe(true);
    expect(canCancelOpenOrderByRole("mesero", true)).toBe(true);
    expect(canCancelOpenOrderByRole("domiciliario", false)).toBe(false);
    expect(canCancelOpenOrderByRole("mesero", false)).toBe(false);
    expect(canCancelOpenOrderByRole("cocina", false)).toBe(false);
    expect(canCancelOpenOrderByRole(null, false)).toBe(false);

    // Ventas cerradas: solo admin, subadmin y superadmin
    expect(canVoidClosedOrderByRole("admin", false)).toBe(true);
    expect(canVoidClosedOrderByRole("subadmin", false)).toBe(true);
    expect(canVoidClosedOrderByRole("cajero", false)).toBe(false);
    expect(canVoidClosedOrderByRole("cajero", true)).toBe(true);
    expect(canVoidClosedOrderByRole("domiciliario", false)).toBe(false);
    expect(canVoidClosedOrderByRole("mesero", false)).toBe(false);
    expect(canVoidClosedOrderByRole("cocina", false)).toBe(false);

    // Combinado con estado
    expect(
      canCancelOrVoidOrder({ status: "en_preparacion", role: "cajero", isSuperadmin: false })
    ).toBe(true);
    expect(
      canCancelOrVoidOrder({ status: "cerrado", role: "cajero", isSuperadmin: false })
    ).toBe(false);
    expect(
      canCancelOrVoidOrder({ status: "cerrado", role: "admin", isSuperadmin: false })
    ).toBe(true);
    expect(
      canCancelOrVoidOrder({ status: "cancelado", role: "admin", isSuperadmin: true })
    ).toBe(false);
    expect(
      canCancelOrVoidOrder({ status: "pendiente", role: "domiciliario", isSuperadmin: false })
    ).toBe(false);
  });

  it("valida y formatea correctamente el motivo de cancelación", () => {
    expect(validateOrderCancellationReason("").valid).toBe(false);
    expect(validateOrderCancellationReason("  ab ").valid).toBe(false);

    const ok = validateOrderCancellationReason("  Cliente canceló  ");
    expect(ok.valid).toBe(true);
    expect(ok.cleanReason).toBe("Cliente canceló");

    expect(
      formatOrderCancellationReason("Cliente canceló", {
        isOpenOrder: true,
        wasPrepared: true,
      })
    ).toBe("[Merma / Preparado] Cliente canceló");

    expect(
      formatOrderCancellationReason("Cliente canceló", {
        isOpenOrder: true,
        wasPrepared: false,
      })
    ).toBe("Cliente canceló");

    expect(
      formatOrderCancellationReason("Devolución", {
        isOpenOrder: false,
        wasPrepared: true,
      })
    ).toBe("Devolución");
  });

  it("devuelve motivos rápidos acordes al tipo de orden y estado", () => {
    expect(getCancellationReasonPresets("domicilio", true)).toContain(
      "Cancelado por el cliente"
    );
    expect(getCancellationReasonPresets("domicilio", true)).toContain(
      "Cliente no respondió / dirección errada"
    );
    expect(getCancellationReasonPresets("mesa", true)).toContain(
      "Error al tomar el pedido"
    );
    expect(getCancellationReasonPresets("domicilio", false)).toContain(
      "Devolución del cliente"
    );
  });
});
