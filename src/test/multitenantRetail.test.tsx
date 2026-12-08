import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import * as XLSX from "xlsx";
import { resolveTenantModules } from "@/contexts/AuthContext";
import { getDefaultRouteForRole, getAdminIndexRouteForRole } from "@/lib/roleAccess";
import { findProductByBarcodeOrSku, isLowStockProduct } from "@/hooks/useProducts";
import { buildMasterTemplateWorkbook, parseMasterWorkbook } from "@/lib/excelCatalog";
import { buildSalesExportData } from "@/lib/salesExport";
import { applyTenantTheme, SAAS_PLANS } from "@/lib/themes";
import { buildSaleSummaryHtml, calculateCashChange } from "@/lib/printableSummary";
import { computeCheckoutTotals, buildPaymentSplits } from "@/components/restaurant/CheckoutDialog";
import {
  generateInternalEan13,
  isValidEan13,
  renderCode128BSvg,
  buildBarcodeLabelsHtml,
} from "@/lib/barcodeLabels";
import { resolveTenantMerchantId } from "../../api/reconcile-transfers";
import {
  getFixedExpenseStorageKey,
  loadFixedExpenseTemplates,
  saveFixedExpenseTemplates,
} from "@/components/admin/FixedExpenseTemplatesDialog";
import ProtectedRoute from "@/components/ProtectedRoute";
import type { Order, OrderItem, Product } from "@/types/database";

const mockAuth = {
  session: { user: { id: "u-retail" } } as any,
  user: { id: "u-retail" } as any,
  loading: false,
  profileLoading: false,
  isActive: true,
  role: "admin" as string | null,
  tenantId: "t-cosmeticos",
  tenant: {
    id: "t-cosmeticos",
    name: "Cosméticos Luna",
    slug: "cosmeticos-luna",
    business_type: "retail",
    is_active: true,
    active_modules: {
      usa_mesas: false,
      usa_comandas_cocina: false,
      usa_codigo_barras: true,
      usa_stock_directo: true,
      usa_recetas_insumos: false,
      usa_pedidos_web: true,
      usa_finanzas_gastos: true,
    },
  } as any,
  isSuperadmin: false,
  modules: resolveTenantModules({
    usa_mesas: false,
    usa_comandas_cocina: false,
    usa_codigo_barras: true,
    usa_stock_directo: true,
    usa_recetas_insumos: false,
  }),
  hasModule: (key: string) =>
    Boolean(
      resolveTenantModules({
        usa_mesas: false,
        usa_comandas_cocina: false,
        usa_codigo_barras: true,
        usa_stock_directo: true,
        usa_recetas_insumos: false,
      })[key as keyof ReturnType<typeof resolveTenantModules>]
    ),
  refreshProfile: vi.fn(),
  signOut: vi.fn(),
};

vi.mock("@/contexts/AuthContext", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/contexts/AuthContext")>();
  return {
    ...actual,
    useAuth: () => mockAuth,
  };
});

