import { useMemo, useState, useEffect } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  format,
  startOfMonth,
  endOfMonth,
  addMonths,
  subMonths,
} from "date-fns";
import { es } from "date-fns/locale";
import {
  TrendingUp,
  TrendingDown,
  DollarSign,
  Receipt,
  Package,
  CalendarCheck,
  Plus,
  Download,
  ChevronLeft,
  ChevronRight,
  AlertTriangle,
  Target,
  CheckCircle2,
  Loader2,
  ArrowRight,
  Info,
  Award,
  IceCreamCone,
  Sparkles,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import {
  computeProfitabilityReport,
  computeSalesRanking,
  exportProfitabilityToExcel,
  type ProfitabilityExpenseInput,
  type ProfitabilityMovementInput,
  type ProfitabilityOrderInput,
  type RankingOrderItemInput,
} from "@/lib/profitability";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  FixedExpenseTemplatesDialog,
  loadFixedExpenseTemplates,
  countPendingConfiguredTemplates,
} from "@/components/admin/FixedExpenseTemplatesDialog";
import { ExpenseFormDialog } from "@/components/admin/ExpenseFormDialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";

function formatMoney(value: number): string {
  const rounded = Math.round(Number(value || 0));
  const sign = rounded < 0 ? "-" : "";
  return `${sign}$${Math.abs(rounded).toLocaleString("es-CO")}`;
}

