import { useState, useEffect, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Building2, Check, ChevronsUpDown, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { format } from "date-fns";
import { cn } from "@/lib/utils";
import { isMissingSuppliersTableError, normalizeSearchText } from "@/lib/supplierUtils";
import type { Expense, Supplier } from "@/types/database";

interface ExpenseFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess?: () => void;
  /** Si true, preselecciona "Ninguna (Gasto independiente)" para no descontar de la caja del cajero */
  defaultStandalone?: boolean;
  /** Si se pasa un gasto existente, abre el diálogo en modo edición */
  editingExpense?: Expense | null;
}

const FALLBACK_PAYMENT_METHODS = ["Efectivo", "Transferencia", "Tarjeta"];

async function syncCashRegisterWithdrawn(registerIds: (string | null | undefined)[]) {
  const uniqueIds = Array.from(new Set(registerIds.filter((id): id is string => Boolean(id))));
  for (const regId of uniqueIds) {
    const { data, error } = await supabase
      .from("expenses")
      .select("amount")
      .eq("cash_register_id", regId);
    if (error) continue;
    const total = (data ?? []).reduce((sum, row) => sum + Number(row.amount || 0), 0);
    await supabase
      .from("cash_registers")
      .update({ total_withdrawn: total })
      .eq("id", regId);
  }
}

