import { useState, useEffect, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { calculateCashChange, type PaymentSplitEntry } from "@/lib/printableSummary";
import { getReceiptPaperWidth } from "@/lib/printService";
import { classifyPaymentMethod } from "@/lib/deliveryUtils";
import { CustomerCombobox, type CustomerSelection } from "@/components/restaurant/CustomerCombobox";
import { useCustomerCreditBalance } from "@/hooks/useCredits";
import type { Customer, PrinterPaperWidth } from "@/types/database";
import { Loader2, Printer, Banknote, Percent, Split, BookOpenCheck, Phone, AlertCircle } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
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
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerFooter,
} from "@/components/ui/drawer";
import { Button } from "@/components/ui/button";
import { useIsMobile } from "@/hooks/use-mobile";

export interface CheckoutConfirmData {
  tipAmount: number;
  paymentMethod: string;
  grandTotal: number;
  discountAmount?: number;
  discountLabel?: string;
  netSubtotal?: number;
  paymentSplits?: PaymentSplitEntry[];
  cashReceived?: number;
  changeAmount?: number;
  printReceipt?: boolean;
  creditAmount?: number;
  creditCustomer?: Customer | null;
  creditNotes?: string;
}

export function computeCheckoutTotals(params: {
  subtotal: number;
  discountType: "percent" | "amount";
  discountValue: number;
  tipAmount: number;
}): {
  subtotal: number;
  discountAmount: number;
  netSubtotal: number;
  grandTotal: number;
} {
  const subtotal = Math.max(0, Math.round(Number(params.subtotal || 0)));
  const rawVal = Math.max(0, Number(params.discountValue || 0));
  const discountAmount =
    params.discountType === "percent"
      ? Math.round((subtotal * Math.min(100, rawVal)) / 100)
      : Math.min(subtotal, Math.round(rawVal));
  const netSubtotal = Math.max(0, subtotal - discountAmount);
  const tip = Math.max(0, Math.round(Number(params.tipAmount || 0)));
  return {
    subtotal,
    discountAmount,
    netSubtotal,
    grandTotal: netSubtotal + tip,
  };
}

export function buildPaymentSplits(params: {
  grandTotal: number;
  isSplit: boolean;
  primaryMethod: string;
  primaryAmount: number;
  secondaryMethod?: string;
}): {
  splits: PaymentSplitEntry[];
  summaryLabel: string;
  isValid: boolean;
} {
  const total = Math.max(0, Math.round(Number(params.grandTotal || 0)));
  if (!params.isSplit) {
    return {
      splits: params.primaryMethod ? [{ method: params.primaryMethod, amount: total }] : [],
      summaryLabel: params.primaryMethod,
      isValid: Boolean(params.primaryMethod),
    };
  }

  const p1 = Math.max(0, Math.round(Number(params.primaryAmount || 0)));
  const p2 = Math.max(0, total - p1);
  const sec = params.secondaryMethod || "";
  const isValid = Boolean(
    params.primaryMethod &&
      sec &&
      params.primaryMethod !== sec &&
      p1 > 0 &&
      p2 > 0 &&
      p1 + p2 === total
  );

  return {
    splits: isValid
      ? [
          { method: params.primaryMethod, amount: p1 },
          { method: sec, amount: p2 },
        ]
      : [],
    summaryLabel: isValid ? `Mixto (${params.primaryMethod} + ${sec})` : params.primaryMethod,
    isValid,
  };
}

interface CheckoutDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  subtitle?: string;
  consumedTotal: number;
  closing: boolean;
  /** Porcentaje de propina sugerida (ej: 2 para 2%). Si no se pasa se usa 0. */
  tipRate?: number;
  /** Muestra switch para imprimir recibo al confirmar (por defecto true). */
  showPrintOption?: boolean;
  /** Estado inicial del switch de imprimir recibo (por defecto false, o true en modo retail). */
  defaultPrintReceipt?: boolean;
  /** Ocultar bloque de propina cuando no aplica (ej. retail sin mesas/servicio). */
  hideTipSection?: boolean;
  /** Cliente ya vinculado al pedido (si existe) para precargarlo cuando se cobra a Crédito */
  initialCustomerId?: string | null;
  /** Nombre escrito/asociado al pedido cuando aún no hay customer_id, para sugerirlo al registrar */
  initialCustomerName?: string | null;
  onConfirm: (data: CheckoutConfirmData) => void;
}

