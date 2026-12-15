import * as XLSX from "xlsx";

export interface ProfitabilityOrderInput {
  id: string;
  total_amount: number;
  delivery_fee?: number | null;
  tip_amount?: number | null;
  status: string;
  inventory_deducted?: boolean | null;
  created_at: string;
  closed_at?: string | null;
}

export interface ProfitabilityMovementInput {
  id: string;
  movement_type: string;
  total_cost: number;
  created_at: string;
  reference_order_item_id?: string | null;
  product_id?: string | null;
  supply_item_id?: string | null;
}

export interface RankingOrderItemInput {
  id: string;
  order_id: string;
  product_id: string | null;
  quantity: number;
  unit_price: number;
  unit_cost?: number | null;
  status: string;
  modifiers?: unknown;
  products?: {
    id: string;
    name: string;
    cost?: number | null;
    inventory_mode?: string | null;
    categories?: { name: string } | null;
  } | null;
  order_item_modifiers?: {
    price_extra?: number | null;
    modifier_options?: {
      id: string;
      name: string;
      modifier_groups?: { name: string; public_name?: string | null } | null;
    } | null;
  }[];
}

export interface ProductRankingItem {
  productId: string;
  productName: string;
  categoryName: string;
  unitsSold: number;
  revenue: number;
  cost: number;
  grossProfit: number;
  marginPct: number;
  revenueSharePct: number;
  costSource: "kardex" | "snapshot" | "estimated" | "none";
}

export interface FlavorRankingItem {
  key: string;
  optionName: string;
  groupName: string;
  timesSelected: number;
  extraRevenue: number;
  sharePct: number;
}

export interface SalesRankingResult {
  products: ProductRankingItem[];
  flavors: FlavorRankingItem[];
  totalUnitsSold: number;
  totalFlavorSelections: number;
}

export interface ProfitabilityExpenseInput {
  id: string;
  amount: number;
  category_id: string;
  expense_date: string;
  provider?: string | null;
  payment_method?: string | null;
  notes?: string | null;
  expense_categories?: { name: string } | null;
}

export interface ExpenseCategorySummary {
  categoryId: string;
  categoryName: string;
  total: number;
  count: number;
  isInventoryPurchase: boolean;
  excluded: boolean;
}

export interface ProfitabilityReport {
  closedOrdersCount: number;
  ordersWithoutInventoryDeductionCount: number;
  grossSales: number;
  deliveryFeesTotal: number;
  tipsTotal: number;
  netSales: number;
  cogsSalesOut: number;
  cogsReversals: number;
  kardexNetCogs: number;
  kardexRecipeCogs: number;
  kardexDirectCogs: number;
  fallbackCogs: number;
  snapshotFallbackCogs: number;
  catalogFallbackCogs: number;
  kardexCostedItemsCount: number;
  fallbackCostedItemsCount: number;
  uncostedItemsCount: number;
  uncostedProductNames: string[];
  netCogs: number;
  wasteCost: number;
  totalDirectCost: number;
  inventoryPurchasesTotal: number;
  grossProfit: number;
  grossMarginPct: number;
  operatingExpensesTotal: number;
  excludedInventoryExpensesTotal: number;
  allExpensesTotal: number;
  expensesByCategory: ExpenseCategorySummary[];
  netProfit: number;
  netMarginPct: number;
  breakEvenSales: number | null;
  breakEvenProgressPct: number | null;
  breakEvenGap: number | null;
}

export interface ProfitabilityOptions {
  excludeInventoryPurchaseExpenses?: boolean;
  excludeDeliveryFeesFromSales?: boolean;
}

function normalizeText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

const INVENTORY_PURCHASE_KEYWORDS = [
  "insumo",
  "insumos",
  "empaque",
  "empaques",
  "bolsa",
  "bolsas",
  "desechable",
  "desechables",
  "fruta",
  "frutas",
  "materia prima",
  "mercancia",
  "inventario",
];

/**
 * Detecta categorías de Gastos que normalmente representan compras de inventario/insumos
 * para evitar descontarlas dos veces cuando el Costo de Ventas ya se calcula por Kardex.
 */
