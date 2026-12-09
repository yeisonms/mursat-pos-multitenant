import { describe, it, expect } from "vitest";
import {
  buildPurchaseMovementNotes,
  buildSupplierWhatsAppUrl,
  classifyInvoiceUrgency,
  computeDueDate,
  computePurchaseInvoiceTotal,
  computePurchaseLineTotal,
  computeSupplierPayablesSummary,
  filterSuppliersByQuery,
  formatSupplierDeleteError,
  isMissingSupplierItemsTableError,
  isMissingSuppliersTableError,
  previewWeightedAverageCost,
} from "@/lib/supplierUtils";
import type {
  Category,
  Product,
  Supplier,
  SupplierCatalogItem,
  SupplierInvoice,
  SupplyItem,
} from "@/types/database";

const BASE_SUPPLIER_1: Supplier = {
  id: "sup-1",
  tenant_id: "t-1",
  name: "Distribuidora Aromas del Norte",
  tax_id: "901234567-8",
  contact_name: "Carlos Gómez",
  phone: "3001234567",
  email: "ventas@aromas.co",
  city: "Medellín",
  address: "Calle 10 #20-30",
  credit_days: 30,
  payment_details: "Bancolombia Ahorros 123-456789-00",
  specialty_tags: ["Lociones", "Perfumería Árabe"],
  notes: "Pedido mínimo $200.000",
  is_active: true,
  created_at: "2026-01-01T00:00:00Z",
  updated_at: "2026-01-01T00:00:00Z",
};

const BASE_SUPPLIER_2: Supplier = {
  id: "sup-2",
  tenant_id: "t-1",
  name: "Calzado Pacífico S.A.S.",
  tax_id: "900987654-1",
  contact_name: "Laura Pérez",
  phone: "+57 315 987 6543",
  email: null,
  city: "Cali",
  address: null,
  credit_days: 15,
  payment_details: "Nequi 3159876543",
  specialty_tags: ["Sandalias", "Calzado Dama"],
  notes: null,
  is_active: true,
  created_at: "2026-01-02T00:00:00Z",
  updated_at: "2026-01-02T00:00:00Z",
};

describe("supplierUtils — fechas y semáforo de cuentas por pagar", () => {
  it("calcula la fecha de vencimiento sumando credit_days sin desfases de zona horaria", () => {
    expect(computeDueDate("2026-03-01", 30)).toBe("2026-03-31");
    expect(computeDueDate("2026-01-20", 15)).toBe("2026-02-04");
    expect(computeDueDate("2026-05-10", 0)).toBe("2026-05-10");
  });

  it("clasifica correctamente facturas vencidas, por vencer (hoy y <=7d), al día y pagadas", () => {
    const today = "2026-05-10";

    const overdue = classifyInvoiceUrgency(
      { total_amount: 500000, paid_amount: 100000, due_date: "2026-05-06", status: "parcial" },
      today
    );
    expect(overdue.urgency).toBe("vencida");
    expect(overdue.pendingAmount).toBe(400000);
    expect(overdue.label).toBe("Vencida hace 4 días");

    const dueToday = classifyInvoiceUrgency(
      { total_amount: 200000, paid_amount: 0, due_date: "2026-05-10", status: "pendiente" },
      today
    );
    expect(dueToday.urgency).toBe("por_vencer");
    expect(dueToday.label).toBe("Vence hoy");

    const dueSoon = classifyInvoiceUrgency(
      { total_amount: 300000, paid_amount: 0, due_date: "2026-05-15", status: "pendiente" },
      today
    );
    expect(dueSoon.urgency).toBe("por_vencer");
    expect(dueSoon.label).toBe("Vence en 5 días");

    const onTrack = classifyInvoiceUrgency(
      { total_amount: 600000, paid_amount: 0, due_date: "2026-05-25", status: "pendiente" },
      today
    );
    expect(onTrack.urgency).toBe("al_dia");
    expect(onTrack.label).toBe("Vence en 15 días");

    const paid = classifyInvoiceUrgency(
      { total_amount: 400000, paid_amount: 400000, due_date: "2026-04-01", status: "pagada" },
      today
    );
    expect(paid.urgency).toBe("pagada");
    expect(paid.pendingAmount).toBe(0);
  });

  it("calcula KPIs globales y resumen por proveedor con próximo vencimiento", () => {
    const today = "2026-05-10";
    const invoices: SupplierInvoice[] = [
      {
        id: "inv-1",
        tenant_id: "t-1",
        supplier_id: "sup-1",
        invoice_number: "FE-001",
        issue_date: "2026-04-05",
        due_date: "2026-05-05",
        total_amount: 500000,
        paid_amount: 200000,
        status: "parcial",
        notes: null,
        created_by: null,
        created_at: "2026-04-05T00:00:00Z",
        updated_at: "2026-04-05T00:00:00Z",
      },
      {
        id: "inv-2",
        tenant_id: "t-1",
        supplier_id: "sup-1",
        invoice_number: "FE-002",
        issue_date: "2026-05-01",
        due_date: "2026-05-14",
        total_amount: 250000,
        paid_amount: 0,
        status: "pendiente",
        notes: null,
        created_by: null,
        created_at: "2026-05-01T00:00:00Z",
        updated_at: "2026-05-01T00:00:00Z",
      },
      {
        id: "inv-3",
        tenant_id: "t-1",
        supplier_id: "sup-2",
        invoice_number: "REM-99",
        issue_date: "2026-05-05",
        due_date: "2026-05-30",
        total_amount: 400000,
        paid_amount: 0,
        status: "pendiente",
        notes: null,
        created_by: null,
        created_at: "2026-05-05T00:00:00Z",
        updated_at: "2026-05-05T00:00:00Z",
      },
      {
        id: "inv-4",
        tenant_id: "t-1",
        supplier_id: "sup-2",
        invoice_number: "REM-80",
        issue_date: "2026-04-01",
        due_date: "2026-04-15",
        total_amount: 150000,
        paid_amount: 150000,
        status: "pagada",
        notes: null,
        created_by: null,
        created_at: "2026-04-01T00:00:00Z",
        updated_at: "2026-04-10T00:00:00Z",
      },
    ];

    const { kpis, bySupplier } = computeSupplierPayablesSummary(
      [BASE_SUPPLIER_1, BASE_SUPPLIER_2],
      invoices,
      today
    );

    expect(kpis.totalPayable).toBe(950000);
    expect(kpis.overdueAmount).toBe(300000);
    expect(kpis.overdueCount).toBe(1);
    expect(kpis.dueSoonAmount).toBe(250000);
    expect(kpis.dueSoonCount).toBe(1);
    expect(kpis.onTrackAmount).toBe(400000);
    expect(kpis.onTrackCount).toBe(1);
    expect(kpis.paidInvoicesCount).toBe(1);
    expect(kpis.suppliersWithDebtCount).toBe(2);

    expect(bySupplier["sup-1"].balance).toBe(550000);
    expect(bySupplier["sup-1"].overdueAmount).toBe(300000);
    expect(bySupplier["sup-1"].nextDueDate).toBe("2026-05-05");
    expect(bySupplier["sup-2"].balance).toBe(400000);
    expect(bySupplier["sup-2"].nextDueDate).toBe("2026-05-30");
  });
});

