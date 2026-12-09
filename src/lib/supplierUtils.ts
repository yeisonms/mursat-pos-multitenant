import { formatWhatsAppPhone } from "@/lib/deliveryUtils";
import type {
  Category,
  Product,
  Supplier,
  SupplierCatalogItem,
  SupplierInvoice,
  SupplyItem,
} from "@/types/database";

export type InvoiceUrgency = "pagada" | "vencida" | "por_vencer" | "al_dia";

export interface InvoiceUrgencyInfo {
  urgency: InvoiceUrgency;
  daysDelta: number;
  pendingAmount: number;
  label: string;
}

export interface SupplierBalanceSummary {
  supplierId: string;
  balance: number;
  overdueAmount: number;
  dueSoonAmount: number;
  openInvoicesCount: number;
  nextDueDate: string | null;
}

export interface SupplierPayablesKpis {
  totalPayable: number;
  overdueAmount: number;
  overdueCount: number;
  dueSoonAmount: number;
  dueSoonCount: number;
  onTrackAmount: number;
  onTrackCount: number;
  paidInvoicesCount: number;
  suppliersWithDebtCount: number;
}

export interface ResolvedCatalogEntry {
  item: SupplierCatalogItem;
  label: string;
  kind: "categoria" | "producto" | "insumo" | "especialidad";
}

export interface SupplierSearchResult {
  supplier: Supplier;
  allEntries: ResolvedCatalogEntry[];
  matchedLabels: string[];
}

export function isMissingSuppliersTableError(err: unknown): boolean {
  const e = err as { code?: string; message?: string } | null;
  const msg = String(e?.message || "").toLowerCase();
  return (
    e?.code === "42P01" ||
    e?.code === "PGRST205" ||
    ((msg.includes("suppliers") ||
      msg.includes("supplier_catalog") ||
      msg.includes("supplier_invoices") ||
      msg.includes("supplier_invoice_items") ||
      msg.includes("supplier_payments")) &&
      (msg.includes("does not exist") || msg.includes("could not find")))
  );
}

export function isMissingSupplierItemsTableError(err: unknown): boolean {
  const e = err as { code?: string; message?: string } | null;
  const msg = String(e?.message || "").toLowerCase();
  return (
    (e?.code === "42P01" || e?.code === "PGRST205" || msg.includes("does not exist") || msg.includes("could not find")) &&
    msg.includes("supplier_invoice_items")
  );
}

export interface PurchaseLineDraft {
  key: string;
  item_type: "product" | "supply" | "custom";
  product_id: string | null;
  supply_item_id: string | null;
  description: string;
  quantity: number;
  unit_cost: number;
}

export function computePurchaseLineTotal(quantity: number, unitCost: number): number {
  const qty = Math.max(0, Number(quantity || 0));
  const cost = Math.max(0, Number(unitCost || 0));
  return Math.round(qty * cost * 100) / 100;
}

export function computePurchaseInvoiceTotal(
  lines: Array<Pick<PurchaseLineDraft, "quantity" | "unit_cost">>
): number {
  const sum = lines.reduce(
    (acc, line) => acc + computePurchaseLineTotal(line.quantity, line.unit_cost),
    0
  );
  return Math.round(sum * 100) / 100;
}

/**
 * Vista previa exacta del Costo Promedio Ponderado (CPP) tras ingresar una compra:
 * ((stockActual * costoActual) + (cantidad * costoCompra)) / (stockActual + cantidad).
 * Si el stock actual es <= 0, adopta directamente el costo de compra.
 */
export function previewWeightedAverageCost(
  currentStock: number,
  currentUnitCost: number,
  addedQuantity: number,
  purchaseUnitCost: number
): number {
  const prevStock = Number(currentStock || 0);
  const prevCost = Math.max(0, Number(currentUnitCost || 0));
  const qty = Math.max(0, Number(addedQuantity || 0));
  const buyCost = Math.max(0, Number(purchaseUnitCost || 0));

  if (qty <= 0) return prevCost;
  if (prevStock <= 0) return Math.round(buyCost * 10000) / 10000;

  return Math.round(((prevStock * prevCost + qty * buyCost) / (prevStock + qty)) * 10000) / 10000;
}

