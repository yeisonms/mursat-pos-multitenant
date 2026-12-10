import { describe, it, expect, beforeEach } from "vitest";
import {
  buildReceiptPayload,
  getReceiptOutputMode,
  isLocalPrintListenerEnabled,
  isReceiptPrintJob,
  setReceiptOutputMode,
} from "@/lib/printService";
import { DEFAULT_TENANT_MODULES } from "@/types/database";
import { getRecommendedModulesForPlan } from "@/lib/themes";
import {
  buildBarcodeLabelsHtml,
  loadBarcodeLabelPreferences,
  saveBarcodeLabelPreferences,
} from "@/lib/barcodeLabels";

describe("printService — Recibos de venta 80mm y reutilización de cola print_jobs", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("mantiene auto_impresion_recibo apagado por defecto para evitar ventanas emergentes no deseadas", () => {
    expect(DEFAULT_TENANT_MODULES.auto_impresion_recibo).toBe(false);
    expect(getRecommendedModulesForPlan("emprendedor", "retail").auto_impresion_recibo).toBe(false);
    expect(getRecommendedModulesForPlan("pro", "heladeria").auto_impresion_recibo).toBe(false);
    expect(getRecommendedModulesForPlan("empresarial", "retail").auto_impresion_recibo).toBe(false);
  });

  it("persiste la salida de recibos aislada por tenant_id y detecta el PrintListener local", () => {
    expect(getReceiptOutputMode("tenant-a")).toBe("auto");

    setReceiptOutputMode("tenant-a", "thermal_queue");
    setReceiptOutputMode("tenant-b", "browser");

    expect(getReceiptOutputMode("tenant-a")).toBe("thermal_queue");
    expect(getReceiptOutputMode("tenant-b")).toBe("browser");

    expect(isLocalPrintListenerEnabled("tenant-a")).toBe(false);
    window.localStorage.setItem("mursat_print_mode_tenant-a", "enabled");
    expect(isLocalPrintListenerEnabled("tenant-a")).toBe(true);
    expect(isLocalPrintListenerEnabled("tenant-b")).toBe(false);
  });

  it("distingue trabajos de recibo (kind: 'receipt') de comandas tradicionales", () => {
    expect(
      isReceiptPrintJob({
        kind: "receipt",
        receipt: {
          restaurantName: "Aura Cosméticos",
          nit: "901.789.321-5",
          address: "Local 108",
          phone: "3107778899",
          taxRegime: "No responsable de IVA",
          posResolution: "",
          slogan: "",
          footerMessage: "Gracias",
          tableName: "CAJA",
          orderNumber: 15,
          waiterName: "Caja",
          items: [{ name: "Protector Solar", quantity: 1, unit_price: 52000 }],
          tipPercentage: 0,
          isPaidReceipt: true,
        },
      })
    ).toBe(true);

    expect(
      isReceiptPrintJob({
        items: [],
        orderLabel: "MESA #3",
      })
    ).toBe(false);
  });

  it("genera payload ESC/POS de recibo con descuento, pagos mixtos y cambio", () => {
    const bytes = buildReceiptPayload({
      restaurantName: "Aura Cosméticos",
      nit: "901.789.321-5",
      address: "Centro Comercial Plaza Central",
      phone: "3107778899",
      taxRegime: "No responsable de IVA",
      posResolution: "",
      slogan: "Belleza auténtica",
      footerMessage: "Gracias por tu compra",
      tableName: "CAJA",
      orderNumber: 15,
      waiterName: "admin@aura.com",
      clientName: "Daniela Castro",
      paymentMethod: "Efectivo + Nequi",
      items: [{ name: "Protector Solar SPF50", quantity: 1, unit_price: 52000 }],
      tipPercentage: 0,
      discountAmount: 2000,
      discountLabel: "$2.000",
      paymentSplits: [
        { method: "Efectivo", amount: 30000 },
        { method: "Nequi", amount: 20000 },
      ],
      cashReceived: 30000,
      changeAmount: 0,
      isPaidReceipt: true,
    });

    const text = new TextDecoder().decode(bytes);
    expect(text).toContain("Aura Cosmeticos");
    expect(text).toContain("RECIBO DE VENTA #15");
    expect(text).toContain("CLIENTE: Daniela Castro");
    expect(text).toContain("DESCUENTO");
    expect(text).toContain("TOTAL: $ 50.000");
    expect(text).toContain("Nequi: $ 20.000");
  });
});

describe("barcodeLabels — Etiquetas 50x25, 32x25, 80mm y switches de visibilidad", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("evita solapamiento con flex-shrink:0, margin:0 y respeta los switches de nombre/precio/SKU", () => {
    const htmlWithAll = buildBarcodeLabelsHtml({
      businessName: "Aura Cosméticos",
      productName: "Agua Micelar Bifásica 400ml",
      code: "7702004003584",
      price: 29000,
      sku: "COS-SKN-02",
      quantity: 2,
      format: "thermal_50x25",
      showBusinessName: true,
      showPrice: true,
      showSku: true,
    });
    expect(htmlWithAll).toContain("size: 50mm 25mm");
    expect(htmlWithAll).toContain("margin: 0;");
    expect(htmlWithAll).toContain("flex-shrink: 0;");
    expect(htmlWithAll).toContain("Aura Cosméticos");
    expect(htmlWithAll).toContain("$29.000");
    expect(htmlWithAll).toContain("COS-SKN-02");

    const htmlMinimal = buildBarcodeLabelsHtml({
      businessName: "Aura Cosméticos",
      productName: "Agua Micelar Bifásica 400ml",
      code: "7702004003584",
      price: 29000,
      sku: "COS-SKN-02",
      quantity: 1,
      format: "thermal_80mm",
      showBusinessName: false,
      showPrice: false,
      showSku: false,
    });
    expect(htmlMinimal).toContain("size: 80mm auto");
    expect(htmlMinimal).not.toContain('<div class="biz">');
    expect(htmlMinimal).not.toContain('<div class="price">');
    expect(htmlMinimal).not.toContain("COS-SKN-02");
  });

  it("persiste preferencias de etiquetas por tenant_id", () => {
    saveBarcodeLabelPreferences("t-aura", {
      format: "thermal_32x25",
      showBusinessName: false,
      showPrice: true,
      showSku: true,
    });
    const loaded = loadBarcodeLabelPreferences("t-aura");
    expect(loaded).toEqual({
      format: "thermal_32x25",
      showBusinessName: false,
      showPrice: true,
      showSku: true,
    });
  });
});
