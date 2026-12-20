import { useEffect, useMemo, useState, useRef } from "react";
import { useSearchParams } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import {
  Plus,
  Pencil,
  Trash2,
  Search,
  Loader2,
  X,
  ImageIcon,
  ChevronDown,
  Star,
  FileSpreadsheet,
  ScanBarcode,
  PackagePlus,
  History,
  AlertTriangle,
  Package,
  Wand2,
  Printer,
  TrendingUp,
  Download,
} from "lucide-react";
import {
  useProducts,
  useCreateProduct,
  useUpdateProduct,
  useDeleteProduct,
  useRegisterProductStockMovement,
  isLowStockProduct,
} from "@/hooks/useProducts";
import { useCategories } from "@/hooks/useCategories";
import { useModifierGroups } from "@/hooks/useModifiers";
import { useProductImageUpload } from "@/hooks/useProductImage";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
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
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useToast } from "@/hooks/use-toast";
import type { Product, ProductInventoryMode } from "@/types/database";
import { MasterExcelModal } from "@/components/admin/MasterExcelModal";
import { ProductRecipeEditor } from "@/components/admin/ProductRecipeEditor";
import { ProductKardexPanel } from "@/components/admin/ProductKardexPanel";
import { BRAND } from "@/config/brand";
import {
  computeProductInventoryValuation,
  exportInventoryValuationToExcel,
} from "@/lib/enterpriseReports";
import {
  generateInternalEan13,
  renderCode128BSvg,
  printBarcodeLabels,
  loadBarcodeLabelPreferences,
  saveBarcodeLabelPreferences,
  type BarcodeLabelFormat,
  type BarcodeLabelPreferences,
} from "@/lib/barcodeLabels";
import {
  useSupplyItems,
  fetchProductRecipes,
  saveProductRecipes,
  calculateWeightedAverageCost,
  type ProductRecipeDraft,
} from "@/hooks/useInventory";

interface ProductFormState {
  name: string;
  sku: string;
  barcode: string;
  description: string;
  price: number;
  cost: number;
  category_id: string;
  image_url: string;
  is_available: boolean;
  is_tax_included: boolean;
  is_visible_online: boolean;
  track_inventory: boolean;
  inventory_mode: ProductInventoryMode;
  initial_stock: number;
  min_stock: number;
}

