import { useEffect, useMemo, useState } from "react";
import {
  Banknote,
  Building,
  CalendarClock,
  FileText,
  Info,
  Loader2,
  PackagePlus,
  Plus,
  Sparkles,
  Trash2,
  Wallet,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useCreateSupplierInvoice, type PurchaseLineInput } from "@/hooks/useSuppliers";
import {
  computeDueDate,
  computePurchaseInvoiceTotal,
  computePurchaseLineTotal,
  getTodayColombiaIso,
  previewWeightedAverageCost,
  type PurchaseLineDraft,
} from "@/lib/supplierUtils";
import { cn, generateUUID } from "@/lib/utils";
import type {
  Product,
  Supplier,
  SupplierCatalogItem,
  SupplierInvoiceItemType,
  SupplierPaymentOrigin,
  SupplyItem,
} from "@/types/database";
import { toast } from "sonner";

interface SupplierInvoiceDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  suppliers: Supplier[];
  defaultSupplierId?: string | null;
  products?: Product[];
  supplies?: SupplyItem[];
  catalogItems?: SupplierCatalogItem[];
  showSuppliesOption?: boolean;
}

const PAYMENT_METHODS = [
  "Transferencia",
  "Nequi",
  "Daviplata",
  "Efectivo",
  "Datáfono / Tarjeta",
];

function formatCop(value: number): string {
  return `$${Math.round(Number(value || 0)).toLocaleString("es-CO")}`;
}

