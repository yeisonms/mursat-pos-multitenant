import { useEffect, useMemo, useState } from "react";
import { CalendarClock, FileText, Info, Loader2 } from "lucide-react";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useCreateSupplierInvoice } from "@/hooks/useSuppliers";
import { computeDueDate, getTodayColombiaIso } from "@/lib/supplierUtils";
import type { Supplier } from "@/types/database";
import { toast } from "sonner";

interface SupplierInvoiceDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  suppliers: Supplier[];
  defaultSupplierId?: string | null;
}

function formatCop(value: number): string {
  return `$${Math.round(Number(value || 0)).toLocaleString("es-CO")}`;
}

export function SupplierInvoiceDialog({
  open,
  onOpenChange,
  suppliers,
  defaultSupplierId,
}: SupplierInvoiceDialogProps) {
  const createInvoice = useCreateSupplierInvoice();

  const [supplierId, setSupplierId] = useState("");
  const [invoiceNumber, setInvoiceNumber] = useState("");
  const [issueDate, setIssueDate] = useState(getTodayColombiaIso());
  const [dueDate, setDueDate] = useState(getTodayColombiaIso());
  const [dueDateTouched, setDueDateTouched] = useState(false);
  const [totalAmount, setTotalAmount] = useState("");
  const [notes, setNotes] = useState("");

  const activeSuppliers = useMemo(
    () => suppliers.filter((s) => s.is_active !== false),
    [suppliers]
  );

  const selectedSupplier = useMemo(
    () => suppliers.find((s) => s.id === supplierId) ?? null,
    [suppliers, supplierId]
  );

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

    setSupplierId(initialId);
    setInvoiceNumber("");
    setIssueDate(today);
    setDueDate(computeDueDate(today, initialDays));
    setDueDateTouched(false);
    setTotalAmount("");
    setNotes("");
  }, [open, defaultSupplierId, suppliers, activeSuppliers]);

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

  const parsedAmount = Number(totalAmount || 0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supplierId) {
      toast.error("Selecciona un proveedor.");
      return;
    }
    if (!parsedAmount || parsedAmount <= 0) {
      toast.error("Ingresa un valor válido mayor a $0.");
      return;
    }
    if (!issueDate || !dueDate) {
      toast.error("Verifica las fechas de compra y vencimiento.");
      return;
    }

    try {
      await createInvoice.mutateAsync({
        supplier_id: supplierId,
        invoice_number: invoiceNumber.trim() || null,
        issue_date: issueDate,
        due_date: dueDate,
        total_amount: parsedAmount,
        notes: notes.trim() || null,
      });
      toast.success("Factura registrada en Cuentas por Pagar");
      onOpenChange(false);
    } catch (err: any) {
      toast.error(err?.message || "No se pudo registrar la factura.");
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileText className="h-5 w-5 text-primary" />
            Registrar factura o cuenta por pagar
          </DialogTitle>
          <DialogDescription>
            Lleva control exacto de cuánto debes a cada proveedor y en qué fecha vence.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="inv-supplier">Proveedor *</Label>
            <Select value={supplierId} onValueChange={handleSupplierChange}>
              <SelectTrigger id="inv-supplier">
                <SelectValue placeholder="Selecciona un proveedor..." />
              </SelectTrigger>
              <SelectContent>
                {suppliers.map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.name}
                    {s.credit_days > 0 ? ` (${s.credit_days} días)` : " (Contado)"}
                    {s.is_active === false ? " · Inactivo" : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="inv-number">N° de factura / remisión</Label>
              <Input
                id="inv-number"
                value={invoiceNumber}
                onChange={(e) => setInvoiceNumber(e.target.value)}
                placeholder="Ej. FE-10482 o Remisión 14"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="inv-total">Valor total (COP) *</Label>
              <Input
                id="inv-total"
                type="number"
                min={1}
                step="any"
                value={totalAmount}
                onChange={(e) => setTotalAmount(e.target.value)}
                placeholder="Ej. 450000"
                required
              />
              {parsedAmount > 0 && (
                <p className="text-xs font-medium text-primary">{formatCop(parsedAmount)}</p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="inv-issue-date">Fecha de compra *</Label>
              <Input
                id="inv-issue-date"
                type="date"
                value={issueDate}
                onChange={(e) => handleIssueDateChange(e.target.value)}
                required
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <Label htmlFor="inv-due-date">Fecha de vencimiento *</Label>
                {selectedSupplier && (
                  <button
                    type="button"
                    onClick={handleRecalculateDueDate}
                    className="text-[11px] text-primary hover:underline flex items-center gap-1"
                  >
                    <CalendarClock className="h-3 w-3" />
                    +{selectedSupplier.credit_days}d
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

          <div className="space-y-1.5">
            <Label htmlFor="inv-notes">Detalle / mercancía recibida</Label>
            <Textarea
              id="inv-notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ej. 20 lociones surtidas + 12 pares de sandalias talla 36-39"
              rows={2}
            />
          </div>

          <div className="flex items-start gap-2 rounded-lg border border-blue-200 bg-blue-50/70 p-3 text-xs text-blue-900 dark:border-blue-900/50 dark:bg-blue-950/30 dark:text-blue-200">
            <Info className="h-4 w-4 shrink-0 mt-0.5" />
            <p>
              Registrar la factura suma la obligación a <strong>Cuentas por Pagar</strong>. No afecta el efectivo de la caja hasta que registres un abono o pago.
            </p>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={createInvoice.isPending}
            >
              Cancelar
            </Button>
            <Button type="submit" disabled={createInvoice.isPending || suppliers.length === 0}>
              {createInvoice.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              Guardar factura
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