describe("Multi-Tenant & Retail POS capabilities", () => {
  beforeEach(() => {
    mockAuth.tenant.is_active = true;
    mockAuth.isSuperadmin = false;
    mockAuth.role = "admin";
  });

  it("adapts default routes when usa_mesas or usa_recetas_insumos are disabled (Retail)", () => {
    const retailModules = resolveTenantModules({
      usa_mesas: false,
      usa_comandas_cocina: false,
      usa_recetas_insumos: false,
      usa_codigo_barras: true,
      usa_stock_directo: true,
    });

    expect(getDefaultRouteForRole("mesero", retailModules)).toBe("/restaurant/counter");
    expect(getDefaultRouteForRole("cajero", retailModules)).toBe("/restaurant/counter");
    expect(getAdminIndexRouteForRole("cajero", retailModules)).toBe("/admin/sales");
  });

  it("matches products instantaneously by exact barcode or case-insensitive SKU", () => {
    const catalog: Product[] = [
      {
        id: "p1",
        name: "Labial Mate Terciopelo",
        description: null,
        sku: "COS-LAB-01",
        barcode: "7702004003508",
        price: 25000,
        cost: 11000,
        category_id: "c1",
        image_url: null,
        is_available: true,
        is_tax_included: true,
        is_favorite: true,
        is_visible_online: true,
        inventory_mode: "direct",
        stock_quantity: 18,
      },
      {
        id: "p2",
        name: "Globo Metalizado Inactivo",
        description: null,
        sku: "FIE-GLO-99",
        barcode: "7709999999999",
        price: 8000,
        cost: 2500,
        category_id: "c2",
        image_url: null,
        is_available: false,
        is_tax_included: true,
        is_favorite: false,
        is_visible_online: false,
        inventory_mode: "direct",
        stock_quantity: 0,
      },
    ];

    expect(findProductByBarcodeOrSku(catalog, " 7702004003508 ")?.id).toBe("p1");
    expect(findProductByBarcodeOrSku(catalog, "cos-lab-01")?.id).toBe("p1");
    // Los productos inactivos no deben agregarse al escanear
    expect(findProductByBarcodeOrSku(catalog, "7709999999999")).toBeUndefined();
    expect(findProductByBarcodeOrSku(catalog, "NO-EXISTE")).toBeUndefined();
  });

  it("parses Retail Excel sheets with numeric EAN-13 barcodes, SKU, direct stock and purchase cost", () => {
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet([
      {
        SKU: "COS-BASE-02",
        Codigo_Barras: 7701234567890,
        Nombre: "Base Líquida Cobertura Total",
        Categoria: "Maquillaje Rostro",
        Precio_Venta: 42000,
        Precio_Compra: 19500,
        Modo_Inventario: "directo",
        Stock_Inicial: 35,
        Stock_Minimo: 5,
        Disponible: "SI",
      },
    ]);
    XLSX.utils.book_append_sheet(wb, ws, "3_Productos");

    const parsed = parseMasterWorkbook(wb);
    expect(parsed.warnings).toEqual([]);
    expect(parsed.products).toHaveLength(1);
    expect(parsed.products[0]).toMatchObject({
      sku: "COS-BASE-02",
      barcode: "7701234567890",
      name: "Base Líquida Cobertura Total",
      category_name: "Maquillaje Rostro",
      price: 42000,
      cost: 19500,
      inventory_mode: "direct",
      initial_stock: 35,
      min_stock: 5,
      track_inventory: true,
    });
  });

  it("blocks access cleanly when the tenant subscription is paused (is_active = false)", () => {
    mockAuth.tenant.is_active = false;
    render(
      <MemoryRouter>
        <ProtectedRoute>
          <div>Contenido Privado</div>
        </ProtectedRoute>
      </MemoryRouter>
    );

    expect(screen.queryByText("Contenido Privado")).not.toBeInTheDocument();
    expect(screen.getByText("Negocio temporalmente inactivo")).toBeInTheDocument();
    expect(screen.getByText("Cosméticos Luna")).toBeInTheDocument();
  });

  it("exposes 3 SaaS commercial plans and dynamically swaps CSS brand variables per tenant", () => {
    expect(Object.keys(SAAS_PLANS)).toEqual(["emprendedor", "pro", "empresarial"]);

    applyTenantTheme("rose-beauty");
    expect(document.documentElement.style.getPropertyValue("--primary")).toBe("333 71% 51%");

    applyTenantTheme("mursat-indigo");
    expect(document.documentElement.style.getPropertyValue("--primary")).toBe("243 75% 59%");
  });

  it("calculates cash change accurately for exact, overpaid and underpaid amounts", () => {
    expect(calculateCashChange(25000, 50000)).toEqual({
      received: 50000,
      change: 25000,
      isSufficient: true,
    });
    expect(calculateCashChange(25000, 25000)).toEqual({
      received: 25000,
      change: 0,
      isSufficient: true,
    });
    expect(calculateCashChange(25000, 20000)).toEqual({
      received: 20000,
      change: -5000,
      isSufficient: false,
    });
    expect(calculateCashChange(25000, null)).toEqual({
      received: 25000,
      change: 0,
      isSufficient: true,
    });
  });

  it("renders 80mm sale receipt HTML with dynamic business header, NIT, cash received and change", () => {
    const order: Order = {
      id: "ord-divanas-1",
      order_number: 42,
      table_id: null,
      waiter_id: "u1",
      client_name: "Laura Gómez",
      customer_id: null,
      general_notes: null,
      status: "cerrado",
      type: "recoger",
      total_amount: 35000,
      tip_amount: 0,
      diner_count: null,
      created_at: "2026-12-07T15:30:00Z",
      closed_at: "2026-12-07T15:31:00Z",
      invoice_status: null,
      payment_method: "Efectivo",
      delivery_address: null,
      delivery_phone: null,
      delivery_fee: null,
      rejection_reason: null,
      estimated_time: null,
    };

    const items: OrderItem[] = [
      {
        id: "it-1",
        order_id: order.id,
        product_id: "p1",
        product_name: "Labial Mate Terciopelo",
        quantity: 2,
        unit_price: 17500,
        status: "entregado",
        notes: null,
        modifiers: null,
      },
    ];

    const html = buildSaleSummaryHtml({
      order,
      items,
      staffName: "Cajero Divanas",
      cashReceived: 50000,
      changeAmount: 15000,
      businessInfo: {
        name: "Divanas Cosméticos",
        nit: "901.555.222-1",
        address: "Cra 15 # 20-10",
        phone: "3105551234",
        footerMessage: "Gracias por comprar en Divanas",
      },
    });

    expect(html).toContain("DIVANAS COSMÉTICOS");
    expect(html).toContain("NIT: 901.555.222-1");
    expect(html).toContain("Labial Mate Terciopelo");
    expect(html).toContain("Efectivo recibido");
    expect(html).toContain("Cambio / Devuelta");
    expect(html).toContain("Gracias por comprar en Divanas");
    expect(html.toUpperCase()).not.toContain("DELICIAS DE TUETA");
  });

  it("identifies low-stock and out-of-stock direct retail products accurately", () => {
    expect(
      isLowStockProduct({
        inventory_mode: "direct",
        track_inventory: true,
        is_available: true,
        stock_quantity: 0,
        min_stock: 5,
      })
    ).toBe(true);

    expect(
      isLowStockProduct({
        inventory_mode: "direct",
        track_inventory: true,
        is_available: true,
        stock_quantity: 4,
        min_stock: 5,
      })
    ).toBe(true);

    expect(
      isLowStockProduct({
        inventory_mode: "direct",
        track_inventory: true,
        is_available: true,
        stock_quantity: 12,
        min_stock: 5,
      })
    ).toBe(false);

    // Recetas e inactivos no deben marcarse como stock directo bajo
    expect(
      isLowStockProduct({
        inventory_mode: "recipe",
        track_inventory: true,
        is_available: true,
        stock_quantity: 0,
        min_stock: 5,
      })
    ).toBe(false);

    expect(
      isLowStockProduct({
        inventory_mode: "direct",
        track_inventory: true,
        is_available: false,
        stock_quantity: 0,
        min_stock: 5,
      })
    ).toBe(false);
  });

  it("isolates fixed expense templates per tenantId in localStorage", () => {
    localStorage.clear();
    expect(getFixedExpenseStorageKey("tenant-a")).not.toBe(
      getFixedExpenseStorageKey("tenant-b")
    );

    saveFixedExpenseTemplates(
      [
        {
          id: "t-a-1",
          name: "Arriendo Divanas",
          categoryName: "Arriendo",
          provider: "Centro Comercial",
          paymentMethod: "Transferencia",
          amount: 2500000,
        },
      ],
      "tenant-a"
    );

    saveFixedExpenseTemplates(
      [
        {
          id: "t-b-1",
          name: "Arriendo Fiestas",
          categoryName: "Arriendo",
          provider: "Local Norte",
          paymentMethod: "Transferencia",
          amount: 1400000,
        },
      ],
      "tenant-b"
    );

    const loadedA = loadFixedExpenseTemplates("tenant-a");
    const loadedB = loadFixedExpenseTemplates("tenant-b");

    expect(loadedA).toHaveLength(1);
    expect(loadedA[0].name).toBe("Arriendo Divanas");
    expect(loadedA[0].amount).toBe(2500000);

    expect(loadedB).toHaveLength(1);
    expect(loadedB[0].name).toBe("Arriendo Fiestas");
    expect(loadedB[0].amount).toBe(1400000);
  });

  it("renders dynamic business name in sales export, Retail Excel template, and receipt logo", () => {
    const exportData = buildSalesExportData({
      orders: [],
      profileMap: {},
      tableMap: {},
      periodLabel: "2026-12-07",
      businessName: "Divanas Cosméticos",
      businessSlug: "divanas",
    });
    expect(exportData.summaryRows[0][0]).toBe("REPORTE DE VENTAS — DIVANAS COSMÉTICOS");
    expect(String(exportData.summaryRows[0][0]).toUpperCase()).not.toContain("TUETA");

    const retailWb = buildMasterTemplateWorkbook({
      mode: "retail",
      businessName: "Divanas Cosméticos",
    });
    expect(retailWb.SheetNames).toEqual(["3_Productos", "Guia"]);
    const parsedRetail = parseMasterWorkbook(retailWb);
    expect(parsedRetail.products).toHaveLength(2);
    expect(parsedRetail.products[0].inventory_mode).toBe("direct");
    expect(parsedRetail.products[0].barcode).toBe("7702004003508");

    const order: Order = {
      id: "ord-logo-1",
      order_number: 99,
      table_id: null,
      waiter_id: null,
      client_name: null,
      customer_id: null,
      general_notes: null,
      status: "cerrado",
      type: "recoger",
      total_amount: 15000,
      tip_amount: 0,
      diner_count: null,
      created_at: "2026-12-07T15:30:00Z",
      closed_at: "2026-12-07T15:31:00Z",
      invoice_status: null,
      payment_method: "Efectivo",
      delivery_address: null,
      delivery_phone: null,
      delivery_fee: null,
      rejection_reason: null,
      estimated_time: null,
    };

    const html = buildSaleSummaryHtml({
      order,
      items: [],
      businessInfo: {
        name: "Divanas Cosméticos",
        logoUrl: "https://cdn.example.com/divanas-logo.png",
      },
    });
    expect(html).toContain("https://cdn.example.com/divanas-logo.png");
    expect(html).toContain("DIVANAS COSMÉTICOS");
  });

  it("computes checkout discounts (% and fixed $) and mixed 2-method payment splits accurately", () => {
    const pctRes = computeCheckoutTotals({
      subtotal: 50000,
      discountType: "percent",
      discountValue: 10,
      tipAmount: 0,
    });
    expect(pctRes).toEqual({
      subtotal: 50000,
      discountAmount: 5000,
      netSubtotal: 45000,
      grandTotal: 45000,
    });

    const amtRes = computeCheckoutTotals({
      subtotal: 30000,
      discountType: "amount",
      discountValue: 40000, // debe limitarse al subtotal
      tipAmount: 2000,
    });
    expect(amtRes.discountAmount).toBe(30000);
    expect(amtRes.netSubtotal).toBe(0);
    expect(amtRes.grandTotal).toBe(2000);

    const validSplit = buildPaymentSplits({
      grandTotal: 45000,
      isSplit: true,
      primaryMethod: "Efectivo",
      primaryAmount: 20000,
      secondaryMethod: "Nequi",
    });
    expect(validSplit.isValid).toBe(true);
    expect(validSplit.summaryLabel).toBe("Mixto (Efectivo + Nequi)");
    expect(validSplit.splits).toEqual([
      { method: "Efectivo", amount: 20000 },
      { method: "Nequi", amount: 25000 },
    ]);

    const invalidSplit = buildPaymentSplits({
      grandTotal: 45000,
      isSplit: true,
      primaryMethod: "Efectivo",
      primaryAmount: 45000,
      secondaryMethod: "Nequi",
    });
    expect(invalidSplit.isValid).toBe(false);

    const html = buildSaleSummaryHtml({
      order: {
        id: "ord-mix-1",
        order_number: 101,
        table_id: null,
        waiter_id: null,
        client_name: "Ana",
        customer_id: null,
        general_notes: null,
        status: "cerrado",
        type: "recoger",
        total_amount: 45000,
        tip_amount: 0,
        diner_count: null,
        created_at: "2026-12-07T15:30:00Z",
        closed_at: "2026-12-07T15:31:00Z",
        invoice_status: null,
        payment_method: "Mixto (Efectivo + Nequi)",
        delivery_address: null,
        delivery_phone: null,
        delivery_fee: null,
        rejection_reason: null,
        estimated_time: null,
      },
      items: [],
      discountAmount: 5000,
      discountLabel: "10%",
      paymentSplits: validSplit.splits,
      businessInfo: { name: "Divanas" },
    });
    expect(html).toContain("Descuento (10%)");
    expect(html).toContain("Mixto (Efectivo + Nequi)");
    expect(html).toContain("Nequi");
  });

  it("generates valid GS1 internal EAN-13 codes, scannable Code 128B SVGs and printable label sheets", () => {
    const ean = generateInternalEan13(123456789);
    expect(ean).toHaveLength(13);
    expect(ean.startsWith("200")).toBe(true);
    expect(isValidEan13(ean)).toBe(true);
    expect(isValidEan13("2001234567890")).toBe(false);

    const svg = renderCode128BSvg(ean);
    expect(svg.startsWith("<svg")).toBe(true);
    expect(svg).toContain("<rect ");

    const html = buildBarcodeLabelsHtml({
      businessName: "Divanas",
      productName: "Labial Mate",
      code: ean,
      price: 25000,
      sku: "COS-01",
      quantity: 3,
      format: "thermal_50x25",
    });
    expect(html.match(/class="label"/g)).toHaveLength(3);
    expect(html).toContain("DIVANAS".toLowerCase().length > 0 ? "Divanas" : "");
    expect(html).toContain(ean);
  });

  it("resolves transferYA merchant ID strictly per tenant without global hardcoded fallback", () => {
    expect(resolveTenantMerchantId("  7ba727b7-5f0a-402c-ad47-e020a259e0c3  ")).toBe(
      "7ba727b7-5f0a-402c-ad47-e020a259e0c3"
    );
    expect(resolveTenantMerchantId("")).toBeNull();
    expect(resolveTenantMerchantId("   ")).toBeNull();
    expect(resolveTenantMerchantId(null)).toBeNull();
    expect(resolveTenantMerchantId(undefined)).toBeNull();
  });
});
