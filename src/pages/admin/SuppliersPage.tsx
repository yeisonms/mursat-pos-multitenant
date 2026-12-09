import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  Banknote,
  Building2,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  Database,
  FileText,
  Mail,
  MapPin,
  MessageCircle,
  Package,
  Pencil,
  Phone,
  Plus,
  Search,
  Tag,
  Trash2,
  Wallet,
  X,
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useCategories } from "@/hooks/useCategories";
import { useProducts } from "@/hooks/useProducts";
import { useSupplyItems } from "@/hooks/useInventory";
import {
  useAddSupplierCatalogItem,
  useDeleteSupplier,
  useDeleteSupplierCatalogItem,
  useDeleteSupplierInvoice,
  useDeleteSupplierPayment,
  useSupplierCatalog,
  useSupplierInvoiceItems,
  useSupplierInvoices,
  useSupplierPayments,
  useSuppliers,
} from "@/hooks/useSuppliers";
import {
  buildSupplierWhatsAppUrl,
  classifyInvoiceUrgency,
  computeSupplierPayablesSummary,
  filterSuppliersByQuery,
  getTodayColombiaIso,
  normalizeSearchText,
  type InvoiceUrgency,
} from "@/lib/supplierUtils";
import { SupplierFormDialog } from "@/components/admin/SupplierFormDialog";
import { SupplierInvoiceDialog } from "@/components/admin/SupplierInvoiceDialog";
import { SupplierPaymentDialog } from "@/components/admin/SupplierPaymentDialog";
import { cn, copyToClipboard } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import type {
  Supplier,
  SupplierInvoice,
  SupplierInvoiceItem,
  SupplierPayment,
} from "@/types/database";
import { toast } from "sonner";

type CatalogLinkMode = "category" | "product" | "supply" | "custom";
type PayablesFilter = "open" | InvoiceUrgency | "all";

function formatMoney(value: number): string {
  return `$${Math.round(Number(value || 0)).toLocaleString("es-CO")}`;
}

function formatDateShort(isoDate: string): string {
  if (!isoDate) return "";
  const [y, m, d] = isoDate.split("-");
  if (!y || !m || !d) return isoDate;
  return `${d}/${m}/${y}`;
}

const KIND_LABELS: Record<string, { label: string; className: string }> = {
  categoria: {
    label: "Categoría",
    className: "bg-blue-100 text-blue-800 border-blue-200 dark:bg-blue-950/60 dark:text-blue-200",
  },
  producto: {
    label: "Producto",
    className:
      "bg-violet-100 text-violet-800 border-violet-200 dark:bg-violet-950/60 dark:text-violet-200",
  },
  insumo: {
    label: "Insumo",
    className:
      "bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-200",
  },
  especialidad: {
    label: "Línea",
    className:
      "bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-200",
  },
};

