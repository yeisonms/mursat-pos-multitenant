import { describe, it, expect, beforeEach } from "vitest";
import {
  buildReceiptPayload,
  buildTestEscPosPayload,
  buildTicketPayload,
  getReceiptOutputMode,
  getReceiptPaperWidth,
  isLocalPrintListenerEnabled,
  isReceiptPrintJob,
  normalizeConnectionType,
  setReceiptOutputMode,
  setReceiptPaperWidth,
} from "@/lib/printService";
import {
  buildComandaBrowserHtml,
  buildReceiptOptionsBrowserHtml,
  buildThermalPrintDocumentHtml,
} from "@/lib/printableSummary";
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

  it("persiste paper_width aislado por tenant_id y respeta tenantSettings como fallback", () => {
    expect(getReceiptPaperWidth("tenant-x")).toBe("80mm");
    expect(getReceiptPaperWidth("tenant-x", { paper_width: "58mm" })).toBe("58mm");

    setReceiptPaperWidth("tenant-x", "58mm");
    setReceiptPaperWidth("tenant-y", "80mm");

    expect(getReceiptPaperWidth("tenant-x", { paper_width: "80mm" })).toBe("58mm");
    expect(getReceiptPaperWidth("tenant-y", { paper_width: "58mm" })).toBe("80mm");
  });

  it("ajusta el HTML/CSS de impresión web para 58mm y 80mm y controla el script de auto-impresión", () => {
    const html58 = buildThermalPrintDocumentHtml("Venta #10", "<div>Hola</div>", "58mm");
    expect(html58).toContain("size: 58mm auto");
    expect(html58).toContain("width: 48mm");
    expect(html58).toContain("max-width: 190px");
    expect(html58).toContain("window.onafterprint");
    expect(html58).toContain("window.print()");

    const htmlIframe = buildThermalPrintDocumentHtml("Venta #10", "<div>Hola</div>", "58mm", false);
    expect(htmlIframe).not.toContain("window.print()");
    expect(htmlIframe).not.toContain("window.onafterprint");

    const html80 = buildThermalPrintDocumentHtml("Venta #10", "<div>Hola</div>", "80mm");
    expect(html80).toContain("size: 80mm auto");
    expect(html80).toContain("max-width: 300px");
  });

  it("soporta usb_windows en normalizeConnectionType y renderiza comandas/recibos HTML para usb_browser", () => {
    expect(normalizeConnectionType("usb_windows")).toBe("usb_windows");
    expect(normalizeConnectionType("usb_browser")).toBe("usb_browser");
    expect(normalizeConnectionType("bluetooth_rawbt")).toBe("bluetooth_rawbt");
    expect(normalizeConnectionType("unknown")).toBe("network");

    const comandaHtml = buildComandaBrowserHtml({
      orderLabel: "MESA #4",
      printerName: "Cocina Caliente",
      clientName: "Carlos Perez",
      waiterName: "Sofia",
      orderType: "domicilio",
      deliveryAddress: "Calle 10 # 20-30",
      deliveryPhone: "3001234567",
      generalNotes: "Entregar en porteria",
      totalAmount: 48000,
      paperWidth: "58mm",
      items: [
        {
          product_name: "Hamburguesa Especial",
          quantity: 2,
          notes: "Sin cebolla",
          modifiers: [{ option_name: "Queso cheddar" }],
        },
      ],
    });
    expect(comandaHtml).toContain("MESA #4");
    expect(comandaHtml).toContain("COCINA CALIENTE");
    expect(comandaHtml).toContain("2x Hamburguesa Especial");
    expect(comandaHtml).toContain("QUESO CHEDDAR");
    expect(comandaHtml).toContain("SIN CEBOLLA");
    expect(comandaHtml).toContain("Calle 10 # 20-30");
    expect(comandaHtml).toContain("TOTAL COBRAR:");

    const receiptHtml = buildReceiptOptionsBrowserHtml({
      restaurantName: "Los 2 Krnales",
      nit: "900.123.456-7",
      tableName: "CAJA",
      orderNumber: 88,
      waiterName: "Caja",
      clientName: "Ana Gomez",
      paymentMethod: "Efectivo + Nequi",
      items: [{ name: "Tacos al Pastor", quantity: 3, unit_price: 15000 }],
      tipPercentage: 0,
      discountAmount: 5000,
      discountLabel: "Promo",
      paymentSplits: [
        { method: "Efectivo", amount: 25000 },
        { method: "Nequi", amount: 15000 },
      ],
      cashReceived: 30000,
      changeAmount: 5000,
      isPaidReceipt: true,
      paperWidth: "58mm",
    });
    expect(receiptHtml).toContain("LOS 2 KRNALES");
    expect(receiptHtml).toContain("Recibo de Venta #88");
    expect(receiptHtml).toContain("Tacos al Pastor");
    expect(receiptHtml).toContain("Descuento (Promo):");
    expect(receiptHtml).toContain("Nequi");
    expect(receiptHtml).toContain("Cambio:");
  });

  it("en ESC/POS 58mm ninguna línea supera 32 caracteres y omite el corte automático por defecto", () => {
    const stripEscPos = (bytes: Uint8Array): string[] => {
      const cleaned: number[] = [];
      for (let i = 0; i < bytes.length; i++) {
        const b = bytes[i];
        if (b === 0x1b) {
          // ESC @ (2 bytes) vs ESC E/a/M n (3 bytes)
          i += bytes[i + 1] === 0x40 ? 1 : 2;
          continue;
        }
        if (b === 0x1d) {
          // GS ! n / GS V n (3 bytes)
          i += 2;
          continue;
        }
        cleaned.push(b);
      }
      return new TextDecoder().decode(new Uint8Array(cleaned)).split("\n");
    };

    const containsCutCommand = (bytes: Uint8Array) => {
      for (let i = 0; i < bytes.length - 2; i++) {
        if (bytes[i] === 0x1d && bytes[i + 1] === 0x56 && bytes[i + 2] === 0x00) {
          return true;
        }
      }
      return false;
    };

    const bytes58 = buildReceiptPayload({
      restaurantName: "Super Tienda Minimercado La Esquina Dorada",
      nit: "901.123.456-7",
      address: "Calle 123 # 45-67 Local 108 Centro Comercial",
      phone: "3109998877",
      taxRegime: "Responsable de IVA - Regimen Comun",
      posResolution: "Res DIAN 18764000012345 del 01/01/2026",
      slogan: "Los mejores precios de toda la ciudad siempre",
      footerMessage: "Gracias por preferirnos y volver pronto",
      tableName: "CAJA PRINCIPAL",
      orderNumber: 1204,
      waiterName: "cajera.principal@tienda.com",
      clientName: "Maria Fernanda Rodriguez",
      paymentMethod: "Efectivo + Transferencia",
      items: [
        { name: "Aceite de Oliva Extra Virgen 1000ml", quantity: 12, unit_price: 45000 },
        { name: "Paquete Galletas Surtidas Familiar", quantity: 5, unit_price: 250000 },
      ],
      tipPercentage: 0,
      discountAmount: 15000,
      discountLabel: "Promo Cliente",
      cashReceived: 2000000,
      changeAmount: 225000,
      isPaidReceipt: true,
      paperWidth: "58mm",
    });

    const lines58 = stripEscPos(bytes58);
    for (const line of lines58) {
      expect(line.length).toBeLessThanOrEqual(32);
    }
    expect(containsCutCommand(bytes58)).toBe(false);

    const bytes80 = buildReceiptPayload({
      restaurantName: "Restaurante Demo",
      nit: "900.111.222-3",
      address: "Cra 1 # 2-3",
      phone: "3001112233",
      taxRegime: "",
      posResolution: "",
      slogan: "",
      footerMessage: "Gracias",
      tableName: "MESA 1",
      orderNumber: 10,
      waiterName: "Mesero",
      items: [{ name: "Plato Fuerte", quantity: 1, unit_price: 35000 }],
      tipPercentage: 0,
      isPaidReceipt: true,
      paperWidth: "80mm",
    });
    expect(containsCutCommand(bytes80)).toBe(true);

    const test58 = buildTestEscPosPayload("DIG-ISH58 USB", "58mm");
    expect(containsCutCommand(test58)).toBe(false);
    const ticket58 = buildTicketPayload(
      {
        printer_id: "p1",
        printer_name: "Caja DIG-ISH58",
        ip_address: "",
        port: 9100,
        paper_width: "58mm",
        connection_type: "bluetooth_rawbt",
        auto_cut: false,
        items: [
          {
            product_id: "prod-1",
            product_name: "Malteada de Chocolate Gigante Especial",
            quantity: 2,
            notes: "Sin crema batida ni salsa de caramelo",
            category_id: "cat-1",
            modifiers: [{ option_name: "Adicion de Oreo Extra Crujiente" }],
          },
        ],
      },
      {
        orderLabel: "DOMICILIO #1045",
        orderType: "domicilio",
        totalAmount: 125000,
      }
    );
    expect(containsCutCommand(ticket58)).toBe(false);
    for (const line of stripEscPos(ticket58)) {
      expect(line.length).toBeLessThanOrEqual(32);
    }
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

    const html58 = buildBarcodeLabelsHtml({
      businessName: "Aura Cosméticos",
      productName: "Protector Solar 50ml",
      code: "7702004003584",
      price: 52000,
      quantity: 1,
      format: "thermal_58mm",
      showBusinessName: true,
      showPrice: true,
      showSku: false,
    });
    expect(html58).toContain("size: 58mm auto");
    expect(html58).toContain("width: 48mm");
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