export function isInventoryPurchaseCategory(categoryName: string): boolean {
  const norm = normalizeText(categoryName || "");
  if (!norm) return false;
  return INVENTORY_PURCHASE_KEYWORDS.some((kw) => norm.includes(kw));
}

/**
 * Agrega el costo neto de Kardex por order_item_id (venta_salida - reversion_cancelacion).
 */
function buildKardexCostByOrderItemMap(
  movements: ProfitabilityMovementInput[]
): Map<string, number> {
  const costByOrderItemId = new Map<string, number>();
  for (const m of movements) {
    const itemId = m.reference_order_item_id;
    if (!itemId) continue;
    const cost = Math.abs(Number(m.total_cost || 0));
    if (m.movement_type === "venta_salida") {
      costByOrderItemId.set(itemId, (costByOrderItemId.get(itemId) || 0) + cost);
    } else if (m.movement_type === "reversion_cancelacion") {
      costByOrderItemId.set(
        itemId,
        Math.max(0, (costByOrderItemId.get(itemId) || 0) - cost)
      );
    }
  }
  return costByOrderItemId;
}

export function computeProfitabilityReport(
  orders: ProfitabilityOrderInput[],
  movements: ProfitabilityMovementInput[],
  expenses: ProfitabilityExpenseInput[],
  options: ProfitabilityOptions = {},
  orderItems: RankingOrderItemInput[] = []
): ProfitabilityReport {
  const {
    excludeInventoryPurchaseExpenses = true,
    excludeDeliveryFeesFromSales = false,
  } = options;

  const closedOrders = orders.filter((o) => o.status === "cerrado");
  const closedOrdersCount = closedOrders.length;
  const closedOrderIdSet = new Set(closedOrders.map((o) => o.id));
  const ordersWithoutInventoryDeductionCount = closedOrders.filter(
    (o) => o.inventory_deducted === false
  ).length;

  const grossSales = closedOrders.reduce(
    (sum, o) => sum + Number(o.total_amount || 0),
    0
  );
  const deliveryFeesTotal = closedOrders.reduce(
    (sum, o) => sum + Number(o.delivery_fee || 0),
    0
  );
  const tipsTotal = closedOrders.reduce(
    (sum, o) => sum + Number(o.tip_amount || 0),
    0
  );

  const netSales = excludeDeliveryFeesFromSales
    ? Math.max(0, grossSales - deliveryFeesTotal)
    : grossSales;

  let cogsSalesOut = 0;
  let cogsReversals = 0;
  let kardexRecipeSalesOut = 0;
  let kardexRecipeReversals = 0;
  let kardexDirectSalesOut = 0;
  let kardexDirectReversals = 0;
  let wasteCost = 0;
  let inventoryPurchasesTotal = 0;

  for (const m of movements) {
    const cost = Math.abs(Number(m.total_cost || 0));
    switch (m.movement_type) {
      case "venta_salida":
        cogsSalesOut += cost;
        if (m.supply_item_id) {
          kardexRecipeSalesOut += cost;
        } else if (m.product_id) {
          kardexDirectSalesOut += cost;
        }
        break;
      case "reversion_cancelacion":
        cogsReversals += cost;
        if (m.supply_item_id) {
          kardexRecipeReversals += cost;
        } else if (m.product_id) {
          kardexDirectReversals += cost;
        }
        break;
      case "merma_desperdicio":
      case "ajuste_negativo":
        wasteCost += cost;
        break;
      case "compra_entrada":
        inventoryPurchasesTotal += cost;
        break;
      default:
        break;
    }
  }

  const kardexNetCogs = Math.max(0, cogsSalesOut - cogsReversals);
  const kardexRecipeCogs = Math.max(0, kardexRecipeSalesOut - kardexRecipeReversals);
  const kardexDirectCogs = Math.max(0, kardexDirectSalesOut - kardexDirectReversals);

  // Prioridad 1: Kardex real (ya incluido en kardexNetCogs).
  // Prioridad 2a/2b: Respaldo por costo unitario (snapshot order_items.unit_cost o products.cost)
  // exclusivamente para ítems activos de órdenes cerradas que NO tuvieron costo en Kardex.
  const costByOrderItemId = buildKardexCostByOrderItemMap(movements);
  let fallbackCogs = 0;
  let snapshotFallbackCogs = 0;
  let catalogFallbackCogs = 0;
  let kardexCostedItemsCount = 0;
  let fallbackCostedItemsCount = 0;
  let uncostedItemsCount = 0;
  const uncostedNamesSet = new Set<string>();

  for (const item of orderItems) {
    if (item.status !== "activo") continue;
    if (!closedOrderIdSet.has(item.order_id)) continue;
    const qty = Number(item.quantity || 0);
    if (qty <= 0) continue;

    const kardexCost = costByOrderItemId.get(item.id) ?? 0;
    if (kardexCost > 0) {
      kardexCostedItemsCount += 1;
      continue;
    }

    const snapshotUnitCost = Number(item.unit_cost || 0);
    if (snapshotUnitCost > 0) {
      const lineCost = snapshotUnitCost * qty;
      fallbackCogs += lineCost;
      snapshotFallbackCogs += lineCost;
      fallbackCostedItemsCount += 1;
      continue;
    }

    const catalogUnitCost = Number(item.products?.cost || 0);
    if (catalogUnitCost > 0) {
      const lineCost = catalogUnitCost * qty;
      fallbackCogs += lineCost;
      catalogFallbackCogs += lineCost;
      fallbackCostedItemsCount += 1;
      continue;
    }

    uncostedItemsCount += 1;
    uncostedNamesSet.add(item.products?.name || "Producto sin nombre");
  }

  const netCogs = kardexNetCogs + fallbackCogs;
  const totalDirectCost = netCogs + wasteCost;
  const grossProfit = netSales - totalDirectCost;
  const grossMarginPct = netSales > 0 ? (grossProfit / netSales) * 100 : 0;

  const categoryMap = new Map<string, ExpenseCategorySummary>();
  let operatingExpensesTotal = 0;
  let excludedInventoryExpensesTotal = 0;
  let allExpensesTotal = 0;

  for (const exp of expenses) {
    const amount = Number(exp.amount || 0);
    allExpensesTotal += amount;
    const catName = exp.expense_categories?.name || "Sin categoría";
    const isInvCat = isInventoryPurchaseCategory(catName);
    const shouldExclude = excludeInventoryPurchaseExpenses && isInvCat;

    if (shouldExclude) {
      excludedInventoryExpensesTotal += amount;
    } else {
      operatingExpensesTotal += amount;
    }

    const key = exp.category_id || catName;
    const existing = categoryMap.get(key);
    if (existing) {
      existing.total += amount;
      existing.count += 1;
    } else {
      categoryMap.set(key, {
        categoryId: key,
        categoryName: catName,
        total: amount,
        count: 1,
        isInventoryPurchase: isInvCat,
        excluded: shouldExclude,
      });
    }
  }

  const expensesByCategory = Array.from(categoryMap.values()).sort(
    (a, b) => b.total - a.total
  );

  const netProfit = grossProfit - operatingExpensesTotal;
  const netMarginPct = netSales > 0 ? (netProfit / netSales) * 100 : 0;

  let breakEvenSales: number | null = null;
  let breakEvenProgressPct: number | null = null;
  let breakEvenGap: number | null = null;

  if (operatingExpensesTotal > 0 && grossMarginPct > 0) {
    breakEvenSales = operatingExpensesTotal / (grossMarginPct / 100);
    breakEvenProgressPct = Math.min(
      999,
      (netSales / breakEvenSales) * 100
    );
    breakEvenGap = netSales - breakEvenSales;
  }

  return {
    closedOrdersCount,
    ordersWithoutInventoryDeductionCount,
    grossSales,
    deliveryFeesTotal,
    tipsTotal,
    netSales,
    cogsSalesOut,
    cogsReversals,
    kardexNetCogs,
    kardexRecipeCogs,
    kardexDirectCogs,
    fallbackCogs,
    snapshotFallbackCogs,
    catalogFallbackCogs,
    kardexCostedItemsCount,
    fallbackCostedItemsCount,
    uncostedItemsCount,
    uncostedProductNames: Array.from(uncostedNamesSet),
    netCogs,
    wasteCost,
    totalDirectCost,
    inventoryPurchasesTotal,
    grossProfit,
    grossMarginPct,
    operatingExpensesTotal,
    excludedInventoryExpensesTotal,
    allExpensesTotal,
    expensesByCategory,
    netProfit,
    netMarginPct,
    breakEvenSales,
    breakEvenProgressPct,
    breakEvenGap,
  };
}