export function SupplierInvoiceDialog({
  open,
  onOpenChange,
  suppliers,
  defaultSupplierId,
  products = [],
  supplies = [],
  catalogItems = [],
  showSuppliesOption = false,
}: SupplierInvoiceDialogProps) {
  const createInvoice = useCreateSupplierInvoice();

  const hasInventoryTargets = products.length > 0 || (showSuppliesOption && supplies.length > 0);

  const [mode, setMode] = useState<"itemized" | "simple">("itemized");
  const [supplierId, setSupplierId] = useState("");
  const [invoiceNumber, setInvoiceNumber] = useState("");
  const [issueDate, setIssueDate] = useState(getTodayColombiaIso());
  const [dueDate, setDueDate] = useState(getTodayColombiaIso());
  const [dueDateTouched, setDueDateTouched] = useState(false);
  const [simpleTotalAmount, setSimpleTotalAmount] = useState("");
  const [notes, setNotes] = useState("");

  // Constructor de líneas (Fase 2)
  const [lines, setLines] = useState<PurchaseLineDraft[]>([]);
  const [draftType, setDraftType] = useState<SupplierInvoiceItemType>("product");
  const [draftProductId, setDraftProductId] = useState("");
  const [draftSupplyId, setDraftSupplyId] = useState("");
  const [draftCustomDesc, setDraftCustomDesc] = useState("");
  const [draftQty, setDraftQty] = useState("1");
  const [draftUnitCost, setDraftUnitCost] = useState("");
  const [applyToInventory, setApplyToInventory] = useState(true);
  const [syncSupplierCatalog, setSyncSupplierCatalog] = useState(true);

  // Pago inicial opcional (Contado / Abono)
  const [registerPaymentNow, setRegisterPaymentNow] = useState(false);
  const [payAmount, setPayAmount] = useState("");
  const [payAmountTouched, setPayAmountTouched] = useState(false);
  const [payMethod, setPayMethod] = useState("Transferencia");
  const [payOrigin, setPayOrigin] = useState<SupplierPaymentOrigin>("banco");

  const activeSuppliers = useMemo(
    () => suppliers.filter((s) => s.is_active !== false),
    [suppliers]
  );

  const selectedSupplier = useMemo(
    () => suppliers.find((s) => s.id === supplierId) ?? null,
    [suppliers, supplierId]
  );

  const productMap = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);
  const supplyMap = useMemo(() => new Map(supplies.map((s) => [s.id, s])), [supplies]);

  // Ordenar productos poniendo primero los de inventario directo (retail)
  const sortedProducts = useMemo(() => {
    return [...products].sort((a, b) => {
      const aDirect = a.inventory_mode === "direct" ? 0 : 1;
      const bDirect = b.inventory_mode === "direct" ? 0 : 1;
      if (aDirect !== bDirect) return aDirect - bDirect;
      return a.name.localeCompare(b.name);
    });
  }, [products]);

  // Último costo conocido de este proveedor en supplier_catalog
  const supplierLastCostMap = useMemo(() => {
    const prodCosts = new Map<string, number>();
    const supCosts = new Map<string, number>();
    for (const item of catalogItems) {
      if (item.supplier_id !== supplierId || item.last_cost === null) continue;
      if (item.product_id) prodCosts.set(item.product_id, item.last_cost);
      if (item.supply_item_id) supCosts.set(item.supply_item_id, item.last_cost);
    }
    return { prodCosts, supCosts };
  }, [catalogItems, supplierId]);

  useEffect(() => {
    if (!open) return;
    const today = getTodayColombiaIso();
    const initialSupplier =
      suppliers.find((s) => s.id === defaultSupplierId) ??
      activeSuppliers[0] ??
      suppliers[0] ??
      null;
    const initialId = initialSupplier?.id ?? "";
    const initialDays = initialSupplier?.credit_days ?? 0;

    setMode(hasInventoryTargets ? "itemized" : "simple");
    setSupplierId(initialId);
    setInvoiceNumber("");
    setIssueDate(today);
    setDueDate(computeDueDate(today, initialDays));
    setDueDateTouched(false);
    setSimpleTotalAmount("");
    setNotes("");

    setLines([]);
    setDraftType(products.length > 0 ? "product" : showSuppliesOption && supplies.length > 0 ? "supply" : "custom");
    setDraftProductId("");
    setDraftSupplyId("");
    setDraftCustomDesc("");
    setDraftQty("1");
    setDraftUnitCost("");
    setApplyToInventory(true);
    setSyncSupplierCatalog(true);

    setRegisterPaymentNow(false);
    setPayAmount("");
    setPayAmountTouched(false);
    setPayMethod("Transferencia");
    setPayOrigin("banco");
  }, [open, defaultSupplierId, suppliers, activeSuppliers, hasInventoryTargets, products.length, supplies.length, showSuppliesOption]);

  const itemizedTotal = useMemo(() => computePurchaseInvoiceTotal(lines), [lines]);
  const effectiveTotal = mode === "itemized" ? itemizedTotal : Number(simpleTotalAmount || 0);

  // Sincronizar monto de pago inmediato si está activo y no fue editado manualmente
  useEffect(() => {
    if (registerPaymentNow && !payAmountTouched) {
      setPayAmount(effectiveTotal > 0 ? String(Math.round(effectiveTotal)) : "");
    }
  }, [registerPaymentNow, payAmountTouched, effectiveTotal]);

  const handleSupplierChange = (nextId: string) => {
    setSupplierId(nextId);
    const sup = suppliers.find((s) => s.id === nextId);
    if (sup && !dueDateTouched) {
      setDueDate(computeDueDate(issueDate, sup.credit_days ?? 0));
    }
  };

  const handleIssueDateChange = (nextDate: string) => {
    setIssueDate(nextDate);
    if (!dueDateTouched) {
      setDueDate(computeDueDate(nextDate, selectedSupplier?.credit_days ?? 0));
    }
  };

  const handleRecalculateDueDate = () => {
    setDueDate(computeDueDate(issueDate, selectedSupplier?.credit_days ?? 0));
    setDueDateTouched(false);
  };

  const handlePickProduct = (prodId: string) => {
    setDraftProductId(prodId);
    const prod = productMap.get(prodId);
    if (prod) {
      const knownCost = supplierLastCostMap.prodCosts.get(prodId);
      const suggested = knownCost !== undefined ? knownCost : Number(prod.cost || 0);
      setDraftUnitCost(suggested > 0 ? String(suggested) : "");
    }
  };

  const handlePickSupply = (supId: string) => {
    setDraftSupplyId(supId);
    const sup = supplyMap.get(supId);
    if (sup) {
      const knownCost = supplierLastCostMap.supCosts.get(supId);
      const suggested = knownCost !== undefined ? knownCost : Number(sup.unit_cost || 0);
      setDraftUnitCost(suggested > 0 ? String(suggested) : "");
    }
  };

  const handleAddLine = () => {
    const qty = Number(draftQty || 0);
    const cost = Number(draftUnitCost || 0);
    if (!qty || qty <= 0) {
      toast.error("Ingresa una cantidad mayor a 0.");
      return;
    }
    if (Number.isNaN(cost) || cost < 0) {
      toast.error("Ingresa un costo unitario válido.");
      return;
    }

    let description = "";
    let product_id: string | null = null;
    let supply_item_id: string | null = null;

    if (draftType === "product") {
      const prod = productMap.get(draftProductId);
      if (!prod) {
        toast.error("Selecciona un producto del catálogo.");
        return;
      }
      description = prod.name;
      product_id = prod.id;
    } else if (draftType === "supply") {
      const sup = supplyMap.get(draftSupplyId);
      if (!sup) {
        toast.error("Selecciona un insumo.");
        return;
      }
      description = `${sup.name} (${sup.unit})`;
      supply_item_id = sup.id;
    } else {
      if (!draftCustomDesc.trim()) {
        toast.error("Escribe el concepto (ej. Flete, Domicilio, Empaque).");
        return;
      }
      description = draftCustomDesc.trim();
    }

    setLines((prev) => [
      ...prev,
      {
        key: generateUUID(),
        item_type: draftType,
        product_id,
        supply_item_id,
        description,
        quantity: qty,
        unit_cost: cost,
      },
    ]);

    setDraftProductId("");
    setDraftSupplyId("");
    setDraftCustomDesc("");
    setDraftQty("1");
    setDraftUnitCost("");
  };

  const handleUpdateLine = (
    key: string,
    patch: Partial<Pick<PurchaseLineDraft, "quantity" | "unit_cost">>
  ) => {
    setLines((prev) => prev.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  };

  const handleRemoveLine = (key: string) => {
    setLines((prev) => prev.filter((l) => l.key !== key));
  };

  const hasInventoryLines = useMemo(
    () => lines.some((l) => l.item_type === "product" || l.item_type === "supply"),
    [lines]
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supplierId) {
      toast.error("Selecciona un proveedor.");
      return;
    }
    if (!issueDate || !dueDate) {
      toast.error("Verifica las fechas de compra y vencimiento.");
      return;
    }

    if (mode === "itemized" && lines.length === 0) {
      toast.error("Agrega al menos un producto, insumo o concepto a la factura.");
      return;
    }

    if (!effectiveTotal || effectiveTotal <= 0) {
      toast.error("El total de la factura debe ser mayor a $0.");
      return;
    }

    const immediatePayment = registerPaymentNow
      ? {
          amount: Number(payAmount || 0),
          payment_method: payMethod,
          origin: payOrigin,
          notes: "Pago registrado al ingresar factura",
        }
      : null;

    if (immediatePayment && (immediatePayment.amount <= 0 || immediatePayment.amount > effectiveTotal + 1)) {
      toast.error("El monto del pago inicial debe ser mayor a $0 y no superar el total de la factura.");
      return;
    }

    const itemsPayload: PurchaseLineInput[] =
      mode === "itemized"
        ? lines.map((l) => ({
            item_type: l.item_type,
            product_id: l.product_id,
            supply_item_id: l.supply_item_id,
            description: l.description,
            quantity: Number(l.quantity),
            unit_cost: Number(l.unit_cost),
          }))
        : [];

    try {
      const result = await createInvoice.mutateAsync({
        supplier_id: supplierId,
        supplier_name: selectedSupplier?.name ?? null,
        invoice_number: invoiceNumber.trim() || null,
        issue_date: issueDate,
        due_date: dueDate,
        total_amount: effectiveTotal,
        notes: notes.trim() || null,
        items: itemsPayload,
        apply_to_inventory: mode === "itemized" && applyToInventory,
        sync_supplier_catalog: mode === "itemized" && syncSupplierCatalog,
        immediate_payment: immediatePayment,
      });

      const extras: string[] = [];
      if (result.inventoryEntriesCount > 0) {
        extras.push(
          `${result.inventoryEntriesCount} ${
            result.inventoryEntriesCount === 1 ? "ítem sumado" : "ítems sumados"
          } al inventario con CPP`
        );
      }
      if (result.catalogSyncedCount > 0) {
        extras.push("último costo actualizado");
      }
      if (immediatePayment) {
        extras.push(
          immediatePayment.amount >= effectiveTotal - 1
            ? "marcada como pagada"
            : `abono inicial de ${formatCop(immediatePayment.amount)}`
        );
      }

      toast.success("Factura de compra registrada", {
        description:
          extras.length > 0
            ? extras.join(" · ")
            : "Sumada a Cuentas por Pagar.",
      });

      if (result.itemsTableMissing) {
        toast.info(
          "Ejecuta 09_supplier_purchase_items_multitenant.sql en Supabase para guardar también el desglose histórico de ítems."
        );
      }

      onOpenChange(false);
    } catch (err: any) {
      toast.error(err?.message || "No se pudo registrar la factura.");
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[92vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileText className="h-5 w-5 text-primary" />
            Registrar factura de compra / cuenta por pagar
          </DialogTitle>
          <DialogDescription>
            Registra compras ítem por ítem para sumar stock y recalcular Costo Promedio Ponderado (CPP) automáticamente, o ingresa solo el monto total.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Selector de modo */}
          <div className="grid grid-cols-2 gap-2 rounded-lg bg-muted p-1">
            <button
              type="button"
              onClick={() => setMode("itemized")}
              className={cn(
                "flex items-center justify-center gap-1.5 rounded-md px-3 py-2 text-xs sm:text-sm font-medium transition-all",
                mode === "itemized"
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <PackagePlus className="h-4 w-4 text-primary" />
              Compra detallada (Stock + CPP)
            </button>
            <button
              type="button"
              onClick={() => setMode("simple")}
              className={cn(
                "flex items-center justify-center gap-1.5 rounded-md px-3 py-2 text-xs sm:text-sm font-medium transition-all",
                mode === "simple"
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <FileText className="h-4 w-4" />
              Factura rápida (solo total)
            </button>
          </div>

          {/* Datos de cabecera de factura */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-6 space-y-1.5">
              <Label htmlFor="inv-supplier">Proveedor *</Label>
              <Select value={supplierId} onValueChange={handleSupplierChange}>
                <SelectTrigger id="inv-supplier">
                  <SelectValue placeholder="Selecciona un proveedor..." />
                </SelectTrigger>
                <SelectContent>
                  {suppliers.map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.name}
                      {s.credit_days > 0 ? ` (${s.credit_days}d)` : " (Contado)"}
                      {s.is_active === false ? " · Inactivo" : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="sm:col-span-6 space-y-1.5">
              <Label htmlFor="inv-number">N° de factura / remisión</Label>
              <Input
                id="inv-number"
                value={invoiceNumber}
                onChange={(e) => setInvoiceNumber(e.target.value)}
                placeholder="Ej. FE-10482 o Remisión 14"
              />
            </div>

            <div className="sm:col-span-6 space-y-1.5">
              <Label htmlFor="inv-issue-date">Fecha de compra *</Label>
              <Input
                id="inv-issue-date"
                type="date"
                value={issueDate}
                onChange={(e) => handleIssueDateChange(e.target.value)}
                required
              />
            </div>

            <div className="sm:col-span-6 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <Label htmlFor="inv-due-date">Fecha de vencimiento *</Label>
                {selectedSupplier && (
                  <button
                    type="button"
                    onClick={handleRecalculateDueDate}
                    className="text-[11px] text-primary hover:underline flex items-center gap-1"
                  >
                    <CalendarClock className="h-3 w-3" />+{selectedSupplier.credit_days}d
                  </button>
                )}
              </div>
              <Input
                id="inv-due-date"
                type="date"
                value={dueDate}
                onChange={(e) => {
                  setDueDate(e.target.value);
                  setDueDateTouched(true);
                }}
                required
              />
            </div>
          </div>

          {/* MODO DETALLADO ÍTEM POR ÍTEM */}
          {mode === "itemized" ? (
            <div className="space-y-3 rounded-xl border bg-muted/20 p-3.5">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div>
                  <h4 className="text-sm font-semibold flex items-center gap-1.5">
                    <Sparkles className="h-4 w-4 text-primary" />
                    Ítems comprados en esta factura
                  </h4>
                  <p className="text-xs text-muted-foreground">
                    Agrega cada producto o insumo con su cantidad y costo unitario de compra.
                  </p>
                </div>
                <Badge variant="secondary" className="text-xs font-semibold">
                  Total ítems: {formatCop(itemizedTotal)}
                </Badge>
              </div>

              {/* Formulario para añadir línea */}
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 rounded-lg border bg-background p-2.5">
                <div className="sm:col-span-3">
                  <Label className="text-[11px] text-muted-foreground">Tipo</Label>
                  <Select
                    value={draftType}
                    onValueChange={(v) => setDraftType(v as SupplierInvoiceItemType)}
                  >
                    <SelectTrigger className="h-9 text-xs mt-0.5">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="product">Producto</SelectItem>
                      {showSuppliesOption && <SelectItem value="supply">Insumo</SelectItem>}
                      <SelectItem value="custom">Concepto libre</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="sm:col-span-5">
                  <Label className="text-[11px] text-muted-foreground">
                    {draftType === "product"
                      ? "Producto"
                      : draftType === "supply"
                      ? "Insumo"
                      : "Descripción"}
                  </Label>
                  <div className="mt-0.5">
                    {draftType === "product" && (
                      <Select value={draftProductId} onValueChange={handlePickProduct}>
                        <SelectTrigger className="h-9 text-xs">
                          <SelectValue placeholder="Elige producto..." />
                        </SelectTrigger>
                        <SelectContent>
                          {sortedProducts.map((p) => (
                            <SelectItem key={p.id} value={p.id}>
                              {p.name}
                              {p.inventory_mode === "direct"
                                ? ` (Stock: ${Number(p.stock_quantity ?? 0)})`
                                : ""}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}

                    {draftType === "supply" && (
                      <Select value={draftSupplyId} onValueChange={handlePickSupply}>
                        <SelectTrigger className="h-9 text-xs">
                          <SelectValue placeholder="Elige insumo..." />
                        </SelectTrigger>
                        <SelectContent>
                          {supplies.map((s) => (
                            <SelectItem key={s.id} value={s.id}>
                              {s.name} ({s.current_stock} {s.unit})
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}

                    {draftType === "custom" && (
                      <Input
                        className="h-9 text-xs"
                        value={draftCustomDesc}
                        onChange={(e) => setDraftCustomDesc(e.target.value)}
                        placeholder="Ej. Flete / Envío / Bolsas"
                      />
                    )}
                  </div>
                </div>

                <div className="sm:col-span-2">
                  <Label className="text-[11px] text-muted-foreground">Cantidad</Label>
                  <Input
                    className="h-9 text-xs mt-0.5"
                    type="number"
                    min="0.001"
                    step="any"
                    value={draftQty}
                    onChange={(e) => setDraftQty(e.target.value)}
                  />
                </div>

                <div className="sm:col-span-2">
                  <Label className="text-[11px] text-muted-foreground">Costo Und ($)</Label>
                  <Input
                    className="h-9 text-xs mt-0.5"
                    type="number"
                    min="0"
                    step="any"
                    value={draftUnitCost}
                    onChange={(e) => setDraftUnitCost(e.target.value)}
                    placeholder="0"
                  />
                </div>

                <div className="sm:col-span-12 flex items-center justify-between pt-1">
                  <span className="text-xs text-muted-foreground">
                    Subtotal línea:{" "}
                    <strong className="text-foreground">
                      {formatCop(
                        computePurchaseLineTotal(Number(draftQty || 0), Number(draftUnitCost || 0))
                      )}
                    </strong>
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    className="h-8 text-xs"
                    onClick={handleAddLine}
                  >
                    <Plus className="h-3.5 w-3.5 mr-1" />
                    Agregar a la factura
                  </Button>
                </div>
              </div>

              {/* Líneas agregadas */}
              {lines.length === 0 ? (
                <p className="text-xs text-muted-foreground text-center py-4 border border-dashed rounded-lg bg-background/50">
                  Aún no has agregado ítems. Selecciona un producto o insumo arriba y haz clic en <strong>Agregar a la factura</strong>.
                </p>
              ) : (
                <div className="divide-y rounded-lg border bg-background overflow-hidden">
                  {lines.map((line) => {
                    const lineTotal = computePurchaseLineTotal(line.quantity, line.unit_cost);
                    const prod = line.product_id ? productMap.get(line.product_id) : null;
                    const sup = line.supply_item_id ? supplyMap.get(line.supply_item_id) : null;

                    const prevStock = prod
                      ? Number(prod.stock_quantity ?? 0)
                      : sup
                      ? Number(sup.current_stock ?? 0)
                      : null;
                    const prevCost = prod
                      ? Number(prod.cost ?? 0)
                      : sup
                      ? Number(sup.unit_cost ?? 0)
                      : null;
                    const nextStock =
                      prevStock !== null ? Math.round((prevStock + line.quantity) * 1000) / 1000 : null;
                    const nextCpp =
                      prevStock !== null && prevCost !== null
                        ? previewWeightedAverageCost(prevStock, prevCost, line.quantity, line.unit_cost)
                        : null;

                    return (
                      <div key={line.key} className="p-2.5 space-y-1.5">
                        <div className="grid grid-cols-12 items-center gap-2">
                          <div className="col-span-12 sm:col-span-5 min-w-0">
                            <div className="flex items-center gap-1.5">
                              <Badge variant="outline" className="text-[10px] shrink-0">
                                {line.item_type === "product"
                                  ? "Producto"
                                  : line.item_type === "supply"
                                  ? "Insumo"
                                  : "Concepto"}
                              </Badge>
                              <span className="text-xs font-medium truncate">
                                {line.description}
                              </span>
                            </div>
                          </div>

                          <div className="col-span-4 sm:col-span-2">
                            <Input
                              type="number"
                              min="0.001"
                              step="any"
                              className="h-8 text-xs"
                              value={line.quantity}
                              onChange={(e) =>
                                handleUpdateLine(line.key, {
                                  quantity: Math.max(0, Number(e.target.value || 0)),
                                })
                              }
                            />
                          </div>

                          <div className="col-span-4 sm:col-span-2">
                            <Input
                              type="number"
                              min="0"
                              step="any"
                              className="h-8 text-xs"
                              value={line.unit_cost}
                              onChange={(e) =>
                                handleUpdateLine(line.key, {
                                  unit_cost: Math.max(0, Number(e.target.value || 0)),
                                })
                              }
                            />
                          </div>

                          <div className="col-span-3 sm:col-span-2 text-right text-xs font-semibold">
                            {formatCop(lineTotal)}
                          </div>

                          <div className="col-span-1 text-right">
                            <Button
                              type="button"
                              size="icon"
                              variant="ghost"
                              className="h-7 w-7 text-muted-foreground hover:text-destructive"
                              onClick={() => handleRemoveLine(line.key)}
                              aria-label="Quitar ítem"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </div>

                        {applyToInventory && nextStock !== null && nextCpp !== null && (
                          <p className="text-[11px] text-emerald-700 dark:text-emerald-400 pl-1">
                            Stock: {prevStock} → <strong>{nextStock}</strong> · Costo CPP:{" "}
                            {formatCop(prevCost ?? 0)} → <strong>{formatCop(nextCpp)}</strong>
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Automatizaciones de inventario y catálogo */}
              {hasInventoryLines && (
                <div className="space-y-2 pt-1">
                  <div className="flex items-center justify-between gap-3 rounded-lg border bg-background px-3 py-2">
                    <div>
                      <p className="text-xs font-semibold">
                        Ingresar al inventario (Kardex) y recalcular Costo Promedio Ponderado (CPP)
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        Suma automáticamente las cantidades compradas y actualiza el costo real para tu rentabilidad (P&amp;G).
                      </p>
                    </div>
                    <Switch checked={applyToInventory} onCheckedChange={setApplyToInventory} />
                  </div>

                  <div className="flex items-center justify-between gap-3 rounded-lg border bg-background px-3 py-2">
                    <div>
                      <p className="text-xs font-semibold">
                        Sincronizar catálogo y último costo del proveedor
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        Asocia estos artículos a este proveedor con su último costo para futuras cotizaciones y búsqueda inversa.
                      </p>
                    </div>
                    <Switch
                      checked={syncSupplierCatalog}
                      onCheckedChange={setSyncSupplierCatalog}
                    />
                  </div>
                </div>
              )}
            </div>
          ) : (
            /* MODO FACTURA RÁPIDA */
            <div className="space-y-1.5">
              <Label htmlFor="inv-total">Valor total de la factura (COP) *</Label>
              <Input
                id="inv-total"
                type="number"
                min={1}
                step="any"
                value={simpleTotalAmount}
                onChange={(e) => setSimpleTotalAmount(e.target.value)}
                placeholder="Ej. 450000"
                required
              />
              {Number(simpleTotalAmount || 0) > 0 && (
                <p className="text-xs font-medium text-primary">
                  {formatCop(Number(simpleTotalAmount))}
                </p>
              )}
            </div>
          )}

          {/* Notas */}
          <div className="space-y-1.5">
            <Label htmlFor="inv-notes">Notas / observaciones de la compra</Label>
            <Textarea
              id="inv-notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ej. Mercancía recibida completa en bodega, descuento 5% aplicado."
              rows={2}
            />
          </div>

          {/* Pago inmediato opcional */}
          <div className="rounded-xl border bg-muted/20 p-3 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-xs sm:text-sm font-semibold flex items-center gap-1.5">
                  <Banknote className="h-4 w-4 text-emerald-600" />
                  ¿Pagaste esta compra de contado o dejaste un abono hoy?
                </p>
                <p className="text-[11px] text-muted-foreground">
                  Déjalo apagado si queda 100% a crédito en Cuentas por Pagar.
                </p>
              </div>
              <Switch
                checked={registerPaymentNow}
                onCheckedChange={(checked) => {
                  setRegisterPaymentNow(checked);
                  if (checked) {
                    setPayAmountTouched(false);
                    setPayAmount(effectiveTotal > 0 ? String(Math.round(effectiveTotal)) : "");
                  }
                }}
              />
            </div>

            {registerPaymentNow && (
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 pt-2 border-t">
                <div className="sm:col-span-4 space-y-1">
                  <Label className="text-xs">Monto pagado hoy ($)</Label>
                  <Input
                    type="number"
                    min={1}
                    max={Math.ceil(effectiveTotal || 0)}
                    step="any"
                    value={payAmount}
                    onChange={(e) => {
                      setPayAmount(e.target.value);
                      setPayAmountTouched(true);
                    }}
                  />
                </div>
                <div className="sm:col-span-4 space-y-1">
                  <Label className="text-xs">Medio de pago</Label>
                  <Select
                    value={payMethod}
                    onValueChange={(m) => {
                      setPayMethod(m);
                      setPayOrigin(m === "Efectivo" ? "caja" : "banco");
                    }}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {PAYMENT_METHODS.map((m) => (
                        <SelectItem key={m} value={m}>
                          {m}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="sm:col-span-4 space-y-1">
                  <Label className="text-xs">Origen del dinero</Label>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setPayOrigin("banco")}
                      className={cn(
                        "flex items-center justify-center gap-1 rounded-md border px-2 py-2 text-xs font-medium",
                        payOrigin === "banco"
                          ? "border-primary bg-primary/10 text-primary"
                          : "border-border bg-background text-muted-foreground"
                      )}
                    >
                      <Building className="h-3.5 w-3.5" />
                      Banco
                    </button>
                    <button
                      type="button"
                      onClick={() => setPayOrigin("caja")}
                      className={cn(
                        "flex items-center justify-center gap-1 rounded-md border px-2 py-2 text-xs font-medium",
                        payOrigin === "caja"
                          ? "border-emerald-600 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300"
                          : "border-border bg-background text-muted-foreground"
                      )}
                    >
                      <Wallet className="h-3.5 w-3.5" />
                      Caja
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {!registerPaymentNow && (
            <div className="flex items-start gap-2 rounded-lg border border-blue-200 bg-blue-50/70 p-2.5 text-xs text-blue-900 dark:border-blue-900/50 dark:bg-blue-950/30 dark:text-blue-200">
              <Info className="h-4 w-4 shrink-0 mt-0.5" />
              <p>
                Esta factura quedará en <strong>Cuentas por Pagar</strong> por{" "}
                <strong>{formatCop(effectiveTotal)}</strong> sin descontar dinero de la caja hasta que registres el pago.
              </p>
            </div>
          )}

          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={createInvoice.isPending}
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              disabled={
                createInvoice.isPending ||
                suppliers.length === 0 ||
                effectiveTotal <= 0
              }
            >
              {createInvoice.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              Guardar factura ({formatCop(effectiveTotal)})
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