export function buildPurchaseMovementNotes(params: {
  supplierName?: string | null;
  invoiceNumber?: string | null;
  extraNotes?: string | null;
}): string {
  const parts = [
    params.invoiceNumber?.trim()
      ? `Compra Factura #${params.invoiceNumber.trim()}`
      : "Compra a proveedor",
    params.supplierName?.trim() ? `Proveedor: ${params.supplierName.trim()}` : null,
    params.extraNotes?.trim() || null,
  ].filter(Boolean);
  return parts.join(" · ");
}

export function formatSupplierDeleteError(err: unknown): {
  title: string;
  description: string;
} {
  const e = err as { code?: string; message?: string; details?: string } | null;
  const raw = `${e?.message || ""} ${e?.details || ""}`.toLowerCase();
  const isFk = e?.code === "23503" || raw.includes("foreign key constraint");

  if (isFk) {
    return {
      title: "Este proveedor no se puede eliminar",
      description:
        "Tiene facturas de compra o pagos registrados. Por trazabilidad financiera, conserva el proveedor o revisa primero sus obligaciones en Cuentas por Pagar.",
    };
  }

  return {
    title: "No se pudo eliminar el proveedor",
    description: e?.message || "Ocurrió un error inesperado al eliminar el proveedor.",
  };
}

export function normalizeSearchText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export function getTodayColombiaIso(referenceDate: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Bogota",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(referenceDate);
}

/**
 * Suma `creditDays` a una fecha calendario YYYY-MM-DD sin desfases de zona horaria.
 */