export default function ProfitabilityTab() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { tenant, tenantId } = useAuth();

  const initialMonth = useMemo(() => {
    const param = searchParams.get("month");
    if (param && /^\d{4}-\d{2}$/.test(param)) return param;
    return format(new Date(), "yyyy-MM");
  }, [searchParams]);

  const [monthStr, setMonthStr] = useState(initialMonth);
  const [excludeInvPurchases, setExcludeInvPurchases] = useState(true);
  const [excludeDeliveryFees, setExcludeDeliveryFees] = useState(false);

  const [templatesDialogOpen, setTemplatesDialogOpen] = useState(false);
  const [quickExpenseOpen, setQuickExpenseOpen] = useState(false);
  const [templatesTick, setTemplatesTick] = useState(0);
  const [rankingTab, setRankingTab] = useState<"products" | "flavors">("products");
  const [productSortBy, setProductSortBy] = useState<"units" | "profit" | "revenue">("units");

  useEffect(() => {
    const param = searchParams.get("month");
    if (param && /^\d{4}-\d{2}$/.test(param)) {
      setMonthStr(param);
    }
  }, [searchParams]);

  const { fromDate, toDate, monthDate, monthLabel } = useMemo(() => {
    const [y, m] = monthStr.split("-").map(Number);
    const d = new Date(y || new Date().getFullYear(), (m || 1) - 1, 1);
    return {
      monthDate: d,
      fromDate: startOfMonth(d),
      toDate: endOfMonth(d),
      monthLabel: format(d, "MMMM yyyy", { locale: es }),
    };
  }, [monthStr]);

  // 1. Órdenes cerradas del mes
  const { data: orders = [], isLoading: loadingOrders } = useQuery<
    ProfitabilityOrderInput[]
  >({
    queryKey: ["profitability-orders", tenantId ?? "none", monthStr],
    enabled: !!tenantId,
    queryFn: async () => {
      if (!tenantId) return [];
      const { data, error } = await supabase
        .from("orders")
        .select(
          "id, total_amount, delivery_fee, tip_amount, status, inventory_deducted, created_at, closed_at"
        )
        .eq("tenant_id", tenantId)
        .eq("status", "cerrado")
        .gte("created_at", fromDate.toISOString())
        .lte("created_at", toDate.toISOString());
      if (error) throw error;
      return (data ?? []) as ProfitabilityOrderInput[];
    },
    refetchOnMount: "always",
  });

  // 2. Movimientos de Kardex del mes (costos reales de ventas, mermas y compras)
  const { data: movements = [], isLoading: loadingMovements } = useQuery<
    ProfitabilityMovementInput[]
  >({
    queryKey: ["profitability-movements", tenantId ?? "none", monthStr],
    enabled: !!tenantId,
    queryFn: async () => {
      if (!tenantId) return [];
      const { data, error } = await supabase
        .from("inventory_movements")
        .select(
          "id, movement_type, total_cost, created_at, reference_order_item_id, product_id, supply_item_id"
        )
        .eq("tenant_id", tenantId)
        .gte("created_at", fromDate.toISOString())
        .lte("created_at", toDate.toISOString());
      if (error) throw error;
      return (data ?? []) as ProfitabilityMovementInput[];
    },
    refetchOnMount: "always",
  });

  // 2b. Ítems de las órdenes cerradas del mes (para respaldo de costo unitario en P&G y Ranking)
  const closedOrderIds = useMemo(() => orders.map((o) => o.id), [orders]);
  const {
    data: closedOrderItems = [],
    isLoading: loadingRankingItems,
    isError: isOrderItemsError,
    error: orderItemsError,
    refetch: refetchOrderItems,
  } = useQuery<RankingOrderItemInput[]>({
    queryKey: ["profitability-order-items", tenantId ?? "none", monthStr, closedOrderIds],
    enabled: !!tenantId && closedOrderIds.length > 0,
    queryFn: async () => {
      if (!tenantId) return [];
      const CHUNK_SIZE = 200;
      const selectWithSnapshot =
        "id, order_id, product_id, quantity, unit_price, unit_cost, status, modifiers, products:product_id(id, name, cost, inventory_mode, categories:category_id(name)), order_item_modifiers(price_extra, modifier_options:modifier_option_id(id, name, modifier_groups:group_id(name, public_name)))";
      const selectWithoutSnapshot =
        "id, order_id, product_id, quantity, unit_price, status, modifiers, products:product_id(id, name, cost, inventory_mode, categories:category_id(name)), order_item_modifiers(price_extra, modifier_options:modifier_option_id(id, name, modifier_groups:group_id(name, public_name)))";

      const allItems: RankingOrderItemInput[] = [];
      let useSnapshotColumn = true;

      for (let i = 0; i < closedOrderIds.length; i += CHUNK_SIZE) {
        const chunk = closedOrderIds.slice(i, i + CHUNK_SIZE);
        let { data, error } = await supabase
          .from("order_items")
          .select(useSnapshotColumn ? selectWithSnapshot : selectWithoutSnapshot)
          .eq("tenant_id", tenantId)
          .in("order_id", chunk)
          .eq("status", "activo");

        // Respaldo sin caída si aún no se ejecutó 10_order_item_unit_cost_snapshot.sql en Supabase
        if (
          error &&
          useSnapshotColumn &&
          (error.code === "42703" ||
            error.code === "PGRST204" ||
            String(error.message || "").toLowerCase().includes("unit_cost"))
        ) {
          useSnapshotColumn = false;
          const retry = await supabase
            .from("order_items")
            .select(selectWithoutSnapshot)
            .eq("tenant_id", tenantId)
            .in("order_id", chunk)
            .eq("status", "activo");
          data = retry.data;
          error = retry.error;
        }

        if (error) throw error;
        if (data) {
          allItems.push(...(data as unknown as RankingOrderItemInput[]));
        }
      }

      return allItems;
    },
    refetchOnMount: "always",
  });

  // 3. Gastos del mes
  const { data: expenses = [], isLoading: loadingExpenses } = useQuery<
    ProfitabilityExpenseInput[]
  >({
    queryKey: ["profitability-expenses", tenantId ?? "none", monthStr],
    enabled: !!tenantId,
    queryFn: async () => {
      if (!tenantId) return [];
      const fromStr = format(fromDate, "yyyy-MM-dd");
      const toStr = format(toDate, "yyyy-MM-dd");
      const { data, error } = await supabase
        .from("expenses")
        .select(
          "id, amount, category_id, expense_date, provider, payment_method, notes, expense_categories(name)"
        )
        .eq("tenant_id", tenantId)
        .gte("expense_date", fromStr)
        .lte("expense_date", toStr)
        .order("expense_date", { ascending: false });
      if (error) throw error;
      return (data ?? []) as unknown as ProfitabilityExpenseInput[];
    },
    refetchOnMount: "always",
  });

  // 4. Categorías de gastos existentes (para el modal de plantillas)
  const { data: expenseCategories = [] } = useQuery<{ id: string; name: string }[]>({
    queryKey: ["expense-categories", tenantId ?? "none"],
    enabled: !!tenantId,
    queryFn: async () => {
      if (!tenantId) return [];
      const { data, error } = await supabase
        .from("expense_categories")
        .select("id, name")
        .eq("tenant_id", tenantId)
        .order("name");
      if (error) throw error;
      return data ?? [];
    },
  });

  const report = useMemo(
    () =>
      computeProfitabilityReport(
        orders,
        movements,
        expenses,
        {
          excludeInventoryPurchaseExpenses: excludeInvPurchases,
          excludeDeliveryFeesFromSales: excludeDeliveryFees,
        },
        closedOrderItems
      ),
    [orders, movements, expenses, excludeInvPurchases, excludeDeliveryFees, closedOrderItems]
  );

  const ranking = useMemo(
    () => computeSalesRanking(closedOrderItems, movements),
    [closedOrderItems, movements]
  );

  const sortedProductsRanking = useMemo(() => {
    const list = [...ranking.products];
    if (productSortBy === "profit") {
      list.sort((a, b) => b.grossProfit - a.grossProfit || b.unitsSold - a.unitsSold);
    } else if (productSortBy === "revenue") {
      list.sort((a, b) => b.revenue - a.revenue || b.unitsSold - a.unitsSold);
    } else {
      list.sort((a, b) => b.unitsSold - a.unitsSold || b.revenue - a.revenue);
    }
    return list;
  }, [ranking.products, productSortBy]);

  const pendingTemplatesCount = useMemo(() => {
    const templates = loadFixedExpenseTemplates(tenantId);
    return countPendingConfiguredTemplates(templates, expenses);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [expenses, monthStr, templatesTick, tenantId]);

  const isLoading =
    loadingOrders ||
    loadingMovements ||
    loadingExpenses ||
    (closedOrderIds.length > 0 && loadingRankingItems);
  const isProfitable = report.netProfit >= 0;

  const shiftMonth = (delta: number) => {
    const next = delta > 0 ? addMonths(monthDate, 1) : subMonths(monthDate, 1);
    setMonthStr(format(next, "yyyy-MM"));
  };

  return (
    <div className="h-full overflow-y-auto p-4 md:p-6 pb-20 space-y-6 bg-background/40">
      {/* Header & Controls */}
      <div className="bg-card rounded-2xl border border-border/60 p-5 shadow-premium-soft flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="font-headline text-2xl font-bold tracking-tight text-foreground">
            Estado de Resultados y Ganancia Neta
          </h2>
          <p className="text-sm text-muted-foreground mt-0.5">
            Ventas reales menos costo de ventas (Kardex y costo unitario), mermas y gastos fijos del mes
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Month selector with arrows */}
          <div className="flex items-center gap-1 bg-background border border-border/60 rounded-xl p-1">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => shiftMonth(-1)}
              className="h-8 w-8 rounded-lg"
              title="Mes anterior"
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Input
              type="month"
              value={monthStr}
              onChange={(e) => {
                if (e.target.value) setMonthStr(e.target.value);
              }}
              className="h-8 w-[148px] border-0 shadow-none text-xs font-semibold text-center focus-visible:ring-0"
            />
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => shiftMonth(1)}
              className="h-8 w-8 rounded-lg"
              title="Mes siguiente"
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>

          <Button
            type="button"
            variant="outline"
            onClick={() => setTemplatesDialogOpen(true)}
            className="rounded-xl h-10 gap-2 border-primary/40 text-primary hover:bg-primary/5"
          >
            <CalendarCheck className="h-4 w-4" />
            Plantilla Gastos Fijos
            {pendingTemplatesCount > 0 && (
              <Badge className="bg-primary text-primary-foreground rounded-full px-1.5 py-0 text-[10px] h-5">
                {pendingTemplatesCount}
              </Badge>
            )}
          </Button>

          <Button
            type="button"
            variant="outline"
            onClick={() => setQuickExpenseOpen(true)}
            className="rounded-xl h-10 gap-2"
          >
            <Plus className="h-4 w-4" />
            Nuevo Gasto
          </Button>

          <Button
            type="button"
            variant="outline"
            onClick={() =>
              exportProfitabilityToExcel(
                report,
                monthStr,
                expenses,
                ranking,
                tenant?.name || "MI NEGOCIO"
              )
            }
            className="rounded-xl h-10 gap-2 border-emerald-600/40 text-emerald-700 hover:bg-emerald-50"
          >
            <Download className="h-4 w-4" />
            Exportar Excel
          </Button>
        </div>
      </div>

      {/* Pending Fixed Expenses 1-click Suggestion Banner */}
      {pendingTemplatesCount > 0 && (
        <div className="bg-pastel-pink/55 border border-primary/25 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-primary/15 text-primary flex items-center justify-center shrink-0">
              <CalendarCheck className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-semibold text-foreground">
                Tienes {pendingTemplatesCount} gasto(s) fijo(s) pendiente(s) por cargar en{" "}
                <span className="capitalize">{monthLabel}</span>
              </p>
              <p className="text-xs text-muted-foreground">
                Carga tu arriendo, nómina o servicios configurados en un solo clic para reflejar la
                ganancia neta real del mes.
              </p>
            </div>
          </div>
          <Button
            type="button"
            size="sm"
            onClick={() => setTemplatesDialogOpen(true)}
            className="rounded-xl shrink-0 gap-1.5"
          >
            Cargar gastos fijos
            <ArrowRight className="h-3.5 w-3.5" />
          </Button>
        </div>
      )}

      {isLoading ? (
        <div className="py-20 flex flex-col items-center justify-center gap-3">
          <Loader2 className="h-7 w-7 animate-spin text-primary/60" />
          <p className="text-sm text-muted-foreground">
            Calculando estado de resultados de <span className="capitalize">{monthLabel}</span>...
          </p>
        </div>
      ) : (
        <>
          {isOrderItemsError && (
            <div className="bg-rose-50 border border-rose-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 text-xs text-rose-900">
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-rose-700" />
                <div>
                  <p className="font-semibold">
                    No se pudieron cargar los ítems de las órdenes cerradas
                  </p>
                  <p className="text-rose-800/90 mt-0.5">
                    El respaldo de costo unitario y el ranking de productos pueden mostrarse
                    incompletos
                    {(orderItemsError as Error)?.message
                      ? ` (${(orderItemsError as Error).message})`
                      : ""}
                    .
                  </p>
                </div>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => refetchOrderItems()}
                className="rounded-xl shrink-0 bg-white border-rose-300 text-rose-800 hover:bg-rose-100 text-xs"
              >
                Reintentar
              </Button>
            </div>
          )}

          {/* 4 Hero KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <div className="bg-card rounded-2xl border border-border/60 p-5 shadow-premium-soft flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Ventas Netas
                </p>
                <p className="text-2xl font-bold text-foreground mt-1">
                  {formatMoney(report.netSales)}
                </p>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {report.closedOrdersCount} orden(es) cerrada(s)
                </p>
              </div>
              <div className="w-11 h-11 rounded-2xl bg-pastel-pink/80 text-primary flex items-center justify-center shrink-0">
                <DollarSign className="h-5 w-5" />
              </div>
            </div>

            <div className="bg-card rounded-2xl border border-border/60 p-5 shadow-premium-soft flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Costo de Ventas + Mermas
                </p>
                <p className="text-2xl font-bold text-foreground mt-1">
                  {formatMoney(report.totalDirectCost)}
                </p>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Kardex {formatMoney(report.kardexNetCogs)}
                  {report.fallbackCogs > 0
                    ? ` · Costo unit. ${formatMoney(report.fallbackCogs)}`
                    : ""}
                  {` · Merma ${formatMoney(report.wasteCost)}`}
                </p>
              </div>
              <div className="w-11 h-11 rounded-2xl bg-amber-100/80 text-amber-700 flex items-center justify-center shrink-0">
                <Package className="h-5 w-5" />
              </div>
            </div>

            <div className="bg-card rounded-2xl border border-border/60 p-5 shadow-premium-soft flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Gastos Fijos y Operat.
                </p>
                <p className="text-2xl font-bold text-foreground mt-1">
                  {formatMoney(report.operatingExpensesTotal)}
                </p>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {report.expensesByCategory.filter((c) => !c.excluded).length} categoría(s) activa(s)
                </p>
              </div>
              <div className="w-11 h-11 rounded-2xl bg-pastel-blush text-primary flex items-center justify-center shrink-0">
                <Receipt className="h-5 w-5" />
              </div>
            </div>

            <div
              className={`rounded-2xl border p-5 shadow-premium-soft flex items-center justify-between ${
                isProfitable
                  ? "bg-emerald-50/75 border-emerald-200"
                  : "bg-rose-50/80 border-rose-200"
              }`}
            >
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Ganancia Neta Real
                </p>
                <p
                  className={`text-2xl font-bold mt-1 ${
                    isProfitable ? "text-emerald-700" : "text-rose-700"
                  }`}
                >
                  {formatMoney(report.netProfit)}
                </p>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Margen neto:{" "}
                  <strong className={isProfitable ? "text-emerald-700" : "text-rose-700"}>
                    {report.netMarginPct.toFixed(1)}%
                  </strong>
                </p>
              </div>
              <div
                className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${
                  isProfitable
                    ? "bg-emerald-100 text-emerald-700"
                    : "bg-rose-100 text-rose-700"
                }`}
              >
                {isProfitable ? (
                  <TrendingUp className="h-5 w-5" />
                ) : (
                  <TrendingDown className="h-5 w-5" />
                )}
              </div>
            </div>
          </div>

          {/* 2-Column Main Breakdown */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* LEFT: Estado de Resultados (P&G Waterfall) */}
            <div className="lg:col-span-7 bg-card rounded-2xl border border-border/60 shadow-premium overflow-hidden">
              <div className="p-5 border-b border-border/50 bg-secondary/20 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-headline text-lg font-bold text-foreground">
                    Estado de Resultados (P&G) —{" "}
                    <span className="capitalize">{monthLabel}</span>
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    Cálculo contable con Kardex histórico y respaldo de costo unitario
                  </p>
                </div>
                <Badge variant="outline" className="rounded-full text-xs">
                  Margen Bruto: {report.grossMarginPct.toFixed(1)}%
                </Badge>
              </div>

              <div className="p-5 space-y-3 text-sm">
                {/* Ventas */}
                <div className="flex items-center justify-between py-2 border-b border-border/40">
                  <div>
                    <p className="font-semibold text-foreground">(+) Ventas Cerradas del Mes</p>
                    <p className="text-xs text-muted-foreground">
                      {report.closedOrdersCount} órdenes cerradas
                      {report.deliveryFeesTotal > 0
                        ? ` · Incluye domicilios por ${formatMoney(report.deliveryFeesTotal)}`
                        : ""}
                    </p>
                  </div>
                  <span className="font-bold text-foreground tabular-nums">
                    {formatMoney(report.netSales)}
                  </span>
                </div>

                {/* COGS Kardex */}
                <div className="flex items-center justify-between py-1.5 pl-3">
                  <div>
                    <p className="text-foreground">
                      (-) Costo Real en Kardex (Recetas y Stock Directo)
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Salidas por venta ({formatMoney(report.cogsSalesOut)})
                      {report.kardexRecipeCogs > 0 || report.kardexDirectCogs > 0
                        ? ` · Recetas ${formatMoney(report.kardexRecipeCogs)} · Stock directo ${formatMoney(report.kardexDirectCogs)}`
                        : ""}
                      {report.cogsReversals > 0
                        ? ` menos reversiones (${formatMoney(report.cogsReversals)})`
                        : ""}
                    </p>
                  </div>
                  <span className="font-semibold text-rose-700 tabular-nums">
                    -{formatMoney(report.kardexNetCogs)}
                  </span>
                </div>

                {/* COGS Fallback (Costo Unitario de Referencia sin Kardex) */}
                {report.fallbackCogs > 0 && (
                  <div className="flex items-center justify-between py-1.5 pl-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="text-foreground">
                          (-) Costo Unitario de Referencia (Productos sin Kardex)
                        </p>
                        <Badge
                          variant="outline"
                          className="text-[10px] py-0 px-1.5 border-sky-300 bg-sky-50 text-sky-700"
                        >
                          {report.snapshotFallbackCogs > 0 && report.catalogFallbackCogs > 0
                            ? "Histórico + Ficha"
                            : report.snapshotFallbackCogs > 0
                            ? "Histórico"
                            : "Ficha"}
                        </Badge>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {report.fallbackCostedItemsCount} ítem(s) sin receta/stock en Kardex
                        {report.snapshotFallbackCogs > 0 && report.catalogFallbackCogs > 0
                          ? ` (${formatMoney(report.snapshotFallbackCogs)} histórico · ${formatMoney(report.catalogFallbackCogs)} ficha)`
                          : ""}
                      </p>
                    </div>
                    <span className="font-semibold text-rose-700 tabular-nums">
                      -{formatMoney(report.fallbackCogs)}
                    </span>
                  </div>
                )}

                {/* Mermas */}
                <div className="flex items-center justify-between py-1.5 pl-3 border-b border-border/40">
                  <div>
                    <p className="text-foreground">(-) Mermas y Desperdicios</p>
                    <p className="text-xs text-muted-foreground">
                      Movimientos de merma y ajustes negativos en Kardex
                    </p>
                  </div>
                  <span className="font-semibold text-rose-700 tabular-nums">
                    -{formatMoney(report.wasteCost)}
                  </span>
                </div>

                {/* Utilidad Bruta */}
                <div className="flex items-center justify-between py-2.5 px-3 rounded-xl bg-secondary/40">
                  <div>
                    <p className="font-bold text-foreground">(=) Utilidad Bruta</p>
                    <p className="text-xs text-muted-foreground">
                      Margen bruto real: {report.grossMarginPct.toFixed(1)}%
                    </p>
                  </div>
                  <span className="font-bold text-base text-foreground tabular-nums">
                    {formatMoney(report.grossProfit)}
                  </span>
                </div>

                {/* Gastos por categoría */}
                <div className="pt-2 space-y-2">
                  <div className="flex items-center justify-between">
                    <p className="font-semibold text-foreground">
                      (-) Gastos Operativos y Fijos del Mes
                    </p>
                    <span className="font-semibold text-rose-700 tabular-nums">
                      -{formatMoney(report.operatingExpensesTotal)}
                    </span>
                  </div>

                  {report.expensesByCategory.length === 0 ? (
                    <div className="text-xs text-muted-foreground bg-secondary/20 rounded-xl p-3 border border-dashed border-border">
                      Aún no hay gastos registrados en{" "}
                      <span className="capitalize">{monthLabel}</span>. Usa{" "}
                      <strong>Plantilla Gastos Fijos</strong> para cargar Arriendo y Nómina en 1
                      clic.
                    </div>
                  ) : (
                    <div className="pl-3 space-y-1.5 border-l-2 border-border/60">
                      {report.expensesByCategory.map((cat) => (
                        <div
                          key={cat.categoryId}
                          className={`flex items-center justify-between text-xs py-1 ${
                            cat.excluded ? "opacity-55 line-through" : ""
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="font-medium text-foreground truncate">
                              {cat.categoryName}
                            </span>
                            <span className="text-muted-foreground">({cat.count})</span>
                            {cat.excluded && (
                              <Badge
                                variant="outline"
                                className="text-[10px] py-0 px-1.5 no-underline border-amber-400/70 text-amber-700"
                              >
                                Excluido (ya en Kardex)
                              </Badge>
                            )}
                          </div>
                          <span className="font-medium tabular-nums">
                            {formatMoney(cat.total)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Ganancia Neta Final */}
                <div
                  className={`mt-4 flex items-center justify-between p-4 rounded-2xl border ${
                    isProfitable
                      ? "bg-emerald-50 border-emerald-200"
                      : "bg-rose-50 border-rose-200"
                  }`}
                >
                  <div>
                    <p className="font-headline text-base font-bold text-foreground">
                      (=) GANANCIA NETA REAL
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Rentabilidad neta sobre ventas: {report.netMarginPct.toFixed(1)}%
                    </p>
                  </div>
                  <span
                    className={`text-2xl font-extrabold tabular-nums ${
                      isProfitable ? "text-emerald-700" : "text-rose-700"
                    }`}
                  >
                    {formatMoney(report.netProfit)}
                  </span>
                </div>

                {/* Switches de transparencia contable */}
                <div className="pt-3 border-t border-border/50 space-y-2.5">
                  <div className="flex items-center justify-between gap-3">
                    <div className="text-xs">
                      <p className="font-medium text-foreground">
                        Evitar doble descuento de compras de insumos
                      </p>
                      <p className="text-muted-foreground">
                        Excluye categorías como “Frutas e Insumos” o “Empaques” de Gastos porque el
                        costo de la mercancía ya se descuenta al vender (Kardex o costo unitario)
                        {report.excludedInventoryExpensesTotal > 0
                          ? ` (${formatMoney(report.excludedInventoryExpensesTotal)} excluidos)`
                          : ""}
                        .
                      </p>
                    </div>
                    <Switch
                      checked={excludeInvPurchases}
                      onCheckedChange={setExcludeInvPurchases}
                    />
                  </div>

                  {report.deliveryFeesTotal > 0 && (
                    <div className="flex items-center justify-between gap-3">
                      <div className="text-xs">
                        <p className="font-medium text-foreground">
                          Excluir cobros de domicilio de las ventas
                        </p>
                        <p className="text-muted-foreground">
                          Actívalo si el valor del domicilio ({formatMoney(report.deliveryFeesTotal)})
                          se paga íntegro al domiciliario.
                        </p>
                      </div>
                      <Switch
                        checked={excludeDeliveryFees}
                        onCheckedChange={setExcludeDeliveryFees}
                      />
                    </div>
                  )}

                  {report.inventoryPurchasesTotal > 0 && (
                    <div className="flex items-start gap-2 rounded-xl bg-secondary/30 p-3 text-xs text-muted-foreground">
                      <Info className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                      <span>
                        <strong>Dato informativo (Flujo de inversión):</strong> Este mes registraste{" "}
                        <strong className="text-foreground">
                          {formatMoney(report.inventoryPurchasesTotal)}
                        </strong>{" "}
                        en compras de inventario en el Kardex. Ese valor queda en bodega y se descuenta
                        automáticamente como Costo de Ventas a medida que vendes o registras mermas.
                      </span>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* RIGHT: Punto de Equilibrio + Alertas + Accesos */}
            <div className="lg:col-span-5 space-y-5">
              {/* Punto de Equilibrio */}
              <div className="bg-card rounded-2xl border border-border/60 p-5 shadow-premium-soft space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="w-9 h-9 rounded-xl bg-pastel-mint text-pastel-mint-foreground flex items-center justify-center">
                      <Target className="h-5 w-5" />
                    </div>
                    <div>
                      <h3 className="font-headline text-base font-bold text-foreground">
                        Punto de Equilibrio Mensual
                      </h3>
                      <p className="text-xs text-muted-foreground">
                        Ventas mínimas para cubrir tus gastos del mes
                      </p>
                    </div>
                  </div>
                </div>

                {report.breakEvenSales !== null ? (
                  <div className="space-y-3">
                    <div className="flex items-baseline justify-between">
                      <span className="text-xs text-muted-foreground">Meta de equilibrio</span>
                      <span className="text-xl font-bold text-foreground tabular-nums">
                        {formatMoney(report.breakEvenSales)}
                      </span>
                    </div>

                    <Progress
                      value={Math.min(100, Math.max(0, report.breakEvenProgressPct ?? 0))}
                      className="h-3 rounded-full"
                    />

                    <div className="flex items-center justify-between text-xs">
                      <span className="text-muted-foreground">
                        Avance: <strong>{(report.breakEvenProgressPct ?? 0).toFixed(0)}%</strong>
                      </span>
                      {(report.breakEvenGap ?? 0) >= 0 ? (
                        <span className="text-emerald-700 font-semibold flex items-center gap-1">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Superado por {formatMoney(report.breakEvenGap ?? 0)}
                        </span>
                      ) : (
                        <span className="text-amber-700 font-semibold">
                          Faltan {formatMoney(Math.abs(report.breakEvenGap ?? 0))} en ventas
                        </span>
                      )}
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-muted-foreground bg-secondary/25 rounded-xl p-3">
                    Registra tus gastos fijos del mes (Arriendo, Nómina, Servicios) y realiza ventas
                    para calcular automáticamente tu punto de equilibrio.
                  </p>
                )}
              </div>

              {/* Alertas de calidad de datos */}
              <div className="bg-card rounded-2xl border border-border/60 p-5 shadow-premium-soft space-y-3">
                <h3 className="font-headline text-base font-bold text-foreground">
                  Calidad del Cálculo
                </h3>

                {report.uncostedItemsCount > 0 ? (
                  <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs space-y-2">
                    <div className="flex items-start gap-2 text-amber-800">
                      <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                      <span>
                        Hay <strong>{report.uncostedItemsCount}</strong> ítem(s) vendido(s) con costo{" "}
                        <strong>$0</strong> (sin receta ni costo unitario):{" "}
                        <strong>
                          {report.uncostedProductNames.slice(0, 3).join(", ")}
                          {report.uncostedProductNames.length > 3
                            ? ` y ${report.uncostedProductNames.length - 3} más`
                            : ""}
                        </strong>
                        . Asígnales un costo unitario o crea su receta para reflejar la utilidad real.
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => navigate("/admin/productos")}
                        className="h-7 text-xs rounded-lg bg-white border-amber-300 text-amber-800 hover:bg-amber-100"
                      >
                        Editar Productos
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => navigate("/admin/recetas")}
                        className="h-7 text-xs rounded-lg bg-white border-amber-300 text-amber-800 hover:bg-amber-100"
                      >
                        Ir a Recetas
                      </Button>
                    </div>
                  </div>
                ) : report.closedOrdersCount > 0 && report.netCogs === 0 ? (
                  <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs space-y-2">
                    <div className="flex items-start gap-2 text-amber-800">
                      <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                      <span>
                        Tienes ventas este mes, pero el Costo de Ventas aparece en <strong>$0</strong>{" "}
                        porque ni el Kardex ni el Precio de Compra / Costo Unitario tienen valores
                        mayores a $0.
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => navigate("/admin/productos")}
                        className="h-7 text-xs rounded-lg bg-white border-amber-300 text-amber-800 hover:bg-amber-100"
                      >
                        Editar Productos
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => navigate("/admin/recetas")}
                        className="h-7 text-xs rounded-lg bg-white border-amber-300 text-amber-800 hover:bg-amber-100"
                      >
                        Ir a Recetas
                      </Button>
                    </div>
                  </div>
                ) : report.closedOrdersCount === 0 ? (
                  <div className="rounded-xl bg-secondary/40 border border-border/60 p-3 text-xs flex items-start gap-2 text-muted-foreground">
                    <Info className="h-4 w-4 shrink-0 mt-0.5" />
                    <span>Aún no hay órdenes cerradas en este período.</span>
                  </div>
                ) : report.fallbackCogs === 0 && report.kardexNetCogs > 0 ? (
                  <div className="rounded-xl bg-emerald-50/70 border border-emerald-200/80 p-3 text-xs flex items-start gap-2 text-emerald-800">
                    <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
                    <span>
                      Todas las órdenes cerradas del período se costean al 100% con movimientos reales
                      del Kardex.
                    </span>
                  </div>
                ) : null}

                {report.fallbackCogs > 0 && (
                  <div className="rounded-xl bg-sky-50 border border-sky-200 p-3 text-xs flex items-start gap-2 text-sky-900">
                    <Info className="h-4 w-4 shrink-0 mt-0.5 text-sky-700" />
                    <span>
                      <strong>{report.fallbackCostedItemsCount}</strong> ítem(s) (
                      <strong>{formatMoney(report.fallbackCogs)}</strong>) se costearon usando su{" "}
                      <strong>costo unitario de referencia</strong> porque aún no tienen receta o
                      movimientos de stock directo en Kardex. Puedes agregar recetas cuando quieras
                      controlar el inventario de ingredientes.
                    </span>
                  </div>
                )}

                <div className="flex flex-wrap gap-2 pt-1">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => navigate("/admin/gastos")}
                    className="rounded-xl text-xs gap-1.5"
                  >
                    <Receipt className="h-3.5 w-3.5" />
                    Ver detalle en Gastos
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => navigate("/admin/productos")}
                    className="rounded-xl text-xs gap-1.5"
                  >
                    <DollarSign className="h-3.5 w-3.5" />
                    Revisar Costos en Productos
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => navigate("/admin/recetas")}
                    className="rounded-xl text-xs gap-1.5"
                  >
                    <Package className="h-3.5 w-3.5" />
                    Auditar Recetas y Costos
                  </Button>
                </div>
              </div>
            </div>
          </div>

          {/* Ranking de Productos y Sabores Más Vendidos y Rentables */}
          <div className="bg-card rounded-2xl border border-border/60 shadow-premium overflow-hidden">
            <div className="p-5 border-b border-border/50 bg-secondary/20 flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-pastel-pink/80 text-primary flex items-center justify-center shrink-0">
                  <Award className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="font-headline text-lg font-bold text-foreground">
                    Ranking de Productos y Sabores —{" "}
                    <span className="capitalize">{monthLabel}</span>
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    Descubre tus productos más vendidos, los más rentables y los sabores favoritos de tus clientes
                  </p>
                </div>
              </div>

              {rankingTab === "products" && sortedProductsRanking.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] text-muted-foreground mr-1">Ordenar por:</span>
                  {(
                    [
                      { id: "units", label: "Más vendidos" },
                      { id: "profit", label: "Más rentables ($)" },
                      { id: "revenue", label: "Mayores ingresos" },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setProductSortBy(opt.id)}
                      className={`px-2.5 py-1 rounded-full text-xs font-medium transition-all ${
                        productSortBy === opt.id
                          ? "bg-primary text-primary-foreground shadow-xs"
                          : "bg-background border border-border/60 text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <Tabs
              value={rankingTab}
              onValueChange={(v) => setRankingTab(v as "products" | "flavors")}
            >
              <div className="px-5 pt-3 pb-2 border-b border-border/40 bg-background/40 flex items-center justify-between flex-wrap gap-2">
                <TabsList className="bg-secondary/50 border border-border/60 rounded-xl p-1 h-auto">
                  <TabsTrigger
                    value="products"
                    className="rounded-lg px-3.5 py-1.5 text-xs data-[state=active]:bg-primary data-[state=active]:text-primary-foreground gap-1.5"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    Productos ({ranking.products.length})
                  </TabsTrigger>
                  <TabsTrigger
                    value="flavors"
                    className="rounded-lg px-3.5 py-1.5 text-xs data-[state=active]:bg-primary data-[state=active]:text-primary-foreground gap-1.5"
                  >
                    <IceCreamCone className="h-3.5 w-3.5" />
                    Sabores y Modificadores ({ranking.flavors.length})
                  </TabsTrigger>
                </TabsList>

                <span className="text-xs text-muted-foreground">
                  {rankingTab === "products"
                    ? `${ranking.totalUnitsSold.toLocaleString("es-CO")} unidad(es) vendida(s)`
                    : `${ranking.totalFlavorSelections.toLocaleString("es-CO")} selección(es) registrada(s)`}
                </span>
              </div>

              {loadingRankingItems ? (
                <div className="py-12 flex items-center justify-center gap-2 text-xs text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin text-primary/60" />
                  Calculando ranking del mes...
                </div>
              ) : (
                <>
                  <TabsContent value="products" className="m-0">
                    {sortedProductsRanking.length === 0 ? (
                      <div className="py-12 px-6 text-center text-xs text-muted-foreground">
                        Aún no hay productos vendidos en órdenes cerradas durante{" "}
                        <span className="capitalize">{monthLabel}</span>.
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-xs sm:text-sm">
                          <thead>
                            <tr className="border-b border-border/60 bg-secondary/15 text-[11px] uppercase tracking-wider text-muted-foreground">
                              <th className="text-center py-3 px-4 w-14">#</th>
                              <th className="text-left py-3 px-3">Producto</th>
                              <th className="text-right py-3 px-3 whitespace-nowrap">Unidades</th>
                              <th className="text-right py-3 px-3 whitespace-nowrap">Ingresos</th>
                              <th className="text-right py-3 px-3 whitespace-nowrap">Costo</th>
                              <th className="text-right py-3 px-3 whitespace-nowrap">Utilidad Bruta</th>
                              <th className="text-right py-3 px-5 whitespace-nowrap">Margen</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-border/40">
                            {sortedProductsRanking.slice(0, 15).map((item, idx) => {
                              const maxUnits = sortedProductsRanking[0]?.unitsSold || 1;
                              const barPct = Math.max(
                                6,
                                Math.min(100, (item.unitsSold / maxUnits) * 100)
                              );
                              return (
                                <tr
                                  key={item.productId}
                                  className="hover:bg-secondary/15 transition-colors"
                                >
                                  <td className="py-3 px-4 text-center">
                                    <span
                                      className={`inline-flex items-center justify-center w-6 h-6 rounded-full text-xs font-bold ${
                                        idx === 0
                                          ? "bg-amber-100 text-amber-800"
                                          : idx === 1
                                          ? "bg-slate-200 text-slate-700"
                                          : idx === 2
                                          ? "bg-orange-100 text-orange-800"
                                          : "bg-secondary text-muted-foreground"
                                      }`}
                                    >
                                      {idx + 1}
                                    </span>
                                  </td>
                                  <td className="py-3 px-3 min-w-[200px]">
                                    <div className="font-semibold text-foreground">
                                      {item.productName}
                                    </div>
                                    <div className="flex items-center gap-2 mt-1">
                                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-pastel-pink/60 text-primary font-medium">
                                        {item.categoryName}
                                      </span>
                                      <div className="flex-1 max-w-[110px] h-1.5 rounded-full bg-secondary overflow-hidden">
                                        <div
                                          className="h-full bg-primary/70 rounded-full"
                                          style={{ width: `${barPct}%` }}
                                        />
                                      </div>
                                    </div>
                                  </td>
                                  <td className="py-3 px-3 text-right font-bold tabular-nums text-foreground">
                                    {item.unitsSold.toLocaleString("es-CO")}
                                  </td>
                                  <td className="py-3 px-3 text-right font-semibold tabular-nums text-foreground">
                                    {formatMoney(item.revenue)}
                                  </td>
                                  <td className="py-3 px-3 text-right tabular-nums text-muted-foreground">
                                    <div>
                                      {item.cost > 0 ? formatMoney(item.cost) : "—"}
                                    </div>
                                    <div className="text-[10px] text-muted-foreground/80">
                                      {item.costSource === "kardex"
                                        ? "Kardex"
                                        : item.costSource === "snapshot"
                                        ? "Histórico"
                                        : item.costSource === "estimated"
                                        ? "Ficha"
                                        : "Sin costo"}
                                    </div>
                                  </td>
                                  <td className="py-3 px-3 text-right font-bold tabular-nums text-emerald-700">
                                    {formatMoney(item.grossProfit)}
                                  </td>
                                  <td className="py-3 px-5 text-right whitespace-nowrap">
                                    <span
                                      className={`inline-block text-[11px] font-bold px-2 py-0.5 rounded-full ${
                                        item.marginPct >= 50
                                          ? "bg-emerald-100 text-emerald-800"
                                          : item.marginPct >= 25
                                          ? "bg-amber-100 text-amber-800"
                                          : "bg-rose-100 text-rose-800"
                                      }`}
                                    >
                                      {item.marginPct.toFixed(0)}%
                                    </span>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </TabsContent>

                  <TabsContent value="flavors" className="m-0">
                    {ranking.flavors.length === 0 ? (
                      <div className="py-12 px-6 text-center text-xs text-muted-foreground">
                        Aún no hay sabores o modificadores registrados en ventas cerradas de{" "}
                        <span className="capitalize">{monthLabel}</span>.
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-xs sm:text-sm">
                          <thead>
                            <tr className="border-b border-border/60 bg-secondary/15 text-[11px] uppercase tracking-wider text-muted-foreground">
                              <th className="text-center py-3 px-4 w-14">#</th>
                              <th className="text-left py-3 px-3">Sabor / Modificador</th>
                              <th className="text-left py-3 px-3">Grupo</th>
                              <th className="text-right py-3 px-3 whitespace-nowrap">
                                Veces elegido
                              </th>
                              <th className="text-right py-3 px-3 whitespace-nowrap">
                                Ingreso extra
                              </th>
                              <th className="text-right py-3 px-5 whitespace-nowrap">
                                Participación
                              </th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-border/40">
                            {ranking.flavors.slice(0, 15).map((flav, idx) => (
                              <tr
                                key={flav.key}
                                className="hover:bg-secondary/15 transition-colors"
                              >
                                <td className="py-3 px-4 text-center">
                                  <span
                                    className={`inline-flex items-center justify-center w-6 h-6 rounded-full text-xs font-bold ${
                                      idx === 0
                                        ? "bg-amber-100 text-amber-800"
                                        : idx === 1
                                        ? "bg-slate-200 text-slate-700"
                                        : idx === 2
                                        ? "bg-orange-100 text-orange-800"
                                        : "bg-secondary text-muted-foreground"
                                    }`}
                                  >
                                    {idx + 1}
                                  </span>
                                </td>
                                <td className="py-3 px-3 font-semibold text-foreground">
                                  {flav.optionName}
                                </td>
                                <td className="py-3 px-3">
                                  <Badge
                                    variant="secondary"
                                    className="text-[10px] rounded-full bg-pastel-blush text-primary border-0"
                                  >
                                    {flav.groupName}
                                  </Badge>
                                </td>
                                <td className="py-3 px-3 text-right font-bold tabular-nums text-foreground">
                                  {flav.timesSelected.toLocaleString("es-CO")}
                                </td>
                                <td className="py-3 px-3 text-right tabular-nums text-emerald-700 font-medium">
                                  {flav.extraRevenue > 0
                                    ? `+${formatMoney(flav.extraRevenue)}`
                                    : "—"}
                                </td>
                                <td className="py-3 px-5 text-right whitespace-nowrap">
                                  <div className="inline-flex items-center gap-2">
                                    <div className="w-16 h-1.5 rounded-full bg-secondary overflow-hidden">
                                      <div
                                        className="h-full bg-primary rounded-full"
                                        style={{
                                          width: `${Math.max(5, Math.min(100, flav.sharePct))}%`,
                                        }}
                                      />
                                    </div>
                                    <span className="text-xs font-semibold tabular-nums text-foreground w-10 text-right">
                                      {flav.sharePct.toFixed(1)}%
                                    </span>
                                  </div>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </TabsContent>
                </>
              )}
            </Tabs>
          </div>
        </>
      )}

      {/* Modal: Plantilla de Gastos Fijos Mensuales */}
      <FixedExpenseTemplatesDialog
        open={templatesDialogOpen}
        onOpenChange={(v) => {
          setTemplatesDialogOpen(v);
          if (!v) setTemplatesTick((t) => t + 1);
        }}
        monthStr={monthStr}
        monthExpenses={expenses}
        existingCategoryNames={expenseCategories.map((c) => c.name)}
        onLoaded={() => setTemplatesTick((t) => t + 1)}
      />

      {/* Modal: Nuevo Gasto Rápido (por defecto independiente de caja diaria) */}
      <ExpenseFormDialog
        open={quickExpenseOpen}
        onOpenChange={setQuickExpenseOpen}
        defaultStandalone
      />
    </div>
  );
}