export default function ProductsPage() {
  const qc = useQueryClient();
  const { tenant, hasModule } = useAuth();
  const usesRecipes = hasModule("usa_recetas_insumos");
  const usesDirectStock = hasModule("usa_stock_directo") || hasModule("usa_codigo_barras");
  const canViewValuation = hasModule("usa_control_empresarial");
  const defaultInvMode: ProductInventoryMode = !usesRecipes && usesDirectStock ? "direct" : "recipe";

  const { data: products = [], isLoading: loadingProducts, refetch: refetchProducts } = useProducts();
  const { data: categories = [], isLoading: loadingCategories } = useCategories();
  const { data: modifierGroups = [] } = useModifierGroups();
  const { data: supplies = [] } = useSupplyItems(false);
  const createProduct = useCreateProduct();
  const updateProduct = useUpdateProduct();
  const deleteProduct = useDeleteProduct();
  const registerStockMovement = useRegisterProductStockMovement();
  const { upload, remove, uploading } = useProductImageUpload();
  const { toast } = useToast();

  const buildEmptyForm = (): ProductFormState => ({
    name: "",
    sku: "",
    barcode: "",
    description: "",
    price: 0,
    cost: 0,
    category_id: selectedCategory || "",
    image_url: "",
    is_available: true,
    is_tax_included: true,
    is_visible_online: true,
    track_inventory: true,
    inventory_mode: defaultInvMode,
    initial_stock: 0,
    min_stock: 0,
  });

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [form, setForm] = useState<ProductFormState>(() => ({
    name: "",
    sku: "",
    barcode: "",
    description: "",
    price: 0,
    cost: 0,
    category_id: "",
    image_url: "",
    is_available: true,
    is_tax_included: true,
    is_visible_online: true,
    track_inventory: true,
    inventory_mode: defaultInvMode,
    initial_stock: 0,
    min_stock: 0,
  }));
  const [searchParams, setSearchParams] = useSearchParams();
  const [search, setSearch] = useState("");
  const [lowStockOnly, setLowStockOnly] = useState(
    () => searchParams.get("filter") === "low-stock"
  );

  useEffect(() => {
    if (searchParams.get("filter") === "low-stock") {
      setLowStockOnly(true);
      setActiveTab("catalog");
      const next = new URLSearchParams(searchParams);
      next.delete("filter");
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams]);
  const [activeTab, setActiveTab] = useState<"catalog" | "kardex">("catalog");
  const [kardexProductId, setKardexProductId] = useState<string | null>(null);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [selectedModifierGroups, setSelectedModifierGroups] = useState<string[]>([]);
  const [recipeRows, setRecipeRows] = useState<ProductRecipeDraft[]>([]);
  const [modifierPopoverOpen, setModifierPopoverOpen] = useState(false);
  const [importModalOpen, setImportModalOpen] = useState(false);

  // Modal de entrada/ajuste rápido de stock directo (Retail)
  const [stockTarget, setStockTarget] = useState<Product | null>(null);
  const [stockForm, setStockForm] = useState<{
    movement_type: "compra_entrada" | "ajuste_positivo" | "ajuste_negativo" | "merma_desperdicio";
    quantity: number;
    unit_cost: number;
    notes: string;
  }>({
    movement_type: "compra_entrada",
    quantity: 1,
    unit_cost: 0,
    notes: "",
  });

  // Modal de impresión de etiquetas de código de barras (Retail)
  const [labelTarget, setLabelTarget] = useState<Product | null>(null);
  const [labelQty, setLabelQty] = useState(4);
  const [deleteBlockedTarget, setDeleteBlockedTarget] = useState<{
    product: Product;
    title: string;
    description: string;
  } | null>(null);
  const [labelPrefs, setLabelPrefs] = useState<BarcodeLabelPreferences>(() =>
    loadBarcodeLabelPreferences(tenant?.id)
  );

  useEffect(() => {
    setLabelPrefs(loadBarcodeLabelPreferences(tenant?.id));
  }, [tenant?.id]);

  const updateLabelPref = <K extends keyof BarcodeLabelPreferences>(
    key: K,
    value: BarcodeLabelPreferences[K]
  ) => {
    setLabelPrefs((prev) => {
      const next = { ...prev, [key]: value };
      saveBarcodeLabelPreferences(tenant?.id, next);
      return next;
    });
  };

  const fileInputRef = useRef<HTMLInputElement>(null);

  const openCreate = () => {
    setEditing(null);
    setForm(buildEmptyForm());
    setImageFile(null);
    setImagePreview(null);
    setSelectedModifierGroups([]);
    setRecipeRows([]);
    setDialogOpen(true);
  };

  const openEdit = async (p: Product) => {
    const resolvedMode: ProductInventoryMode =
      p.track_inventory === false
        ? "none"
        : p.inventory_mode || defaultInvMode;

    setEditing(p);
    setForm({
      name: p.name,
      sku: p.sku || "",
      barcode: p.barcode || "",
      description: p.description || "",
      price: p.price,
      cost: Number(p.cost || 0),
      category_id: p.category_id || "",
      image_url: p.image_url || "",
      is_available: p.is_available,
      is_tax_included: p.is_tax_included,
      is_visible_online: p.is_visible_online ?? true,
      track_inventory: resolvedMode !== "none",
      inventory_mode: resolvedMode,
      initial_stock: Number(p.stock_quantity || 0),
      min_stock: Number(p.min_stock || 0),
    });
    setImageFile(null);
    setImagePreview(p.image_url || null);

    const [{ data }, existingRecipes] = await Promise.all([
      supabase.from("product_modifiers").select("group_id").eq("product_id", p.id),
      resolvedMode === "recipe" ? fetchProductRecipes(p.id).catch(() => []) : Promise.resolve([]),
    ]);
    setSelectedModifierGroups((data || []).map((r: any) => r.group_id));
    setRecipeRows(
      existingRecipes.map((r) => ({
        supply_item_id: r.supply_item_id,
        quantity_per_unit: Number(r.quantity_per_unit),
        waste_percentage: Number(r.waste_percentage || 0),
        applies_to_order_type: r.applies_to_order_type || "all",
        notes: r.notes,
      }))
    );
    setDialogOpen(true);
  };

  const openQuickStockModal = (p: Product) => {
    setStockTarget(p);
    setStockForm({
      movement_type: "compra_entrada",
      quantity: 1,
      unit_cost: Number(p.cost || 0),
      notes: "",
    });
  };

  const handleQuickStockSubmit = async () => {
    if (!stockTarget || stockForm.quantity <= 0) return;
    try {
      await registerStockMovement.mutateAsync({
        product_id: stockTarget.id,
        movement_type: stockForm.movement_type,
        quantity: Number(stockForm.quantity),
        unit_cost:
          stockForm.movement_type === "compra_entrada"
            ? Number(stockForm.unit_cost)
            : null,
        notes: stockForm.notes || null,
      });
      toast({
        title: "Stock actualizado",
        description: `Se registró el movimiento en Kardex para "${stockTarget.name}".`,
      });
      setStockTarget(null);
    } catch (e: any) {
      toast({ title: "Error", description: e.message, variant: "destructive" });
    }
  };

  const toggleModifierGroup = (groupId: string) => {
    setSelectedModifierGroups((prev) =>
      prev.includes(groupId) ? prev.filter((id) => id !== groupId) : [...prev, groupId]
    );
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImageFile(file);
    setImagePreview(URL.createObjectURL(file));
  };

  const clearImage = () => {
    setImageFile(null);
    setImagePreview(null);
    setForm({ ...form, image_url: "" });
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const saveModifierGroups = async (productId: string) => {
    await supabase.from("product_modifiers").delete().eq("product_id", productId);
    if (selectedModifierGroups.length > 0) {
      const rows = selectedModifierGroups.map((group_id) => ({
        product_id: productId,
        group_id,
      }));
      await supabase.from("product_modifiers").insert(rows);
    }
  };

  const handleSave = async () => {
    try {
      let imageUrl = form.image_url;

      if (imageFile) {
        if (editing?.image_url) {
          await remove(editing.image_url);
        }
        imageUrl = await upload(imageFile);
      }

      const effectiveMode: ProductInventoryMode = form.track_inventory
        ? form.inventory_mode
        : "none";

      const payload = {
        name: form.name.trim(),
        sku: form.sku.trim() || null,
        barcode: form.barcode.trim() || null,
        description: form.description.trim() || null,
        price: Number(form.price) || 0,
        cost: Number(form.cost) || 0,
        category_id: form.category_id || null,
        image_url: imageUrl || null,
        is_available: form.is_available,
        is_tax_included: form.is_tax_included,
        is_visible_online: form.is_visible_online,
        is_favorite: editing?.is_favorite ?? false,
        track_inventory: effectiveMode !== "none",
        inventory_mode: effectiveMode,
        min_stock: effectiveMode === "direct" ? Math.max(0, Number(form.min_stock) || 0) : 0,
      };

      if (editing) {
        await updateProduct.mutateAsync({ id: editing.id, ...payload });
        await saveModifierGroups(editing.id);
        if (effectiveMode === "recipe") {
          await saveProductRecipes(editing.id, recipeRows);
          qc.invalidateQueries({ queryKey: ["product_recipes"] });
        }
        toast({ title: "Producto actualizado" });
      } else {
        const newProduct = await createProduct.mutateAsync({
          ...(payload as Omit<Product, "id">),
          initial_stock:
            effectiveMode === "direct" ? Math.max(0, Number(form.initial_stock) || 0) : 0,
        });
        await saveModifierGroups(newProduct.id);
        if (effectiveMode === "recipe") {
          await saveProductRecipes(newProduct.id, recipeRows);
          qc.invalidateQueries({ queryKey: ["product_recipes"] });
        }
        toast({ title: "Producto creado" });
      }
      setDialogOpen(false);
    } catch (e: any) {
      toast({ title: "Error", description: e.message, variant: "destructive" });
    }
  };

  const toggleFavorite = async (p: Product) => {
    try {
      await updateProduct.mutateAsync({ id: p.id, is_favorite: !p.is_favorite });
      toast({
        title: p.is_favorite ? "Removido de favoritos" : "Agregado a favoritos",
      });
    } catch (e: any) {
      toast({ title: "Error", description: e.message, variant: "destructive" });
    }
  };

  const handleDelete = async (p: Product) => {
    try {
      await deleteProduct.mutateAsync(p.id);
      toast({ title: "Producto eliminado" });
    } catch (e: any) {
      if (e?.isFk) {
        setDeleteBlockedTarget({
          product: p,
          title: e.title || "Este producto no se puede eliminar",
          description: e.message,
        });
        return;
      }
      toast({
        title: e?.title || "No se pudo eliminar el producto",
        description: e?.message || "Inténtalo de nuevo.",
        variant: "destructive",
      });
    }
  };

  const handleDeactivateBlockedProduct = async () => {
    if (!deleteBlockedTarget) return;
    const target = deleteBlockedTarget.product;
    try {
      await updateProduct.mutateAsync({
        id: target.id,
        is_available: false,
        is_visible_online: false,
      });
      toast({
        title: "Producto desactivado",
        description: `"${target.name}" ya no aparecerá en caja ni en tu Tienda Online, conservando todo su historial.`,
      });
      setDeleteBlockedTarget(null);
    } catch (e: any) {
      toast({
        title: "No se pudo desactivar el producto",
        description: e?.message || "Inténtalo de nuevo.",
        variant: "destructive",
      });
    }
  };

  const lowStockCount = products.filter(isLowStockProduct).length;
  const hasDirectProducts =
    usesDirectStock ||
    products.some((p) => p.inventory_mode === "direct" && p.track_inventory !== false);
  const inventoryValuation = useMemo(
    () => computeProductInventoryValuation(products),
    [products]
  );

  const filtered = products.filter((p) => {
    const q = search.trim().toLowerCase();
    const matchSearch =
      !q ||
      p.name.toLowerCase().includes(q) ||
      (p.barcode && p.barcode.toLowerCase().includes(q)) ||
      (p.sku && p.sku.toLowerCase().includes(q));
    const matchCat = !selectedCategory || p.category_id === selectedCategory;
    const matchLowStock = !lowStockOnly || isLowStockProduct(p);
    return matchSearch && matchCat && matchLowStock;
  });

  const unitMargin = Number(form.price || 0) - Number(form.cost || 0);
  const unitMarginPct =
    Number(form.price || 0) > 0 ? (unitMargin / Number(form.price)) * 100 : 0;

  const previewCpp =
    stockTarget && stockForm.movement_type === "compra_entrada"
      ? calculateWeightedAverageCost(
          Number(stockTarget.stock_quantity || 0),
          Number(stockTarget.cost || 0),
          Number(stockForm.quantity || 0),
          Number(stockForm.unit_cost || 0)
        )
      : null;

  const isLoading = loadingProducts || loadingCategories;

  return (
    <div className="flex h-full min-h-[800px] gap-6">
      {/* Left: Category sidebar */}
      <aside className="w-56 shrink-0 bg-card rounded-2xl shadow-premium border border-white/40 overflow-hidden hidden md:flex flex-col">
        <div className="p-4 border-b border-border/50 bg-secondary/20">
          <h2 className="font-semibold text-sm uppercase tracking-widest text-muted-foreground">
            Categorías
          </h2>
        </div>
        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          <button
            onClick={() => setSelectedCategory(null)}
            className={`w-full text-left px-4 py-3 rounded-xl text-sm font-medium transition-all ${
              !selectedCategory
                ? "bg-primary/10 text-primary"
                : "text-muted-foreground hover:bg-secondary/50 hover:text-foreground"
            }`}
          >
            Todas las categorías
          </button>
          {loadingCategories ? (
            <div className="flex items-center justify-center py-6">
              <Loader2 className="h-5 w-5 animate-spin text-primary/40" />
            </div>
          ) : (
            categories.map((cat) => (
              <button
                key={cat.id}
                onClick={() => setSelectedCategory(cat.id)}
                className={`w-full text-left px-4 py-3 rounded-xl text-sm font-medium transition-all ${
                  selectedCategory === cat.id
                    ? "bg-primary/10 text-primary"
                    : "text-muted-foreground hover:bg-secondary/50 hover:text-foreground"
                }`}
              >
                {cat.name}
              </button>
            ))
          )}
        </div>
      </aside>

      {/* Right: Product list */}
      <div className="flex-1 flex flex-col overflow-hidden bg-card shadow-premium rounded-2xl border border-white/40">
        {/* Mobile category filter */}
        <div className="sm:hidden p-4 border-b border-border/50 bg-secondary/10">
          <Select
            value={selectedCategory || "all"}
            onValueChange={(v) => setSelectedCategory(v === "all" ? null : v)}
          >
            <SelectTrigger className="h-11 rounded-xl bg-background border-border/50 shadow-sm">
              <SelectValue placeholder="Categoría" />
            </SelectTrigger>
            <SelectContent className="bg-popover border-border/50 shadow-premium z-50">
              <SelectItem value="all">Todas las categorías</SelectItem>
              {categories.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* Header & Search Area */}
        <div className="p-6 border-b border-border/50 bg-background/30 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-foreground">Productos</h1>
              <p className="text-sm text-muted-foreground mt-1">
                Catálogo comercial, precios, códigos de barras e inventario
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
              {hasDirectProducts && (
                <div className="inline-flex rounded-xl border border-border bg-secondary/40 p-1">
                  <button
                    type="button"
                    onClick={() => setActiveTab("catalog")}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                      activeTab === "catalog"
                        ? "bg-background text-foreground shadow-sm"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    <Package className="h-3.5 w-3.5" />
                    Catálogo y Stock
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab("kardex")}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                      activeTab === "kardex"
                        ? "bg-background text-foreground shadow-sm"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    <History className="h-3.5 w-3.5" />
                    Kardex / Movimientos
                  </button>
                </div>
              )}

              <Button
                variant="outline"
                onClick={() => setImportModalOpen(true)}
                className="rounded-xl shadow-premium gap-2 h-10 border-emerald-600/40 text-emerald-700 hover:bg-emerald-50"
              >
                <FileSpreadsheet className="h-4 w-4" /> Excel Maestro
              </Button>

              <Button onClick={openCreate} className="rounded-xl shadow-premium gap-2 h-10">
                <Plus className="h-4 w-4" /> Nuevo Producto
              </Button>
            </div>
          </div>

          {activeTab === "catalog" && (
            <div className="space-y-3">
              {canViewValuation && hasDirectProducts && inventoryValuation.trackedProductsCount > 0 && (
                <div className="rounded-2xl border border-border/60 bg-secondary/25 p-3.5 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 flex-1">
                    <div className="rounded-xl bg-background/90 border border-border/50 px-3.5 py-2.5">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                        Capital en Bodega (Costo CPP)
                      </p>
                      <p className="text-lg font-extrabold text-foreground mt-0.5 tabular-nums">
                        ${Math.round(inventoryValuation.totalCostValue).toLocaleString("es-CO")}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        {inventoryValuation.totalUnits.toLocaleString("es-CO")} und en{" "}
                        {inventoryValuation.trackedProductsCount} productos
                      </p>
                    </div>

                    <div className="rounded-xl bg-background/90 border border-border/50 px-3.5 py-2.5">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                        Valor Potencial de Venta
                      </p>
                      <p className="text-lg font-extrabold text-primary mt-0.5 tabular-nums">
                        ${Math.round(inventoryValuation.totalRetailValue).toLocaleString("es-CO")}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        Ingreso bruto al vender existencias
                      </p>
                    </div>

                    <div className="rounded-xl bg-emerald-50/70 border border-emerald-200/80 px-3.5 py-2.5">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-800 flex items-center gap-1">
                        <TrendingUp className="h-3 w-3" />
                        Ganancia Proyectada
                      </p>
                      <p className="text-lg font-extrabold text-emerald-700 mt-0.5 tabular-nums">
                        ${Math.round(inventoryValuation.projectedProfit).toLocaleString("es-CO")}
                      </p>
                      <p className="text-[11px] font-medium text-emerald-800/80">
                        Margen promedio {inventoryValuation.projectedMarginPercent.toFixed(1)}%
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row xl:flex-col items-start sm:items-center xl:items-end justify-between gap-2 shrink-0">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        exportInventoryValuationToExcel(inventoryValuation, tenant?.name)
                      }
                      className="h-9 rounded-xl gap-1.5 text-xs font-semibold border-emerald-600/40 text-emerald-700 hover:bg-emerald-50"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Exportar Valorización (.xlsx)
                    </Button>
                    {inventoryValuation.missingCostCount > 0 && (
                      <span className="text-[11px] font-medium text-amber-700 flex items-center gap-1">
                        <AlertTriangle className="h-3 w-3 shrink-0" />
                        {inventoryValuation.missingCostCount} producto(s) con stock sin costo
                      </span>
                    )}
                  </div>
                </div>
              )}

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
              <div className="relative flex-1 max-w-sm">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Buscar por nombre, SKU o código de barras..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="h-10 pl-9 rounded-xl bg-background border-border/50 shadow-sm transition-all focus:border-primary/50"
                />
              </div>

              {hasDirectProducts && (
                <Button
                  type="button"
                  variant={lowStockOnly ? "default" : "outline"}
                  onClick={() => setLowStockOnly((v) => !v)}
                  className={`h-10 rounded-xl gap-2 text-xs font-semibold ${
                    lowStockOnly
                      ? "bg-amber-600 hover:bg-amber-700 text-white"
                      : lowStockCount > 0
                      ? "border-amber-300 bg-amber-50/70 text-amber-800 hover:bg-amber-100/80"
                      : ""
                  }`}
                >
                  <AlertTriangle className="h-3.5 w-3.5" />
                  Stock Bajo / Agotados
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[11px] font-bold ${
                      lowStockOnly
                        ? "bg-white/20 text-white"
                        : lowStockCount > 0
                        ? "bg-amber-200/90 text-amber-900"
                        : "bg-secondary text-muted-foreground"
                    }`}
                  >
                    {lowStockCount}
                  </span>
                </Button>
              )}
              </div>
            </div>
          )}
        </div>

        {/* Table OR Kardex Area */}
        {activeTab === "kardex" ? (
          <ProductKardexPanel
            products={products}
            selectedProductId={kardexProductId}
            onSelectProductId={setKardexProductId}
            onOpenQuickStock={openQuickStockModal}
          />
        ) : (
        <div className="flex-1 overflow-auto">
          {isLoading ? (
            <div className="flex-1 h-full flex items-center justify-center">
              <div className="flex flex-col items-center gap-3">
                <Loader2 className="h-8 w-8 animate-spin text-primary/40" />
                <p className="text-sm font-medium text-muted-foreground">Cargando catálogo...</p>
              </div>
            </div>
          ) : filtered.length === 0 ? (
            <div className="flex-1 h-full flex items-center justify-center p-8">
              <div className="text-center max-w-sm flex flex-col items-center gap-2">
                <div className="w-16 h-16 bg-secondary/50 rounded-full flex items-center justify-center mb-2">
                  <Search className="h-8 w-8 text-muted-foreground/50" />
                </div>
                <h3 className="text-lg font-semibold text-foreground">No se encontraron productos</h3>
                <p className="text-sm text-muted-foreground">
                  {products.length === 0
                    ? "Aún no has agregado ningún producto al catálogo."
                    : "No hay resultados para la búsqueda actual."}
                </p>
                {products.length === 0 && (
                  <Button onClick={openCreate} className="mt-4 gap-2 rounded-xl shadow-premium">
                    <Plus className="h-4 w-4" /> Crear primer producto
                  </Button>
                )}
              </div>
            </div>
          ) : (
            <table className="w-full min-w-[680px]">
              <thead className="bg-secondary/30 sticky top-0 z-10 backdrop-blur-sm">
                <tr className="border-b border-border/40 text-left text-xs font-semibold text-muted-foreground uppercase tracking-widest">
                  <th className="px-6 py-4 font-medium">Producto</th>
                  <th className="px-4 py-4 font-medium text-center">Stock / Modo</th>
                  <th className="px-4 py-4 font-medium text-right">Precio Venta</th>
                  <th className="px-4 py-4 font-medium text-right hidden lg:table-cell">Costo / Margen</th>
                  <th className="px-4 py-4 font-medium text-center w-24">Estado</th>
                  <th className="px-6 py-4 font-medium w-36 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/30">
                {filtered.map((p) => {
                  const isDirect = p.inventory_mode === "direct" && p.track_inventory !== false;
                  const stockVal = Number(p.stock_quantity ?? 0);
                  const minVal = Number(p.min_stock ?? 0);
                  const costVal = Number(p.cost ?? 0);
                  const marginPct =
                    p.price > 0 && costVal > 0
                      ? Math.round(((p.price - costVal) / p.price) * 100)
                      : null;

                  return (
                    <tr key={p.id} className="hover:bg-secondary/20 transition-colors group">
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-3">
                          {p.image_url ? (
                            <div className="w-10 h-10 rounded-lg overflow-hidden shrink-0 border border-border/50">
                              <img src={p.image_url} alt={p.name} className="w-full h-full object-cover" />
                            </div>
                          ) : (
                            <div className="w-10 h-10 rounded-lg bg-secondary/50 flex items-center justify-center shrink-0 border border-border/30 text-muted-foreground/50">
                              <ImageIcon className="h-5 w-5" />
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="font-semibold text-foreground text-sm truncate">{p.name}</div>
                            {(p.barcode || p.sku) && (
                              <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                                {p.barcode && (
                                  <span className="inline-flex items-center gap-1 text-[11px] font-mono bg-secondary px-1.5 py-0.5 rounded text-muted-foreground">
                                    <ScanBarcode className="h-3 w-3" />
                                    {p.barcode}
                                  </span>
                                )}
                                {p.sku && (
                                  <span className="text-[11px] font-mono text-muted-foreground">
                                    SKU: {p.sku}
                                  </span>
                                )}
                              </div>
                            )}
                            {p.description && !p.barcode && !p.sku && (
                              <div className="text-xs text-muted-foreground truncate max-w-xs mt-0.5">
                                {p.description}
                              </div>
                            )}
                          </div>
                        </div>
                      </td>

                      <td className="px-4 py-4 text-center">
                        {p.track_inventory === false || p.inventory_mode === "none" ? (
                          <span className="text-xs text-muted-foreground">Libre</span>
                        ) : isDirect ? (
                          <button
                            type="button"
                            onClick={() => openQuickStockModal(p)}
                            title="Clic para entrada de compra o ajuste de stock"
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold transition-colors ${
                              stockVal <= 0
                                ? "bg-destructive/15 text-destructive hover:bg-destructive/25"
                                : stockVal <= minVal
                                ? "bg-amber-100 text-amber-800 hover:bg-amber-200"
                                : "bg-emerald-100/70 text-emerald-800 hover:bg-emerald-100"
                            }`}
                          >
                            <span>{stockVal} und</span>
                          </button>
                        ) : (
                          <Badge variant="outline" className="text-[11px] font-medium">
                            Receta
                          </Badge>
                        )}
                      </td>

                      <td className="px-4 py-4 text-right">
                        <div className="font-semibold text-sm text-foreground">
                          ${p.price.toLocaleString("es-CO")}
                        </div>
                      </td>

                      <td className="px-4 py-4 text-right hidden lg:table-cell">
                        <div className="font-medium text-sm text-muted-foreground">
                          {costVal > 0 ? `$${costVal.toLocaleString("es-CO")}` : "—"}
                        </div>
                        {marginPct !== null && (
                          <div className="text-[11px] text-emerald-600 font-semibold">
                            Margen {marginPct}%
                          </div>
                        )}
                      </td>

                      <td className="px-4 py-4 text-center">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold ${
                            p.is_available
                              ? "bg-green-100/50 text-green-700"
                              : "bg-destructive/10 text-destructive"
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              p.is_available ? "bg-green-500" : "bg-destructive"
                            }`}
                          />
                          {p.is_available ? "Activo" : "Inactivo"}
                        </span>
                      </td>

                      <td className="px-6 py-4 text-right">
                        <div className="flex justify-end gap-1">
                          {isDirect && (
                            <>
                              <Button
                                variant="ghost"
                                size="icon"
                                title="Registrar compra o ajuste de stock"
                                className="h-8 w-8 rounded-lg text-emerald-700 hover:text-emerald-800 hover:bg-emerald-500/10"
                                onClick={() => openQuickStockModal(p)}
                              >
                                <PackagePlus className="h-4 w-4" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                title="Ver historial Kardex de este producto"
                                className="h-8 w-8 rounded-lg text-indigo-600 hover:text-indigo-700 hover:bg-indigo-500/10"
                                onClick={() => {
                                  setKardexProductId(p.id);
                                  setActiveTab("kardex");
                                }}
                              >
                                <History className="h-4 w-4" />
                              </Button>
                            </>
                          )}
                          {(p.barcode || p.sku) && (
                            <Button
                              variant="ghost"
                              size="icon"
                              title="Imprimir etiquetas de código de barras"
                              className="h-8 w-8 rounded-lg text-slate-600 hover:text-primary hover:bg-primary/10"
                              onClick={() => {
                                setLabelTarget(p);
                                setLabelQty(Math.max(1, Math.min(24, Number(p.stock_quantity || 4) || 4)));
                              }}
                            >
                              <Printer className="h-4 w-4" />
                            </Button>
                          )}
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 rounded-lg text-muted-foreground hover:text-amber-500 hover:bg-amber-500/10"
                            onClick={() => toggleFavorite(p)}
                          >
                            <Star
                              className={`h-4 w-4 ${
                                p.is_favorite ? "fill-amber-500 text-amber-500" : ""
                              }`}
                            />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 rounded-lg text-muted-foreground hover:text-primary hover:bg-primary/10"
                            onClick={() => openEdit(p)}
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 rounded-lg text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                            onClick={() => handleDelete(p)}
                          >
                            <Trash2 className="h-4 w-4" />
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
        )}
      </div>

      {/* Create / Edit Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-3xl max-h-[90vh] flex flex-col">
          <DialogHeader>
            <DialogTitle>{editing ? "Editar Producto" : "Nuevo Producto"}</DialogTitle>
            <DialogDescription className="sr-only">
              Formulario para configurar información, código de barras, precio, costo e inventario del producto
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2 flex-1 overflow-y-auto pr-2">
            <div>
              <Label>Nombre del Producto *</Label>
              <Input
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Ej: Labial Mate Rosa / Copa Especial"
              />
            </div>

            {/* SKU & Barcode Row */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <Label className="flex items-center gap-1.5">
                  <ScanBarcode className="h-3.5 w-3.5 text-primary" />
                  Código de Barras (EAN / Pistola Láser)
                </Label>
                <div className="flex items-center gap-1.5">
                  <Input
                    value={form.barcode}
                    onChange={(e) => setForm({ ...form, barcode: e.target.value })}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                      }
                    }}
                    placeholder="Escanea o escribe el código..."
                    className="font-mono"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    title="Generar código de barras EAN-13 interno"
                    className="shrink-0"
                    onClick={() => setForm({ ...form, barcode: generateInternalEan13() })}
                  >
                    <Wand2 className="h-4 w-4 text-primary" />
                  </Button>
                </div>
              </div>
              <div>
                <Label>SKU / Referencia Interna</Label>
                <Input
                  value={form.sku}
                  onChange={(e) => setForm({ ...form, sku: e.target.value })}
                  placeholder="Ej: COS-LAB-01"
                  className="font-mono"
                />
              </div>
            </div>

            <div>
              <Label>Descripción</Label>
              <Textarea
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="Descripción opcional"
                rows={2}
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label>Precio de Venta *</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={form.price}
                  onChange={(e) => setForm({ ...form, price: Number(e.target.value) })}
                />
              </div>
              <div>
                <Label>Precio de Compra / Costo Unitario</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={form.cost}
                  onChange={(e) => setForm({ ...form, cost: Number(e.target.value) })}
                />
                <p className="text-[11px] text-muted-foreground mt-1 leading-snug">
                  {form.track_inventory && form.inventory_mode === "recipe"
                    ? "Si agregas receta con insumos, el P&G usará el costo real de la receta; sin receta, usará este valor."
                    : form.track_inventory && form.inventory_mode === "direct"
                    ? "Se descuenta en Kardex y entra al P&G en cada venta."
                    : "Se guarda en cada venta como costo histórico para tu Rentabilidad (P&G)."}
                </p>
              </div>
            </div>

            {form.price > 0 && form.cost > 0 && (
              <div className="rounded-xl bg-emerald-50/70 border border-emerald-200/70 px-3.5 py-2 text-xs flex items-center justify-between">
                <span className="text-emerald-900 font-medium">
                  Utilidad estimada por unidad:{" "}
                  <strong>${unitMargin.toLocaleString("es-CO")}</strong>
                </span>
                <Badge
                  variant="secondary"
                  className={
                    unitMargin >= 0
                      ? "bg-emerald-100 text-emerald-800"
                      : "bg-destructive/15 text-destructive"
                  }
                >
                  Margen: {unitMarginPct.toFixed(1)}%
                </Badge>
              </div>
            )}

            <div>
              <Label>Categoría</Label>
              <Select
                value={form.category_id || "none"}
                onValueChange={(v) => setForm({ ...form, category_id: v === "none" ? "" : v })}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Selecciona categoría" />
                </SelectTrigger>
                <SelectContent className="bg-popover z-50">
                  <SelectItem value="none">Sin categoría</SelectItem>
                  {loadingCategories ? (
                    <div className="flex items-center justify-center py-3">
                      <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
                    </div>
                  ) : (
                    categories.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name}
                      </SelectItem>
                    ))
                  )}
                </SelectContent>
              </Select>
            </div>

            {/* Selector Unificado de Modo de Inventario */}
            <div className="rounded-xl border border-border p-4 space-y-3 bg-secondary/15">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <Label className="text-sm font-semibold">Modo de Control de Inventario</Label>
                  <p className="text-xs text-muted-foreground">
                    Elige si descuenta unidades directas del producto (Retail) o insumos por receta.
                  </p>
                </div>
                <Select
                  value={form.track_inventory ? form.inventory_mode : "none"}
                  onValueChange={(val: ProductInventoryMode) => {
                    if (val === "none") {
                      setForm({ ...form, track_inventory: false, inventory_mode: "none" });
                    } else {
                      setForm({ ...form, track_inventory: true, inventory_mode: val });
                    }
                  }}
                >
                  <SelectTrigger className="w-full sm:w-[250px] bg-background">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="direct">Stock Directo 1 a 1 (Retail / Unidad)</SelectItem>
                    {(usesRecipes || form.inventory_mode === "recipe") && (
                      <SelectItem value="recipe">Receta de Insumos (Cocina / Heladería)</SelectItem>
                    )}
                    <SelectItem value="none">Sin control de inventario</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {form.track_inventory && form.inventory_mode === "direct" && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-border/60">
                  <div>
                    <Label>
                      {editing ? "Stock Actual (unidades)" : "Stock Inicial (unidades)"}
                    </Label>
                    <Input
                      type="number"
                      step="1"
                      disabled={!!editing}
                      value={form.initial_stock}
                      onChange={(e) =>
                        setForm({ ...form, initial_stock: Number(e.target.value) })
                      }
                    />
                    {editing && (
                      <p className="text-[11px] text-muted-foreground mt-1">
                        Para sumar compras o ajustar stock con trazabilidad en Kardex, usa el botón{" "}
                        <strong>+ Stock</strong> en la tabla.
                      </p>
                    )}
                  </div>
                  <div>
                    <Label>Stock Mínimo (Alerta)</Label>
                    <Input
                      type="number"
                      step="1"
                      value={form.min_stock}
                      onChange={(e) =>
                        setForm({ ...form, min_stock: Number(e.target.value) })
                      }
                    />
                  </div>
                </div>
              )}

              {form.track_inventory && form.inventory_mode === "recipe" && (
                <div className="pt-2">
                  <ProductRecipeEditor
                    supplies={supplies}
                    rows={recipeRows}
                    onChange={setRecipeRows}
                    trackInventory={form.track_inventory}
                    onTrackInventoryChange={(checked) =>
                      setForm({
                        ...form,
                        track_inventory: checked,
                        inventory_mode: checked ? "recipe" : "none",
                      })
                    }
                    onApplyCalculatedCost={(calculated) =>
                      setForm({ ...form, cost: calculated })
                    }
                  />
                </div>
              )}
            </div>

            {/* Modifier Groups Multi-Select */}
            <div>
              <Label>Grupos Modificadores (Opcional)</Label>
              <Popover open={modifierPopoverOpen} onOpenChange={setModifierPopoverOpen}>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    className="w-full justify-between mt-1 font-normal"
                    type="button"
                  >
                    <span className="text-muted-foreground">
                      {selectedModifierGroups.length === 0
                        ? "Seleccionar grupos..."
                        : `${selectedModifierGroups.length} grupo(s) seleccionado(s)`}
                    </span>
                    <ChevronDown className="h-4 w-4 shrink-0 opacity-50" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
                  <div className="max-h-48 overflow-y-auto p-2 space-y-1">
                    {modifierGroups.length === 0 ? (
                      <p className="text-sm text-muted-foreground p-2">
                        No hay grupos disponibles
                      </p>
                    ) : (
                      modifierGroups.map((g) => (
                        <label
                          key={g.id}
                          className="flex items-center gap-2 px-2 py-1.5 rounded hover:bg-muted cursor-pointer text-sm"
                        >
                          <Checkbox
                            checked={selectedModifierGroups.includes(g.id)}
                            onCheckedChange={() => toggleModifierGroup(g.id)}
                          />
                          <span>{g.public_name || g.name}</span>
                        </label>
                      ))
                    )}
                  </div>
                </PopoverContent>
              </Popover>
              {selectedModifierGroups.length > 0 && (
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {selectedModifierGroups.map((gId) => {
                    const g = modifierGroups.find((mg) => mg.id === gId);
                    return (
                      <Badge key={gId} variant="secondary" className="gap-1 text-xs">
                        {g?.public_name || g?.name || gId}
                        <button
                          type="button"
                          className="ml-0.5 hover:text-destructive"
                          onClick={() => toggleModifierGroup(gId)}
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </Badge>
                    );
                  })}
                </div>
              )}
            </div>

            <div>
              <Label>Imagen del producto</Label>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleFileChange}
                className="hidden"
              />
              {imagePreview ? (
                <div className="relative mt-2 w-full h-40 rounded-lg border border-border overflow-hidden bg-muted">
                  <img src={imagePreview} alt="Preview" className="w-full h-full object-cover" />
                  <Button
                    type="button"
                    variant="destructive"
                    size="icon"
                    className="absolute top-2 right-2 h-7 w-7"
                    onClick={clearImage}
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="mt-2 w-full h-28 rounded-lg border-2 border-dashed border-border bg-muted/50 flex flex-col items-center justify-center gap-2 hover:bg-muted transition-colors cursor-pointer"
                >
                  <ImageIcon className="h-7 w-7 text-muted-foreground" />
                  <span className="text-sm text-muted-foreground">
                    Haz clic para subir una imagen
                  </span>
                </button>
              )}
              {uploading && (
                <div className="flex items-center gap-2 mt-2 text-sm text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin" /> Subiendo imagen...
                </div>
              )}
            </div>

            <div className="flex items-center justify-between">
              <Label>Disponible para venta</Label>
              <Switch
                checked={form.is_available}
                onCheckedChange={(v) => setForm({ ...form, is_available: v })}
              />
            </div>
            <div className="flex items-center justify-between">
              <Label>Visible en Tienda Online</Label>
              <Switch
                checked={form.is_visible_online}
                onCheckedChange={(v) => setForm({ ...form, is_visible_online: v })}
              />
            </div>
            <div className="flex items-center justify-between">
              <Label>IVA Incluido</Label>
              <Switch
                checked={form.is_tax_included}
                onCheckedChange={(v) => setForm({ ...form, is_tax_included: v })}
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>
              Cancelar
            </Button>
            <Button onClick={handleSave} disabled={!form.name.trim() || form.price <= 0}>
              {editing ? "Guardar" : "Crear"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Modal Rápido de Entrada / Ajuste de Stock Directo (Retail Kardex) */}
      <Dialog open={!!stockTarget} onOpenChange={(v) => !v && setStockTarget(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Movimiento de Stock — {stockTarget?.name}</DialogTitle>
            <DialogDescription>
              Stock actual: <strong>{Number(stockTarget?.stock_quantity ?? 0)} und</strong> · Costo
              actual: <strong>${Number(stockTarget?.cost ?? 0).toLocaleString("es-CO")}</strong>
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div>
              <Label>Tipo de movimiento</Label>
              <Select
                value={stockForm.movement_type}
                onValueChange={(v: any) => setStockForm({ ...stockForm, movement_type: v })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="compra_entrada">Compra / Entrada de mercancía (+)</SelectItem>
                  <SelectItem value="ajuste_positivo">Ajuste manual positivo (+)</SelectItem>
                  <SelectItem value="ajuste_negativo">Ajuste manual negativo (-)</SelectItem>
                  <SelectItem value="merma_desperdicio">Merma / Producto dañado (-)</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Cantidad *</Label>
                <Input
                  type="number"
                  min={1}
                  step="1"
                  value={stockForm.quantity}
                  onChange={(e) =>
                    setStockForm({ ...stockForm, quantity: Math.max(0, Number(e.target.value)) })
                  }
                />
              </div>

              {stockForm.movement_type === "compra_entrada" && (
                <div>
                  <Label>Costo compra unitario</Label>
                  <Input
                    type="number"
                    min={0}
                    step="0.01"
                    value={stockForm.unit_cost}
                    onChange={(e) =>
                      setStockForm({ ...stockForm, unit_cost: Math.max(0, Number(e.target.value)) })
                    }
                  />
                </div>
              )}
            </div>

            {previewCpp !== null && stockForm.quantity > 0 && (
              <p className="text-xs text-muted-foreground bg-secondary/40 rounded-lg px-3 py-2">
                Nuevo Costo Promedio Ponderado (CPP):{" "}
                <strong className="text-foreground">${previewCpp.toLocaleString("es-CO")}</strong>
              </p>
            )}

            <div>
              <Label>Notas / Factura proveedor</Label>
              <Input
                value={stockForm.notes}
                onChange={(e) => setStockForm({ ...stockForm, notes: e.target.value })}
                placeholder="Ej: Factura #402 Distribuidora..."
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setStockTarget(null)}>
              Cancelar
            </Button>
            <Button
              onClick={handleQuickStockSubmit}
              disabled={stockForm.quantity <= 0 || registerStockMovement.isPending}
            >
              {registerStockMovement.isPending && (
                <Loader2 className="h-4 w-4 animate-spin mr-2" />
              )}
              Registrar en Kardex
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Modal de Impresión de Etiquetas de Código de Barras */}
      <Dialog open={!!labelTarget} onOpenChange={(o) => !o && setLabelTarget(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <ScanBarcode className="h-5 w-5 text-primary" />
              Etiquetas de Código de Barras
            </DialogTitle>
            <DialogDescription>
              {labelTarget?.name} — Código listo para impresora térmica adhesiva o hoja A4/Carta.
            </DialogDescription>
          </DialogHeader>

          {labelTarget && (() => {
            const printableCode = (labelTarget.barcode || labelTarget.sku || "").trim();
            const svgMarkup = renderCode128BSvg(printableCode, { height: 44, barWidth: 1.5 });
            const footerPreview =
              labelPrefs.showSku &&
              labelTarget.sku &&
              labelTarget.sku.trim() !== printableCode
                ? `${printableCode} · ${labelTarget.sku.trim()}`
                : printableCode;

            return (
              <div className="space-y-4 py-1">
                {/* Vista previa fiel de la etiqueta */}
                <div className="rounded-xl border border-dashed border-border bg-white p-4 flex flex-col items-center justify-center gap-1 text-center shadow-inner">
                  {labelPrefs.showBusinessName && (
                    <p className="text-[10px] leading-tight font-bold uppercase tracking-wider text-slate-600 max-w-full truncate">
                      {tenant?.name || BRAND.productName}
                    </p>
                  )}
                  <p className="text-xs leading-tight font-bold text-slate-900 max-w-full truncate">
                    {labelTarget.name}
                  </p>
                  {labelPrefs.showPrice && (
                    <p className="text-sm leading-tight font-extrabold text-slate-900">
                      ${Number(labelTarget.price || 0).toLocaleString("es-CO")}
                    </p>
                  )}
                  <div
                    className="w-full max-w-[230px] h-11 flex items-center justify-center"
                    dangerouslySetInnerHTML={{ __html: svgMarkup }}
                  />
                  <p className="font-mono text-[11px] leading-tight font-bold text-slate-800 tracking-wider max-w-full truncate">
                    {footerPreview}
                  </p>
                </div>

                {/* Switches de personalización de la etiqueta */}
                <div className="rounded-xl border bg-muted/25 p-3 space-y-2.5">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                    Qué incluir en la etiqueta
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <label className="flex items-center justify-between gap-2 rounded-lg border bg-background px-2.5 py-2 cursor-pointer">
                      <span className="text-xs font-medium">Nombre del local</span>
                      <Switch
                        checked={labelPrefs.showBusinessName}
                        onCheckedChange={(v) => updateLabelPref("showBusinessName", v)}
                      />
                    </label>
                    <label className="flex items-center justify-between gap-2 rounded-lg border bg-background px-2.5 py-2 cursor-pointer">
                      <span className="text-xs font-medium">Precio ($)</span>
                      <Switch
                        checked={labelPrefs.showPrice}
                        onCheckedChange={(v) => updateLabelPref("showPrice", v)}
                      />
                    </label>
                    <label className="flex items-center justify-between gap-2 rounded-lg border bg-background px-2.5 py-2 cursor-pointer">
                      <span className="text-xs font-medium">Mostrar SKU</span>
                      <Switch
                        checked={labelPrefs.showSku}
                        onCheckedChange={(v) => updateLabelPref("showSku", v)}
                      />
                    </label>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold">Cantidad de etiquetas</Label>
                    <Input
                      type="number"
                      min={1}
                      max={200}
                      value={labelQty}
                      onChange={(e) => setLabelQty(Math.max(1, Number(e.target.value) || 1))}
                    />
                    <div className="flex flex-wrap gap-1 pt-0.5">
                      {[1, 4, 10, 24].map((n) => (
                        <button
                          key={n}
                          type="button"
                          onClick={() => setLabelQty(n)}
                          className={`px-2 py-0.5 rounded text-[11px] font-semibold border ${
                            labelQty === n
                              ? "bg-primary text-primary-foreground border-primary"
                              : "bg-secondary/50 text-muted-foreground border-border"
                          }`}
                        >
                          {n}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold">Formato de papel</Label>
                    <Select
                      value={labelPrefs.format}
                      onValueChange={(v) => updateLabelPref("format", v as BarcodeLabelFormat)}
                    >
                      <SelectTrigger className="text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="thermal_50x25">Etiquetadora 50×25 mm</SelectItem>
                        <SelectItem value="thermal_32x25">Etiquetadora 32×25 mm</SelectItem>
                        <SelectItem value="thermal_58mm">Térmica recibos 58 mm</SelectItem>
                        <SelectItem value="thermal_80mm">Térmica recibos 80 mm</SelectItem>
                        <SelectItem value="sheet_a4">Hoja A4 / Carta (3 col)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </div>
            );
          })()}

          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setLabelTarget(null)}>
              Cancelar
            </Button>
            <Button
              onClick={() => {
                if (!labelTarget) return;
                const code = (labelTarget.barcode || labelTarget.sku || "").trim();
                const ok = printBarcodeLabels({
                  businessName: tenant?.name || BRAND.productName,
                  productName: labelTarget.name,
                  code,
                  price: labelTarget.price,
                  sku: labelTarget.sku,
                  quantity: labelQty,
                  format: labelPrefs.format,
                  showBusinessName: labelPrefs.showBusinessName,
                  showPrice: labelPrefs.showPrice,
                  showSku: labelPrefs.showSku,
                });
                if (!ok) {
                  toast({
                    title: "Ventana bloqueada",
                    description: "Permite ventanas emergentes para imprimir las etiquetas.",
                    variant: "destructive",
                  });
                }
              }}
              className="gap-1.5"
            >
              <Printer className="h-4 w-4" />
              Imprimir {labelQty} Etiqueta{labelQty === 1 ? "" : "s"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Diálogo amigable cuando un producto no se puede eliminar por historial de ventas/Kardex */}
      <Dialog
        open={!!deleteBlockedTarget}
        onOpenChange={(v) => {
          if (!v) setDeleteBlockedTarget(null);
        }}
      >
        <DialogContent className="max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-foreground">
              <AlertTriangle className="h-5 w-5 text-amber-500 shrink-0" />
              {deleteBlockedTarget?.title}
            </DialogTitle>
            <DialogDescription className="pt-1 text-sm leading-relaxed">
              <strong>{deleteBlockedTarget?.product.name}</strong>:{" "}
              {deleteBlockedTarget?.description}
            </DialogDescription>
          </DialogHeader>

          <DialogFooter className="gap-2 sm:gap-2 pt-2">
            <Button variant="outline" onClick={() => setDeleteBlockedTarget(null)}>
              Entendido
            </Button>
            {deleteBlockedTarget &&
              (deleteBlockedTarget.product.is_available ||
                deleteBlockedTarget.product.is_visible_online !== false) && (
                <Button
                  onClick={handleDeactivateBlockedProduct}
                  disabled={updateProduct.isPending}
                >
                  {updateProduct.isPending && (
                    <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
                  )}
                  Desactivar y ocultar ahora
                </Button>
              )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Master Excel Import / Export Modal */}
      <MasterExcelModal
        open={importModalOpen}
        onOpenChange={(open) => {
          setImportModalOpen(open);
          if (!open) refetchProducts();
        }}
        defaultFocus="full"
      />
    </div>
  );
}