export function ExpenseFormDialog({
  open,
  onOpenChange,
  onSuccess,
  defaultStandalone = false,
  editingExpense = null,
}: ExpenseFormDialogProps) {
  const queryClient = useQueryClient();
  const { tenantId, hasModule } = useAuth();
  const canUseSuppliers = Boolean(hasModule?.("usa_proveedores"));
  const isEditing = Boolean(editingExpense);

  const [amount, setAmount] = useState("");
  const [expenseDate, setExpenseDate] = useState(format(new Date(), "yyyy-MM-dd"));
  const [categoryId, setCategoryId] = useState("");
  const [provider, setProvider] = useState("");
  const [selectedSupplierId, setSelectedSupplierId] = useState<string | null>(null);
  const [supplierPickerOpen, setSupplierPickerOpen] = useState(false);
  const [supplierFilter, setSupplierFilter] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("Efectivo");
  const [receiptType, setReceiptType] = useState("");
  const [notes, setNotes] = useState("");
  const [registerId, setRegisterId] = useState("null");

  const { data: directorySuppliers = [] } = useQuery<Supplier[]>({
    queryKey: ["suppliers", "expense-picker", tenantId ?? "default"],
    enabled: open && canUseSuppliers,
    queryFn: async () => {
      let q = supabase
        .from("suppliers" as any)
        .select("id, name, phone, specialty_tags, is_active")
        .order("name", { ascending: true });
      if (tenantId) q = q.eq("tenant_id", tenantId);
      const { data, error } = await q;
      if (error) {
        if (isMissingSuppliersTableError(error)) return [];
        throw error;
      }
      return ((data ?? []) as unknown as Supplier[]).filter((s) => s.is_active !== false);
    },
  });

  const filteredDirectorySuppliers = useMemo(() => {
    const q = normalizeSearchText(supplierFilter);
    if (!q) return directorySuppliers;
    return directorySuppliers.filter((s) => {
      const hay = normalizeSearchText(
        `${s.name} ${s.phone || ""} ${(s.specialty_tags ?? []).join(" ")}`
      );
      return hay.includes(q);
    });
  }, [directorySuppliers, supplierFilter]);

  const { data: categories = [] } = useQuery({
    queryKey: ["expense-categories", tenantId ?? "default"],
    queryFn: async () => {
      let q = supabase
        .from("expense_categories")
        .select("*")
        .order("name");
      if (tenantId) q = q.eq("tenant_id", tenantId);
      const { data, error } = await q;
      if (error) throw error;
      return data;
    },
    enabled: open,
  });

  const { data: paymentMethods = [] } = useQuery({
    queryKey: ["payment-methods", tenantId ?? "default"],
    queryFn: async () => {
      let q = supabase
        .from("payment_methods")
        .select("*")
        .eq("is_active", true);
      if (tenantId) q = q.eq("tenant_id", tenantId);
      const { data, error } = await q;
      if (error) throw error;
      return data;
    },
    enabled: open,
  });

  const { data: registers = [] } = useQuery({
    queryKey: ["open-cash-registers", tenantId ?? "default"],
    queryFn: async () => {
      let q = supabase
        .from("cash_registers")
        .select("*")
        .eq("status", "open")
        .order("opened_at", { ascending: false });
      if (tenantId) q = q.eq("tenant_id", tenantId);
      const { data, error } = await q;
      if (error) throw error;
      return data;
    },
    enabled: open,
  });

  const categoryOptions = useMemo(() => {
    const map = new Map<string, { id: string; name: string }>();
    for (const c of categories as any[]) {
      if (c?.id) map.set(c.id, { id: c.id, name: c.name });
    }
    if (editingExpense?.category_id && !map.has(editingExpense.category_id)) {
      map.set(editingExpense.category_id, {
        id: editingExpense.category_id,
        name: editingExpense.expense_categories?.name || "Categoría actual",
      });
    }
    return Array.from(map.values());
  }, [categories, editingExpense]);

  const uniquePaymentMethods = useMemo(() => {
    const map = new Map<string, string>();
    const raw = [
      ...paymentMethods.map((m: any) => String(m.name || "")),
      ...FALLBACK_PAYMENT_METHODS,
      editingExpense?.payment_method || "",
    ];
    for (const item of raw) {
      const trimmed = item.trim();
      if (trimmed && !map.has(trimmed.toLowerCase())) {
        map.set(trimmed.toLowerCase(), trimmed);
      }
    }
    return Array.from(map.values());
  }, [paymentMethods, editingExpense?.payment_method]);

  const resetForm = () => {
    setAmount("");
    setExpenseDate(format(new Date(), "yyyy-MM-dd"));
    setCategoryId("");
    setProvider("");
    setSelectedSupplierId(null);
    setSupplierFilter("");
    setPaymentMethod(defaultStandalone ? "Transferencia" : "Efectivo");
    setReceiptType("");
    setNotes("");
    setRegisterId(!defaultStandalone && registers.length > 0 ? registers[0].id : "null");
  };

  // 1. Inicializar campos UNA SOLA VEZ al abrir el modal o cambiar el gasto a editar
  useEffect(() => {
    if (!open) return;

    if (editingExpense) {
      setAmount(String(editingExpense.amount ?? ""));
      setExpenseDate(
        (editingExpense.expense_date || format(new Date(), "yyyy-MM-dd")).slice(0, 10)
      );
      setCategoryId(editingExpense.category_id || "");
      setProvider(editingExpense.provider || "");
      setSelectedSupplierId(editingExpense.supplier_id ?? null);
      setSupplierFilter("");
      setPaymentMethod(editingExpense.payment_method || "Efectivo");
      setReceiptType(editingExpense.receipt_type || "");
      setNotes(editingExpense.notes || "");
      setRegisterId(editingExpense.cash_register_id || "null");
      return;
    }

    setAmount("");
    setExpenseDate(format(new Date(), "yyyy-MM-dd"));
    setCategoryId("");
    setProvider("");
    setSelectedSupplierId(null);
    setSupplierFilter("");
    setPaymentMethod(defaultStandalone ? "Transferencia" : "Efectivo");
    setReceiptType("");
    setNotes("");
    setRegisterId("null");
  }, [open, editingExpense, defaultStandalone]);

  // 2. Auto-seleccionar la primera caja abierta al crear (sin borrar lo que el usuario ya escribió)
  useEffect(() => {
    if (!open || editingExpense || defaultStandalone) return;
    if (registers.length > 0 && registerId === "null") {
      setRegisterId(registers[0].id);
    }
  }, [open, editingExpense, defaultStandalone, registers, registerId]);

  const linkedClosedRegisterId =
    editingExpense?.cash_register_id &&
    !registers.some((r: any) => r.id === editingExpense.cash_register_id)
      ? editingExpense.cash_register_id
      : null;

  const saveMutation = useMutation({
    mutationFn: async () => {
      const parsedAmount = parseFloat(amount);
      if (!parsedAmount || parsedAmount <= 0 || !categoryId || !paymentMethod) {
        throw new Error("Por favor completa los campos obligatorios (*) con un importe mayor a 0");
      }

      const nextRegisterId = registerId === "null" ? null : registerId;
      const basePayload = {
        amount: parsedAmount,
        expense_date: expenseDate,
        category_id: categoryId,
        provider: provider.trim() || null,
        payment_method: paymentMethod,
        receipt_type: receiptType || null,
        notes: notes.trim() || null,
        cash_register_id: nextRegisterId,
      };
      const payloadWithSupplier =
        selectedSupplierId !== null
          ? { ...basePayload, supplier_id: selectedSupplierId }
          : basePayload;

      const isMissingSupplierCol = (err: any) => {
        const msg = String(err?.message || "").toLowerCase();
        return (
          (err?.code === "42703" || err?.code === "PGRST204" || msg.includes("column")) &&
          msg.includes("supplier_id")
        );
      };

      if (editingExpense) {
        let { error } = await supabase
          .from("expenses")
          .update(payloadWithSupplier as any)
          .eq("id", editingExpense.id);
        if (error && isMissingSupplierCol(error)) {
          ({ error } = await supabase
            .from("expenses")
            .update(basePayload)
            .eq("id", editingExpense.id));
        }
        if (error) throw error;

        // Sincronizar total_withdrawn en las cajas afectadas (anterior y/o nueva)
        await syncCashRegisterWithdrawn([editingExpense.cash_register_id, nextRegisterId]);
      } else {
        let { error } = await supabase
          .from("expenses")
          .insert(payloadWithSupplier as any);
        if (error && isMissingSupplierCol(error)) {
          ({ error } = await supabase.from("expenses").insert(basePayload));
        }
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["expenses"] });
      queryClient.invalidateQueries({ queryKey: ["profitability-expenses"] });
      queryClient.invalidateQueries({ queryKey: ["cash-registers"] });
      queryClient.invalidateQueries({ queryKey: ["cash-register-expenses"] });
      toast.success(
        isEditing ? "Gasto actualizado exitosamente" : "Gasto registrado exitosamente"
      );
      if (!isEditing) resetForm();
      onSuccess?.();
      onOpenChange(false);
    },
    onError: (err: any) => {
      toast.error(err.message || "Error al guardar el gasto");
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    saveMutation.mutate();
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (!v && !isEditing) resetForm();
        onOpenChange(v);
      }}
    >
      <DialogContent className="sm:max-w-[520px] rounded-2xl">
        <DialogHeader>
          <DialogTitle className="font-headline text-xl">
            {isEditing ? "Editar Gasto" : "Nuevo Gasto"}
          </DialogTitle>
          <DialogDescription>
            {isEditing
              ? "Corrige el monto, categoría, fecha o vinculación a caja de este gasto."
              : "Registra un gasto operativo del negocio o un retiro de caja del turno."}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4 py-2">
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label>Importe ($) *</Label>
              <Input
                type="number"
                min="0"
                step="0.01"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0"
                className="rounded-xl"
              />
            </div>
            <div className="space-y-1.5">
              <Label>Fecha del gasto *</Label>
              <Input
                type="date"
                required
                value={expenseDate}
                onChange={(e) => setExpenseDate(e.target.value)}
                className="rounded-xl"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label>Categoría *</Label>
              <Select value={categoryId} onValueChange={setCategoryId}>
                <SelectTrigger className="rounded-xl">
                  <SelectValue placeholder="Seleccionar" />
                </SelectTrigger>
                <SelectContent>
                  {categoryOptions.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-1">
                <Label>Proveedor</Label>
                {canUseSuppliers && directorySuppliers.length > 0 && (
                  <Popover open={supplierPickerOpen} onOpenChange={setSupplierPickerOpen}>
                    <PopoverTrigger asChild>
                      <button
                        type="button"
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline"
                      >
                        <Building2 className="h-3 w-3" />
                        Elegir del directorio
                        <ChevronsUpDown className="h-3 w-3" />
                      </button>
                    </PopoverTrigger>
                    <PopoverContent className="w-64 p-2" align="end">
                      <Input
                        value={supplierFilter}
                        onChange={(e) => setSupplierFilter(e.target.value)}
                        placeholder="Buscar proveedor..."
                        className="h-8 text-xs mb-2"
                      />
                      <div className="max-h-48 overflow-y-auto space-y-0.5">
                        {filteredDirectorySuppliers.length === 0 ? (
                          <p className="text-xs text-muted-foreground text-center py-3">
                            Sin coincidencias
                          </p>
                        ) : (
                          filteredDirectorySuppliers.map((sup) => (
                            <button
                              key={sup.id}
                              type="button"
                              onClick={() => {
                                setProvider(sup.name);
                                setSelectedSupplierId(sup.id);
                                setSupplierPickerOpen(false);
                                setSupplierFilter("");
                              }}
                              className={cn(
                                "w-full flex items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-xs hover:bg-muted",
                                selectedSupplierId === sup.id && "bg-primary/10 text-primary font-medium"
                              )}
                            >
                              <span className="truncate">{sup.name}</span>
                              {selectedSupplierId === sup.id && (
                                <Check className="h-3.5 w-3.5 shrink-0" />
                              )}
                            </button>
                          ))
                        )}
                      </div>
                    </PopoverContent>
                  </Popover>
                )}
              </div>
              <Input
                type="text"
                value={provider}
                onChange={(e) => {
                  setProvider(e.target.value);
                  setSelectedSupplierId(null);
                }}
                placeholder="Nombre del proveedor"
                className="rounded-xl"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label>Medio de pago *</Label>
              <Select value={paymentMethod} onValueChange={setPaymentMethod}>
                <SelectTrigger className="rounded-xl">
                  <SelectValue placeholder="Seleccionar" />
                </SelectTrigger>
                <SelectContent>
                  {uniquePaymentMethods.map((m) => (
                    <SelectItem key={m} value={m}>
                      {m}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Tipo de comprobante</Label>
              <Select
                value={receiptType || "__none__"}
                onValueChange={(v) => setReceiptType(v === "__none__" ? "" : v)}
              >
                <SelectTrigger className="rounded-xl">
                  <SelectValue placeholder="Opcional" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">Ninguno</SelectItem>
                  <SelectItem value="Factura">Factura</SelectItem>
                  <SelectItem value="Recibo">Recibo</SelectItem>
                  <SelectItem value="Boleta">Boleta</SelectItem>
                  <SelectItem value="Ticket">Ticket</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>Descontar de Caja *</Label>
            <Select value={registerId} onValueChange={setRegisterId}>
              <SelectTrigger className="rounded-xl">
                <SelectValue placeholder="Seleccionar caja" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="null">
                  Ninguna (Gasto independiente / Banco)
                </SelectItem>
                {linkedClosedRegisterId && (
                  <SelectItem value={linkedClosedRegisterId}>
                    Caja anterior ({linkedClosedRegisterId.slice(0, 8)})
                  </SelectItem>
                )}
                {registers.map((r: any) => (
                  <SelectItem key={r.id} value={r.id}>
                    Caja {format(new Date(r.opened_at), "dd/MM HH:mm")} (Abierta)
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-[11px] text-muted-foreground">
              Si seleccionas una caja abierta, este gasto se restará del efectivo esperado al cerrar el arqueo.
            </p>
          </div>

          <div className="space-y-1.5">
            <Label>Comentario</Label>
            <Textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Detalles adicionales del gasto..."
              rows={2}
              className="rounded-xl"
            />
          </div>

          <DialogFooter className="pt-2 gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={saveMutation.isPending}
              className="rounded-xl"
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              disabled={saveMutation.isPending}
              className="rounded-xl gap-2"
            >
              {saveMutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
              {isEditing ? "Guardar Cambios" : "Guardar Gasto"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
