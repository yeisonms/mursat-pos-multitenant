import { useState, useEffect, useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import {
  Package,
  Plus,
  Search,
  Pencil,
  ArrowUpDown,
  History,
  AlertTriangle,
  Loader2,
  ArrowDownCircle,
  ArrowUpCircle,
  CheckCircle2,
  Boxes,
  FileSpreadsheet,
  Calculator,
  Banknote,
} from "lucide-react";
import { MasterExcelModal } from "@/components/admin/MasterExcelModal";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import {
  useSupplyItems,
  useCreateSupplyItem,
  useUpdateSupplyItem,
  useRegisterInventoryMovement,
  useInventoryMovements,
  SUPPLY_CATEGORIES,
  SUPPLY_CATEGORY_SHORT,
  SUPPLY_UNITS,
  MOVEMENT_TYPE_LABELS,
  isLowStock,
  calculateWeightedAverageCost,
} from "@/hooks/useInventory";
import type {
  SupplyItem,
  SupplyCategory,
  SupplyUnit,
  InventoryMovementType,
} from "@/types/database";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
import { useToast } from "@/hooks/use-toast";
import { format } from "date-fns";
import { es } from "date-fns/locale";

const emptySupplyForm = {
  sku: "",
  name: "",
  category: "empaque" as SupplyCategory,
  unit: "und" as SupplyUnit,
  initial_stock: "0",
  min_stock: "0",
  unit_cost: "0",
  is_active: true,
};

type ManualMovementOption = Extract<
  InventoryMovementType,
  "compra_entrada" | "merma_desperdicio" | "ajuste_positivo" | "ajuste_negativo"
>;

function formatQty(value: number): string {
  const num = Number(value || 0);
  return Number.isInteger(num)
    ? num.toLocaleString("es-CO")
    : num.toLocaleString("es-CO", { maximumFractionDigits: 3 });
}

export default function SuppliesPage() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const { data: supplies = [], isLoading } = useSupplyItems(false);
  const createSupply = useCreateSupplyItem();
  const updateSupply = useUpdateSupplyItem();
  const registerMovement = useRegisterInventoryMovement();

  // Filters
  const [searchParams, setSearchParams] = useSearchParams();
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [onlyLowStock, setOnlyLowStock] = useState(
    () => searchParams.get("filter") === "low-stock"
  );

  useEffect(() => {
    if (searchParams.get("filter") === "low-stock") {
      setOnlyLowStock(true);
    }
  }, [searchParams]);

  // Create / Edit Supply Modal
  const [supplyModalOpen, setSupplyModalOpen] = useState(false);
  const [editingSupply, setEditingSupply] = useState<SupplyItem | null>(null);
  const [form, setForm] = useState(emptySupplyForm);
  const [initialTotalPaid, setInitialTotalPaid] = useState("");

  // Stock Movement Modal
  const [movementModalOpen, setMovementModalOpen] = useState(false);
  const [movementSupply, setMovementSupply] = useState<SupplyItem | null>(null);
  const [movementType, setMovementType] = useState<ManualMovementOption>("compra_entrada");
  const [movementQty, setMovementQty] = useState("");
  const [movementCostMode, setMovementCostMode] = useState<"total" | "unit">("total");
  const [movementTotalPaid, setMovementTotalPaid] = useState("");
  const [movementUnitCost, setMovementUnitCost] = useState("");
  const [movementNotes, setMovementNotes] = useState("");
  const [payFromOpenRegister, setPayFromOpenRegister] = useState(false);
  const [selectedOpenRegisterId, setSelectedOpenRegisterId] = useState<string>("");

  const { data: openCashRegisters = [] } = useQuery<{ id: string; opened_at: string }[]>({
    queryKey: ["open-cash-registers"],
    enabled: movementModalOpen,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("cash_registers")
        .select("id, opened_at")
        .eq("status", "open")
        .order("opened_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });

  useEffect(() => {
    if (openCashRegisters.length > 0 && !selectedOpenRegisterId) {
      setSelectedOpenRegisterId(openCashRegisters[0].id);
    } else if (openCashRegisters.length === 0) {
      setSelectedOpenRegisterId("");
      setPayFromOpenRegister(false);
    }
  }, [openCashRegisters, selectedOpenRegisterId]);

  // Kardex Drawer
  const [kardexOpen, setKardexOpen] = useState(false);
  const [kardexSupply, setKardexSupply] = useState<SupplyItem | null>(null);
  const [excelModalOpen, setExcelModalOpen] = useState(false);
  const { data: movements = [], isLoading: loadingMovements } = useInventoryMovements(
    kardexOpen ? kardexSupply?.id ?? null : undefined,
    150
  );

  // Realtime sync on supply_items updates
  useEffect(() => {
    const channel = supabase
      .channel("supply-items-realtime")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "supply_items" },
        () => {
          qc.invalidateQueries({ queryKey: ["supply_items"] });
          if (kardexOpen) {
            qc.invalidateQueries({ queryKey: ["inventory_movements"] });
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [qc, kardexOpen]);

  // Metrics
  const stats = useMemo(() => {
    const active = supplies.filter((s) => s.is_active);
    const lowStockCount = active.filter((s) => isLowStock(s)).length;
    const totalValuation = active.reduce(
      (sum, s) => sum + Math.max(0, Number(s.current_stock)) * Number(s.unit_cost || 0),
      0
    );
    return {
      activeCount: active.length,
      lowStockCount,
      totalValuation,
    };
  }, [supplies]);

  const filteredSupplies = useMemo(() => {
    return supplies.filter((item) => {
      const q = search.trim().toLowerCase();
      const matchSearch =
        !q ||
        item.name.toLowerCase().includes(q) ||
        (item.sku && item.sku.toLowerCase().includes(q));
      const matchCategory = categoryFilter === "all" || item.category === categoryFilter;
      const matchLow = !onlyLowStock || isLowStock(item);
      return matchSearch && matchCategory && matchLow;
    });
  }, [supplies, search, categoryFilter, onlyLowStock]);

  const openCreateModal = () => {
    setEditingSupply(null);
    setForm(emptySupplyForm);
    setInitialTotalPaid("");
    setSupplyModalOpen(true);
  };

  const openEditModal = (item: SupplyItem) => {
    setEditingSupply(item);
    setInitialTotalPaid("");
    setForm({
      sku: item.sku || "",
      name: item.name,
      category: item.category,
      unit: item.unit,
      initial_stock: String(item.current_stock),
      min_stock: String(item.min_stock),
      unit_cost: String(item.unit_cost),
      is_active: item.is_active,
    });
    setSupplyModalOpen(true);
  };

  const handleSaveSupply = async () => {
    if (!form.name.trim()) {
      toast({ title: "El nombre del insumo es obligatorio", variant: "destructive" });
      return;
    }
    try {
      if (editingSupply) {
        await updateSupply.mutateAsync({
          id: editingSupply.id,
          sku: form.sku.trim() || null,
          name: form.name.trim(),
          category: form.category,
          unit: form.unit,
          min_stock: Math.max(0, Number(form.min_stock) || 0),
          unit_cost: Math.max(0, Number(form.unit_cost) || 0),
          is_active: form.is_active,
        });
        toast({ title: "Insumo actualizado correctamente" });
      } else {
        await createSupply.mutateAsync({
          sku: form.sku.trim() || null,
          name: form.name.trim(),
          category: form.category,
          unit: form.unit,
          min_stock: Math.max(0, Number(form.min_stock) || 0),
          unit_cost: Math.max(0, Number(form.unit_cost) || 0),
          initial_stock: Math.max(0, Number(form.initial_stock) || 0),
          is_active: form.is_active,
        });
        toast({ title: "Insumo creado correctamente" });
      }
      setSupplyModalOpen(false);
    } catch (err: any) {
      toast({
        title: "Error al guardar insumo",
        description: err?.message || "Verifica los datos ingresados",
        variant: "destructive",
      });
    }
  };

  const openMovementModal = (
    item: SupplyItem,
    defaultType: ManualMovementOption = "compra_entrada"
  ) => {
    setMovementSupply(item);
    setMovementType(defaultType);
    setMovementQty("");
    setMovementCostMode("total");
    setMovementTotalPaid("");
    setMovementUnitCost(String(item.unit_cost ?? 0));
    setMovementNotes("");
    setPayFromOpenRegister(false);
    setMovementModalOpen(true);
  };

  const effectivePurchaseUnitCost = useMemo(() => {
    const qty = Math.abs(Number(movementQty) || 0);
    if (movementCostMode === "total") {
      const total = Math.max(0, Number(movementTotalPaid) || 0);
      if (qty > 0 && total > 0) {
        return Math.round((total / qty) * 10000) / 10000;
      }
      return Math.max(0, Number(movementSupply?.unit_cost ?? 0));
    }
    return Math.max(0, Number(movementUnitCost) || 0);
  }, [movementCostMode, movementTotalPaid, movementUnitCost, movementQty, movementSupply]);

  const effectivePurchaseTotal = useMemo(() => {
    const qty = Math.abs(Number(movementQty) || 0);
    if (movementCostMode === "total") {
      return Math.max(0, Number(movementTotalPaid) || 0);
    }
    return Math.round(qty * effectivePurchaseUnitCost * 100) / 100;
  }, [movementCostMode, movementTotalPaid, movementQty, effectivePurchaseUnitCost]);

  const previewNewStock = useMemo(() => {
    if (!movementSupply) return 0;
    const current = Number(movementSupply.current_stock || 0);
    const qty = Math.abs(Number(movementQty) || 0);
    if (movementType === "compra_entrada" || movementType === "ajuste_positivo") {
      return current + qty;
    }
    return current - qty;
  }, [movementSupply, movementQty, movementType]);

  const previewWeightedCost = useMemo(() => {
    if (!movementSupply || movementType !== "compra_entrada") return null;
    const qty = Math.abs(Number(movementQty) || 0);
    if (qty <= 0) return null;
    return calculateWeightedAverageCost(
      Number(movementSupply.current_stock || 0),
      Number(movementSupply.unit_cost || 0),
      qty,
      effectivePurchaseUnitCost
    );
  }, [movementSupply, movementType, movementQty, effectivePurchaseUnitCost]);

  const handleSwitchCostMode = (mode: "total" | "unit") => {
    if (mode === movementCostMode) return;
    const qty = Math.abs(Number(movementQty) || 0);
    if (mode === "unit") {
      setMovementUnitCost(String(effectivePurchaseUnitCost));
    } else if (qty > 0) {
      const total = Math.round(qty * (Number(movementUnitCost) || 0));
      setMovementTotalPaid(total > 0 ? String(total) : "");
    }
    setMovementCostMode(mode);
  };

  const handleSaveMovement = async () => {
    if (!movementSupply) return;
    const qty = Number(movementQty);
    if (!qty || qty <= 0) {
      toast({
        title: "Ingresa una cantidad mayor a cero",
        variant: "destructive",
      });
      return;
    }

    const finalUnitCost =
      movementType === "compra_entrada" ? effectivePurchaseUnitCost : null;
    const cashRegisterIdToCharge =
      movementType === "compra_entrada" &&
      payFromOpenRegister &&
      (selectedOpenRegisterId || openCashRegisters[0]?.id)
        ? selectedOpenRegisterId || openCashRegisters[0].id
        : null;

    if (
      movementType === "compra_entrada" &&
      payFromOpenRegister &&
      effectivePurchaseTotal <= 0
    ) {
      toast({
        title: "Ingresa el valor pagado para descontarlo de la caja abierta",
        variant: "destructive",
      });
      return;
    }

    try {
      await registerMovement.mutateAsync({
        supply_item_id: movementSupply.id,
        movement_type: movementType,
        quantity: Math.abs(qty),
        unit_cost: finalUnitCost,
        notes: movementNotes.trim() || null,
        paid_from_cash_register: cashRegisterIdToCharge
          ? {
              cash_register_id: cashRegisterIdToCharge,
              total_paid: effectivePurchaseTotal,
              supply_name: movementSupply.name,
              supply_category: movementSupply.category,
              unit: movementSupply.unit,
            }
          : null,
      });
      const cppMsg =
        movementType === "compra_entrada" && previewWeightedCost !== null
          ? ` · Costo prom.: $${previewWeightedCost.toLocaleString("es-CO", {
              maximumFractionDigits: 2,
            })}/${movementSupply.unit}`
          : "";
      const cashMsg = cashRegisterIdToCharge
        ? ` · Descontado $${Math.round(effectivePurchaseTotal).toLocaleString("es-CO")} de caja abierta`
        : "";
      toast({
        title: "Movimiento registrado",
        description: `${movementSupply.name}: nuevo stock ${formatQty(previewNewStock)} ${movementSupply.unit}${cppMsg}${cashMsg}`,
      });
      setMovementModalOpen(false);
    } catch (err: any) {
      toast({
        title: "Error al registrar movimiento",
        description: err?.message || "No se pudo actualizar el stock",
        variant: "destructive",
      });
    }
  };

  const openKardex = (item: SupplyItem | null) => {
    setKardexSupply(item);
    setKardexOpen(true);
  };

  return (
    <div className="space-y-6">
      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-card rounded-2xl border border-border/60 p-5 shadow-premium-soft flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Insumos Activos
            </p>
            <p className="text-2xl font-bold text-foreground mt-1">{stats.activeCount}</p>
            <p className="text-xs text-muted-foreground mt-0.5">
              Empaques, frutas, helados y toppings
            </p>
          </div>
          <div className="w-11 h-11 rounded-2xl bg-pastel-pink/80 text-primary flex items-center justify-center">
            <Boxes className="h-5 w-5" />
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            const next = !onlyLowStock;
            setOnlyLowStock(next);
            if (!next && searchParams.get("filter") === "low-stock") {
              setSearchParams({});
            }
          }}
          className={`text-left rounded-2xl border p-5 shadow-premium-soft flex items-center justify-between transition-all ${
            onlyLowStock
              ? "bg-destructive/10 border-destructive/40 ring-2 ring-destructive/20"
              : "bg-card border-border/60 hover:border-primary/40"
          }`}
        >
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Alertas de Stock Bajo
            </p>
            <p
              className={`text-2xl font-bold mt-1 ${
                stats.lowStockCount > 0 ? "text-destructive" : "text-foreground"
              }`}
            >
              {stats.lowStockCount}
            </p>
            <p className="text-xs text-muted-foreground mt-0.5">
              {onlyLowStock ? "Mostrando solo stock bajo (clic para ver todos)" : "Clic para filtrar por reponer"}
            </p>
          </div>
          <div
            className={`w-11 h-11 rounded-2xl flex items-center justify-center ${
              stats.lowStockCount > 0
                ? "bg-destructive/15 text-destructive"
                : "bg-pastel-mint text-pastel-mint-foreground"
            }`}
          >
            {stats.lowStockCount > 0 ? (
              <AlertTriangle className="h-5 w-5" />
            ) : (
              <CheckCircle2 className="h-5 w-5" />
            )}
          </div>
        </button>

        <div className="bg-card rounded-2xl border border-border/60 p-5 shadow-premium-soft flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Valor Estimado Stock
            </p>
            <p className="text-2xl font-bold text-foreground mt-1">
              ${Math.round(stats.totalValuation).toLocaleString("es-CO")}
            </p>
            <p className="text-xs text-muted-foreground mt-0.5">
              Según costo unitario vigente
            </p>
          </div>
          <div className="w-11 h-11 rounded-2xl bg-pastel-mint text-pastel-mint-foreground flex items-center justify-center">
            <Package className="h-5 w-5" />
          </div>
        </div>
      </div>

      {/* Main Card */}
      <div className="bg-card rounded-2xl border border-border/60 shadow-premium overflow-hidden">
        {/* Header & Actions */}
        <div className="p-6 border-b border-border/50 bg-background/40 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h1 className="font-headline text-2xl font-bold tracking-tight text-foreground">
              Insumos, Empaques y Kardex
            </h1>
            <p className="text-sm text-muted-foreground mt-1">
              Controla conos, vasos, servilletas, frutas, helados y reposiciones de stock
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative w-full sm:w-56">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Buscar insumo o SKU..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="h-10 pl-9 rounded-xl bg-background border-border/60"
              />
            </div>

            <Select value={categoryFilter} onValueChange={setCategoryFilter}>
              <SelectTrigger className="h-10 w-full sm:w-44 rounded-xl bg-background border-border/60">
                <SelectValue placeholder="Categoría" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todas las categorías</SelectItem>
                {SUPPLY_CATEGORIES.map((c) => (
                  <SelectItem key={c.value} value={c.value}>
                    {SUPPLY_CATEGORY_SHORT[c.value]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Button
              variant="outline"
              onClick={() => setExcelModalOpen(true)}
              className="rounded-xl h-10 gap-2 border-emerald-600/40 text-emerald-700 hover:bg-emerald-50"
            >
              <FileSpreadsheet className="h-4 w-4" />
              Excel (Plantilla / Importar)
            </Button>

            <Button
              variant="outline"
              onClick={() => openKardex(null)}
              className="rounded-xl h-10 gap-2 border-border/70"
            >
              <History className="h-4 w-4 text-primary" />
              Kardex General
            </Button>

            <Button onClick={openCreateModal} className="rounded-xl h-10 gap-2 shadow-premium-soft">
              <Plus className="h-4 w-4" />
              Nuevo Insumo
            </Button>
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          {isLoading ? (
            <div className="py-16 flex flex-col items-center justify-center gap-3">
              <Loader2 className="h-8 w-8 animate-spin text-primary/50" />
              <p className="text-sm text-muted-foreground">Cargando inventario de insumos...</p>
            </div>
          ) : filteredSupplies.length === 0 ? (
            <div className="py-16 px-6 text-center max-w-md mx-auto space-y-3">
              <div className="w-14 h-14 rounded-2xl bg-pastel-pink/60 text-primary flex items-center justify-center mx-auto">
                <Package className="h-7 w-7" />
              </div>
              <h3 className="text-lg font-semibold text-foreground">
                {supplies.length === 0 ? "Aún no hay insumos registrados" : "Sin resultados"}
              </h3>
              <p className="text-sm text-muted-foreground">
                {supplies.length === 0
                  ? "Registra conos, vasos, cucharas, servilletas, frutas y helados para asociarlos a las recetas de tus productos."
                  : "Prueba ajustando los filtros de búsqueda o categoría."}
              </p>
              {supplies.length === 0 && (
                <div className="flex flex-wrap items-center justify-center gap-2 mt-2">
                  <Button onClick={openCreateModal} className="rounded-xl gap-2">
                    <Plus className="h-4 w-4" /> Crear primer insumo
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => setExcelModalOpen(true)}
                    className="rounded-xl gap-2 border-emerald-600/40 text-emerald-700 hover:bg-emerald-50"
                  >
                    <FileSpreadsheet className="h-4 w-4" /> Cargar desde Excel
                  </Button>
                </div>
              )}
            </div>
          ) : (
            <table className="w-full min-w-[760px]">
              <thead className="bg-secondary/50 border-b border-border/50">
                <tr className="text-left text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  <th className="px-6 py-3.5">Insumo</th>
                  <th className="px-4 py-3.5">Categoría</th>
                  <th className="px-4 py-3.5 text-right">Stock Actual</th>
                  <th className="px-4 py-3.5 text-right">Mínimo</th>
                  <th className="px-4 py-3.5 text-right hidden md:table-cell">Costo Unit.</th>
                  <th className="px-4 py-3.5 text-center">Estado</th>
                  <th className="px-6 py-3.5 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/40">
                {filteredSupplies.map((item) => {
                  const low = isLowStock(item);
                  const outOfStock = item.is_active && Number(item.current_stock) <= 0;
                  return (
                    <tr
                      key={item.id}
                      className="hover:bg-secondary/30 transition-colors"
                    >
                      <td className="px-6 py-4">
                        <div className="font-semibold text-sm text-foreground">{item.name}</div>
                        {item.sku && (
                          <div className="text-xs text-muted-foreground font-mono mt-0.5">
                            SKU: {item.sku}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-4">
                        <Badge
                          variant="secondary"
                          className="rounded-full font-medium text-xs bg-pastel-blush/70 text-pastel-blush-foreground border-0"
                        >
                          {SUPPLY_CATEGORY_SHORT[item.category] || item.category}
                        </Badge>
                      </td>
                      <td className="px-4 py-4 text-right">
                        <span
                          className={`font-bold text-sm ${
                            outOfStock
                              ? "text-destructive"
                              : low
                              ? "text-amber-700"
                              : "text-foreground"
                          }`}
                        >
                          {formatQty(item.current_stock)}
                        </span>{" "}
                        <span className="text-xs text-muted-foreground">{item.unit}</span>
                      </td>
                      <td className="px-4 py-4 text-right text-sm text-muted-foreground">
                        {formatQty(item.min_stock)} {item.unit}
                      </td>
                      <td className="px-4 py-4 text-right text-sm text-muted-foreground hidden md:table-cell">
                        ${Number(item.unit_cost || 0).toLocaleString("es-CO", { maximumFractionDigits: 2 })}
                      </td>
                      <td className="px-4 py-4 text-center">
                        {!item.is_active ? (
                          <Badge variant="outline" className="text-xs text-muted-foreground">
                            Inactivo
                          </Badge>
                        ) : outOfStock ? (
                          <Badge variant="destructive" className="rounded-full text-[11px] gap-1">
                            <AlertTriangle className="h-3 w-3" />
                            Agotado
                          </Badge>
                        ) : low ? (
                          <Badge className="rounded-full text-[11px] gap-1 bg-amber-100 text-amber-800 hover:bg-amber-100 border border-amber-300">
                            <AlertTriangle className="h-3 w-3" />
                            Stock Bajo
                          </Badge>
                        ) : (
                          <Badge className="rounded-full text-[11px] bg-pastel-mint text-pastel-mint-foreground hover:bg-pastel-mint border-0">
                            Óptimo
                          </Badge>
                        )}
                      </td>
                      <td className="px-6 py-4 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => openMovementModal(item, "compra_entrada")}
                            className="h-8 rounded-lg text-xs gap-1 border-primary/30 text-primary hover:bg-pastel-pink/50"
                          >
                            <ArrowUpDown className="h-3.5 w-3.5" />
                            Movimiento
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            title="Ver Kardex del insumo"
                            onClick={() => openKardex(item)}
                            className="h-8 w-8 rounded-lg text-muted-foreground hover:text-primary hover:bg-pastel-pink/40"
                          >
                            <History className="h-4 w-4" />
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            title="Editar insumo"
                            onClick={() => openEditModal(item)}
                            className="h-8 w-8 rounded-lg text-muted-foreground hover:text-primary hover:bg-pastel-pink/40"
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Create / Edit Supply Dialog */}
      <Dialog open={supplyModalOpen} onOpenChange={setSupplyModalOpen}>
        <DialogContent className="sm:max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle>
              {editingSupply ? "Editar Insumo" : "Nuevo Insumo o Empaque"}
            </DialogTitle>
            <DialogDescription>
              Define la unidad en la que se descontará en las recetas (ej. gramos para fruta/helado, unidades para conos/vasos/servilletas).
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-1">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2 space-y-1.5">
                <Label htmlFor="supply-name">Nombre *</Label>
                <Input
                  id="supply-name"
                  placeholder="Ej. Vaso 12oz / Helado Fresa"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="supply-sku">SKU (opcional)</Label>
                <Input
                  id="supply-sku"
                  placeholder="EMP-01"
                  value={form.sku}
                  onChange={(e) => setForm({ ...form, sku: e.target.value })}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Categoría</Label>
                <Select
                  value={form.category}
                  onValueChange={(v) => setForm({ ...form, category: v as SupplyCategory })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {SUPPLY_CATEGORIES.map((c) => (
                      <SelectItem key={c.value} value={c.value}>
                        {c.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label>Unidad de medida</Label>
                <Select
                  value={form.unit}
                  onValueChange={(v) => setForm({ ...form, unit: v as SupplyUnit })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {SUPPLY_UNITS.map((u) => (
                      <SelectItem key={u.value} value={u.value}>
                        {u.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className={`grid gap-3 ${editingSupply ? "grid-cols-2" : "grid-cols-3"}`}>
              {!editingSupply && (
                <div className="space-y-1.5">
                  <Label htmlFor="supply-initial">Stock inicial</Label>
                  <Input
                    id="supply-initial"
                    type="number"
                    step="0.001"
                    min="0"
                    value={form.initial_stock}
                    onChange={(e) => {
                      const nextInitial = e.target.value;
                      const qty = Number(nextInitial) || 0;
                      const paid = Number(initialTotalPaid) || 0;
                      if (qty > 0 && paid > 0) {
                        const calc = Math.round((paid / qty) * 10000) / 10000;
                        setForm({ ...form, initial_stock: nextInitial, unit_cost: String(calc) });
                      } else {
                        setForm({ ...form, initial_stock: nextInitial });
                      }
                    }}
                  />
                </div>
              )}
              <div className="space-y-1.5">
                <Label htmlFor="supply-min">Stock mínimo</Label>
                <Input
                  id="supply-min"
                  type="number"
                  step="0.001"
                  min="0"
                  value={form.min_stock}
                  onChange={(e) => setForm({ ...form, min_stock: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="supply-cost">Costo por {form.unit} ($)</Label>
                <Input
                  id="supply-cost"
                  type="number"
                  step="0.01"
                  min="0"
                  value={form.unit_cost}
                  onChange={(e) => {
                    setInitialTotalPaid("");
                    setForm({ ...form, unit_cost: e.target.value });
                  }}
                />
              </div>
            </div>

            {!editingSupply && (
              <div className="rounded-xl border border-border/60 bg-secondary/35 p-3 space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-medium text-foreground">
                  <Calculator className="h-3.5 w-3.5 text-primary shrink-0" />
                  <span>Calculadora rápida de costo unitario (opcional)</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 items-center">
                  <div className="relative">
                    <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">
                      $
                    </span>
                    <Input
                      type="number"
                      min="0"
                      step="100"
                      placeholder="Total pagado por el stock inicial"
                      value={initialTotalPaid}
                      onChange={(e) => {
                        const val = e.target.value;
                        setInitialTotalPaid(val);
                        const qty = Number(form.initial_stock) || 0;
                        const paid = Number(val) || 0;
                        if (qty > 0 && paid > 0) {
                          const calc = Math.round((paid / qty) * 10000) / 10000;
                          setForm({ ...form, unit_cost: String(calc) });
                        }
                      }}
                      className="h-8 text-xs pl-6 bg-background"
                    />
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    Ej: si el stock inicial es <strong>500 {form.unit}</strong> y pagaste{" "}
                    <strong>$40.000</strong>, se calcula automáticamente{" "}
                    <strong>$80 / {form.unit}</strong>.
                  </p>
                </div>
              </div>
            )}

            <div className="flex items-center justify-between pt-1">
              <div>
                <Label>Insumo activo</Label>
                <p className="text-xs text-muted-foreground">
                  Si se desactiva, no descontará stock en ventas
                </p>
              </div>
              <Switch
                checked={form.is_active}
                onCheckedChange={(v) => setForm({ ...form, is_active: v })}
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setSupplyModalOpen(false)}>
              Cancelar
            </Button>
            <Button
              onClick={handleSaveSupply}
              disabled={createSupply.isPending || updateSupply.isPending}
            >
              {(createSupply.isPending || updateSupply.isPending) && (
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              )}
              {editingSupply ? "Guardar cambios" : "Crear insumo"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Register Stock Movement Dialog */}
      <Dialog open={movementModalOpen} onOpenChange={setMovementModalOpen}>
        <DialogContent className="sm:max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle>Movimiento de Stock</DialogTitle>
            <DialogDescription>
              {movementSupply
                ? `${movementSupply.name} — Stock actual: ${formatQty(movementSupply.current_stock)} ${movementSupply.unit}`
                : "Registra compras, mermas o ajustes manuales"}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-1">
            <div className="space-y-1.5">
              <Label>Tipo de movimiento</Label>
              <Select
                value={movementType}
                onValueChange={(v) => setMovementType(v as ManualMovementOption)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="compra_entrada">
                    Compra / Entrada de mercancía (+)
                  </SelectItem>
                  <SelectItem value="merma_desperdicio">
                    Merma / Daño / Vencimiento (-)
                  </SelectItem>
                  <SelectItem value="ajuste_positivo">
                    Ajuste manual a favor (+)
                  </SelectItem>
                  <SelectItem value="ajuste_negativo">
                    Ajuste manual en contra (-)
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>

            {movementType === "compra_entrada" && (
              <div className="rounded-xl bg-secondary/40 border border-border/60 p-1 grid grid-cols-2 gap-1">
                <button
                  type="button"
                  onClick={() => handleSwitchCostMode("total")}
                  className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 px-2 text-xs font-medium transition-all ${
                    movementCostMode === "total"
                      ? "bg-card text-primary shadow-xs border border-border/60"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <Calculator className="h-3.5 w-3.5 shrink-0" />
                  Por total pagado ($)
                </button>
                <button
                  type="button"
                  onClick={() => handleSwitchCostMode("unit")}
                  className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 px-2 text-xs font-medium transition-all ${
                    movementCostMode === "unit"
                      ? "bg-card text-primary shadow-xs border border-border/60"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  Por costo unitario ($/{movementSupply?.unit || "und"})
                </button>
              </div>
            )}

            <div className={`grid gap-3 ${movementType === "compra_entrada" ? "grid-cols-2" : "grid-cols-1"}`}>
              <div className="space-y-1.5">
                <Label htmlFor="mov-qty">
                  Cantidad ({movementSupply?.unit || "und"}) *
                </Label>
                <Input
                  id="mov-qty"
                  type="number"
                  step="0.001"
                  min="0.001"
                  placeholder="Ej. 500"
                  value={movementQty}
                  onChange={(e) => setMovementQty(e.target.value)}
                />
              </div>

              {movementType === "compra_entrada" &&
                (movementCostMode === "total" ? (
                  <div className="space-y-1.5">
                    <Label htmlFor="mov-total-paid">Total pagado ($) *</Label>
                    <Input
                      id="mov-total-paid"
                      type="number"
                      step="100"
                      min="0"
                      placeholder="Ej. 40000"
                      value={movementTotalPaid}
                      onChange={(e) => setMovementTotalPaid(e.target.value)}
                    />
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <Label htmlFor="mov-cost">
                      Costo unitario por {movementSupply?.unit} ($)
                    </Label>
                    <Input
                      id="mov-cost"
                      type="number"
                      step="0.01"
                      min="0"
                      value={movementUnitCost}
                      onChange={(e) => setMovementUnitCost(e.target.value)}
                    />
                  </div>
                ))}
            </div>

            {movementSupply && Number(movementQty) > 0 && (
              <div className="p-3.5 rounded-xl bg-secondary/70 border border-border/60 space-y-2 text-xs">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">Nuevo stock resultante:</span>
                  <span className="font-bold text-foreground">
                    {formatQty(previewNewStock)} {movementSupply.unit}
                  </span>
                </div>

                {movementType === "compra_entrada" && (
                  <>
                    <div className="flex items-center justify-between pt-1.5 border-t border-border/50">
                      <span className="text-muted-foreground">
                        Costo unitario de esta compra:
                      </span>
                      <span className="font-semibold text-foreground">
                        $
                        {effectivePurchaseUnitCost.toLocaleString("es-CO", {
                          maximumFractionDigits: 2,
                        })}{" "}
                        / {movementSupply.unit}
                        {effectivePurchaseTotal > 0 && (
                          <span className="text-muted-foreground font-normal">
                            {" "}
                            (Total: ${Math.round(effectivePurchaseTotal).toLocaleString("es-CO")})
                          </span>
                        )}
                      </span>
                    </div>

                    {previewWeightedCost !== null && (
                      <div className="flex items-center justify-between">
                        <span className="text-muted-foreground">
                          Costo promedio ponderado (Kardex):
                        </span>
                        <span className="font-bold text-primary">
                          $
                          {Number(movementSupply.unit_cost || 0).toLocaleString("es-CO", {
                            maximumFractionDigits: 2,
                          })}{" "}
                          → $
                          {previewWeightedCost.toLocaleString("es-CO", {
                            maximumFractionDigits: 2,
                          })}{" "}
                          / {movementSupply.unit}
                        </span>
                      </div>
                    )}
                  </>
                )}
              </div>
            )}

            {movementType === "compra_entrada" && (
              <div className="rounded-xl border border-border/70 bg-background p-3 space-y-2">
                <div className="flex items-start gap-2.5">
                  <Checkbox
                    id="mov-pay-from-cash"
                    checked={payFromOpenRegister}
                    disabled={openCashRegisters.length === 0}
                    onCheckedChange={(v) => setPayFromOpenRegister(v === true)}
                    className="mt-0.5"
                  />
                  <div className="flex-1 space-y-1">
                    <label
                      htmlFor="mov-pay-from-cash"
                      className={`text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
                        openCashRegisters.length === 0
                          ? "text-muted-foreground cursor-not-allowed"
                          : "text-foreground"
                      }`}
                    >
                      <Banknote className="h-3.5 w-3.5 text-emerald-700 shrink-0" />
                      Pagado en efectivo desde la caja abierta
                    </label>
                    {openCashRegisters.length === 0 ? (
                      <p className="text-[11px] text-muted-foreground">
                        No hay caja abierta actualmente. Si pagaste desde banco o bolsillo, déjalo sin marcar.
                      </p>
                    ) : payFromOpenRegister ? (
                      <div className="space-y-2 pt-0.5">
                        {openCashRegisters.length > 1 && (
                          <Select
                            value={selectedOpenRegisterId || openCashRegisters[0].id}
                            onValueChange={setSelectedOpenRegisterId}
                          >
                            <SelectTrigger className="h-8 text-xs">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {openCashRegisters.map((reg) => (
                                <SelectItem key={reg.id} value={reg.id} className="text-xs">
                                  Caja {format(new Date(reg.opened_at), "dd/MM HH:mm")} (Abierta)
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        )}
                        <p className="text-[11px] text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-2.5 py-1.5">
                          Se descontarán{" "}
                          <strong>
                            ${Math.round(effectivePurchaseTotal).toLocaleString("es-CO")}
                          </strong>{" "}
                          del Efectivo Esperado en el Arqueo bajo{" "}
                          <strong>
                            {movementSupply?.category === "empaque"
                              ? "Empaques y Desechables"
                              : "Frutas e Insumos"}
                          </strong>{" "}
                          (no se restará doble en Rentabilidad).
                        </p>
                      </div>
                    ) : (
                      <p className="text-[11px] text-muted-foreground">
                        Márcalo solo si el cajero sacó efectivo de la gaveta para pagar al proveedor.
                      </p>
                    )}
                  </div>
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="mov-notes">Motivo / Observación</Label>
              <Textarea
                id="mov-notes"
                rows={2}
                placeholder={
                  movementType === "compra_entrada"
                    ? "Ej. Compra paquete x500 servilletas / Factura proveedor"
                    : "Ej. Fruta oxidada / conteo físico de turno"
                }
                value={movementNotes}
                onChange={(e) => setMovementNotes(e.target.value)}
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setMovementModalOpen(false)}>
              Cancelar
            </Button>
            <Button
              onClick={handleSaveMovement}
              disabled={registerMovement.isPending || !Number(movementQty)}
            >
              {registerMovement.isPending && (
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              )}
              Registrar movimiento
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Kardex / Historial Drawer */}
      <Sheet open={kardexOpen} onOpenChange={setKardexOpen}>
        <SheetContent side="right" className="w-full sm:max-w-xl flex flex-col p-0">
          <SheetHeader className="px-6 py-5 border-b border-border bg-pastel-pink/30">
            <SheetTitle className="font-headline text-xl text-primary">
              {kardexSupply ? `Kardex — ${kardexSupply.name}` : "Kardex General de Inventario"}
            </SheetTitle>
            <SheetDescription>
              {kardexSupply
                ? `Stock actual: ${formatQty(kardexSupply.current_stock)} ${kardexSupply.unit} · Últimos movimientos`
                : "Historial auditado de compras, ventas por receta, reversiones y mermas"}
            </SheetDescription>
          </SheetHeader>

          <div className="flex-1 overflow-y-auto divide-y divide-border/50">
            {loadingMovements ? (
              <div className="py-16 flex flex-col items-center justify-center gap-2">
                <Loader2 className="h-7 w-7 animate-spin text-primary/50" />
                <p className="text-sm text-muted-foreground">Consultando movimientos...</p>
              </div>
            ) : movements.length === 0 ? (
              <div className="py-16 px-6 text-center text-sm text-muted-foreground">
                No hay movimientos registrados todavía.
              </div>
            ) : (
              movements.map((mov) => {
                const meta = MOVEMENT_TYPE_LABELS[mov.movement_type] || {
                  label: mov.movement_type,
                  sign: Number(mov.quantity) >= 0 ? "in" : "out",
                };
                const isPositive = Number(mov.quantity) >= 0;
                const unit = mov.supply_items?.unit || kardexSupply?.unit || "";
                const supplyName = mov.supply_items?.name || kardexSupply?.name || "Insumo";

                return (
                  <div key={mov.id} className="px-6 py-4 hover:bg-secondary/20 transition-colors">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-2.5 min-w-0">
                        {isPositive ? (
                          <ArrowUpCircle className="h-4 w-4 text-emerald-600 mt-0.5 shrink-0" />
                        ) : (
                          <ArrowDownCircle className="h-4 w-4 text-rose-600 mt-0.5 shrink-0" />
                        )}
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            {!kardexSupply && (
                              <span className="font-semibold text-sm text-foreground">
                                {supplyName}
                              </span>
                            )}
                            <Badge
                              variant="secondary"
                              className={`text-[11px] rounded-full ${
                                isPositive
                                  ? "bg-pastel-mint text-pastel-mint-foreground"
                                  : mov.movement_type === "merma_desperdicio"
                                  ? "bg-destructive/15 text-destructive"
                                  : "bg-pastel-pink/80 text-pastel-pink-foreground"
                              }`}
                            >
                              {meta.label}
                            </Badge>
                          </div>
                          {mov.notes && (
                            <p className="text-xs text-muted-foreground mt-1 break-words">
                              {mov.notes}
                            </p>
                          )}
                          <p className="text-[11px] text-muted-foreground/80 mt-1">
                            {format(new Date(mov.created_at), "dd MMM yyyy, HH:mm", {
                              locale: es,
                            })}
                          </p>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <div
                          className={`font-bold text-sm ${
                            isPositive ? "text-emerald-700" : "text-rose-700"
                          }`}
                        >
                          {isPositive ? "+" : ""}
                          {formatQty(mov.quantity)} {unit}
                        </div>
                        <div className="text-[11px] text-muted-foreground mt-0.5">
                          {formatQty(mov.previous_stock)} →{" "}
                          <span className="font-semibold text-foreground">
                            {formatQty(mov.new_stock)} {unit}
                          </span>
                        </div>
                        {Number(mov.total_cost) > 0 && (
                          <div className="text-[11px] font-medium text-foreground/85 mt-0.5">
                            ${Math.round(Number(mov.total_cost)).toLocaleString("es-CO")}
                            {Number(mov.unit_cost) > 0 && (
                              <span className="text-muted-foreground font-normal">
                                {" "}
                                ($
                                {Number(mov.unit_cost).toLocaleString("es-CO", {
                                  maximumFractionDigits: 2,
                                })}
                                /{unit})
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </SheetContent>
      </Sheet>

      <MasterExcelModal
        open={excelModalOpen}
        onOpenChange={setExcelModalOpen}
        defaultFocus="supplies"
      />
    </div>
  );
}
