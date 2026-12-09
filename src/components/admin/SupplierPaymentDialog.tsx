import { useEffect, useState } from "react";
import { Banknote, Building, Copy, Loader2, Wallet } from "lucide-react";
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
import { useRecordSupplierPayment } from "@/hooks/useSuppliers";
import { computeInvoicePending, getTodayColombiaIso } from "@/lib/supplierUtils";
import { copyToClipboard } from "@/lib/utils";
import type {
  Supplier,
  SupplierInvoice,
  SupplierPaymentOrigin,
} from "@/types/database";
import { toast } from "sonner";

interface SupplierPaymentDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  invoice: SupplierInvoice | null;
  supplier: Supplier | null;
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

export function SupplierPaymentDialog({
  open,
  onOpenChange,
  invoice,
  supplier,
}: SupplierPaymentDialogProps) {
  const recordPayment = useRecordSupplierPayment();

  const pending = invoice ? computeInvoicePending(invoice) : 0;

  const [amount, setAmount] = useState("");
  const [paymentDate, setPaymentDate] = useState(getTodayColombiaIso());
  const [paymentMethod, setPaymentMethod] = useState("Transferencia");
  const [origin, setOrigin] = useState<SupplierPaymentOrigin>("banco");
  const [notes, setNotes] = useState("");

  useEffect(() => {
    if (!open || !invoice) return;
    const currentPending = computeInvoicePending(invoice);
    setAmount(currentPending > 0 ? String(Math.round(currentPending)) : "");
    setPaymentDate(getTodayColombiaIso());
    setPaymentMethod("Transferencia");
    setOrigin("banco");
    setNotes("");
  }, [open, invoice]);

  const handleMethodChange = (nextMethod: string) => {
    setPaymentMethod(nextMethod);
    if (nextMethod === "Efectivo") {
      setOrigin("caja");
    } else {
      setOrigin("banco");
    }
  };

  const handleCopyBank = async () => {
    if (!supplier?.payment_details) return;
    const ok = await copyToClipboard(supplier.payment_details);
    if (ok) toast.success("Datos bancarios copiados");
  };

  const parsedAmount = Number(amount || 0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!invoice || !supplier) return;
    if (!parsedAmount || parsedAmount <= 0) {
      toast.error("Ingresa un monto válido mayor a $0.");
      return;
    }

    try {
      await recordPayment.mutateAsync({
        invoice,
        supplierName: supplier.name,
        amount: parsedAmount,
        payment_date: paymentDate,
        payment_method: paymentMethod,
        origin,
        notes: notes.trim() || null,
      });
      toast.success(
        origin === "caja"
          ? "Pago registrado y descontado de la caja abierta"
          : "Pago registrado en Cuentas por Pagar"
      );
      onOpenChange(false);
    } catch (err: any) {
      toast.error(err?.message || "No se pudo registrar el pago.");
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Banknote className="h-5 w-5 text-emerald-600" />
            Registrar pago o abono a proveedor
          </DialogTitle>
          <DialogDescription>
            {supplier?.name || "Proveedor"}
            {invoice?.invoice_number ? ` · Factura #${invoice.invoice_number}` : ""}
          </DialogDescription>
        </DialogHeader>

        {invoice && (
          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Resumen de la factura */}
            <div className="grid grid-cols-3 gap-2 rounded-lg border bg-muted/30 p-3 text-center">
              <div>
                <p className="text-[11px] uppercase tracking-wide text-muted-foreground">Total</p>
                <p className="text-sm font-semibold">{formatCop(invoice.total_amount)}</p>
              </div>
              <div>
                <p className="text-[11px] uppercase tracking-wide text-muted-foreground">Abonado</p>
                <p className="text-sm font-semibold text-emerald-600">
                  {formatCop(invoice.paid_amount)}
                </p>
              </div>
              <div>
                <p className="text-[11px] uppercase tracking-wide text-muted-foreground">Saldo</p>
                <p className="text-sm font-bold text-destructive">{formatCop(pending)}</p>
              </div>
            </div>

            {supplier?.payment_details && (
              <div className="flex items-start justify-between gap-2 rounded-lg border bg-background p-2.5 text-xs">
                <div className="min-w-0">
                  <p className="font-semibold text-muted-foreground">Cuenta del proveedor</p>
                  <p className="mt-0.5 whitespace-pre-wrap break-words text-foreground">
                    {supplier.payment_details}
                  </p>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="h-7 shrink-0 px-2"
                  onClick={handleCopyBank}
                >
                  <Copy className="h-3.5 w-3.5 mr-1" />
                  Copiar
                </Button>
              </div>
            )}

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <Label htmlFor="pay-amount">Monto a pagar (COP) *</Label>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => setAmount(String(Math.round(pending / 2)))}
                    className="text-[11px] px-2 py-0.5 rounded-full border bg-background hover:bg-muted text-muted-foreground"
                  >
                    50%
                  </button>
                  <button
                    type="button"
                    onClick={() => setAmount(String(Math.round(pending)))}
                    className="text-[11px] px-2 py-0.5 rounded-full border border-primary/40 bg-primary/10 hover:bg-primary/15 text-primary font-medium"
                  >
                    Saldo completo
                  </button>
                </div>
              </div>
              <Input
                id="pay-amount"
                type="number"
                min={1}
                max={Math.ceil(pending)}
                step="any"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                required
              />
              {parsedAmount > 0 && (
                <p className="text-xs text-muted-foreground">
                  Saldo restante después de este pago:{" "}
                  <strong className="text-foreground">
                    {formatCop(Math.max(0, pending - parsedAmount))}
                  </strong>
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="pay-date">Fecha del pago *</Label>
                <Input
                  id="pay-date"
                  type="date"
                  value={paymentDate}
                  onChange={(e) => setPaymentDate(e.target.value)}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="pay-method">Medio de pago</Label>
                <Select value={paymentMethod} onValueChange={handleMethodChange}>
                  <SelectTrigger id="pay-method">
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
            </div>

            {/* Origen del dinero */}
            <div className="space-y-2">
              <Label>¿De dónde salió el dinero?</Label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setOrigin("banco")}
                  className={`flex flex-col items-start gap-1 rounded-lg border p-3 text-left transition-all ${
                    origin === "banco"
                      ? "border-primary bg-primary/5 ring-1 ring-primary"
                      : "border-border hover:bg-muted/40"
                  }`}
                >
                  <span className="flex items-center gap-1.5 text-sm font-semibold">
                    <Building className="h-4 w-4 text-primary" />
                    Banco / Independiente
                  </span>
                  <span className="text-[11px] leading-snug text-muted-foreground">
                    Transferencia, Nequi o fondo propio. No modifica el efectivo de la caja.
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setOrigin("caja")}
                  className={`flex flex-col items-start gap-1 rounded-lg border p-3 text-left transition-all ${
                    origin === "caja"
                      ? "border-primary bg-primary/5 ring-1 ring-primary"
                      : "border-border hover:bg-muted/40"
                  }`}
                >
                  <span className="flex items-center gap-1.5 text-sm font-semibold">
                    <Wallet className="h-4 w-4 text-emerald-600" />
                    Efectivo de Caja Abierta
                  </span>
                  <span className="text-[11px] leading-snug text-muted-foreground">
                    Descuenta de la caja actual y crea el egreso automático para el arqueo.
                  </span>
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="pay-notes">Comprobante / nota</Label>
              <Textarea
                id="pay-notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Ej. Comprobante Nequi #88219 o recibido por Carlos"
                rows={2}
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
                disabled={recordPayment.isPending}
              >
                Cancelar
              </Button>
              <Button type="submit" disabled={recordPayment.isPending}>
                {recordPayment.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                Confirmar pago
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