export default function SuppliersPage() {
  const { tenant, hasModule } = useAuth();
  const suppliersQuery = useSuppliers();
  const catalogQuery = useSupplierCatalog();
  const invoicesQuery = useSupplierInvoices();
  const invoiceItemsQuery = useSupplierInvoiceItems();
  const paymentsQuery = useSupplierPayments();
  const categoriesQuery = useCategories();
  const productsQuery = useProducts();
  const suppliesQuery = useSupplyItems(false);

  const deleteSupplier = useDeleteSupplier();
  const addCatalogItem = useAddSupplierCatalogItem();
  const deleteCatalogItem = useDeleteSupplierCatalogItem();
  const deleteInvoice = useDeleteSupplierInvoice();
  const deletePayment = useDeleteSupplierPayment();

  const suppliers = suppliersQuery.data?.rows ?? [];
  const missingTable = suppliersQuery.data?.missingTable ?? false;
  const catalogItems = catalogQuery.data ?? [];
  const invoices = invoicesQuery.data ?? [];
  const invoiceItems = invoiceItemsQuery.data?.rows ?? [];
  const payments = paymentsQuery.data ?? [];
  const categories = categoriesQuery.data ?? [];
  const products = productsQuery.data ?? [];
  const supplies = suppliesQuery.data ?? [];
  const showSuppliesOption = hasModule("usa_recetas_insumos") || supplies.length > 0;

  const businessName = tenant?.name || "nuestro negocio";
  const todayIso = useMemo(() => getTodayColombiaIso(), []);

  // Estado principal de navegación
  const [activeTab, setActiveTab] = useState<"directory" | "payables">("directory");
  const [searchQuery, setSearchQuery] = useState("");
  const [activeTagFilter, setActiveTagFilter] = useState<string | null>(null);
  const [selectedSupplierId, setSelectedSupplierId] = useState<string | null>(null);
  const [mobileShowDetail, setMobileShowDetail] = useState(false);

  // Estado del formulario inline "Qué nos surte"
  const [linkMode, setLinkMode] = useState<CatalogLinkMode>("category");
  const [selectedCategoryId, setSelectedCategoryId] = useState("");
  const [selectedProductId, setSelectedProductId] = useState("");
  const [selectedSupplyId, setSelectedSupplyId] = useState("");
  const [customLabel, setCustomLabel] = useState("");
  const [supplierSku, setSupplierSku] = useState("");
  const [lastCost, setLastCost] = useState("");

  // Estado de Cuentas por Pagar
  const [payablesFilter, setPayablesFilter] = useState<PayablesFilter>("open");
  const [payablesSupplierFilter, setPayablesSupplierFilter] = useState<string>("all");
  const [payablesSearch, setPayablesSearch] = useState("");
  const [expandedInvoiceId, setExpandedInvoiceId] = useState<string | null>(null);

  // Modales y confirmaciones
  const [supplierDialogOpen, setSupplierDialogOpen] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState<Supplier | null>(null);
  const [invoiceDialogOpen, setInvoiceDialogOpen] = useState(false);
  const [invoiceDefaultSupplierId, setInvoiceDefaultSupplierId] = useState<string | null>(null);
  const [paymentDialogInvoice, setPaymentDialogInvoice] = useState<SupplierInvoice | null>(null);

  const [supplierToDelete, setSupplierToDelete] = useState<Supplier | null>(null);
  const [invoiceToDelete, setInvoiceToDelete] = useState<SupplierInvoice | null>(null);
  const [paymentToDelete, setPaymentToDelete] = useState<{
    payment: SupplierPayment;
    invoice: SupplierInvoice;
  } | null>(null);

  // KPIs y saldos por proveedor
  const { kpis, bySupplier } = useMemo(
    () => computeSupplierPayablesSummary(suppliers, invoices, todayIso),
    [suppliers, invoices, todayIso]
  );

  const supplierMap = useMemo(
    () => new Map(suppliers.map((s) => [s.id, s])),
    [suppliers]
  );

  const paymentsByInvoice = useMemo(() => {
    const map = new Map<string, SupplierPayment[]>();
    for (const p of payments) {
      const list = map.get(p.invoice_id) ?? [];
      list.push(p);
      map.set(p.invoice_id, list);
    }
    return map;
  }, [payments]);

  const itemsByInvoice = useMemo(() => {
    const map = new Map<string, SupplierInvoiceItem[]>();
    for (const item of invoiceItems) {
      const list = map.get(item.invoice_id) ?? [];
      list.push(item);
      map.set(item.invoice_id, list);
    }
    return map;
  }, [invoiceItems]);

  // Chips rápidos de rubros/líneas agregados entre etiquetas y categorías vinculadas
  const quickFilterChips = useMemo(() => {
    const counts = new Map<string, { label: string; supplierIds: Set<string> }>();
    const categoryById = new Map(categories.map((c) => [c.id, c.name]));

    const register = (rawLabel: string, supplierId: string) => {
      const clean = rawLabel.trim();
      if (!clean) return;
      const key = normalizeSearchText(clean);
      const existing = counts.get(key);
      if (existing) {
        existing.supplierIds.add(supplierId);
      } else {
        counts.set(key, { label: clean, supplierIds: new Set([supplierId]) });
      }
    };

    for (const sup of suppliers) {
      for (const tag of sup.specialty_tags ?? []) {
        register(tag, sup.id);
      }
    }
    for (const item of catalogItems) {
      if (item.category_id && categoryById.has(item.category_id)) {
        register(categoryById.get(item.category_id)!, item.supplier_id);
      } else if (item.custom_label) {
        register(item.custom_label, item.supplier_id);
      }
    }

    return Array.from(counts.values())
      .map((entry) => ({ label: entry.label, count: entry.supplierIds.size }))
      .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
      .slice(0, 14);
  }, [suppliers, catalogItems, categories]);

  // Búsqueda inversa de proveedores
  const filteredSuppliers = useMemo(
    () =>
      filterSuppliersByQuery({
        suppliers,
        catalogItems,
        categories,
        products,
        supplies,
        query: searchQuery,
        activeTagFilter,
      }),
    [suppliers, catalogItems, categories, products, supplies, searchQuery, activeTagFilter]
  );

  // Mantener un proveedor seleccionado válido en escritorio
  useEffect(() => {
    if (filteredSuppliers.length === 0) {
      setSelectedSupplierId(null);
      return;
    }
    const stillVisible = filteredSuppliers.some((r) => r.supplier.id === selectedSupplierId);
    if (!stillVisible) {
      setSelectedSupplierId(filteredSuppliers[0].supplier.id);
    }
  }, [filteredSuppliers, selectedSupplierId]);

  const selectedResult = useMemo(
    () => filteredSuppliers.find((r) => r.supplier.id === selectedSupplierId) ?? null,
    [filteredSuppliers, selectedSupplierId]
  );
  const selectedSupplier = selectedResult?.supplier ?? null;
  const selectedBalance = selectedSupplier ? bySupplier[selectedSupplier.id] : undefined;

  // Filtrado de facturas de Cuentas por Pagar
  const filteredInvoices = useMemo(() => {
    const q = normalizeSearchText(payablesSearch);
    return invoices
      .map((inv) => ({
        invoice: inv,
        supplier: supplierMap.get(inv.supplier_id) ?? null,
        urgencyInfo: classifyInvoiceUrgency(inv, todayIso),
      }))
      .filter(({ invoice, supplier, urgencyInfo }) => {
        if (payablesSupplierFilter !== "all" && invoice.supplier_id !== payablesSupplierFilter) {
          return false;
        }
        if (payablesFilter === "open" && urgencyInfo.urgency === "pagada") return false;
        if (
          payablesFilter !== "open" &&
          payablesFilter !== "all" &&
          urgencyInfo.urgency !== payablesFilter
        ) {
          return false;
        }
        if (q) {
          const hay = normalizeSearchText(
            `${supplier?.name || ""} ${invoice.invoice_number || ""} ${invoice.notes || ""}`
          );
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const rank = (u: InvoiceUrgency) =>
          u === "vencida" ? 0 : u === "por_vencer" ? 1 : u === "al_dia" ? 2 : 3;
        const rDiff = rank(a.urgencyInfo.urgency) - rank(b.urgencyInfo.urgency);
        if (rDiff !== 0) return rDiff;
        return a.invoice.due_date.localeCompare(b.invoice.due_date);
      });
  }, [invoices, supplierMap, todayIso, payablesSupplierFilter, payablesFilter, payablesSearch]);

  const handleOpenNewSupplier = () => {
    setEditingSupplier(null);
    setSupplierDialogOpen(true);
  };

  const handleOpenEditSupplier = (supplier: Supplier) => {
    setEditingSupplier(supplier);
    setSupplierDialogOpen(true);
  };

  const handleOpenNewInvoice = (supplierId?: string | null) => {
    setInvoiceDefaultSupplierId(supplierId ?? selectedSupplier?.id ?? null);
    setInvoiceDialogOpen(true);
  };

  const handleJumpToSupplierPayables = (supplierId: string) => {
    setPayablesSupplierFilter(supplierId);
    setPayablesFilter("open");
    setActiveTab("payables");
  };

  const handleAddCatalogLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSupplier) return;

    const payload: {
      supplier_id: string;
      category_id?: string | null;
      product_id?: string | null;
      supply_item_id?: string | null;
      custom_label?: string | null;
      supplier_sku?: string | null;
      last_cost?: number | null;
    } = {
      supplier_id: selectedSupplier.id,
      supplier_sku: supplierSku.trim() || null,
      last_cost: lastCost.trim() ? Number(lastCost) : null,
    };

    if (linkMode === "category") {
      if (!selectedCategoryId) {
        toast.error("Selecciona una categoría.");
        return;
      }
      payload.category_id = selectedCategoryId;
    } else if (linkMode === "product") {
      if (!selectedProductId) {
        toast.error("Selecciona un producto.");
        return;
      }
      payload.product_id = selectedProductId;
    } else if (linkMode === "supply") {
      if (!selectedSupplyId) {
        toast.error("Selecciona un insumo.");
        return;
      }
      payload.supply_item_id = selectedSupplyId;
    } else {
      if (!customLabel.trim()) {
        toast.error("Escribe el nombre del artículo o línea (ej. Lociones árabes 100ml).");
        return;
      }
      payload.custom_label = customLabel.trim();
    }

    try {
      await addCatalogItem.mutateAsync(payload);
      toast.success("Artículo vinculado al proveedor");
      setSelectedCategoryId("");
      setSelectedProductId("");
      setSelectedSupplyId("");
      setCustomLabel("");
      setSupplierSku("");
      setLastCost("");
    } catch (err: any) {
      toast.error(err?.message || "No se pudo vincular el artículo.");
    }
  };

  const handleDeleteSupplierConfirmed = async () => {
    if (!supplierToDelete) return;
    try {
      await deleteSupplier.mutateAsync(supplierToDelete.id);
      toast.success("Proveedor eliminado");
      if (selectedSupplierId === supplierToDelete.id) {
        setSelectedSupplierId(null);
        setMobileShowDetail(false);
      }
    } catch (err: any) {
      toast.error(err?.title || "No se pudo eliminar el proveedor", {
        description: err?.message,
      });
    } finally {
      setSupplierToDelete(null);
    }
  };

  const handleDeleteInvoiceConfirmed = async () => {
    if (!invoiceToDelete) return;
    try {
      await deleteInvoice.mutateAsync(invoiceToDelete.id);
      toast.success("Factura eliminada");
    } catch (err: any) {
      toast.error(err?.message || "No se pudo eliminar la factura.");
    } finally {
      setInvoiceToDelete(null);
    }
  };

  const handleDeletePaymentConfirmed = async () => {
    if (!paymentToDelete) return;
    try {
      await deletePayment.mutateAsync(paymentToDelete);
      toast.success("Pago revertido y saldo actualizado");
    } catch (err: any) {
      toast.error(err?.message || "No se pudo revertir el pago.");
    } finally {
      setPaymentToDelete(null);
    }
  };

  if (missingTable) {
    return (
      <div className="max-w-2xl mx-auto mt-8 rounded-xl border border-amber-300 bg-amber-50/70 p-6 space-y-3 dark:border-amber-900 dark:bg-amber-950/30">
        <div className="flex items-center gap-2.5 text-amber-800 dark:text-amber-300">
          <Database className="h-6 w-6 shrink-0" />
          <h2 className="text-lg font-semibold">
            Falta ejecutar la migración SQL de Proveedores
          </h2>
        </div>
        <p className="text-sm text-amber-900/90 dark:text-amber-200/90">
          El módulo de Proveedores y Cuentas por Pagar está activo, pero aún no existen sus tablas en Supabase. Ejecuta el archivo{" "}
          <code className="rounded bg-amber-200/70 px-1.5 py-0.5 font-mono text-xs dark:bg-amber-900">
            08_suppliers_payables_multitenant.sql
          </code>{" "}
          en el <strong>SQL Editor</strong> de tu proyecto Supabase y recarga esta pantalla.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Cabecera */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <Building2 className="h-6 w-6 text-primary" />
            Proveedores y Cuentas por Pagar
          </h1>
          <p className="text-sm text-muted-foreground">
            Encuentra al instante quién surte cada producto y controla cuánto debes y cuándo vence cada factura.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            onClick={() => handleOpenNewInvoice()}
            disabled={suppliers.length === 0}
          >
            <FileText className="h-4 w-4 mr-1.5" />
            Registrar Factura
          </Button>
          <Button onClick={handleOpenNewSupplier}>
            <Plus className="h-4 w-4 mr-1.5" />
            Nuevo Proveedor
          </Button>
        </div>
      </div>

      {/* Tabs principales */}
      <Tabs
        value={activeTab}
        onValueChange={(v) => setActiveTab(v as "directory" | "payables")}
        className="space-y-4"
      >
        <TabsList className="grid w-full max-w-md grid-cols-2">
          <TabsTrigger value="directory" className="gap-2">
            <Building2 className="h-4 w-4" />
            Directorio y Qué Surten
            <Badge variant="secondary" className="ml-0.5 h-5 px-1.5 text-[11px]">
              {suppliers.length}
            </Badge>
          </TabsTrigger>
          <TabsTrigger value="payables" className="gap-2">
            <Wallet className="h-4 w-4" />
            Cuentas por Pagar
            {kpis.overdueCount > 0 ? (
              <Badge variant="destructive" className="ml-0.5 h-5 px-1.5 text-[11px]">
                {kpis.overdueCount} venc.
              </Badge>
            ) : kpis.totalPayable > 0 ? (
              <Badge variant="secondary" className="ml-0.5 h-5 px-1.5 text-[11px]">
                {kpis.overdueCount + kpis.dueSoonCount + kpis.onTrackCount}
              </Badge>
            ) : null}
          </TabsTrigger>
        </TabsList>

        {/* ============================================================ */}
        {/* TAB 1: DIRECTORIO Y BÚSQUEDA INVERSA                         */}
        {/* ============================================================ */}
        <TabsContent value="directory" className="space-y-4">
          {/* Barra de búsqueda inversa + chips rápidos */}
          <div className="rounded-xl border bg-card p-3.5 space-y-3 shadow-sm">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="¿Qué necesitas surtir? Busca ej. lociones, sandalias, empaques, NIT o nombre del proveedor..."
                className="pl-9 pr-9 h-11 text-sm"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  aria-label="Limpiar búsqueda"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            {quickFilterChips.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs font-medium text-muted-foreground mr-1 flex items-center gap-1">
                  <Tag className="h-3 w-3" />
                  Líneas rápidas:
                </span>
                {activeTagFilter && (
                  <button
                    type="button"
                    onClick={() => setActiveTagFilter(null)}
                    className="inline-flex items-center gap-1 rounded-full bg-destructive/10 text-destructive px-2.5 py-1 text-xs font-medium hover:bg-destructive/15"
                  >
                    Todas <X className="h-3 w-3" />
                  </button>
                )}
                {quickFilterChips.map((chip) => {
                  const isActive =
                    activeTagFilter &&
                    normalizeSearchText(activeTagFilter) === normalizeSearchText(chip.label);
                  return (
                    <button
                      key={chip.label}
                      type="button"
                      onClick={() =>
                        setActiveTagFilter(isActive ? null : chip.label)
                      }
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors",
                        isActive
                          ? "bg-primary text-primary-foreground border-primary"
                          : "bg-background hover:bg-muted text-foreground border-border"
                      )}
                    >
                      <span>{chip.label}</span>
                      <span
                        className={cn(
                          "rounded-full px-1.5 text-[10px]",
                          isActive
                            ? "bg-primary-foreground/20 text-primary-foreground"
                            : "bg-muted text-muted-foreground"
                        )}
                      >
                        {chip.count}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {suppliersQuery.isLoading ? (
            <div className="rounded-xl border bg-card p-10 text-center text-sm text-muted-foreground">
              Cargando proveedores...
            </div>
          ) : suppliers.length === 0 ? (
            <div className="rounded-xl border border-dashed bg-card p-10 text-center space-y-3">
              <Building2 className="h-10 w-10 mx-auto text-muted-foreground/60" />
              <div className="space-y-1">
                <h3 className="font-semibold text-base">Aún no tienes proveedores registrados</h3>
                <p className="text-sm text-muted-foreground max-w-md mx-auto">
                  Crea tus proveedores, agrega las líneas o productos que te surte cada uno (ej. Lociones, Sandalias) y controla tus facturas por pagar.
                </p>
              </div>
              <Button onClick={handleOpenNewSupplier}>
                <Plus className="h-4 w-4 mr-1.5" />
                Crear primer proveedor
              </Button>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
              {/* Lista izquierda */}
              <div
                className={cn(
                  "lg:col-span-5 space-y-2",
                  mobileShowDetail ? "hidden lg:block" : "block"
                )}
              >
                <div className="flex items-center justify-between px-1 text-xs text-muted-foreground">
                  <span>
                    {filteredSuppliers.length}{" "}
                    {filteredSuppliers.length === 1 ? "proveedor" : "proveedores"}
                    {searchQuery || activeTagFilter ? " encontrados" : ""}
                  </span>
                  {(searchQuery || activeTagFilter) && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery("");
                        setActiveTagFilter(null);
                      }}
                      className="text-primary hover:underline"
                    >
                      Limpiar filtros
                    </button>
                  )}
                </div>

                {filteredSuppliers.length === 0 ? (
                  <div className="rounded-xl border bg-card p-6 text-center space-y-2">
                    <p className="text-sm font-medium">
                      Ningún proveedor coincide con «{searchQuery || activeTagFilter}»
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Agrega esa etiqueta o vincula el producto en la ficha de tu proveedor para encontrarlo aquí al instante.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2 max-h-[68vh] overflow-y-auto pr-0.5">
                    {filteredSuppliers.map(({ supplier, allEntries, matchedLabels }) => {
                      const isSelected = supplier.id === selectedSupplierId;
                      const bal = bySupplier[supplier.id];
                      const waUrl = buildSupplierWhatsAppUrl({
                        phone: supplier.phone,
                        supplierName: supplier.name,
                        contactName: supplier.contact_name,
                        businessName,
                        requestedTopic: searchQuery.trim() || activeTagFilter || null,
                      });

                      const previewLabels =
                        matchedLabels.length > 0
                          ? matchedLabels
                          : [
                              ...(supplier.specialty_tags ?? []),
                              ...allEntries.map((e) => e.label),
                            ].filter((v, i, arr) => arr.indexOf(v) === i);

                      return (
                        <div
                          key={supplier.id}
                          role="button"
                          tabIndex={0}
                          onClick={() => {
                            setSelectedSupplierId(supplier.id);
                            setMobileShowDetail(true);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              setSelectedSupplierId(supplier.id);
                              setMobileShowDetail(true);
                            }
                          }}
                          className={cn(
                            "rounded-xl border p-3.5 transition-all cursor-pointer bg-card hover:border-primary/50",
                            isSelected
                              ? "border-primary ring-1 ring-primary/40 bg-primary/[0.03]"
                              : "border-border"
                          )}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <h3 className="font-semibold text-sm truncate">
                                  {supplier.name}
                                </h3>
                                {supplier.is_active === false && (
                                  <Badge variant="outline" className="text-[10px] py-0">
                                    Inactivo
                                  </Badge>
                                )}
                              </div>
                              <p className="text-xs text-muted-foreground truncate mt-0.5">
                                {[
                                  supplier.contact_name,
                                  supplier.city,
                                  supplier.credit_days > 0
                                    ? `Crédito ${supplier.credit_days}d`
                                    : "Contado",
                                ]
                                  .filter(Boolean)
                                  .join(" · ")}
                              </p>
                            </div>

                            {bal && bal.balance > 0 ? (
                              <Badge
                                variant={bal.overdueAmount > 0 ? "destructive" : "secondary"}
                                className={cn(
                                  "shrink-0 text-[11px] font-semibold",
                                  bal.overdueAmount === 0 && bal.dueSoonAmount > 0
                                    ? "bg-amber-100 text-amber-900 border-amber-300 dark:bg-amber-950/60 dark:text-amber-200"
                                    : ""
                                )}
                              >
                                Debe {formatMoney(bal.balance)}
                              </Badge>
                            ) : (
                              <Badge
                                variant="outline"
                                className="shrink-0 text-[11px] text-emerald-700 border-emerald-200 bg-emerald-50/70 dark:text-emerald-300 dark:border-emerald-900 dark:bg-emerald-950/40"
                              >
                                Al día
                              </Badge>
                            )}
                          </div>

                          {previewLabels.length > 0 && (
                            <div className="flex flex-wrap gap-1 mt-2.5">
                              {previewLabels.slice(0, 4).map((lbl) => (
                                <Badge
                                  key={lbl}
                                  variant={matchedLabels.length > 0 ? "default" : "secondary"}
                                  className="text-[10px] font-medium px-2 py-0"
                                >
                                  {lbl}
                                </Badge>
                              ))}
                              {previewLabels.length > 4 && (
                                <span className="text-[10px] text-muted-foreground self-center pl-0.5">
                                  +{previewLabels.length - 4} más
                                </span>
                              )}
                            </div>
                          )}

                          {waUrl && (
                            <div className="mt-2.5 pt-2 border-t flex items-center justify-between gap-2">
                              <span className="text-[11px] text-muted-foreground truncate">
                                {supplier.phone}
                              </span>
                              <a
                                href={waUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={(e) => e.stopPropagation()}
                                className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 hover:text-emerald-800 dark:text-emerald-400"
                              >
                                <MessageCircle className="h-3.5 w-3.5" />
                                Cotizar WhatsApp
                              </a>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Detalle derecho */}
              <div
                className={cn(
                  "lg:col-span-7 space-y-4",
                  mobileShowDetail ? "block" : "hidden lg:block"
                )}
              >
                {selectedSupplier && selectedResult ? (
                  <div className="rounded-xl border bg-card p-4 sm:p-5 space-y-5 shadow-sm">
                    <button
                      type="button"
                      onClick={() => setMobileShowDetail(false)}
                      className="lg:hidden inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" />
                      Volver al listado
                    </button>

                    {/* Cabecera ficha */}
                    <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h2 className="text-xl font-bold">{selectedSupplier.name}</h2>
                          <Badge variant="outline" className="text-xs">
                            {selectedSupplier.credit_days > 0
                              ? `Plazo ${selectedSupplier.credit_days} días`
                              : "Contado"}
                          </Badge>
                          {selectedSupplier.is_active === false && (
                            <Badge variant="secondary">Inactivo</Badge>
                          )}
                        </div>
                        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                          {selectedSupplier.tax_id && <span>NIT: {selectedSupplier.tax_id}</span>}
                          {selectedSupplier.contact_name && (
                            <span>Contacto: {selectedSupplier.contact_name}</span>
                          )}
                          {selectedSupplier.phone && (
                            <span className="inline-flex items-center gap-1">
                              <Phone className="h-3 w-3" />
                              {selectedSupplier.phone}
                            </span>
                          )}
                          {selectedSupplier.email && (
                            <span className="inline-flex items-center gap-1">
                              <Mail className="h-3 w-3" />
                              {selectedSupplier.email}
                            </span>
                          )}
                          {(selectedSupplier.city || selectedSupplier.address) && (
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="h-3 w-3" />
                              {[selectedSupplier.address, selectedSupplier.city]
                                .filter(Boolean)
                                .join(" · ")}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {(() => {
                          const waUrl = buildSupplierWhatsAppUrl({
                            phone: selectedSupplier.phone,
                            supplierName: selectedSupplier.name,
                            contactName: selectedSupplier.contact_name,
                            businessName,
                            requestedTopic: searchQuery.trim() || activeTagFilter || null,
                          });
                          return waUrl ? (
                            <Button
                              size="sm"
                              variant="outline"
                              className="text-emerald-700 border-emerald-300 hover:bg-emerald-50 dark:text-emerald-300 dark:border-emerald-800"
                              asChild
                            >
                              <a href={waUrl} target="_blank" rel="noopener noreferrer">
                                <MessageCircle className="h-4 w-4 mr-1" />
                                WhatsApp
                              </a>
                            </Button>
                          ) : null;
                        })()}
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleOpenEditSupplier(selectedSupplier)}
                        >
                          <Pencil className="h-3.5 w-3.5 mr-1" />
                          Editar
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-8 w-8 text-muted-foreground hover:text-destructive"
                          onClick={() => setSupplierToDelete(selectedSupplier)}
                          aria-label="Eliminar proveedor"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>

                    {/* Resumen financiero + cuenta bancaria */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="rounded-lg border bg-muted/25 p-3 space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-medium text-muted-foreground">
                            Estado de cuenta con este proveedor
                          </span>
                          {selectedBalance && selectedBalance.overdueAmount > 0 && (
                            <Badge variant="destructive" className="text-[10px]">
                              Vencido {formatMoney(selectedBalance.overdueAmount)}
                            </Badge>
                          )}
                        </div>
                        <div className="flex items-baseline justify-between gap-2">
                          <span
                            className={cn(
                              "text-2xl font-bold",
                              selectedBalance && selectedBalance.balance > 0
                                ? "text-foreground"
                                : "text-emerald-600"
                            )}
                          >
                            {formatMoney(selectedBalance?.balance ?? 0)}
                          </span>
                          {selectedBalance?.nextDueDate && (
                            <span className="text-xs text-muted-foreground">
                              Próx. venc.: {formatDateShort(selectedBalance.nextDueDate)}
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap gap-2 pt-1">
                          <Button
                            size="sm"
                            variant="default"
                            className="h-8 text-xs"
                            onClick={() => handleOpenNewInvoice(selectedSupplier.id)}
                          >
                            <Plus className="h-3.5 w-3.5 mr-1" />
                            Nueva factura
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-8 text-xs"
                            onClick={() => handleJumpToSupplierPayables(selectedSupplier.id)}
                          >
                            Ver facturas ({selectedBalance?.openInvoicesCount ?? 0})
                          </Button>
                        </div>
                      </div>

                      <div className="rounded-lg border bg-muted/25 p-3 space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-medium text-muted-foreground">
                            Datos bancarios / transferencia
                          </span>
                          {selectedSupplier.payment_details && (
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-6 px-2 text-xs"
                              onClick={async () => {
                                const ok = await copyToClipboard(
                                  selectedSupplier.payment_details!
                                );
                                if (ok) toast.success("Cuenta copiada al portapapeles");
                              }}
                            >
                              <Copy className="h-3 w-3 mr-1" />
                              Copiar
                            </Button>
                          )}
                        </div>
                        {selectedSupplier.payment_details ? (
                          <p className="text-xs whitespace-pre-wrap break-words text-foreground">
                            {selectedSupplier.payment_details}
                          </p>
                        ) : (
                          <p className="text-xs text-muted-foreground italic">
                            Sin cuenta registrada. Edita el proveedor para guardar su Nequi o Bancolombia.
                          </p>
                        )}
                        {selectedSupplier.notes && (
                          <p className="text-[11px] text-muted-foreground border-t pt-1.5 mt-1.5">
                            <strong>Nota:</strong> {selectedSupplier.notes}
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Etiquetas rápidas */}
                    {selectedSupplier.specialty_tags.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs font-medium text-muted-foreground mr-1">
                          Etiquetas:
                        </span>
                        {selectedSupplier.specialty_tags.map((tag) => (
                          <Badge key={tag} variant="secondary" className="text-xs">
                            {tag}
                          </Badge>
                        ))}
                      </div>
                    )}

                    {/* Qué nos surte este proveedor */}
                    <div className="space-y-3 border-t pt-4">
                      <div>
                        <h3 className="text-sm font-semibold flex items-center gap-1.5">
                          <Package className="h-4 w-4 text-primary" />
                          Qué nos surte este proveedor ({selectedResult.allEntries.length})
                        </h3>
                        <p className="text-xs text-muted-foreground">
                          Vincula categorías, productos, insumos o artículos específicos con su último costo para encontrarlos al buscar arriba.
                        </p>
                      </div>

                      {/* Formulario rápido para agregar vínculo */}
                      <form
                        onSubmit={handleAddCatalogLink}
                        className="rounded-lg border bg-muted/20 p-3 space-y-2.5"
                      >
                        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                          <div className="sm:col-span-4">
                            <Select
                              value={linkMode}
                              onValueChange={(v) => setLinkMode(v as CatalogLinkMode)}
                            >
                              <SelectTrigger className="h-9 text-xs">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="category">Categoría del catálogo</SelectItem>
                                <SelectItem value="product">Producto específico</SelectItem>
                                {showSuppliesOption && (
                                  <SelectItem value="supply">Insumo / Empaque</SelectItem>
                                )}
                                <SelectItem value="custom">Línea / artículo libre</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>

                          <div className="sm:col-span-8">
                            {linkMode === "category" && (
                              <Select
                                value={selectedCategoryId}
                                onValueChange={setSelectedCategoryId}
                              >
                                <SelectTrigger className="h-9 text-xs">
                                  <SelectValue placeholder="Selecciona una categoría..." />
                                </SelectTrigger>
                                <SelectContent>
                                  {categories.map((c) => (
                                    <SelectItem key={c.id} value={c.id}>
                                      {c.name}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            )}

                            {linkMode === "product" && (
                              <Select
                                value={selectedProductId}
                                onValueChange={setSelectedProductId}
                              >
                                <SelectTrigger className="h-9 text-xs">
                                  <SelectValue placeholder="Selecciona un producto..." />
                                </SelectTrigger>
                                <SelectContent>
                                  {products.map((p) => (
                                    <SelectItem key={p.id} value={p.id}>
                                      {p.name}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            )}

                            {linkMode === "supply" && (
                              <Select
                                value={selectedSupplyId}
                                onValueChange={setSelectedSupplyId}
                              >
                                <SelectTrigger className="h-9 text-xs">
                                  <SelectValue placeholder="Selecciona un insumo..." />
                                </SelectTrigger>
                                <SelectContent>
                                  {supplies.map((s) => (
                                    <SelectItem key={s.id} value={s.id}>
                                      {s.name}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            )}

                            {linkMode === "custom" && (
                              <Input
                                className="h-9 text-xs"
                                value={customLabel}
                                onChange={(e) => setCustomLabel(e.target.value)}
                                placeholder="Ej. Lociones árabes 100ml, Sandalias planas..."
                              />
                            )}
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                          <div className="sm:col-span-5">
                            <Input
                              className="h-9 text-xs"
                              value={supplierSku}
                              onChange={(e) => setSupplierSku(e.target.value)}
                              placeholder="Ref / SKU del proveedor (opcional)"
                            />
                          </div>
                          <div className="sm:col-span-4">
                            <Input
                              className="h-9 text-xs"
                              type="number"
                              min={0}
                              step="any"
                              value={lastCost}
                              onChange={(e) => setLastCost(e.target.value)}
                              placeholder="Último costo $ (opcional)"
                            />
                          </div>
                          <div className="sm:col-span-3">
                            <Button
                              type="submit"
                              size="sm"
                              className="w-full h-9 text-xs"
                              disabled={addCatalogItem.isPending}
                            >
                              <Plus className="h-3.5 w-3.5 mr-1" />
                              Asociar
                            </Button>
                          </div>
                        </div>
                      </form>

                      {/* Lista de artículos asociados */}
                      {selectedResult.allEntries.length === 0 ? (
                        <p className="text-xs text-muted-foreground text-center py-4 border border-dashed rounded-lg">
                          Todavía no has vinculado categorías o productos específicos a este proveedor.
                        </p>
                      ) : (
                        <div className="divide-y rounded-lg border overflow-hidden">
                          {selectedResult.allEntries.map((entry) => {
                            const kindStyle = KIND_LABELS[entry.kind];
                            const itemWaUrl = buildSupplierWhatsAppUrl({
                              phone: selectedSupplier.phone,
                              supplierName: selectedSupplier.name,
                              contactName: selectedSupplier.contact_name,
                              businessName,
                              requestedTopic: entry.label,
                            });

                            return (
                              <div
                                key={entry.item.id}
                                className="flex items-center justify-between gap-2 px-3 py-2.5 bg-background hover:bg-muted/20"
                              >
                                <div className="min-w-0">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <span
                                      className={cn(
                                        "text-[10px] font-semibold px-1.5 py-0.5 rounded border",
                                        kindStyle.className
                                      )}
                                    >
                                      {kindStyle.label}
                                    </span>
                                    <span className="text-sm font-medium truncate">
                                      {entry.label}
                                    </span>
                                  </div>
                                  {(entry.item.supplier_sku || entry.item.last_cost !== null) && (
                                    <p className="text-xs text-muted-foreground mt-0.5">
                                      {[
                                        entry.item.supplier_sku
                                          ? `Ref: ${entry.item.supplier_sku}`
                                          : null,
                                        entry.item.last_cost !== null
                                          ? `Últ. costo: ${formatMoney(entry.item.last_cost)}`
                                          : null,
                                      ]
                                        .filter(Boolean)
                                        .join(" · ")}
                                    </p>
                                  )}
                                </div>

                                <div className="flex items-center gap-1 shrink-0">
                                  {itemWaUrl && (
                                    <Button
                                      size="icon"
                                      variant="ghost"
                                      className="h-7 w-7 text-emerald-600 hover:text-emerald-700"
                                      asChild
                                      title={`Pedir cotización de ${entry.label} por WhatsApp`}
                                    >
                                      <a
                                        href={itemWaUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                      >
                                        <MessageCircle className="h-3.5 w-3.5" />
                                      </a>
                                    </Button>
                                  )}
                                  <Button
                                    size="icon"
                                    variant="ghost"
                                    className="h-7 w-7 text-muted-foreground hover:text-destructive"
                                    onClick={async () => {
                                      try {
                                        await deleteCatalogItem.mutateAsync(entry.item.id);
                                        toast.success("Vínculo eliminado");
                                      } catch (err: any) {
                                        toast.error(err?.message || "No se pudo eliminar.");
                                      }
                                    }}
                                    aria-label={`Quitar ${entry.label}`}
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </Button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="rounded-xl border border-dashed bg-card p-10 text-center text-sm text-muted-foreground">
                    Selecciona un proveedor de la izquierda para ver su ficha completa y qué productos surte.
                  </div>
                )}
              </div>
            </div>
          )}
        </TabsContent>

        {/* ============================================================ */}
        {/* TAB 2: FINANZAS Y CUENTAS POR PAGAR                          */}
        {/* ============================================================ */}
        <TabsContent value="payables" className="space-y-4">
          {/* Semáforo de KPIs clicables */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <button
              type="button"
              onClick={() => setPayablesFilter("open")}
              className={cn(
                "rounded-xl border p-4 text-left transition-all bg-card hover:border-primary/60",
                payablesFilter === "open" && "ring-2 ring-primary border-primary"
              )}
            >
              <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
                <span>Total por Pagar</span>
                <Wallet className="h-4 w-4 text-primary" />
              </div>
              <p className="text-2xl font-bold mt-1.5">{formatMoney(kpis.totalPayable)}</p>
              <p className="text-[11px] text-muted-foreground mt-0.5">
                {kpis.suppliersWithDebtCount}{" "}
                {kpis.suppliersWithDebtCount === 1 ? "proveedor" : "proveedores"} con saldo
              </p>
            </button>

            <button
              type="button"
              onClick={() => setPayablesFilter("vencida")}
              className={cn(
                "rounded-xl border p-4 text-left transition-all bg-card hover:border-destructive/60",
                kpis.overdueCount > 0 && "border-destructive/40 bg-destructive/[0.03]",
                payablesFilter === "vencida" && "ring-2 ring-destructive border-destructive"
              )}
            >
              <div className="flex items-center justify-between text-xs font-medium text-destructive">
                <span>Vencidas</span>
                <AlertTriangle className="h-4 w-4" />
              </div>
              <p className="text-2xl font-bold text-destructive mt-1.5">
                {formatMoney(kpis.overdueAmount)}
              </p>
              <p className="text-[11px] text-muted-foreground mt-0.5">
                {kpis.overdueCount}{" "}
                {kpis.overdueCount === 1 ? "factura vencida" : "facturas vencidas"}
              </p>
            </button>

            <button
              type="button"
              onClick={() => setPayablesFilter("por_vencer")}
              className={cn(
                "rounded-xl border p-4 text-left transition-all bg-card hover:border-amber-500/60",
                kpis.dueSoonCount > 0 && "border-amber-400/50 bg-amber-50/40 dark:bg-amber-950/20",
                payablesFilter === "por_vencer" && "ring-2 ring-amber-500 border-amber-500"
              )}
            >
              <div className="flex items-center justify-between text-xs font-medium text-amber-700 dark:text-amber-400">
                <span>Vencen ≤ 7 días</span>
                <Clock className="h-4 w-4" />
              </div>
              <p className="text-2xl font-bold text-amber-700 dark:text-amber-400 mt-1.5">
                {formatMoney(kpis.dueSoonAmount)}
              </p>
              <p className="text-[11px] text-muted-foreground mt-0.5">
                {kpis.dueSoonCount}{" "}
                {kpis.dueSoonCount === 1 ? "factura próxima" : "facturas próximas"}
              </p>
            </button>

            <button
              type="button"
              onClick={() => setPayablesFilter("al_dia")}
              className={cn(
                "rounded-xl border p-4 text-left transition-all bg-card hover:border-emerald-500/60",
                payablesFilter === "al_dia" && "ring-2 ring-emerald-600 border-emerald-600"
              )}
            >
              <div className="flex items-center justify-between text-xs font-medium text-emerald-700 dark:text-emerald-400">
                <span>Al Día (&gt;7 días)</span>
                <CheckCircle2 className="h-4 w-4" />
              </div>
              <p className="text-2xl font-bold text-emerald-700 dark:text-emerald-400 mt-1.5">
                {formatMoney(kpis.onTrackAmount)}
              </p>
              <p className="text-[11px] text-muted-foreground mt-0.5">
                {kpis.onTrackCount} en plazo · {kpis.paidInvoicesCount} pagadas
              </p>
            </button>
          </div>

          {/* Filtros de facturas */}
          <div className="flex flex-col md:flex-row md:items-center gap-2.5 rounded-xl border bg-card p-3">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                value={payablesSearch}
                onChange={(e) => setPayablesSearch(e.target.value)}
                placeholder="Buscar por factura, proveedor o detalle..."
                className="pl-9 h-9"
              />
            </div>

            <div className="w-full md:w-60">
              <Select
                value={payablesSupplierFilter}
                onValueChange={setPayablesSupplierFilter}
              >
                <SelectTrigger className="h-9">
                  <SelectValue placeholder="Todos los proveedores" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos los proveedores</SelectItem>
                  {suppliers.map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
              <Button
                size="sm"
                variant={payablesFilter === "pagada" ? "default" : "outline"}
                className="h-9 text-xs"
                onClick={() =>
                  setPayablesFilter(payablesFilter === "pagada" ? "open" : "pagada")
                }
              >
                Pagadas ({kpis.paidInvoicesCount})
              </Button>
              <Button
                size="sm"
                variant={payablesFilter === "all" ? "default" : "outline"}
                className="h-9 text-xs"
                onClick={() => setPayablesFilter("all")}
              >
                Todas ({invoices.length})
              </Button>
            </div>
          </div>

          {/* Listado de facturas */}
          {invoicesQuery.isLoading ? (
            <div className="rounded-xl border bg-card p-10 text-center text-sm text-muted-foreground">
              Cargando cuentas por pagar...
            </div>
          ) : filteredInvoices.length === 0 ? (
            <div className="rounded-xl border border-dashed bg-card p-10 text-center space-y-3">
              <CalendarClock className="h-10 w-10 mx-auto text-muted-foreground/60" />
              <div className="space-y-1">
                <h3 className="font-semibold text-base">
                  No hay facturas en esta vista
                </h3>
                <p className="text-sm text-muted-foreground max-w-md mx-auto">
                  {invoices.length === 0
                    ? "Registra tus compras a crédito o facturas pendientes para saber siempre cuánto debes y cuándo vence cada pago."
                    : "Prueba cambiando el filtro del semáforo o el proveedor seleccionado."}
                </p>
              </div>
              {suppliers.length > 0 && (
                <Button onClick={() => handleOpenNewInvoice()}>
                  <Plus className="h-4 w-4 mr-1.5" />
                  Registrar primera factura
                </Button>
              )}
            </div>
          ) : (
            <div className="space-y-2.5">
              {filteredInvoices.map(({ invoice, supplier, urgencyInfo }) => {
                const invPayments = paymentsByInvoice.get(invoice.id) ?? [];
                const invItems = itemsByInvoice.get(invoice.id) ?? [];
                const isExpanded = expandedInvoiceId === invoice.id;
                const pctPaid =
                  invoice.total_amount > 0
                    ? Math.min(100, Math.round((invoice.paid_amount / invoice.total_amount) * 100))
                    : 0;

                const urgencyBadgeClass =
                  urgencyInfo.urgency === "vencida"
                    ? "bg-destructive text-destructive-foreground"
                    : urgencyInfo.urgency === "por_vencer"
                    ? "bg-amber-100 text-amber-900 border-amber-300 dark:bg-amber-950/60 dark:text-amber-200"
                    : urgencyInfo.urgency === "pagada"
                    ? "bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-950/60 dark:text-emerald-200"
                    : "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-200";

                return (
                  <div
                    key={invoice.id}
                    className={cn(
                      "rounded-xl border bg-card p-4 space-y-3 transition-all",
                      urgencyInfo.urgency === "vencida" && "border-destructive/40"
                    )}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-semibold text-base">
                            {supplier?.name || "Proveedor"}
                          </span>
                          {invoice.invoice_number && (
                            <Badge variant="outline" className="font-mono text-xs">
                              #{invoice.invoice_number}
                            </Badge>
                          )}
                          <Badge className={cn("text-xs border", urgencyBadgeClass)}>
                            {urgencyInfo.label}
                          </Badge>
                        </div>
                        <p className="text-xs text-muted-foreground">
                          Compra: {formatDateShort(invoice.issue_date)} · Vence:{" "}
                          <strong className="text-foreground">
                            {formatDateShort(invoice.due_date)}
                          </strong>
                          {invoice.notes ? ` · ${invoice.notes}` : ""}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <div className="text-right mr-1">
                          <p className="text-xs text-muted-foreground">
                            {urgencyInfo.urgency === "pagada" ? "Total pagado" : "Saldo pendiente"}
                          </p>
                          <p
                            className={cn(
                              "text-lg font-bold leading-tight",
                              urgencyInfo.urgency === "vencida"
                                ? "text-destructive"
                                : urgencyInfo.urgency === "pagada"
                                ? "text-emerald-600"
                                : "text-foreground"
                            )}
                          >
                            {urgencyInfo.urgency === "pagada"
                              ? formatMoney(invoice.total_amount)
                              : formatMoney(urgencyInfo.pendingAmount)}
                          </p>
                        </div>

                        {urgencyInfo.urgency !== "pagada" && (
                          <Button
                            size="sm"
                            onClick={() => setPaymentDialogInvoice(invoice)}
                          >
                            <Banknote className="h-4 w-4 mr-1.5" />
                            Pagar / Abonar
                          </Button>
                        )}

                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            setExpandedInvoiceId(isExpanded ? null : invoice.id)
                          }
                        >
                          {invItems.length > 0
                            ? `Detalle (${invItems.length}) · Pagos (${invPayments.length})`
                            : `Pagos (${invPayments.length})`}
                          {isExpanded ? (
                            <ChevronUp className="h-3.5 w-3.5 ml-1" />
                          ) : (
                            <ChevronDown className="h-3.5 w-3.5 ml-1" />
                          )}
                        </Button>

                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-8 w-8 text-muted-foreground hover:text-destructive"
                          onClick={() => setInvoiceToDelete(invoice)}
                          aria-label="Eliminar factura"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>

                    {/* Barra de progreso */}
                    <div className="space-y-1">
                      <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
                        <div
                          className={cn(
                            "h-full rounded-full transition-all",
                            urgencyInfo.urgency === "pagada"
                              ? "bg-emerald-500"
                              : urgencyInfo.urgency === "vencida"
                              ? "bg-destructive"
                              : "bg-primary"
                          )}
                          style={{ width: `${pctPaid}%` }}
                        />
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                        <span>
                          Abonado: {formatMoney(invoice.paid_amount)} de{" "}
                          {formatMoney(invoice.total_amount)} ({pctPaid}%)
                        </span>
                        {supplier?.payment_details && (
                          <button
                            type="button"
                            onClick={async () => {
                              const ok = await copyToClipboard(supplier.payment_details!);
                              if (ok) toast.success("Datos bancarios copiados");
                            }}
                            className="inline-flex items-center gap-1 text-primary hover:underline"
                          >
                            <Copy className="h-3 w-3" />
                            Copiar cuenta del proveedor
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Detalle de ítems e historial de pagos desplegable */}
                    {isExpanded && (
                      <div className="space-y-3">
                        {invItems.length > 0 && (
                          <div className="rounded-lg border bg-muted/20 p-3 space-y-2">
                            <p className="text-xs font-semibold text-muted-foreground flex items-center gap-1.5">
                              <Package className="h-3.5 w-3.5 text-primary" />
                              Ítems comprados en esta factura ({invItems.length})
                            </p>
                            <div className="divide-y">
                              {invItems.map((it) => (
                                <div
                                  key={it.id}
                                  className="flex items-center justify-between gap-2 py-2 first:pt-0 last:pb-0 text-xs"
                                >
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-1.5 flex-wrap">
                                      <Badge variant="outline" className="text-[10px]">
                                        {it.item_type === "product"
                                          ? "Producto"
                                          : it.item_type === "supply"
                                          ? "Insumo"
                                          : "Concepto"}
                                      </Badge>
                                      <span className="font-medium truncate">
                                        {it.description}
                                      </span>
                                      {it.applied_to_inventory && (
                                        <Badge
                                          variant="secondary"
                                          className="text-[10px] bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                                        >
                                          Stock + CPP aplicado
                                        </Badge>
                                      )}
                                    </div>
                                    <p className="text-muted-foreground mt-0.5">
                                      {it.quantity} × {formatMoney(it.unit_cost)}
                                    </p>
                                  </div>
                                  <span className="font-semibold shrink-0">
                                    {formatMoney(it.line_total)}
                                  </span>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        <div className="rounded-lg border bg-muted/20 p-3 space-y-2">
                          <p className="text-xs font-semibold text-muted-foreground">
                            Historial de pagos / abonos
                          </p>
                          {invPayments.length === 0 ? (
                            <p className="text-xs text-muted-foreground italic">
                              Aún no se han registrado abonos para esta factura.
                            </p>
                          ) : (
                            <div className="divide-y">
                              {invPayments.map((pay) => (
                                <div
                                  key={pay.id}
                                  className="flex items-center justify-between gap-2 py-2 first:pt-0 last:pb-0 text-xs"
                                >
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-2 flex-wrap">
                                      <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                                        {formatMoney(pay.amount)}
                                      </span>
                                      <span>· {formatDateShort(pay.payment_date)}</span>
                                      <Badge variant="outline" className="text-[10px]">
                                        {pay.payment_method}
                                      </Badge>
                                      <Badge
                                        variant="secondary"
                                        className="text-[10px]"
                                      >
                                        {pay.origin === "caja"
                                          ? "Efectivo de Caja"
                                          : "Banco / Independiente"}
                                      </Badge>
                                    </div>
                                    {pay.notes && (
                                      <p className="text-muted-foreground mt-0.5 truncate">
                                        {pay.notes}
                                      </p>
                                    )}
                                  </div>
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    className="h-7 px-2 text-xs text-muted-foreground hover:text-destructive shrink-0"
                                    onClick={() =>
                                      setPaymentToDelete({ payment: pay, invoice })
                                    }
                                  >
                                    <Trash2 className="h-3.5 w-3.5 mr-1" />
                                    Revertir
                                  </Button>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </TabsContent>
      </Tabs>

      {/* Modales */}
      <SupplierFormDialog
        open={supplierDialogOpen}
        onOpenChange={setSupplierDialogOpen}
        supplier={editingSupplier}
        onSaved={(saved) => {
          setSelectedSupplierId(saved.id);
        }}
      />

      <SupplierInvoiceDialog
        open={invoiceDialogOpen}
        onOpenChange={setInvoiceDialogOpen}
        suppliers={suppliers}
        defaultSupplierId={invoiceDefaultSupplierId}
        products={products}
        supplies={supplies}
        catalogItems={catalogItems}
        showSuppliesOption={showSuppliesOption}
      />

      <SupplierPaymentDialog
        open={!!paymentDialogInvoice}
        onOpenChange={(open) => {
          if (!open) setPaymentDialogInvoice(null);
        }}
        invoice={paymentDialogInvoice}
        supplier={
          paymentDialogInvoice
            ? supplierMap.get(paymentDialogInvoice.supplier_id) ?? null
            : null
        }
      />

      {/* Confirmación eliminar proveedor */}
      <AlertDialog
        open={!!supplierToDelete}
        onOpenChange={(open) => {
          if (!open) setSupplierToDelete(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar a {supplierToDelete?.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              Se eliminarán sus datos y vínculos de catálogo. Si tiene facturas o pagos registrados, el sistema protegerá su historial automáticamente.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteSupplierConfirmed}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Eliminar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Confirmación eliminar factura */}
      <AlertDialog
        open={!!invoiceToDelete}
        onOpenChange={(open) => {
          if (!open) setInvoiceToDelete(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar esta factura por pagar?</AlertDialogTitle>
            <AlertDialogDescription>
              Esta acción borrará la factura{" "}
              {invoiceToDelete?.invoice_number
                ? `#${invoiceToDelete.invoice_number}`
                : "seleccionada"}{" "}
              y su registro en Cuentas por Pagar.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteInvoiceConfirmed}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Eliminar factura
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Confirmación revertir pago */}
      <AlertDialog
        open={!!paymentToDelete}
        onOpenChange={(open) => {
          if (!open) setPaymentToDelete(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Revertir este pago?</AlertDialogTitle>
            <AlertDialogDescription>
              El saldo pendiente de la factura aumentará en{" "}
              <strong>{formatMoney(paymentToDelete?.payment.amount ?? 0)}</strong>
              {paymentToDelete?.payment.origin === "caja"
                ? " y también se eliminará el egreso asociado en caja."
                : "."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeletePaymentConfirmed}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Revertir pago
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