export function computeSalesRanking(
  orderItems: RankingOrderItemInput[],
  movements: ProfitabilityMovementInput[]
): SalesRankingResult {
  const costByOrderItemId = buildKardexCostByOrderItemMap(movements);

  const productMap = new Map<
    string,
    {
      productId: string;
      productName: string;
      categoryName: string;
      unitsSold: number;
      revenue: number;
      cost: number;
      hasKardexCost: boolean;
      hasSnapshotCost: boolean;
      hasEstimatedCost: boolean;
    }
  >();

  const flavorMap = new Map<
    string,
    {
      key: string;
      optionName: string;
      groupName: string;
      timesSelected: number;
      extraRevenue: number;
    }
  >();

  let totalRevenue = 0;
  let totalUnitsSold = 0;
  let totalFlavorSelections = 0;

  for (const item of orderItems) {
    if (item.status !== "activo") continue;
    const qty = Number(item.quantity || 0);
    if (qty <= 0) continue;

    const unitPrice = Number(item.unit_price || 0);
    const lineRevenue = qty * unitPrice;
    totalRevenue += lineRevenue;
    totalUnitsSold += qty;

    const productId = item.product_id || item.products?.id || `unknown-${item.id}`;
    const productName = item.products?.name || "Producto sin nombre";
    const categoryName = item.products?.categories?.name || "Sin categoría";

    const kardexCost = costByOrderItemId.get(item.id);
    let lineCost = 0;
    let usedKardex = false;
    let usedSnapshot = false;
    let usedEstimated = false;

    if (kardexCost !== undefined && kardexCost > 0) {
      lineCost = kardexCost;
      usedKardex = true;
    } else if (Number(item.unit_cost || 0) > 0) {
      lineCost = Number(item.unit_cost || 0) * qty;
      usedSnapshot = true;
    } else if (Number(item.products?.cost || 0) > 0) {
      lineCost = Number(item.products?.cost || 0) * qty;
      usedEstimated = true;
    }

    const existingProd = productMap.get(productId);
    if (existingProd) {
      existingProd.unitsSold += qty;
      existingProd.revenue += lineRevenue;
      existingProd.cost += lineCost;
      existingProd.hasKardexCost = existingProd.hasKardexCost || usedKardex;
      existingProd.hasSnapshotCost = existingProd.hasSnapshotCost || usedSnapshot;
      existingProd.hasEstimatedCost = existingProd.hasEstimatedCost || usedEstimated;
    } else {
      productMap.set(productId, {
        productId,
        productName,
        categoryName,
        unitsSold: qty,
        revenue: lineRevenue,
        cost: lineCost,
        hasKardexCost: usedKardex,
        hasSnapshotCost: usedSnapshot,
        hasEstimatedCost: usedEstimated,
      });
    }

    // Extraer sabores / modificadores seleccionados (JSONB preferido; respaldo en tabla relacional)
    const jsonMods = Array.isArray(item.modifiers) ? item.modifiers : [];
    const normalizedMods: {
      key: string;
      optionName: string;
      groupName: string;
      priceExtra: number;
    }[] = [];

    if (jsonMods.length > 0) {
      for (const m of jsonMods as any[]) {
        const optionName = String(m?.option_name || m?.name || "").trim();
        if (!optionName) continue;
        const groupName = String(m?.group_name || "Modificador").trim() || "Modificador";
        const key = String(m?.option_id || `${groupName.toLowerCase()}::${optionName.toLowerCase()}`);
        normalizedMods.push({
          key,
          optionName,
          groupName,
          priceExtra: Number(m?.price_extra || 0),
        });
      }
    } else if (Array.isArray(item.order_item_modifiers)) {
      for (const m of item.order_item_modifiers) {
        const opt = m?.modifier_options;
        const optionName = String(opt?.name || "").trim();
        if (!optionName) continue;
        const groupName =
          String(opt?.modifier_groups?.public_name || opt?.modifier_groups?.name || "Modificador").trim();
        const key = String(opt?.id || `${groupName.toLowerCase()}::${optionName.toLowerCase()}`);
        normalizedMods.push({
          key,
          optionName,
          groupName,
          priceExtra: Number(m?.price_extra || 0),
        });
      }
    }

    for (const mod of normalizedMods) {
      totalFlavorSelections += qty;
      const existingFlav = flavorMap.get(mod.key);
      if (existingFlav) {
        existingFlav.timesSelected += qty;
        existingFlav.extraRevenue += mod.priceExtra * qty;
      } else {
        flavorMap.set(mod.key, {
          key: mod.key,
          optionName: mod.optionName,
          groupName: mod.groupName,
          timesSelected: qty,
          extraRevenue: mod.priceExtra * qty,
        });
      }
    }
  }

  const products: ProductRankingItem[] = Array.from(productMap.values())
    .map((p) => {
      const grossProfit = p.revenue - p.cost;
      const marginPct = p.revenue > 0 ? (grossProfit / p.revenue) * 100 : 0;
      const revenueSharePct = totalRevenue > 0 ? (p.revenue / totalRevenue) * 100 : 0;
      const costSource: ProductRankingItem["costSource"] = p.hasKardexCost
        ? "kardex"
        : p.hasSnapshotCost
        ? "snapshot"
        : p.hasEstimatedCost
        ? "estimated"
        : "none";
      return {
        productId: p.productId,
        productName: p.productName,
        categoryName: p.categoryName,
        unitsSold: p.unitsSold,
        revenue: p.revenue,
        cost: p.cost,
        grossProfit,
        marginPct,
        revenueSharePct,
        costSource,
      };
    })
    .sort((a, b) => b.unitsSold - a.unitsSold || b.revenue - a.revenue);

  const flavors: FlavorRankingItem[] = Array.from(flavorMap.values())
    .map((f) => ({
      ...f,
      sharePct: totalFlavorSelections > 0 ? (f.timesSelected / totalFlavorSelections) * 100 : 0,
    }))
    .sort((a, b) => b.timesSelected - a.timesSelected || b.extraRevenue - a.extraRevenue);

  return {
    products,
    flavors,
    totalUnitsSold,
    totalFlavorSelections,
  };
}