describe("supplierUtils — búsqueda inversa (¿Quién me vende X?)", () => {
  const categories: Category[] = [
    {
      id: "cat-1",
      name: "Lociones y Perfumes",
      sort_order: 1,
      is_visible_online: true,
      show_in_app: true,
      show_in_store: true,
      show_in_qr: true,
    },
    {
      id: "cat-2",
      name: "Sandalias",
      sort_order: 2,
      is_visible_online: true,
      show_in_app: true,
      show_in_store: true,
      show_in_qr: true,
    },
  ];
  const products: Product[] = [
    {
      id: "prod-1",
      category_id: "cat-1",
      name: "Loción Vainilla 100ml",
      description: null,
      price: 65000,
      cost: 38000,
      is_tax_included: true,
      image_url: null,
      is_available: true,
      is_favorite: false,
      is_visible_online: true,
    },
  ];
  const supplies: SupplyItem[] = [
    {
      id: "sup-item-1",
      sku: "EMP-01",
      name: "Bolsa Regalo Kraft",
      category: "empaque",
      unit: "und",
      current_stock: 100,
      min_stock: 20,
      unit_cost: 500,
      is_active: true,
      created_at: "2026-01-01T00:00:00Z",
      updated_at: "2026-01-01T00:00:00Z",
    },
  ];

  const catalogItems: SupplierCatalogItem[] = [
    {
      id: "sc-1",
      tenant_id: "t-1",
      supplier_id: "sup-1",
      category_id: "cat-1",
      product_id: null,
      supply_item_id: null,
      custom_label: null,
      supplier_sku: "LOC-01",
      last_cost: 32000,
      notes: null,
      created_at: "2026-01-01T00:00:00Z",
    },
    {
      id: "sc-2",
      tenant_id: "t-1",
      supplier_id: "sup-1",
      category_id: null,
      product_id: "prod-1",
      supply_item_id: null,
      custom_label: null,
      supplier_sku: "VAI-100",
      last_cost: 38000,
      notes: null,
      created_at: "2026-01-01T00:00:00Z",
    },
    {
      id: "sc-3",
      tenant_id: "t-1",
      supplier_id: "sup-2",
      category_id: "cat-2",
      product_id: null,
      supply_item_id: null,
      custom_label: null,
      supplier_sku: null,
      last_cost: 28000,
      notes: null,
      created_at: "2026-01-01T00:00:00Z",
    },
    {
      id: "sc-4",
      tenant_id: "t-1",
      supplier_id: "sup-2",
      category_id: null,
      product_id: null,
      supply_item_id: "sup-item-1",
      custom_label: null,
      supplier_sku: null,
      last_cost: 450,
      notes: null,
      created_at: "2026-01-01T00:00:00Z",
    },
  ];

  it("encuentra proveedores al buscar 'lociones' o 'locion' sin importar tildes", () => {
    const res = filterSuppliersByQuery({
      suppliers: [BASE_SUPPLIER_1, BASE_SUPPLIER_2],
      catalogItems,
      categories,
      products,
      supplies,
      query: "locion",
    });

    expect(res).toHaveLength(1);
    expect(res[0].supplier.id).toBe("sup-1");
    expect(res[0].matchedLabels).toContain("Lociones");
    expect(res[0].matchedLabels).toContain("Loción Vainilla 100ml");
  });

  it("encuentra proveedores al buscar 'sandalias' o un insumo vinculado", () => {
    const sandaliasRes = filterSuppliersByQuery({
      suppliers: [BASE_SUPPLIER_1, BASE_SUPPLIER_2],
      catalogItems,
      categories,
      products,
      supplies,
      query: "sandalias",
    });
    expect(sandaliasRes).toHaveLength(1);
    expect(sandaliasRes[0].supplier.id).toBe("sup-2");

    const kraftRes = filterSuppliersByQuery({
      suppliers: [BASE_SUPPLIER_1, BASE_SUPPLIER_2],
      catalogItems,
      categories,
      products,
      supplies,
      query: "kraft",
    });
    expect(kraftRes).toHaveLength(1);
    expect(kraftRes[0].supplier.id).toBe("sup-2");
    expect(kraftRes[0].matchedLabels).toContain("Bolsa Regalo Kraft");
  });
});

