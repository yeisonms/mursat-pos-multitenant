import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  ChefHat,
  Search,
  Pencil,
  Plus,
  Trash2,
  Loader2,
  FileSpreadsheet,
  SlidersHorizontal,
  TrendingUp,
  AlertCircle,
  CheckCircle2,
  Layers,
  Package,
} from "lucide-react";
import { useProducts, useUpdateProduct } from "@/hooks/useProducts";
import { useCategories } from "@/hooks/useCategories";
import { useAllModifierOptions, type ModifierOptionWithGroup } from "@/hooks/useModifiers";
import {
  useSupplyItems,
  useAllProductRecipes,
  useAllModifierOptionRecipes,
  useSaveModifierOptionRecipes,
  saveProductRecipes,
  calculateRecipeEstimatedCost,
  RECIPE_SCOPE_OPTIONS,
  type ProductRecipeDraft,
} from "@/hooks/useInventory";
import type { Product, ProductRecipeItem, RecipeOrderTypeScope } from "@/types/database";
import { ProductRecipeEditor } from "@/components/admin/ProductRecipeEditor";
import { MasterExcelModal } from "@/components/admin/MasterExcelModal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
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
import { useToast } from "@/hooks/use-toast";

const SCOPE_SHORT_LABELS: Record<RecipeOrderTypeScope, string> = {
  all: "Todos",
  mesa: "Mesa",
  llevar_domicilio: "Llevar/Dom.",
  domicilio: "Domicilio",
  recoger: "Recoger",
};

function formatQty(value: number): string {
  const num = Number(value || 0);
  return Number.isInteger(num)
    ? num.toLocaleString("es-CO")
    : num.toLocaleString("es-CO", { maximumFractionDigits: 3 });
}

function formatMoney(value: number): string {
  return `$${Math.round(Number(value || 0)).toLocaleString("es-CO")}`;
}