export function exportProfitabilityToExcel(
  report: ProfitabilityReport,
  periodLabel: string,
  expenses: ProfitabilityExpenseInput[],
  ranking?: SalesRankingResult,
  businessName = "MI NEGOCIO"
): void {
  const wb = XLSX.utils.book_new();

  const summaryRows = [
    [`ESTADO DE RESULTADOS (P&G) — ${businessName.toUpperCase()}`, ""],
    ["Período", periodLabel],
    ["Órdenes cerradas", report.closedOrdersCount],
    ["", ""],
    ["CONCEPTO", "VALOR (COP)"],
    ["(+) Ventas Netas del Período", Math.round(report.netSales)],
    ["(-) Costo Real en Kardex (Recetas / Stock Directo)", -Math.round(report.kardexNetCogs)],
    ["(-) Costo Unitario de Referencia (Sin Kardex)", -Math.round(report.fallbackCogs)],
    ["(-) Mermas y Desperdicios (Kardex)", -Math.round(report.wasteCost)],
    ["(=) UTILIDAD BRUTA", Math.round(report.grossProfit)],
    ["% Margen Bruto", `${report.grossMarginPct.toFixed(1)}%`],
    ["(-) Gastos Operativos y Fijos", -Math.round(report.operatingExpensesTotal)],
    ["(=) GANANCIA NETA REAL", Math.round(report.netProfit)],
    ["% Margen Neto", `${report.netMarginPct.toFixed(1)}%`],
    ["", ""],
    [
      "Punto de Equilibrio Estimado (Ventas necesarias)",
      report.breakEvenSales !== null ? Math.round(report.breakEvenSales) : "N/A",
    ],
    [
      "Compras de Inventario en Kardex (informativo, no duplicado)",
      Math.round(report.inventoryPurchasesTotal),
    ],
    [
      "Gastos de compra de insumos excluidos (para evitar doble conteo)",
      Math.round(report.excludedInventoryExpensesTotal),
    ],
  ];

  const wsSummary = XLSX.utils.aoa_to_sheet(summaryRows);
  wsSummary["!cols"] = [{ wch: 52 }, { wch: 22 }];
  XLSX.utils.book_append_sheet(wb, wsSummary, "Estado_Resultados");

  const catRows = [
    ["Categoría", "Registros", "Total (COP)", "Incluido en P&G"],
    ...report.expensesByCategory.map((c) => [
      c.categoryName,
      c.count,
      Math.round(c.total),
      c.excluded ? "Excluido (compra insumos)" : "Sí",
    ]),
  ];
  const wsCats = XLSX.utils.aoa_to_sheet(catRows);
  wsCats["!cols"] = [{ wch: 30 }, { wch: 12 }, { wch: 18 }, { wch: 26 }];
  XLSX.utils.book_append_sheet(wb, wsCats, "Gastos_por_Categoria");

  const detailRows = [
    ["Fecha", "Categoría", "Proveedor", "Medio Pago", "Comentario", "Monto (COP)"],
    ...expenses.map((e) => [
      (e.expense_date || "").slice(0, 10),
      e.expense_categories?.name || "Sin categoría",
      e.provider || "",
      e.payment_method || "",
      e.notes || "",
      Math.round(Number(e.amount || 0)),
    ]),
  ];
  const wsDetail = XLSX.utils.aoa_to_sheet(detailRows);
  wsDetail["!cols"] = [
    { wch: 14 },
    { wch: 24 },
    { wch: 22 },
    { wch: 16 },
    { wch: 34 },
    { wch: 16 },
  ];
  XLSX.utils.book_append_sheet(wb, wsDetail, "Detalle_Gastos");

  if (ranking && ranking.products.length > 0) {
    const costSourceLabels: Record<ProductRankingItem["costSource"], string> = {
      kardex: "Kardex",
      snapshot: "Costo histórico",
      estimated: "Costo ficha",
      none: "Sin costo",
    };
    const prodRows = [
      ["Posición", "Producto", "Categoría", "Unidades", "Ingresos (COP)", "Costo (COP)", "Origen del Costo", "Utilidad Bruta (COP)", "% Margen"],
      ...ranking.products.map((p, idx) => [
        idx + 1,
        p.productName,
        p.categoryName,
        p.unitsSold,
        Math.round(p.revenue),
        Math.round(p.cost),
        costSourceLabels[p.costSource],
        Math.round(p.grossProfit),
        `${p.marginPct.toFixed(1)}%`,
      ]),
    ];
    const wsProd = XLSX.utils.aoa_to_sheet(prodRows);
    wsProd["!cols"] = [
      { wch: 10 },
      { wch: 28 },
      { wch: 20 },
      { wch: 12 },
      { wch: 18 },
      { wch: 18 },
      { wch: 16 },
      { wch: 20 },
      { wch: 12 },
    ];
    XLSX.utils.book_append_sheet(wb, wsProd, "Top_Productos");
  }

  if (ranking && ranking.flavors.length > 0) {
    const flavRows = [
      ["Posición", "Sabor / Modificador", "Grupo", "Veces Elegido", "Ingreso Extra (COP)", "% Participación"],
      ...ranking.flavors.map((f, idx) => [
        idx + 1,
        f.optionName,
        f.groupName,
        f.timesSelected,
        Math.round(f.extraRevenue),
        `${f.sharePct.toFixed(1)}%`,
      ]),
    ];
    const wsFlav = XLSX.utils.aoa_to_sheet(flavRows);
    wsFlav["!cols"] = [
      { wch: 10 },
      { wch: 26 },
      { wch: 22 },
      { wch: 15 },
      { wch: 20 },
      { wch: 16 },
    ];
    XLSX.utils.book_append_sheet(wb, wsFlav, "Top_Sabores");
  }

  const safeLabel = periodLabel.replace(/[^a-zA-Z0-9_-]+/g, "_");
  const safeBiz = businessName.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "") || "negocio";
  XLSX.writeFile(wb, `rentabilidad_${safeBiz}_${safeLabel}.xlsx`);
}