describe("supplierUtils — WhatsApp marca blanca y errores amigables", () => {
  it("genera enlace wa.me con prefijo +57 y nombre del comercio (sin mencionar marcas ajenas)", () => {
    const url = buildSupplierWhatsAppUrl({
      phone: "300 123 4567",
      supplierName: "Distribuidora Aromas",
      contactName: "Carlos",
      businessName: "Cosméticos Luna",
      requestedTopic: "lociones",
    });
    expect(url).toContain("https://wa.me/573001234567?text=");
    const decoded = decodeURIComponent(url!.split("?text=")[1]);
    expect(decoded).toContain("Carlos");
    expect(decoded).toContain("Cosméticos Luna");
    expect(decoded).toContain("lociones");
  });

  it("formatea error 23503 de clave foránea en mensaje amigable en español", () => {
    const formatted = formatSupplierDeleteError({
      code: "23503",
      message: 'update or delete on table "suppliers" violates foreign key constraint',
    });
    expect(formatted.title).toContain("no se puede eliminar");
    expect(formatted.description).toContain("facturas");
  });

  it("detecta tabla faltante cuando aún no se ejecuta la migración SQL 08", () => {
    expect(
      isMissingSuppliersTableError({
        code: "PGRST205",
        message: "Could not find the table 'public.suppliers' in the schema cache",
      })
    ).toBe(true);
  });
});

describe("supplierUtils — Fase 2: compras ítem por ítem y Costo Promedio Ponderado (CPP)", () => {
  it("calcula subtotales de línea y total de factura correctamente", () => {
    expect(computePurchaseLineTotal(24, 38000)).toBe(912000);
    expect(computePurchaseLineTotal(1.5, 10000)).toBe(15000);

    const total = computePurchaseInvoiceTotal([
      { quantity: 10, unit_cost: 30000 },
      { quantity: 5, unit_cost: 12500 },
      { quantity: 1, unit_cost: 20000 },
    ]);
    expect(total).toBe(382500);
  });

  it("calcula el Costo Promedio Ponderado (CPP) con stock previo positivo y con stock en cero", () => {
    // 10 und a $30.000 + 20 und a $45.000 = $1.200.000 / 30 = $40.000
    expect(previewWeightedAverageCost(10, 30000, 20, 45000)).toBe(40000);
    // Stock previo 0 o negativo adopta directamente el nuevo costo de compra
    expect(previewWeightedAverageCost(0, 30000, 12, 38500)).toBe(38500);
    expect(previewWeightedAverageCost(-2, 30000, 10, 41000)).toBe(41000);
  });

  it("construye notas trazables para Kardex y detecta falta de migración 09", () => {
    expect(
      buildPurchaseMovementNotes({
        supplierName: "Distribuidora Aromas",
        invoiceNumber: "FE-901",
        extraNotes: "Lote mayo",
      })
    ).toBe("Compra Factura #FE-901 · Proveedor: Distribuidora Aromas · Lote mayo");

    expect(
      isMissingSupplierItemsTableError({
        code: "PGRST205",
        message: "Could not find the table 'public.supplier_invoice_items' in the schema cache",
      })
    ).toBe(true);
  });
});