export function computeDueDate(issueDateIso: string, creditDays: number): string {
  const [y, m, d] = issueDateIso.split("-").map(Number);
  if (!y || !m || !d) return issueDateIso;
  const safeDays = Math.max(0, Math.round(Number(creditDays || 0)));
  const utc = new Date(Date.UTC(y, m - 1, d + safeDays));
  const yy = utc.getUTCFullYear();
  const mm = String(utc.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(utc.getUTCDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

/**
 * Diferencia exacta en días calendario (`targetIso - baseIso`).
 * Negativo = ya venció; 0 = vence hoy; positivo = faltan N días.
 */
export function diffCalendarDays(baseIso: string, targetIso: string): number {
  const [y1, m1, d1] = baseIso.split("-").map(Number);
  const [y2, m2, d2] = targetIso.split("-").map(Number);
  if (!y1 || !m1 || !d1 || !y2 || !m2 || !d2) return 0;
  const t1 = Date.UTC(y1, m1 - 1, d1);
  const t2 = Date.UTC(y2, m2 - 1, d2);
  return Math.round((t2 - t1) / 86_400_000);
}

export function computeInvoicePending(invoice: Pick<SupplierInvoice, "total_amount" | "paid_amount">): number {
  return Math.max(
    0,
    Math.round((Number(invoice.total_amount || 0) - Number(invoice.paid_amount || 0)) * 100) / 100
  );
}

/**
 * Clasifica una factura de proveedor según el semáforo de vencimientos:
 * - pagada: saldo = 0 o status = 'pagada'
 * - vencida: due_date < hoy
 * - por_vencer: vence hoy o dentro de los próximos 7 días
 * - al_dia: vence en más de 7 días
 */
export function classifyInvoiceUrgency(
  invoice: Pick<SupplierInvoice, "total_amount" | "paid_amount" | "due_date" | "status">,
  todayIso: string = getTodayColombiaIso()
): InvoiceUrgencyInfo {
  const pendingAmount = computeInvoicePending(invoice);
  if (invoice.status === "pagada" || pendingAmount <= 0) {
    return {
      urgency: "pagada",
      daysDelta: 0,
      pendingAmount: 0,
      label: "Pagada",
    };
  }

  const daysDelta = diffCalendarDays(todayIso, invoice.due_date);

  if (daysDelta < 0) {
    const overdueDays = Math.abs(daysDelta);
    return {
      urgency: "vencida",
      daysDelta,
      pendingAmount,
      label: overdueDays === 1 ? "Vencida hace 1 día" : `Vencida hace ${overdueDays} días`,
    };
  }

  if (daysDelta === 0) {
    return {
      urgency: "por_vencer",
      daysDelta: 0,
      pendingAmount,
      label: "Vence hoy",
    };
  }

  if (daysDelta <= 7) {
    return {
      urgency: "por_vencer",
      daysDelta,
      pendingAmount,
      label: daysDelta === 1 ? "Vence mañana" : `Vence en ${daysDelta} días`,
    };
  }

  return {
    urgency: "al_dia",
    daysDelta,
    pendingAmount,
    label: `Vence en ${daysDelta} días`,
  };
}

export function computeSupplierPayablesSummary(
  suppliers: Supplier[],
  invoices: SupplierInvoice[],
  todayIso: string = getTodayColombiaIso()
): {
  kpis: SupplierPayablesKpis;
  bySupplier: Record<string, SupplierBalanceSummary>;
} {
  const bySupplier: Record<string, SupplierBalanceSummary> = {};
  for (const s of suppliers) {
    bySupplier[s.id] = {
      supplierId: s.id,
      balance: 0,
      overdueAmount: 0,
      dueSoonAmount: 0,
      openInvoicesCount: 0,
      nextDueDate: null,
    };
  }

  let totalPayable = 0;
  let overdueAmount = 0;
  let overdueCount = 0;
  let dueSoonAmount = 0;
  let dueSoonCount = 0;
  let onTrackAmount = 0;
  let onTrackCount = 0;
  let paidInvoicesCount = 0;

  for (const inv of invoices) {
    const info = classifyInvoiceUrgency(inv, todayIso);
    if (info.urgency === "pagada") {
      paidInvoicesCount += 1;
      continue;
    }

    totalPayable += info.pendingAmount;
    if (info.urgency === "vencida") {
      overdueAmount += info.pendingAmount;
      overdueCount += 1;
    } else if (info.urgency === "por_vencer") {
      dueSoonAmount += info.pendingAmount;
      dueSoonCount += 1;
    } else {
      onTrackAmount += info.pendingAmount;
      onTrackCount += 1;
    }

    if (!bySupplier[inv.supplier_id]) {
      bySupplier[inv.supplier_id] = {
        supplierId: inv.supplier_id,
        balance: 0,
        overdueAmount: 0,
        dueSoonAmount: 0,
        openInvoicesCount: 0,
        nextDueDate: null,
      };
    }

    const entry = bySupplier[inv.supplier_id];
    entry.balance = Math.round((entry.balance + info.pendingAmount) * 100) / 100;
    entry.openInvoicesCount += 1;
    if (info.urgency === "vencida") {
      entry.overdueAmount = Math.round((entry.overdueAmount + info.pendingAmount) * 100) / 100;
    } else if (info.urgency === "por_vencer") {
      entry.dueSoonAmount = Math.round((entry.dueSoonAmount + info.pendingAmount) * 100) / 100;
    }
    if (!entry.nextDueDate || inv.due_date < entry.nextDueDate) {
      entry.nextDueDate = inv.due_date;
    }
  }

  const suppliersWithDebtCount = Object.values(bySupplier).filter((s) => s.balance > 0).length;

  return {
    kpis: {
      totalPayable: Math.round(totalPayable * 100) / 100,
      overdueAmount: Math.round(overdueAmount * 100) / 100,
      overdueCount,
      dueSoonAmount: Math.round(dueSoonAmount * 100) / 100,
      dueSoonCount,
      onTrackAmount: Math.round(onTrackAmount * 100) / 100,
      onTrackCount,
      paidInvoicesCount,
      suppliersWithDebtCount,
    },
    bySupplier,
  };
}

export function resolveSupplierCatalogEntry(
  item: SupplierCatalogItem,
  categoryMap: Map<string, Category>,
  productMap: Map<string, Product>,
  supplyMap: Map<string, SupplyItem>
): ResolvedCatalogEntry {
  if (item.product_id && productMap.has(item.product_id)) {
    return {
      item,
      label: productMap.get(item.product_id)!.name,
      kind: "producto",
    };
  }
  if (item.supply_item_id && supplyMap.has(item.supply_item_id)) {
    return {
      item,
      label: supplyMap.get(item.supply_item_id)!.name,
      kind: "insumo",
    };
  }
  if (item.category_id && categoryMap.has(item.category_id)) {
    return {
      item,
      label: categoryMap.get(item.category_id)!.name,
      kind: "categoria",
    };
  }
  return {
    item,
    label: item.custom_label?.trim() || "Artículo asociado",
    kind: "especialidad",
  };
}

/**
 * Búsqueda inversa inteligente: si el usuario busca "lociones" o "sandalias",
 * encuentra todos los proveedores que tengan ese término en sus etiquetas,
 * categorías vinculadas, productos, insumos, nombre o contacto.
 */
export function filterSuppliersByQuery(params: {
  suppliers: Supplier[];
  catalogItems: SupplierCatalogItem[];
  categories: Category[];
  products: Product[];
  supplies: SupplyItem[];
  query: string;
  activeTagFilter?: string | null;
}): SupplierSearchResult[] {
  const categoryMap = new Map(params.categories.map((c) => [c.id, c]));
  const productMap = new Map(params.products.map((p) => [p.id, p]));
  const supplyMap = new Map(params.supplies.map((s) => [s.id, s]));

  const catalogBySupplier = new Map<string, ResolvedCatalogEntry[]>();
  for (const item of params.catalogItems) {
    const resolved = resolveSupplierCatalogEntry(item, categoryMap, productMap, supplyMap);
    const list = catalogBySupplier.get(item.supplier_id) ?? [];
    list.push(resolved);
    catalogBySupplier.set(item.supplier_id, list);
  }

  const normQuery = normalizeSearchText(params.query || "");
  const normTag = params.activeTagFilter ? normalizeSearchText(params.activeTagFilter) : "";

  const results: SupplierSearchResult[] = [];

  for (const supplier of params.suppliers) {
    const allEntries = catalogBySupplier.get(supplier.id) ?? [];
    const tags = Array.isArray(supplier.specialty_tags) ? supplier.specialty_tags : [];

    // Filtro por etiqueta/rubro rápido si está activo
    if (normTag) {
      const matchesTagFilter =
        tags.some((t) => normalizeSearchText(t) === normTag) ||
        allEntries.some((e) => normalizeSearchText(e.label) === normTag);
      if (!matchesTagFilter) continue;
    }

    if (!normQuery) {
      results.push({ supplier, allEntries, matchedLabels: [] });
      continue;
    }

    const matchedLabels: string[] = [];

    for (const tag of tags) {
      if (normalizeSearchText(tag).includes(normQuery)) {
        matchedLabels.push(tag);
      }
    }
    for (const entry of allEntries) {
      if (
        normalizeSearchText(entry.label).includes(normQuery) ||
        (entry.item.supplier_sku &&
          normalizeSearchText(entry.item.supplier_sku).includes(normQuery))
      ) {
        if (!matchedLabels.includes(entry.label)) {
          matchedLabels.push(entry.label);
        }
      }
    }

    const baseFieldsMatch = [
      supplier.name,
      supplier.tax_id,
      supplier.contact_name,
      supplier.phone,
      supplier.city,
      supplier.notes,
    ].some((field) => field && normalizeSearchText(field).includes(normQuery));

    if (matchedLabels.length > 0 || baseFieldsMatch) {
      results.push({ supplier, allEntries, matchedLabels });
    }
  }

  return results;
}

/**
 * Construye enlace de WhatsApp 100% marca blanca para pedir cotización o reposición a un proveedor.
 */
export function buildSupplierWhatsAppUrl(params: {
  phone: string | null | undefined;
  supplierName: string;
  contactName?: string | null;
  businessName?: string | null;
  requestedTopic?: string | null;
}): string | null {
  const cleanPhone = formatWhatsAppPhone(params.phone);
  if (!cleanPhone) return null;

  const greetingTarget = params.contactName?.trim() || params.supplierName.trim();
  const business = params.businessName?.trim() || "nuestro negocio";
  const topicLine = params.requestedTopic?.trim()
    ? ` Necesitamos cotizar / solicitar reposición de *${params.requestedTopic.trim()}*.`
    : " Te escribimos para consultar disponibilidad y precios para un nuevo pedido.";

  const msg = `¡Hola ${greetingTarget}! 👋 Te saludamos desde *${business}*.${topicLine} ¿Nos puedes confirmar por favor? ¡Muchas gracias!`;
  return `https://wa.me/${cleanPhone}?text=${encodeURIComponent(msg)}`;
}
