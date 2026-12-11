import * as XLSX from "xlsx";
import { format } from "date-fns";
import { BRAND, BRAND_FILE_SLUG } from "@/config/brand";
import type { CashRegisterBreakdown, CashRegisterRecord } from "@/lib/cashRegister";
import type { Order, Product } from "@/types/database";

const CHANNEL_LABELS: Record<string, string> = {
  recoger: "Mostrador",
  mesa: "Mesas",
  domicilio: "Domicilio",
};

function sanitizeFilePart(value?: string | null): string {
  return (value || BRAND_FILE_SLUG)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

// ============================================================================
// 1. AUDITORÍA DE ANULACIONES Y DEVOLUCIONES
// ============================================================================

export interface VoidAuditChannelRow {
  channel: string;
  label: string;
  count: number;
  amount: number;
}

export interface VoidAuditResponsibleRow {
  id: string;
  name: string;
  count: number;
  amount: number;
}

export interface VoidAuditReasonRow {
  reason: string;
  count: number;
  amount: number;
}

export interface VoidAuditSummary {
  voidCount: number;
  totalOrdersCount: number;
  voidRatePercent: number;
  totalVoidedAmount: number;
  cancelledOrders: Order[];
  byChannel: VoidAuditChannelRow[];
  byResponsible: VoidAuditResponsibleRow[];
  byReason: VoidAuditReasonRow[];
}

/**
 * Resume las órdenes anuladas de un período: tasa de anulación, monto total
 * perdido y desgloses por canal, responsable y motivo.
 */
export function computeVoidAuditSummary(
  orders: Order[],
  profileMap: Record<string, string> = {}
): VoidAuditSummary {
  const totalOrdersCount = orders.length;
  const cancelledOrders = orders
    .filter((o) => o.status === "cancelado")
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

  const voidCount = cancelledOrders.length;
  let totalVoidedAmount = 0;

  const channelMap = new Map<string, VoidAuditChannelRow>();
  const responsibleMap = new Map<string, VoidAuditResponsibleRow>();
  const reasonMap = new Map<string, VoidAuditReasonRow>();

  for (const o of cancelledOrders) {
    const amount = Math.max(0, Number(o.total_amount || 0));
    totalVoidedAmount += amount;

    const ch = o.type || "recoger";
    const chEntry = channelMap.get(ch) ?? {
      channel: ch,
      label: CHANNEL_LABELS[ch] ?? ch,
      count: 0,
      amount: 0,
    };
    chEntry.count += 1;
    chEntry.amount += amount;
    channelMap.set(ch, chEntry);

    const respId = o.waiter_id || o.delivery_person_id || "sin_asignar";
    const respName =
      respId === "sin_asignar"
        ? "Sin responsable"
        : profileMap[respId]?.trim() || "Sin responsable";
    const respEntry = responsibleMap.get(respId) ?? {
      id: respId,
      name: respName,
      count: 0,
      amount: 0,
    };
    respEntry.count += 1;
    respEntry.amount += amount;
    responsibleMap.set(respId, respEntry);

    const reason = o.rejection_reason?.trim() || "Sin motivo registrado";
    const reasonKey = reason.toLowerCase();
    const reasonEntry = reasonMap.get(reasonKey) ?? {
      reason,
      count: 0,
      amount: 0,
    };
    reasonEntry.count += 1;
    reasonEntry.amount += amount;
    reasonMap.set(reasonKey, reasonEntry);
  }

  const voidRatePercent =
    totalOrdersCount > 0 ? (voidCount / totalOrdersCount) * 100 : 0;

  const byChannel = Array.from(channelMap.values()).sort((a, b) => b.amount - a.amount);
  const byResponsible = Array.from(responsibleMap.values()).sort(
    (a, b) => b.amount - a.amount
  );
  const byReason = Array.from(reasonMap.values()).sort(
    (a, b) => b.count - a.count || b.amount - a.amount
  );

  return {
    voidCount,
    totalOrdersCount,
    voidRatePercent,
    totalVoidedAmount,
    cancelledOrders,
    byChannel,
    byResponsible,
    byReason,
  };
}

/**
 * Exporta a Excel la bitácora detallada de órdenes anuladas del período.
 */
export function exportVoidAuditToExcel(
  cancelledOrders: Order[],
  profileMap: Record<string, string>,
  periodLabel: string,
  businessName?: string | null
): void {
  const displayBusiness = (businessName || BRAND.productName).trim();
  const rows: (string | number)[][] = [
    [`AUDITORÍA DE ANULACIONES — ${displayBusiness.toUpperCase()}`, "", "", "", "", "", "", ""],
    ["Período", periodLabel, "Generado", format(new Date(), "dd/MM/yyyy HH:mm"), "", "", "", ""],
    ["", "", "", "", "", "", "", ""],
    [
      "# Orden",
      "Fecha",
      "Canal",
      "Responsable",
      "Cliente",
      "Medio de Pago",
      "Monto Anulado (COP)",
      "Motivo de Anulación",
    ],
  ];

  let totalAmount = 0;
  for (const o of cancelledOrders) {
    const amount = Math.round(Number(o.total_amount || 0));
    totalAmount += amount;
    const respId = o.waiter_id || o.delivery_person_id || "";
    rows.push([
      o.order_number,
      format(new Date(o.created_at), "dd/MM/yyyy HH:mm"),
      CHANNEL_LABELS[o.type] ?? o.type,
      respId ? profileMap[respId] ?? "Sin responsable" : "Sin responsable",
      o.client_name?.trim() || "Mostrador / General",
      o.payment_method || "—",
      amount,
      o.rejection_reason?.trim() || "Sin motivo registrado",
    ]);
  }

  rows.push(["TOTAL", "", "", "", "", "", Math.round(totalAmount), `${cancelledOrders.length} orden(es)`]);

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws["!cols"] = [
    { wch: 10 },
    { wch: 18 },
    { wch: 14 },
    { wch: 24 },
    { wch: 24 },
    { wch: 16 },
    { wch: 20 },
    { wch: 42 },
  ];
  XLSX.utils.book_append_sheet(wb, ws, "Auditoria Anulaciones");

  const fileName = `Auditoria_Anulaciones_${sanitizeFilePart(businessName)}_${sanitizeFilePart(
    periodLabel
  )}.xlsx`;
  XLSX.writeFile(wb, fileName);
}

// ============================================================================
// 2. VALORIZACIÓN TOTAL DE INVENTARIO ($ COSTO CPP VS. PRECIO DE VENTA)
// ============================================================================

export interface ProductValuationRow {
  productId: string;
  name: string;
  sku: string;
  stock: number;
  unitCost: number;
  unitPrice: number;
  costValue: number;
  retailValue: number;
  projectedProfit: number;
  marginPercent: number;
}

export interface ProductInventoryValuation {
  trackedProductsCount: number;
  totalUnits: number;
  totalCostValue: number;
  totalRetailValue: number;
  projectedProfit: number;
  projectedMarginPercent: number;
  missingCostCount: number;
  outOfStockCount: number;
  rows: ProductValuationRow[];
}

function isDirectTrackedProduct(p: Product): boolean {
  return p.inventory_mode === "direct" || (!p.inventory_mode && p.track_inventory === true);
}

/**
 * Calcula la valorización del inventario directo en bodega comparando
 * el capital invertido a Costo CPP contra el valor potencial de venta.
 */
export function computeProductInventoryValuation(
  products: Product[]
): ProductInventoryValuation {
  const directProducts = products.filter(isDirectTrackedProduct);
  let totalUnits = 0;
  let totalCostValue = 0;
  let totalRetailValue = 0;
  let missingCostCount = 0;
  let outOfStockCount = 0;
  const rows: ProductValuationRow[] = [];

  for (const p of directProducts) {
    const rawStock = Number(p.stock_quantity || 0);
    const positiveStock = Math.max(0, rawStock);
    const unitCost = Math.max(0, Number(p.cost || 0));
    const unitPrice = Math.max(0, Number(p.price || 0));

    if (rawStock <= 0) {
      outOfStockCount += 1;
    }
    if (positiveStock > 0 && unitCost <= 0) {
      missingCostCount += 1;
    }

    const costValue = positiveStock * unitCost;
    const retailValue = positiveStock * unitPrice;
    const projectedProfit = retailValue - costValue;
    const marginPercent = retailValue > 0 ? (projectedProfit / retailValue) * 100 : 0;

    totalUnits += positiveStock;
    totalCostValue += costValue;
    totalRetailValue += retailValue;

    rows.push({
      productId: p.id,
      name: p.name,
      sku: p.sku || p.barcode || "",
      stock: positiveStock,
      unitCost,
      unitPrice,
      costValue,
      retailValue,
      projectedProfit,
      marginPercent,
    });
  }

  rows.sort((a, b) => b.costValue - a.costValue || b.retailValue - a.retailValue);

  const projectedProfit = totalRetailValue - totalCostValue;
  const projectedMarginPercent =
    totalRetailValue > 0 ? (projectedProfit / totalRetailValue) * 100 : 0;

  return {
    trackedProductsCount: directProducts.length,
    totalUnits,
    totalCostValue,
    totalRetailValue,
    projectedProfit,
    projectedMarginPercent,
    missingCostCount,
    outOfStockCount,
    rows,
  };
}

/**
 * Exporta a Excel el resumen y detalle de valorización de inventario en bodega.
 */
export function exportInventoryValuationToExcel(
  valuation: ProductInventoryValuation,
  businessName?: string | null
): void {
  const displayBusiness = (businessName || BRAND.productName).trim();

  const summarySheetRows: (string | number)[][] = [
    [`VALORIZACIÓN DE INVENTARIO — ${displayBusiness.toUpperCase()}`, ""],
    ["Fecha exportación", format(new Date(), "dd/MM/yyyy HH:mm")],
    ["", ""],
    ["INDICADOR", "VALOR"],
    ["Productos con stock directo", valuation.trackedProductsCount],
    ["Unidades totales en bodega", Math.round(valuation.totalUnits * 100) / 100],
    ["Capital invertido (Costo CPP)", Math.round(valuation.totalCostValue)],
    ["Valor potencial de venta", Math.round(valuation.totalRetailValue)],
    ["Ganancia bruta proyectada", Math.round(valuation.projectedProfit)],
    ["Margen bruto proyectado (%)", `${valuation.projectedMarginPercent.toFixed(1)}%`],
    ["Productos con stock sin costo", valuation.missingCostCount],
    ["Productos agotados (<= 0)", valuation.outOfStockCount],
  ];

  const detailRows: (string | number)[][] = [
    [
      "Producto",
      "SKU / Código",
      "Stock Actual",
      "Costo Unitario (CPP)",
      "Precio Venta",
      "Valor en Costo",
      "Valor en Venta",
      "Ganancia Proyectada",
      "Margen %",
    ],
    ...valuation.rows.map((r) => [
      r.name,
      r.sku || "—",
      r.stock,
      Math.round(r.unitCost),
      Math.round(r.unitPrice),
      Math.round(r.costValue),
      Math.round(r.retailValue),
      Math.round(r.projectedProfit),
      `${r.marginPercent.toFixed(1)}%`,
    ]),
  ];

  const wb = XLSX.utils.book_new();
  const wsSummary = XLSX.utils.aoa_to_sheet(summarySheetRows);
  wsSummary["!cols"] = [{ wch: 34 }, { wch: 24 }];
  XLSX.utils.book_append_sheet(wb, wsSummary, "Resumen");

  const wsDetail = XLSX.utils.aoa_to_sheet(detailRows);
  wsDetail["!cols"] = [
    { wch: 32 },
    { wch: 18 },
    { wch: 14 },
    { wch: 20 },
    { wch: 16 },
    { wch: 18 },
    { wch: 18 },
    { wch: 20 },
    { wch: 12 },
  ];
  XLSX.utils.book_append_sheet(wb, wsDetail, "Detalle Valorizacion");

  const fileName = `Valorizacion_Inventario_${sanitizeFilePart(businessName)}_${format(
    new Date(),
    "yyyyMMdd"
  )}.xlsx`;
  XLSX.writeFile(wb, fileName);
}

// ============================================================================
// 3. COMPARATIVO DE ARQUEOS POR CAJERO Y TURNO
// ============================================================================

export interface CashierShiftComparisonRow {
  cashierId: string;
  cashierName: string;
  shiftsCount: number;
  closedShiftsCount: number;
  totalSales: number;
  cashSales: number;
  nonCashSales: number;
  totalExpenses: number;
  netDifference: number;
  shortagesCount: number;
  avgSalesPerShift: number;
}

export interface CashierShiftComparisonSummary {
  rows: CashierShiftComparisonRow[];
  totalShifts: number;
  totalSales: number;
  totalNetDifference: number;
  totalShortagesCount: number;
}

/**
 * Agrupa los arqueos de caja por cajero para comparar volumen de ventas,
 * egresos y diferencias acumuladas (sobrantes/faltantes) entre turnos.
 */
export function computeCashierShiftComparison(
  registers: CashRegisterRecord[],
  breakdownById: Map<string, CashRegisterBreakdown>,
  profileMap: Record<string, string> = {}
): CashierShiftComparisonSummary {
  const byCashier = new Map<string, CashierShiftComparisonRow>();
  let totalSales = 0;
  let totalNetDifference = 0;
  let totalShortagesCount = 0;

  for (const r of registers) {
    const cashierId = r.opened_by ?? "sin_asignar";
    const cashierName =
      cashierId === "sin_asignar"
        ? "Sin asignar"
        : profileMap[cashierId]?.trim() || "Sin asignar";

    const b = breakdownById.get(r.id);
    const shiftTotalSales = b ? b.totalSales : Number(r.total_sold || 0);
    const shiftCashSales = b ? b.cashSales : Number(r.total_sold || 0);
    const shiftNonCashSales = b ? b.nonCashSales : 0;
    const shiftExpenses = b ? b.totalExpenses : Number(r.total_withdrawn || 0);

    const existing = byCashier.get(cashierId) ?? {
      cashierId,
      cashierName,
      shiftsCount: 0,
      closedShiftsCount: 0,
      totalSales: 0,
      cashSales: 0,
      nonCashSales: 0,
      totalExpenses: 0,
      netDifference: 0,
      shortagesCount: 0,
      avgSalesPerShift: 0,
    };

    existing.shiftsCount += 1;
    existing.totalSales += shiftTotalSales;
    existing.cashSales += shiftCashSales;
    existing.nonCashSales += shiftNonCashSales;
    existing.totalExpenses += shiftExpenses;

    if (r.status === "closed" && r.difference !== null && r.difference !== undefined) {
      const diff = Number(r.difference || 0);
      existing.closedShiftsCount += 1;
      existing.netDifference = Math.round((existing.netDifference + diff) * 100) / 100;
      totalNetDifference = Math.round((totalNetDifference + diff) * 100) / 100;
      if (diff < 0) {
        existing.shortagesCount += 1;
        totalShortagesCount += 1;
      }
    }

    totalSales += shiftTotalSales;
    byCashier.set(cashierId, existing);
  }

  const rows = Array.from(byCashier.values())
    .map((row) => ({
      ...row,
      avgSalesPerShift: row.shiftsCount > 0 ? row.totalSales / row.shiftsCount : 0,
    }))
    .sort((a, b) => b.totalSales - a.totalSales);

  return {
    rows,
    totalShifts: registers.length,
    totalSales,
    totalNetDifference,
    totalShortagesCount,
  };
}