export default function RecipesPage() {
  const qc = useQueryClient();
  const { toast } = useToast();

  const { data: products = [], isLoading: loadingProducts } = useProducts();
  const { data: categories = [] } = useCategories();
  const { data: supplies = [], isLoading: loadingSupplies } = useSupplyItems(false);
  const { data: allProductRecipes = [], isLoading: loadingProdRecipes } = useAllProductRecipes();
  const { data: modifierOptions = [], isLoading: loadingModOptions } = useAllModifierOptions();
  const { data: allModifierRecipes = [], isLoading: loadingModRecipes } =
    useAllModifierOptionRecipes();

  const updateProduct = useUpdateProduct();
  const saveModOptionRecipes = useSaveModifierOptionRecipes();

  // Tabs & Filters
  const [activeTab, setActiveTab] = useState<"products" | "modifiers">("products");
  const [prodSearch, setProdSearch] = useState("");
  const [prodCategory, setProdCategory] = useState<string>("all");
  const [prodStatus, setProdStatus] = useState<"all" | "with" | "without">("all");

  const [modSearch, setModSearch] = useState("");
  const [modGroupFilter, setModGroupFilter] = useState<string>("all");
  const [modStatus, setModStatus] = useState<"all" | "with" | "without">("all");

  // Master Excel Modal
  const [excelModalOpen, setExcelModalOpen] = useState(false);

  // Edit Product Recipe Modal
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [productDraftRows, setProductDraftRows] = useState<ProductRecipeDraft[]>([]);
  const [productTrackInv, setProductTrackInv] = useState<boolean>(true);
  const [productAppliedCost, setProductAppliedCost] = useState<number | null>(null);
  const [savingProductRecipe, setSavingProductRecipe] = useState(false);

  // Edit Modifier Option Recipe Modal
  const [editingModOption, setEditingModOption] = useState<ModifierOptionWithGroup | null>(null);
  const [modDraftRows, setModDraftRows] = useState<
    { supply_item_id: string; quantity_per_selection: number }[]
  >([]);

  const categoriesMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c.name])),
    [categories]
  );

  const suppliesMap = useMemo(
    () => new Map(supplies.map((s) => [s.id, s])),
    [supplies]
  );

  const activeSupplies = useMemo(
    () => supplies.filter((s) => s.is_active),
    [supplies]
  );

  // Group product recipes by product_id
  const recipesByProductId = useMemo(() => {
    const map = new Map<string, ProductRecipeItem[]>();
    for (const r of allProductRecipes) {
      const list = map.get(r.product_id) ?? [];
      list.push(r);
      map.set(r.product_id, list);
    }
    return map;
  }, [allProductRecipes]);

  // Group modifier option recipes by modifier_option_id
  const recipesByModOptionId = useMemo(() => {
    const map = new Map<string, typeof allModifierRecipes>();
    for (const r of allModifierRecipes) {
      const list = map.get(r.modifier_option_id) ?? [];
      list.push(r);
      map.set(r.modifier_option_id, list);
    }
    return map;
  }, [allModifierRecipes]);

  // Enriched product rows
  const enrichedProducts = useMemo(() => {
    return products.map((product) => {
      const recipes = recipesByProductId.get(product.id) ?? [];
      const estimatedCost = calculateRecipeEstimatedCost(
        recipes.map((r) => ({
          supply_item_id: r.supply_item_id,
          quantity_per_unit: r.quantity_per_unit,
          waste_percentage: r.waste_percentage,
          applies_to_order_type: r.applies_to_order_type,
        })),
        suppliesMap
      );
      const price = Number(product.price || 0);
      const marginAmount = recipes.length > 0 ? price - estimatedCost : null;
      const marginPct =
        recipes.length > 0 && price > 0 ? ((price - estimatedCost) / price) * 100 : null;
      const categoryName = product.category_id
        ? categoriesMap.get(product.category_id) || "Sin categoría"
        : "Sin categoría";

      return {
        product,
        categoryName,
        recipes,
        estimatedCost,
        marginAmount,
        marginPct,
      };
    });
  }, [products, recipesByProductId, suppliesMap, categoriesMap]);

  // Unique modifier groups for filter dropdown
  const modifierGroupsList = useMemo(() => {
    const map = new Map<string, string>();
    for (const opt of modifierOptions) {
      const grp = opt.modifier_groups;
      if (grp) {
        map.set(grp.id, grp.public_name || grp.name);
      }
    }
    return Array.from(map.entries()).sort((a, b) => a[1].localeCompare(b[1]));
  }, [modifierOptions]);

  // Enriched modifier option rows
  const enrichedModOptions = useMemo(() => {
    return modifierOptions.map((opt) => {
      const recipes = recipesByModOptionId.get(opt.id) ?? [];
      const estimatedCost = recipes.reduce((acc, r) => {
        const sup = suppliesMap.get(r.supply_item_id);
        const unitCost = Number(sup?.unit_cost ?? r.supply_items?.unit_cost ?? 0);
        return acc + Number(r.quantity_per_selection || 0) * unitCost;
      }, 0);
      const groupLabel =
        opt.modifier_groups?.public_name || opt.modifier_groups?.name || "Sin grupo";
      return {
        option: opt,
        groupId: opt.group_id,
        groupLabel,
        recipes,
        estimatedCost,
      };
    });
  }, [modifierOptions, recipesByModOptionId, suppliesMap]);

  // KPIs
  const stats = useMemo(() => {
    const totalProducts = enrichedProducts.length;
    const productsWithRecipe = enrichedProducts.filter((p) => p.recipes.length > 0);
    const productsWithoutRecipe = totalProducts - productsWithRecipe.length;

    const totalModOptions = enrichedModOptions.length;
    const modsWithRecipe = enrichedModOptions.filter((m) => m.recipes.length > 0);

    const margins = productsWithRecipe
      .map((p) => p.marginPct)
      .filter((v): v is number => v !== null && Number.isFinite(v));
    const avgMarginPct =
      margins.length > 0 ? margins.reduce((a, b) => a + b, 0) / margins.length : null;

    return {
      totalProducts,
      productsWithRecipeCount: productsWithRecipe.length,
      productsWithoutRecipe,
      totalModOptions,
      modsWithRecipeCount: modsWithRecipe.length,
      totalModifierLinks: allModifierRecipes.length,
      avgMarginPct,
    };
  }, [enrichedProducts, enrichedModOptions, allModifierRecipes.length]);

  // Filtered product rows
  const filteredProducts = useMemo(() => {
    const q = prodSearch.trim().toLowerCase();
    return enrichedProducts.filter((row) => {
      if (prodCategory !== "all" && row.product.category_id !== prodCategory) return false;
      if (prodStatus === "with" && row.recipes.length === 0) return false;
      if (prodStatus === "without" && row.recipes.length > 0) return false;
      if (!q) return true;
      const matchName = row.product.name.toLowerCase().includes(q);
      const matchCat = row.categoryName.toLowerCase().includes(q);
      const matchSupply = row.recipes.some((r) => {
        const sName =
          suppliesMap.get(r.supply_item_id)?.name || r.supply_items?.name || "";
        return sName.toLowerCase().includes(q);
      });
      return matchName || matchCat || matchSupply;
    });
  }, [enrichedProducts, prodSearch, prodCategory, prodStatus, suppliesMap]);

  // Filtered modifier rows
  const filteredModOptions = useMemo(() => {
    const q = modSearch.trim().toLowerCase();
    return enrichedModOptions
      .filter((row) => {
        if (modGroupFilter !== "all" && row.groupId !== modGroupFilter) return false;
        if (modStatus === "with" && row.recipes.length === 0) return false;
        if (modStatus === "without" && row.recipes.length > 0) return false;
        if (!q) return true;
        const matchOpt = row.option.name.toLowerCase().includes(q);
        const matchGroup = row.groupLabel.toLowerCase().includes(q);
        const matchSupply = row.recipes.some((r) => {
          const sName =
            suppliesMap.get(r.supply_item_id)?.name || r.supply_items?.name || "";
          return sName.toLowerCase().includes(q);
        });
        return matchOpt || matchGroup || matchSupply;
      })
      .sort((a, b) => {
        const gCmp = a.groupLabel.localeCompare(b.groupLabel);
        return gCmp !== 0 ? gCmp : a.option.name.localeCompare(b.option.name);
      });
  }, [enrichedModOptions, modSearch, modGroupFilter, modStatus, suppliesMap]);

  // Open Product Recipe Editor Dialog
  const openEditProductRecipe = (product: Product) => {
    const existing = recipesByProductId.get(product.id) ?? [];
    setEditingProduct(product);
    setProductTrackInv(product.track_inventory ?? true);
    setProductAppliedCost(null);
    setProductDraftRows(
      existing.map((r) => ({
        supply_item_id: r.supply_item_id,
        quantity_per_unit: r.quantity_per_unit,
        waste_percentage: r.waste_percentage,
        applies_to_order_type: r.applies_to_order_type,
        notes: r.notes || "",
      }))
    );
  };

  const handleSaveProductRecipe = async () => {
    if (!editingProduct) return;
    setSavingProductRecipe(true);
    try {
      await saveProductRecipes(editingProduct.id, productDraftRows);

      const trackChanged = (editingProduct.track_inventory ?? true) !== productTrackInv;
      const costChanged = productAppliedCost !== null;
      if (trackChanged || costChanged) {
        await updateProduct.mutateAsync({
          id: editingProduct.id,
          ...(trackChanged ? { track_inventory: productTrackInv } : {}),
          ...(costChanged ? { cost: productAppliedCost } : {}),
        });
      }

      await qc.invalidateQueries({ queryKey: ["product_recipes"] });
      await qc.invalidateQueries({ queryKey: ["products"] });

      toast({
        title: "Receta actualizada",
        description: `${editingProduct.name} ahora tiene ${
          productDraftRows.filter((r) => r.supply_item_id && Number(r.quantity_per_unit) > 0)
            .length
        } insumo(s) configurado(s).`,
      });
      setEditingProduct(null);
    } catch (err: any) {
      toast({
        title: "Error al guardar receta",
        description: err?.message || "No se pudo actualizar la receta",
        variant: "destructive",
      });
    } finally {
      setSavingProductRecipe(false);
    }
  };

  // Open Modifier Option Recipe Dialog
  const openEditModOptionRecipe = (opt: ModifierOptionWithGroup) => {
    const existing = recipesByModOptionId.get(opt.id) ?? [];
    setEditingModOption(opt);
    setModDraftRows(
      existing.map((r) => ({
        supply_item_id: r.supply_item_id,
        quantity_per_selection: Number(r.quantity_per_selection || 0),
      }))
    );
  };

  const handleAddModDraftRow = () => {
    const firstId = activeSupplies[0]?.id || supplies[0]?.id || "";
    setModDraftRows((prev) => [
      ...prev,
      { supply_item_id: firstId, quantity_per_selection: 1 },
    ]);
  };

  const handleSaveModOptionRecipe = async () => {
    if (!editingModOption) return;
    try {
      await saveModOptionRecipes.mutateAsync({
        modifierOptionId: editingModOption.id,
        rows: modDraftRows,
      });
      toast({
        title: "Receta de sabor/modificador guardada",
        description: `Se actualizaron los insumos de "${editingModOption.name}".`,
      });
      setEditingModOption(null);
    } catch (err: any) {
      toast({
        title: "Error al guardar",
        description: err?.message || "No se pudo guardar la receta del modificador",
        variant: "destructive",
      });
    }
  };

  const modDraftEstimatedCost = useMemo(() => {
    return modDraftRows.reduce((acc, row) => {
      const sup = suppliesMap.get(row.supply_item_id);
      return acc + Number(row.quantity_per_selection || 0) * Number(sup?.unit_cost || 0);
    }, 0);
  }, [modDraftRows, suppliesMap]);

  const isLoading =
    loadingProducts || loadingSupplies || loadingProdRecipes || loadingModOptions || loadingModRecipes;

  return (
    <div className="space-y-6 pb-8">
      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <button
          type="button"
          onClick={() => {
            setActiveTab("products");
            setProdStatus((prev) => (prev === "without" ? "all" : "without"));
          }}
          className={`text-left rounded-2xl border p-5 shadow-premium-soft flex items-center justify-between transition-all ${
            activeTab === "products" && prodStatus === "without"
              ? "bg-amber-50/80 border-amber-300 ring-2 ring-amber-200/60"
              : "bg-card border-border/60 hover:border-primary/40"
          }`}
        >
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Productos con Receta
            </p>
            <p className="text-2xl font-bold text-foreground mt-1">
              {stats.productsWithRecipeCount}{" "}
              <span className="text-base font-normal text-muted-foreground">
                / {stats.totalProducts}
              </span>
            </p>
            <p className="text-xs text-muted-foreground mt-0.5">
              {stats.productsWithoutRecipe > 0
                ? prodStatus === "without"
                  ? `Mostrando ${stats.productsWithoutRecipe} sin receta (clic para ver todos)`
                  : `${stats.productsWithoutRecipe} sin receta (clic para filtrar)`
                : "Todos los productos tienen receta"}
            </p>
          </div>
          <div className="w-11 h-11 rounded-2xl bg-pastel-pink/80 text-primary flex items-center justify-center shrink-0">
            <ChefHat className="h-5 w-5" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("modifiers")}
          className={`text-left rounded-2xl border p-5 shadow-premium-soft flex items-center justify-between transition-all ${
            activeTab === "modifiers"
              ? "bg-primary/5 border-primary/40 ring-2 ring-primary/15"
              : "bg-card border-border/60 hover:border-primary/40"
          }`}
        >
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Sabores y Modificadores
            </p>
            <p className="text-2xl font-bold text-foreground mt-1">
              {stats.modsWithRecipeCount}{" "}
              <span className="text-base font-normal text-muted-foreground">
                / {stats.totalModOptions}
              </span>
            </p>
            <p className="text-xs text-muted-foreground mt-0.5">
              {stats.totalModifierLinks} vínculo(s) activo(s) con insumos
            </p>
          </div>
          <div className="w-11 h-11 rounded-2xl bg-pastel-blush text-primary flex items-center justify-center shrink-0">
            <Layers className="h-5 w-5" />
          </div>
        </button>

        <div className="bg-card rounded-2xl border border-border/60 p-5 shadow-premium-soft flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Margen Bruto Promedio
            </p>
            <p className="text-2xl font-bold text-foreground mt-1">
              {stats.avgMarginPct !== null ? `${stats.avgMarginPct.toFixed(1)}%` : "—"}
            </p>
            <p className="text-xs text-muted-foreground mt-0.5">
              Calculado sobre productos con receta
            </p>
          </div>
          <div className="w-11 h-11 rounded-2xl bg-pastel-mint text-pastel-mint-foreground flex items-center justify-center shrink-0">
            <TrendingUp className="h-5 w-5" />
          </div>
        </div>
      </div>

      {/* Main Card */}
      <div className="bg-card rounded-2xl border border-border/60 shadow-premium overflow-hidden">
        <div className="p-6 border-b border-border/50 bg-background/40 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h1 className="font-headline text-2xl font-bold tracking-tight text-foreground">
              Recetas y Escandallos
            </h1>
            <p className="text-sm text-muted-foreground mt-1">
              Consulta qué insumos descuenta cada producto o sabor, audita costos y edita recetas en un solo lugar
            </p>
          </div>

          <Button
            variant="outline"
            onClick={() => setExcelModalOpen(true)}
            className="rounded-xl h-10 gap-2 border-emerald-600/40 text-emerald-700 hover:bg-emerald-50 self-start lg:self-auto"
          >
            <FileSpreadsheet className="h-4 w-4" />
            Excel (Exportar / Importar)
          </Button>
        </div>

        <Tabs
          value={activeTab}
          onValueChange={(v) => setActiveTab(v as "products" | "modifiers")}
          className="w-full"
        >
          <div className="px-6 pt-4 pb-3 border-b border-border/40 bg-secondary/15 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <TabsList className="bg-background/80 border border-border/60 rounded-xl p-1 h-auto self-start">
              <TabsTrigger
                value="products"
                className="rounded-lg px-4 py-2 text-xs sm:text-sm data-[state=active]:bg-primary data-[state=active]:text-primary-foreground gap-2"
              >
                <ChefHat className="h-4 w-4" />
                Productos ({products.length})
              </TabsTrigger>
              <TabsTrigger
                value="modifiers"
                className="rounded-lg px-4 py-2 text-xs sm:text-sm data-[state=active]:bg-primary data-[state=active]:text-primary-foreground gap-2"
              >
                <SlidersHorizontal className="h-4 w-4" />
                Sabores y Modificadores ({modifierOptions.length})
              </TabsTrigger>
            </TabsList>

            {activeTab === "products" ? (
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative w-full sm:w-56">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder="Buscar producto o insumo..."
                    value={prodSearch}
                    onChange={(e) => setProdSearch(e.target.value)}
                    className="h-9 pl-9 rounded-xl bg-background border-border/60 text-sm"
                  />
                </div>
                <Select value={prodCategory} onValueChange={setProdCategory}>
                  <SelectTrigger className="h-9 w-full sm:w-44 rounded-xl bg-background border-border/60 text-xs sm:text-sm">
                    <SelectValue placeholder="Categoría" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Todas las categorías</SelectItem>
                    {categories.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Select
                  value={prodStatus}
                  onValueChange={(v) => setProdStatus(v as "all" | "with" | "without")}
                >
                  <SelectTrigger className="h-9 w-full sm:w-36 rounded-xl bg-background border-border/60 text-xs sm:text-sm">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Todos</SelectItem>
                    <SelectItem value="with">Con receta</SelectItem>
                    <SelectItem value="without">Sin receta</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative w-full sm:w-56">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder="Buscar sabor, grupo o insumo..."
                    value={modSearch}
                    onChange={(e) => setModSearch(e.target.value)}
                    className="h-9 pl-9 rounded-xl bg-background border-border/60 text-sm"
                  />
                </div>
                <Select value={modGroupFilter} onValueChange={setModGroupFilter}>
                  <SelectTrigger className="h-9 w-full sm:w-44 rounded-xl bg-background border-border/60 text-xs sm:text-sm">
                    <SelectValue placeholder="Grupo" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Todos los grupos</SelectItem>
                    {modifierGroupsList.map(([id, name]) => (
                      <SelectItem key={id} value={id}>
                        {name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Select
                  value={modStatus}
                  onValueChange={(v) => setModStatus(v as "all" | "with" | "without")}
                >
                  <SelectTrigger className="h-9 w-full sm:w-36 rounded-xl bg-background border-border/60 text-xs sm:text-sm">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Todos</SelectItem>
                    <SelectItem value="with">Con receta</SelectItem>
                    <SelectItem value="without">Sin receta</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            )}
          </div>

          {isLoading ? (
            <div className="py-16 flex flex-col items-center justify-center gap-3">
              <Loader2 className="h-7 w-7 animate-spin text-primary/60" />
              <p className="text-sm text-muted-foreground">Cargando recetas...</p>
            </div>
          ) : (
            <>
              {/* TAB 1: PRODUCT RECIPES */}
              <TabsContent value="products" className="m-0">
                {filteredProducts.length === 0 ? (
                  <div className="py-16 px-6 text-center space-y-2">
                    <ChefHat className="h-10 w-10 text-muted-foreground/40 mx-auto" />
                    <p className="text-sm font-medium text-foreground">
                      No hay productos que coincidan con el filtro
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Prueba limpiando la búsqueda o cambiando el estado de receta.
                    </p>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b border-border/60 bg-secondary/20 text-[11px] uppercase tracking-wider text-muted-foreground">
                          <th className="text-left font-semibold py-3.5 px-5">Producto</th>
                          <th className="text-left font-semibold py-3.5 px-4">
                            Insumos que descuenta
                          </th>
                          <th className="text-right font-semibold py-3.5 px-4 whitespace-nowrap">
                            Precio Venta
                          </th>
                          <th className="text-right font-semibold py-3.5 px-4 whitespace-nowrap">
                            Costo Receta
                          </th>
                          <th className="text-right font-semibold py-3.5 px-4 whitespace-nowrap">
                            Margen Bruto
                          </th>
                          <th className="text-right font-semibold py-3.5 px-5">Acción</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border/40">
                        {filteredProducts.map(
                          ({
                            product,
                            categoryName,
                            recipes,
                            estimatedCost,
                            marginAmount,
                            marginPct,
                          }) => {
                            const trackOff = product.track_inventory === false;
                            return (
                              <tr
                                key={product.id}
                                className="hover:bg-secondary/15 transition-colors align-top"
                              >
                                <td className="py-3.5 px-5 min-w-[190px]">
                                  <div className="font-semibold text-foreground">
                                    {product.name}
                                  </div>
                                  <div className="flex flex-wrap items-center gap-1.5 mt-1">
                                    <Badge
                                      variant="secondary"
                                      className="text-[10px] font-medium rounded-full px-2 py-0 bg-pastel-pink/60 text-primary border-0"
                                    >
                                      {categoryName}
                                    </Badge>
                                    {trackOff && (
                                      <Badge
                                        variant="outline"
                                        className="text-[10px] font-medium rounded-full px-2 py-0 border-amber-400/60 text-amber-700 bg-amber-50"
                                      >
                                        Descuento apagado
                                      </Badge>
                                    )}
                                  </div>
                                </td>

                                <td className="py-3.5 px-4 min-w-[260px]">
                                  {recipes.length === 0 ? (
                                    <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground italic">
                                      <AlertCircle className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                                      Sin insumos asignados
                                    </span>
                                  ) : (
                                    <div className="flex flex-wrap gap-1.5">
                                      {recipes.map((r) => {
                                        const sup =
                                          suppliesMap.get(r.supply_item_id) || r.supply_items;
                                        const scopeTag =
                                          r.applies_to_order_type !== "all"
                                            ? SCOPE_SHORT_LABELS[r.applies_to_order_type] ||
                                              r.applies_to_order_type
                                            : null;
                                        return (
                                          <span
                                            key={r.id}
                                            className="inline-flex items-center gap-1 rounded-lg border border-border/60 bg-background px-2 py-1 text-xs text-foreground shadow-xs"
                                          >
                                            <span className="font-medium">
                                              {sup?.name || "Insumo"}
                                            </span>
                                            <span className="text-primary font-semibold">
                                              {formatQty(r.quantity_per_unit)} {sup?.unit || ""}
                                            </span>
                                            {Number(r.waste_percentage) > 0 && (
                                              <span className="text-[10px] text-amber-700 bg-amber-100/80 rounded px-1">
                                                +{formatQty(r.waste_percentage)}% merma
                                              </span>
                                            )}
                                            {scopeTag && (
                                              <span className="text-[10px] text-primary bg-pastel-pink/70 rounded px-1">
                                                {scopeTag}
                                              </span>
                                            )}
                                          </span>
                                        );
                                      })}
                                    </div>
                                  )}
                                </td>

                                <td className="py-3.5 px-4 text-right font-semibold text-foreground whitespace-nowrap">
                                  {formatMoney(product.price)}
                                </td>

                                <td className="py-3.5 px-4 text-right whitespace-nowrap">
                                  {recipes.length > 0 ? (
                                    <span className="font-semibold text-foreground">
                                      {formatMoney(estimatedCost)}
                                    </span>
                                  ) : (
                                    <span className="text-muted-foreground">—</span>
                                  )}
                                </td>

                                <td className="py-3.5 px-4 text-right whitespace-nowrap">
                                  {marginAmount !== null && marginPct !== null ? (
                                    <div className="inline-flex flex-col items-end">
                                      <span
                                        className={`text-xs font-bold px-2 py-0.5 rounded-full ${
                                          marginPct >= 50
                                            ? "bg-emerald-100 text-emerald-800"
                                            : marginPct >= 25
                                            ? "bg-amber-100 text-amber-800"
                                            : "bg-rose-100 text-rose-800"
                                        }`}
                                      >
                                        {marginPct.toFixed(0)}%
                                      </span>
                                      <span className="text-[11px] text-muted-foreground mt-0.5">
                                        {formatMoney(marginAmount)}
                                      </span>
                                    </div>
                                  ) : (
                                    <span className="text-muted-foreground">—</span>
                                  )}
                                </td>

                                <td className="py-3.5 px-5 text-right whitespace-nowrap">
                                  <Button
                                    size="sm"
                                    variant={recipes.length > 0 ? "outline" : "default"}
                                    onClick={() => openEditProductRecipe(product)}
                                    className="rounded-xl h-8 text-xs gap-1.5"
                                  >
                                    <Pencil className="h-3.5 w-3.5" />
                                    {recipes.length > 0 ? "Editar receta" : "Configurar"}
                                  </Button>
                                </td>
                              </tr>
                            );
                          }
                        )}
                      </tbody>
                    </table>
                  </div>
                )}
              </TabsContent>

              {/* TAB 2: MODIFIER / FLAVOR RECIPES */}
              <TabsContent value="modifiers" className="m-0">
                {filteredModOptions.length === 0 ? (
                  <div className="py-16 px-6 text-center space-y-2">
                    <SlidersHorizontal className="h-10 w-10 text-muted-foreground/40 mx-auto" />
                    <p className="text-sm font-medium text-foreground">
                      No hay sabores o modificadores que coincidan con el filtro
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Crea grupos y opciones en Productos → Modificadores o importa desde Excel.
                    </p>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b border-border/60 bg-secondary/20 text-[11px] uppercase tracking-wider text-muted-foreground">
                          <th className="text-left font-semibold py-3.5 px-5">
                            Grupo Modificador
                          </th>
                          <th className="text-left font-semibold py-3.5 px-4">
                            Opción / Sabor
                          </th>
                          <th className="text-left font-semibold py-3.5 px-4">
                            Insumos que descuenta por selección
                          </th>
                          <th className="text-right font-semibold py-3.5 px-4 whitespace-nowrap">
                            Costo Estimado
                          </th>
                          <th className="text-right font-semibold py-3.5 px-5">Acción</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border/40">
                        {filteredModOptions.map(
                          ({ option, groupLabel, recipes, estimatedCost }) => (
                            <tr
                              key={option.id}
                              className="hover:bg-secondary/15 transition-colors align-top"
                            >
                              <td className="py-3.5 px-5 whitespace-nowrap">
                                <Badge
                                  variant="secondary"
                                  className="text-xs font-medium rounded-full px-2.5 py-0.5 bg-pastel-blush text-primary border-0"
                                >
                                  {groupLabel}
                                </Badge>
                              </td>

                              <td className="py-3.5 px-4">
                                <div className="font-semibold text-foreground flex items-center gap-2">
                                  <span>{option.name}</span>
                                  {Number(option.price_extra) > 0 && (
                                    <span className="text-[11px] font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-full px-2 py-0.5">
                                      +{formatMoney(option.price_extra)}
                                    </span>
                                  )}
                                </div>
                              </td>

                              <td className="py-3.5 px-4 min-w-[240px]">
                                {recipes.length === 0 ? (
                                  <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground italic">
                                    <AlertCircle className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                                    Sin insumo vinculado
                                  </span>
                                ) : (
                                  <div className="flex flex-wrap gap-1.5">
                                    {recipes.map((r) => {
                                      const sup =
                                        suppliesMap.get(r.supply_item_id) || r.supply_items;
                                      return (
                                        <span
                                          key={r.id}
                                          className="inline-flex items-center gap-1.5 rounded-lg border border-border/60 bg-background px-2.5 py-1 text-xs text-foreground shadow-xs"
                                        >
                                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                                          <span className="font-medium">
                                            {sup?.name || "Insumo"}
                                          </span>
                                          <span className="text-primary font-semibold">
                                            {formatQty(r.quantity_per_selection)}{" "}
                                            {sup?.unit || ""}
                                          </span>
                                        </span>
                                      );
                                    })}
                                  </div>
                                )}
                              </td>

                              <td className="py-3.5 px-4 text-right whitespace-nowrap">
                                {recipes.length > 0 ? (
                                  <span className="font-semibold text-foreground">
                                    {formatMoney(estimatedCost)}
                                  </span>
                                ) : (
                                  <span className="text-muted-foreground">—</span>
                                )}
                              </td>

                              <td className="py-3.5 px-5 text-right whitespace-nowrap">
                                <Button
                                  size="sm"
                                  variant={recipes.length > 0 ? "outline" : "default"}
                                  onClick={() => openEditModOptionRecipe(option)}
                                  className="rounded-xl h-8 text-xs gap-1.5"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                  {recipes.length > 0 ? "Editar receta" : "Vincular"}
                                </Button>
                              </td>
                            </tr>
                          )
                        )}
                      </tbody>
                    </table>
                  </div>
                )}
              </TabsContent>
            </>
          )}
        </Tabs>
      </div>

      {/* Modal: Editar Receta de Producto */}
      <Dialog
        open={!!editingProduct}
        onOpenChange={(open) => {
          if (!open) setEditingProduct(null);
        }}
      >
        <DialogContent className="w-[95vw] sm:max-w-3xl max-h-[90vh] overflow-y-auto overflow-x-hidden rounded-2xl">
          <DialogHeader>
            <DialogTitle className="font-headline text-xl flex items-center gap-2">
              <ChefHat className="h-5 w-5 text-primary" />
              Receta de {editingProduct?.name}
            </DialogTitle>
            <DialogDescription>
              Define los insumos exactos que se descontarán del inventario cada vez que se venda
              este producto ({editingProduct ? formatMoney(editingProduct.price) : ""}).
            </DialogDescription>
          </DialogHeader>

          <div className="py-2 space-y-3">
            <ProductRecipeEditor
              supplies={supplies}
              rows={productDraftRows}
              onChange={setProductDraftRows}
              trackInventory={productTrackInv}
              onTrackInventoryChange={setProductTrackInv}
              onApplyCalculatedCost={(calculated) => {
                setProductAppliedCost(calculated);
                toast({
                  title: "Costo preparado para guardar",
                  description: `Al guardar, el costo base del producto se actualizará a ${formatMoney(
                    calculated
                  )}.`,
                });
              }}
            />

            {productAppliedCost !== null && (
              <div className="text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2">
                El costo base del producto se actualizará a{" "}
                <strong>{formatMoney(productAppliedCost)}</strong> al guardar.
              </div>
            )}

            <p className="text-[11px] text-muted-foreground">
              Canales disponibles:{" "}
              {RECIPE_SCOPE_OPTIONS.map((o) => o.label).join(" · ")}.
            </p>
          </div>

          <DialogFooter className="gap-2">
            <Button
              variant="outline"
              onClick={() => setEditingProduct(null)}
              className="rounded-xl"
            >
              Cancelar
            </Button>
            <Button
              onClick={handleSaveProductRecipe}
              disabled={savingProductRecipe}
              className="rounded-xl gap-2"
            >
              {savingProductRecipe && <Loader2 className="h-4 w-4 animate-spin" />}
              Guardar Receta
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Modal: Editar Receta de Opción de Modificador / Sabor */}
      <Dialog
        open={!!editingModOption}
        onOpenChange={(open) => {
          if (!open) setEditingModOption(null);
        }}
      >
        <DialogContent className="w-[95vw] sm:max-w-xl max-h-[88vh] overflow-y-auto overflow-x-hidden rounded-2xl">
          <DialogHeader>
            <DialogTitle className="font-headline text-xl flex items-center gap-2">
              <Package className="h-5 w-5 text-primary" />
              Insumos de “{editingModOption?.name}”
            </DialogTitle>
            <DialogDescription>
              Grupo:{" "}
              <strong>
                {editingModOption?.modifier_groups?.public_name ||
                  editingModOption?.modifier_groups?.name ||
                  "Modificador"}
              </strong>
              . Cada vez que el cliente elija esta opción, se descontarán estos insumos.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-2">
            {supplies.length === 0 ? (
              <p className="text-xs text-muted-foreground bg-secondary/30 rounded-xl p-3">
                Aún no hay insumos creados en Inventario.
              </p>
            ) : (
              <>
                {modDraftRows.length > 0 && (
                  <div className="space-y-2">
                    {modDraftRows.map((row, idx) => {
                      const sup = suppliesMap.get(row.supply_item_id);
                      return (
                        <div
                          key={`${idx}-${row.supply_item_id}`}
                          className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center bg-secondary/20 p-2.5 rounded-xl border border-border/60"
                        >
                          <div className="sm:col-span-7 min-w-0">
                            <Select
                              value={row.supply_item_id}
                              onValueChange={(v) =>
                                setModDraftRows((prev) =>
                                  prev.map((r, i) =>
                                    i === idx ? { ...r, supply_item_id: v } : r
                                  )
                                )
                              }
                            >
                              <SelectTrigger className="h-9 text-xs bg-background">
                                <SelectValue placeholder="Seleccionar insumo..." />
                              </SelectTrigger>
                              <SelectContent>
                                {supplies
                                  .filter(
                                    (s) => s.is_active || s.id === row.supply_item_id
                                  )
                                  .map((s) => (
                                    <SelectItem
                                      key={s.id}
                                      value={s.id}
                                      className="text-xs"
                                    >
                                      {s.name} ({s.unit})
                                    </SelectItem>
                                  ))}
                              </SelectContent>
                            </Select>
                          </div>

                          <div className="sm:col-span-4 relative min-w-0">
                            <Input
                              type="number"
                              step="0.001"
                              min="0.001"
                              value={row.quantity_per_selection}
                              onChange={(e) =>
                                setModDraftRows((prev) =>
                                  prev.map((r, i) =>
                                    i === idx
                                      ? {
                                          ...r,
                                          quantity_per_selection: Number(e.target.value),
                                        }
                                      : r
                                  )
                                )
                              }
                              className="h-9 text-xs pr-9 bg-background"
                            />
                            <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] text-muted-foreground pointer-events-none">
                              {sup?.unit || ""}
                            </span>
                          </div>

                          <div className="sm:col-span-1 flex justify-end">
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              onClick={() =>
                                setModDraftRows((prev) =>
                                  prev.filter((_, i) => i !== idx)
                                )
                              }
                              className="h-8 w-8 text-muted-foreground hover:text-destructive"
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleAddModDraftRow}
                    className="rounded-xl gap-1.5 text-xs"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Agregar insumo
                  </Button>

                  {modDraftRows.length > 0 && (
                    <span className="text-xs text-muted-foreground">
                      Costo estimado por selección:{" "}
                      <strong className="text-foreground">
                        {formatMoney(modDraftEstimatedCost)}
                      </strong>
                    </span>
                  )}
                </div>
              </>
            )}
          </div>

          <DialogFooter className="gap-2">
            <Button
              variant="outline"
              onClick={() => setEditingModOption(null)}
              className="rounded-xl"
            >
              Cancelar
            </Button>
            <Button
              onClick={handleSaveModOptionRecipe}
              disabled={saveModOptionRecipes.isPending}
              className="rounded-xl gap-2"
            >
              {saveModOptionRecipes.isPending && (
                <Loader2 className="h-4 w-4 animate-spin" />
              )}
              Guardar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Master Excel Modal */}
      <MasterExcelModal open={excelModalOpen} onOpenChange={setExcelModalOpen} />
    </div>
  );
}