const QUICK_BILLS = [10000, 20000, 50000, 100000];
const QUICK_DISCOUNTS = [5, 10, 15, 20];

export function CheckoutDialog({
  open,
  onOpenChange,
  title,
  subtitle,
  consumedTotal,
  closing,
  tipRate = 0,
  showPrintOption = true,
  defaultPrintReceipt = false,
  hideTipSection = false,
  initialCustomerId,
  initialCustomerName,
  onConfirm,
}: CheckoutDialogProps) {
  const { tenantId, tenant, hasModule } = useAuth();
  const [paperWidth, setPaperWidth] = useState<PrinterPaperWidth>(() =>
    getReceiptPaperWidth(tenantId, tenant?.settings)
  );

  useEffect(() => {
    setPaperWidth(getReceiptPaperWidth(tenantId, tenant?.settings));
  }, [tenantId, tenant?.settings]);

  useEffect(() => {
    const onPaperWidthChanged = (e: Event) => {
      const next = (e as CustomEvent<PrinterPaperWidth>).detail;
      if (next === "58mm" || next === "80mm") setPaperWidth(next);
    };
    window.addEventListener("muvendi_paper_width_changed", onPaperWidthChanged);
    return () => window.removeEventListener("muvendi_paper_width_changed", onPaperWidthChanged);
  }, []);
  const creditsEnabled = !hasModule || hasModule("usa_creditos");

  const { data: rawMethods = [], isLoading: isLoadingMethods } = useQuery({
    queryKey: ["active-payment-methods", tenantId ?? "none"],
    queryFn: async () => {
      let query = supabase
        .from("payment_methods")
        .select("*")
        .eq("is_active", true)
        .order("created_at", { ascending: true });
      if (tenantId) {
        query = query.eq("tenant_id", tenantId);
      }
      const { data, error } = await query;
      if (error) throw error;
      return data as { id: string; name: string }[];
    },
    enabled: open,
  });

  // Si el módulo usa_creditos está apagado, ocultar métodos categoría "credito";
  // si está encendido y aún no existía fila "Crédito", exponerlo automáticamente.
  const methods = useMemo(() => {
    if (!creditsEnabled) {
      return rawMethods.filter((m) => classifyPaymentMethod(m.name) !== "credito");
    }
    const hasCreditRow = rawMethods.some((m) => classifyPaymentMethod(m.name) === "credito");
    if (hasCreditRow || rawMethods.length === 0) return rawMethods;
    return [...rawMethods, { id: "builtin-credito", name: "Crédito" }];
  }, [rawMethods, creditsEnabled]);

  const [paymentMethod, setPaymentMethod] = useState("");
  const [splitEnabled, setSplitEnabled] = useState(false);
  const [secondaryMethod, setSecondaryMethod] = useState("");
  const [primarySplitInput, setPrimarySplitInput] = useState("");

  const [discountEnabled, setDiscountEnabled] = useState(false);
  const [discountType, setDiscountType] = useState<"percent" | "amount">("percent");
  const [discountInput, setDiscountInput] = useState("");

  const [paidWith, setPaidWith] = useState("");
  const [tipInput, setTipInput] = useState("");
  const [tipEnabled, setTipEnabled] = useState(false);
  const [tipInitialized, setTipInitialized] = useState(false);
  const [printReceipt, setPrintReceipt] = useState(defaultPrintReceipt);
  const [creditCustomerSel, setCreditCustomerSel] = useState<CustomerSelection>({
    customer: null,
    displayName: "",
  });
  const [creditNotes, setCreditNotes] = useState("");
  const isMobile = useIsMobile();

  const { data: initialCustomer } = useQuery<Customer | null>({
    queryKey: ["customer-by-id", tenantId ?? "none", initialCustomerId],
    enabled: open && !!initialCustomerId && !!tenantId,
    queryFn: async () => {
      if (!initialCustomerId) return null;
      let q = supabase.from("customers").select("*").eq("id", initialCustomerId);
      if (tenantId) q = q.eq("tenant_id", tenantId);
      const { data, error } = await q.maybeSingle();
      if (error) return null;
      return data as Customer | null;
    },
  });

  const { data: existingDebtBalance = 0 } = useCustomerCreditBalance(
    creditCustomerSel.customer?.id
  );

  const suggestedTip = Math.round(consumedTotal * (tipRate / 100));

  useEffect(() => {
    if (open) {
      setPaidWith("");
      setTipInitialized(false);
      setTipEnabled(false);
      setTipInput("");
      setDiscountEnabled(false);
      setDiscountType("percent");
      setDiscountInput("");
      setSplitEnabled(false);
      setPrimarySplitInput("");
      setPrintReceipt(defaultPrintReceipt);
      setCreditCustomerSel({ customer: null, displayName: "" });
      setCreditNotes("");
    }
  }, [open, defaultPrintReceipt]);

  useEffect(() => {
    if (open && initialCustomer && !creditCustomerSel.customer) {
      setCreditCustomerSel({
        customer: initialCustomer,
        displayName: initialCustomer.name,
      });
    }
  }, [open, initialCustomer, creditCustomerSel.customer]);

  useEffect(() => {
    if (open && methods.length > 0) {
      if (!paymentMethod) {
        setPaymentMethod(methods[0].name);
      }
      if (!secondaryMethod && methods.length > 1) {
        const alt = methods.find((m) => m.name !== (paymentMethod || methods[0].name));
        if (alt) setSecondaryMethod(alt.name);
      }
    }
  }, [open, methods, paymentMethod, secondaryMethod]);

  useEffect(() => {
    if (open && !tipInitialized && tipRate > 0 && consumedTotal > 0) {
      const calculated = Math.round(consumedTotal * (tipRate / 100));
      setTipInitialized(true);
      setTipEnabled(false);
      setTipInput(String(calculated));
    }
  }, [open, tipRate, consumedTotal, tipInitialized]);

  const rawTipAmount = !hideTipSection && tipEnabled ? Math.max(0, parseFloat(tipInput) || 0) : 0;
  const { discountAmount, netSubtotal, grandTotal } = computeCheckoutTotals({
    subtotal: consumedTotal,
    discountType,
    discountValue: discountEnabled ? parseFloat(discountInput) || 0 : 0,
    tipAmount: rawTipAmount,
  });

  const discountLabel =
    discountEnabled && discountAmount > 0
      ? discountType === "percent"
        ? `${Math.min(100, parseFloat(discountInput) || 0)}%`
        : `$${discountAmount.toLocaleString("es-CO")}`
      : undefined;

  const parsedPrimarySplit =
    primarySplitInput === "" ? Math.round(grandTotal / 2) : Math.max(0, parseFloat(primarySplitInput) || 0);
  const secondarySplitAmount = Math.max(0, grandTotal - parsedPrimarySplit);

  const splitResult = buildPaymentSplits({
    grandTotal,
    isSplit: splitEnabled && methods.length >= 2,
    primaryMethod: paymentMethod,
    primaryAmount: parsedPrimarySplit,
    secondaryMethod,
  });

  // Calcular efectivo a recibir (total completo si es pago único en efectivo, o la porción en efectivo si es pago mixto)
  const cashSplitEntry = splitResult.splits.find((s) =>
    s.method.toLowerCase().includes("efectivo")
  );
  const isCashInvolved = Boolean(cashSplitEntry);
  const cashDueAmount = cashSplitEntry ? cashSplitEntry.amount : 0;

  const { received: effectivePaid, change, isSufficient } = calculateCashChange(
    cashDueAmount,
    paidWith === "" ? null : parseFloat(paidWith)
  );

  const creditAmount = useMemo(() => {
    return splitResult.splits
      .filter((s) => classifyPaymentMethod(s.method) === "credito")
      .reduce((acc, s) => acc + Math.max(0, Number(s.amount || 0)), 0);
  }, [splitResult.splits]);

  const requiresCreditCustomer = creditAmount > 0;
  const hasValidCreditCustomer = !requiresCreditCustomer || Boolean(creditCustomerSel.customer);

  const canSubmit =
    splitResult.isValid && (!isCashInvolved || isSufficient) && hasValidCreditCustomer;

  const handleConfirmClick = () => {
    onConfirm({
      tipAmount: rawTipAmount,
      paymentMethod: splitResult.summaryLabel,
      grandTotal,
      discountAmount: discountAmount > 0 ? discountAmount : 0,
      discountLabel,
      netSubtotal,
      paymentSplits: splitResult.splits,
      cashReceived: isCashInvolved ? effectivePaid : undefined,
      changeAmount: isCashInvolved ? Math.max(0, change) : undefined,
      printReceipt: showPrintOption ? printReceipt : false,
      creditAmount,
      creditCustomer: requiresCreditCustomer ? creditCustomerSel.customer : null,
      creditNotes: creditNotes.trim(),
    });
  };

  const checkoutContent = (
    <div className="space-y-3.5">
      {/* Payment method tiles */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <p className="text-sm font-medium text-muted-foreground">
            {splitEnabled ? "Medio de pago #1" : "Selecciona el medio de pago"}
          </p>
          {methods.length >= 2 && (
            <button
              type="button"
              onClick={() => {
                const next = !splitEnabled;
                setSplitEnabled(next);
                setPaidWith("");
                if (next) {
                  setPrimarySplitInput(String(Math.round(grandTotal / 2)));
                  const alt = methods.find((m) => m.name !== paymentMethod);
                  if (alt) setSecondaryMethod(alt.name);
                }
              }}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors ${
                splitEnabled
                  ? "bg-primary text-primary-foreground border-primary"
                  : "bg-secondary/60 text-muted-foreground border-border hover:text-foreground"
              }`}
            >
              <Split className="h-3 w-3" />
              Pago Mixto
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2">
          {isLoadingMethods ? (
            <div className="col-span-2 flex justify-center py-4">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : methods.length === 0 ? (
            <div className="col-span-2 text-sm text-muted-foreground text-center py-2">
              No hay métodos de pago configurados.
            </div>
          ) : (
            methods.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  setPaymentMethod(m.name);
                  setPaidWith("");
                  if (splitEnabled && secondaryMethod === m.name) {
                    const alt = methods.find((x) => x.name !== m.name);
                    if (alt) setSecondaryMethod(alt.name);
                  }
                }}
                className={`flex flex-col items-start justify-center px-3 py-2.5 rounded-xl border-2 transition-all min-h-[48px] ${
                  paymentMethod === m.name
                    ? "border-primary bg-primary/5 shadow-sm"
                    : "border-border bg-card hover:border-muted-foreground/30"
                }`}
              >
                <span className="text-sm font-semibold capitalize">{m.name}</span>
              </button>
            ))
          )}
        </div>
      </div>

      {/* Pago Mixto: Monto #1 + Medio #2 */}
      {splitEnabled && methods.length >= 2 && (
        <div className="rounded-xl border border-primary/30 bg-primary/5 p-3 space-y-2.5">
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <Label className="text-[11px] font-semibold capitalize">
                Monto {paymentMethod || "Medio 1"} ($)
              </Label>
              <Input
                type="number"
                min={1}
                max={Math.max(1, grandTotal - 1)}
                value={primarySplitInput}
                onChange={(e) => {
                  setPrimarySplitInput(e.target.value);
                  setPaidWith("");
                }}
                className="mt-1 h-9 text-sm font-bold bg-background"
              />
            </div>
            <div>
              <Label className="text-[11px] font-semibold">Medio de pago #2</Label>
              <Select
                value={secondaryMethod}
                onValueChange={(v) => {
                  setSecondaryMethod(v);
                  setPaidWith("");
                }}
              >
                <SelectTrigger className="mt-1 h-9 text-xs bg-background capitalize">
                  <SelectValue placeholder="Elegir medio..." />
                </SelectTrigger>
                <SelectContent>
                  {methods
                    .filter((m) => m.name !== paymentMethod)
                    .map((m) => (
                      <SelectItem key={m.id} value={m.name} className="capitalize">
                        {m.name}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="flex items-center justify-between text-xs pt-0.5">
            <span className="text-muted-foreground">
              Saldo restante en <strong className="capitalize text-foreground">{secondaryMethod || "—"}</strong>:
            </span>
            <span
              className={`font-bold ${
                secondarySplitAmount > 0 && parsedPrimarySplit > 0
                  ? "text-primary"
                  : "text-destructive"
              }`}
            >
              ${secondarySplitAmount.toLocaleString("es-CO")}
            </span>
          </div>
          {!splitResult.isValid && (
            <p className="text-[11px] text-destructive font-medium">
              Ambos montos deben ser mayores a $0 y sumar exactamente ${grandTotal.toLocaleString("es-CO")}.
            </p>
          )}
        </div>
      )}

      {/* Cash Calculator + Quick Bill Buttons */}
      {isCashInvolved && (
        <div className="space-y-2 rounded-xl border border-border bg-secondary/20 p-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="text-xs font-semibold flex items-center gap-1">
                <Banknote className="h-3.5 w-3.5 text-primary" />
                {splitEnabled ? "Efectivo recibido (parte 1/2)" : "Efectivo recibido"}
              </Label>
              <Input
                type="number"
                min={0}
                value={paidWith}
                onChange={(e) => setPaidWith(e.target.value)}
                placeholder={String(cashDueAmount)}
                className="mt-1 h-10 text-base font-bold bg-background"
              />
            </div>
            <div>
              <Label className="text-xs font-semibold">Cambio / Devuelta</Label>
              <p
                className={`text-2xl font-extrabold mt-1 ${
                  paidWith === ""
                    ? "text-muted-foreground"
                    : change >= 0
                    ? "text-emerald-600"
                    : "text-destructive"
                }`}
              >
                ${" "}
                {change >= 0
                  ? change.toLocaleString("es-CO", { minimumFractionDigits: 0 })
                  : `-${Math.abs(change).toLocaleString("es-CO")}`}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5 pt-0.5">
            <button
              type="button"
              onClick={() => setPaidWith(String(cashDueAmount))}
              className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-background border border-border hover:border-primary hover:text-primary transition-colors"
            >
              Exacto (${cashDueAmount.toLocaleString("es-CO")})
            </button>
            {QUICK_BILLS.filter((b) => b >= cashDueAmount).map((bill) => (
              <button
                key={bill}
                type="button"
                onClick={() => setPaidWith(String(bill))}
                className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-background border border-border hover:border-primary hover:text-primary transition-colors"
              >
                ${bill.toLocaleString("es-CO")}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Bloque de Cliente Obligatorio cuando se cobra a Crédito / Fiado */}
      {requiresCreditCustomer && (
        <div className="space-y-2.5 rounded-xl border-2 border-amber-300 bg-amber-50/70 p-3">
          <div className="flex items-center justify-between gap-2">
            <Label className="text-xs font-bold uppercase tracking-wide text-amber-900 flex items-center gap-1.5">
              <BookOpenCheck className="h-4 w-4 text-amber-700" />
              Cuenta de Crédito (Cliente Obligatorio) *
            </Label>
            <span className="text-xs font-bold text-amber-900 tabular-nums">
              Fiado: ${creditAmount.toLocaleString("es-CO")}
            </span>
          </div>

          <CustomerCombobox
            value={creditCustomerSel}
            onChange={setCreditCustomerSel}
            allowUnregistered={false}
            placeholder="Buscar o crear cliente..."
            defaultSearch={
              initialCustomerName?.trim() &&
              !["cliente mostrador", "venta directa de mostrador"].includes(
                initialCustomerName.trim().toLowerCase()
              )
                ? initialCustomerName.trim()
                : undefined
            }
          />

          {creditCustomerSel.customer ? (
            <div className="rounded-lg bg-white/90 border border-amber-200 px-3 py-2 text-xs space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground flex items-center gap-1">
                  <Phone className="h-3 w-3" />
                  Teléfono:
                </span>
                {creditCustomerSel.customer.phone ? (
                  <span className="font-semibold text-foreground">
                    {creditCustomerSel.customer.phone}
                  </span>
                ) : (
                  <span className="text-amber-700 font-medium">
                    Sin teléfono (usa el lápiz ✏️ para agregarlo)
                  </span>
                )}
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground">Saldo actual en cartera:</span>
                <span className="font-semibold tabular-nums">
                  ${Math.max(0, existingDebtBalance).toLocaleString("es-CO")}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 border-t border-amber-100 pt-1">
                <span className="font-semibold text-amber-950">Nuevo saldo total:</span>
                <span className="font-bold text-amber-900 tabular-nums">
                  ${Math.max(0, existingDebtBalance + creditAmount).toLocaleString("es-CO")}
                </span>
              </div>
            </div>
          ) : (
            <p className="text-[11px] text-amber-900 flex items-center gap-1.5 font-medium">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" />
              Busca el cliente por nombre o teléfono (o créalo aquí) para poder cobrar a crédito.
            </p>
          )}

          <div>
            <Label className="text-[11px] text-amber-900 font-medium">
              Nota del crédito (opcional)
            </Label>
            <Input
              value={creditNotes}
              onChange={(e) => setCreditNotes(e.target.value)}
              placeholder="Ej: Paga el viernes, abona quincena..."
              className="mt-1 h-9 bg-white text-xs"
            />
          </div>
        </div>
      )}

      {/* Descuento rápido (% o $) */}
      <div className="space-y-2 rounded-xl border border-border px-3 py-2.5 bg-muted/20">
        <div className="flex items-center justify-between">
          <Label className="text-xs font-semibold flex items-center gap-1.5">
            <Percent className="h-3.5 w-3.5 text-primary" />
            Aplicar Descuento
          </Label>
          <Switch
            checked={discountEnabled}
            onCheckedChange={(v) => {
              setDiscountEnabled(v);
              if (!v) setDiscountInput("");
            }}
          />
        </div>

        {discountEnabled && (
          <div className="space-y-2 pt-1">
            <div className="flex items-center gap-2">
              <div className="inline-flex rounded-lg border border-border bg-background p-0.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setDiscountType("percent");
                    setDiscountInput("");
                  }}
                  className={`px-2.5 py-1 rounded-md text-xs font-bold transition-colors ${
                    discountType === "percent"
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  %
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDiscountType("amount");
                    setDiscountInput("");
                  }}
                  className={`px-2.5 py-1 rounded-md text-xs font-bold transition-colors ${
                    discountType === "amount"
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  $
                </button>
              </div>
              <Input
                type="number"
                min={0}
                max={discountType === "percent" ? 100 : consumedTotal}
                value={discountInput}
                onChange={(e) => setDiscountInput(e.target.value)}
                placeholder={discountType === "percent" ? "Ej: 10" : "Ej: 5000"}
                className="h-9 text-sm bg-background"
              />
            </div>

            {discountType === "percent" && (
              <div className="flex flex-wrap gap-1.5">
                {QUICK_DISCOUNTS.map((pct) => (
                  <button
                    key={pct}
                    type="button"
                    onClick={() => setDiscountInput(String(pct))}
                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold border transition-colors ${
                      discountInput === String(pct)
                        ? "bg-primary text-primary-foreground border-primary"
                        : "bg-background text-muted-foreground border-border hover:border-primary"
                    }`}
                  >
                    {pct}%
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Tip section */}
      {!hideTipSection && (
        <div className="space-y-2 rounded-xl border border-border p-3 bg-muted/30">
          <div className="flex items-center justify-between">
            <Label className="text-sm font-medium">Propina ({tipRate}%)</Label>
            <div className="flex items-center gap-2">
              <span className="text-xs text-muted-foreground">
                {tipEnabled ? "Sí" : "No"}
              </span>
              <Switch
                checked={tipEnabled}
                onCheckedChange={(v) => {
                  setTipEnabled(v);
                  if (v && tipInput === "") setTipInput(String(suggestedTip));
                }}
              />
            </div>
          </div>
          {tipEnabled && (
            <div className="flex items-center gap-2 pt-1">
              <span className="text-sm font-medium text-muted-foreground">$</span>
              <Input
                type="number"
                min={0}
                value={tipInput}
                onChange={(e) => setTipInput(e.target.value)}
                placeholder="0"
                className="h-9 text-sm"
              />
              {suggestedTip > 0 && tipInput !== String(suggestedTip) && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="shrink-0 text-xs"
                  onClick={() => setTipInput(String(suggestedTip))}
                >
                  Sugerida
                </Button>
              )}
            </div>
          )}
        </div>
      )}

      {/* Switch Imprimir Recibo */}
      {showPrintOption && (
        <div className="flex items-center justify-between rounded-xl border border-border px-3.5 py-2.5 bg-card">
          <div className="flex items-center gap-2">
            <Printer className="h-4 w-4 text-primary" />
            <Label className="text-sm font-medium cursor-pointer">
              Imprimir recibo de venta ({paperWidth})
            </Label>
          </div>
          <Switch checked={printReceipt} onCheckedChange={setPrintReceipt} />
        </div>
      )}

      {/* Totals */}
      <div className="border-t border-border pt-3 space-y-1">
        <div className="flex justify-between text-sm">
          <span>Subtotal</span>
          <span className="font-medium">
            ${consumedTotal.toLocaleString("es-CO", { minimumFractionDigits: 0 })}
          </span>
        </div>
        {discountAmount > 0 && (
          <div className="flex justify-between text-sm text-emerald-700 font-semibold">
            <span>Descuento ({discountLabel})</span>
            <span>-${discountAmount.toLocaleString("es-CO")}</span>
          </div>
        )}
        {rawTipAmount > 0 && (
          <div className="flex justify-between text-sm">
            <span>Propina</span>
            <span className="font-medium">
              ${rawTipAmount.toLocaleString("es-CO", { minimumFractionDigits: 0 })}
            </span>
          </div>
        )}
        <div className="flex justify-between text-lg font-bold pt-1">
          <span>Total a cobrar</span>
          <span className="text-primary">
            ${grandTotal.toLocaleString("es-CO", { minimumFractionDigits: 0 })}
          </span>
        </div>
      </div>
    </div>
  );

  if (isMobile) {
    return (
      <Drawer open={open} onOpenChange={onOpenChange}>
        <DrawerContent className="px-4 pb-6 max-h-[92vh] overflow-y-auto">
          <DrawerHeader className="px-0 text-left">
            <DrawerTitle>{title}</DrawerTitle>
            {subtitle && <p className="text-sm text-muted-foreground">{subtitle}</p>}
          </DrawerHeader>
          {checkoutContent}
          <DrawerFooter className="px-0 pt-4">
            <Button
              size="lg"
              className="w-full h-12 text-base font-bold rounded-xl"
              onClick={handleConfirmClick}
              disabled={closing || !canSubmit}
            >
              {closing && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
              Confirmar Cobro
            </Button>
            <Button
              variant="outline"
              size="lg"
              className="w-full h-11 rounded-xl"
              onClick={() => onOpenChange(false)}
            >
              Cancelar
            </Button>
          </DrawerFooter>
        </DrawerContent>
      </Drawer>
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md max-h-[92vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {subtitle && <DialogDescription>{subtitle}</DialogDescription>}
        </DialogHeader>
        {checkoutContent}
        <DialogFooter className="gap-2 pt-2">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button onClick={handleConfirmClick} disabled={closing || !canSubmit}>
            {closing && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
            Confirmar Cobro
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
