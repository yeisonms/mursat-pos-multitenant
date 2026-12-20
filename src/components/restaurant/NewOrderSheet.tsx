import { useState, useEffect } from "react";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { BookOpenCheck } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useCreateOrder, useCreateExpressSale } from "@/hooks/useOrders";
import { useCustomerCreditBalance } from "@/hooks/useCredits";
import { useRestaurantInfo } from "@/hooks/useRestaurantInfo";
import { useToast } from "@/hooks/use-toast";
import { OrderStep1 } from "./OrderStep1";
import { OrderStep2 } from "./OrderStep2";
import { CustomerCombobox, type CustomerSelection } from "./CustomerCombobox";
import { CheckoutDialog, type CheckoutConfirmData } from "./CheckoutDialog";
import { toast as sonnerToast } from "sonner";
import { printSaleReceiptSmart } from "@/lib/printService";
import type { OrderItem } from "@/types/database";

export interface CartItem extends Omit<OrderItem, "id" | "order_id"> {}

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function NewOrderSheet({ open, onOpenChange }: Props) {
  const { user, tenant, tenantId, hasModule } = useAuth();
  const usesKitchen = hasModule("usa_comandas_cocina");
  const isExpressMode = !usesKitchen;
  const customersEnabled = hasModule("usa_clientes");
  const creditsEnabled = hasModule("usa_creditos");
  const autoPrintReceipt = hasModule("auto_impresion_recibo");

  const { info: restaurantInfo } = useRestaurantInfo();
  const tipRate = isExpressMode ? 0 : restaurantInfo?.default_tip_percentage ?? 0;

  const { toast } = useToast();
  const createOrder = useCreateOrder();
  const createExpressSale = useCreateExpressSale();

  const [step, setStep] = useState<1 | 2>(isExpressMode ? 2 : 1);
  const [customerSelection, setCustomerSelection] = useState<CustomerSelection>({
    customer: null,
    displayName: "",
  });
  const [notes, setNotes] = useState("");
  const [cart, setCart] = useState<CartItem[]>([]);
  const [expressCheckoutOpen, setExpressCheckoutOpen] = useState(false);
  const { data: expressCustomerDebt = 0 } = useCustomerCreditBalance(
    creditsEnabled && isExpressMode ? customerSelection.customer?.id : null
  );

  useEffect(() => {
    if (open) {
      setStep(isExpressMode ? 2 : 1);
    }
  }, [open, isExpressMode]);

  const total = cart.reduce((sum, item) => sum + item.unit_price * item.quantity, 0);

  const resetAll = () => {
    setStep(isExpressMode ? 2 : 1);
    setCustomerSelection({ customer: null, displayName: "" });
    setNotes("");
    setCart([]);
    setExpressCheckoutOpen(false);
  };

  const handleAddToCart = (item: CartItem) => {
    setCart((prev) => {
      const existing = prev.findIndex(
        (c) =>
          c.product_id === item.product_id &&
          c.notes === item.notes &&
          JSON.stringify(c.modifiers || []) === JSON.stringify(item.modifiers || [])
      );
      if (existing >= 0) {
        const updated = [...prev];
        updated[existing] = {
          ...updated[existing],
          quantity: updated[existing].quantity + item.quantity,
        };
        return updated;
      }
      return [...prev, item];
    });
  };

  const handleRemoveFromCart = (index: number) => {
    setCart((prev) => prev.filter((_, i) => i !== index));
  };

  const handleUpdateCartItem = (index: number, updated: CartItem) => {
    setCart((prev) => prev.map((item, i) => (i === index ? updated : item)));
  };

  const handleCloseOrder = async () => {
    if (isExpressMode) {
      setExpressCheckoutOpen(true);
      return;
    }

    try {
      await createOrder.mutateAsync({
        order: {
          table_id: null,
          waiter_id: user?.id || null,
          client_name: customerSelection.displayName || null,
          customer_id: customerSelection.customer?.id || null,
          general_notes: notes || null,
          status: "pendiente",
          type: "recoger",
          total_amount: total,
          tip_amount: 0,
          diner_count: null,
          closed_at: null,
          invoice_status: null,
          payment_method: null,
          delivery_address: null,
          delivery_phone: null,
          delivery_fee: null,
          rejection_reason: null,
          estimated_time: null,
        },
        items: cart,
        skipKitchenPrint: !usesKitchen,
      });
      toast({ title: "Pedido creado exitosamente" });
      resetAll();
      onOpenChange(false);
    } catch (err: any) {
      toast({
        title: "Error al crear pedido",
        description: err?.message || "Error desconocido",
        variant: "destructive",
      });
    }
  };

  const handleConfirmExpressPayment = async (data: CheckoutConfirmData) => {
    const cartSnapshot = [...cart];
    try {
      const closed = await createExpressSale.mutateAsync({
        waiterId: user?.id || null,
        clientName: customerSelection.displayName || "Cliente Mostrador",
        customerId: customerSelection.customer?.id || null,
        generalNotes: notes || null,
        items: cartSnapshot,
        subtotal: total,
        tipAmount: data.tipAmount,
        grandTotal: data.grandTotal,
        paymentMethod: data.paymentMethod,
        discountAmount: data.discountAmount,
        discountLabel: data.discountLabel,
        paymentSplits: data.paymentSplits,
        creditAmount: data.creditAmount,
        creditCustomer: data.creditCustomer,
        creditNotes: data.creditNotes,
      });

      const orderItemsForReceipt: OrderItem[] = cartSnapshot.map((item, idx) => ({
        ...item,
        id: `express-${idx}`,
        order_id: closed.id,
      }));
      const triggerReceiptPrint = () => {
        void printSaleReceiptSmart({
          tenantId,
          tenantSettings: tenant?.settings,
          order: closed,
          items: orderItemsForReceipt,
          staffName: user?.email ?? "Caja",
          cashReceived: data.cashReceived,
          changeAmount: data.changeAmount,
          discountAmount: data.discountAmount,
          discountLabel: data.discountLabel,
          paymentSplits: data.paymentSplits,
          businessInfo: {
            name: restaurantInfo?.restaurant_name || tenant?.name || "COMPROBANTE DE VENTA",
            logoUrl: tenant?.logo_url || restaurantInfo?.logo_url,
            nit: restaurantInfo?.nit,
            address: restaurantInfo?.address,
            phone: restaurantInfo?.phone,
            taxRegime: restaurantInfo?.tax_regime,
            posResolution: restaurantInfo?.pos_resolution,
            slogan: restaurantInfo?.slogan,
            footerMessage: restaurantInfo?.footer_message,
          },
        });
      };

      const changeMsg =
        data.changeAmount && data.changeAmount > 0
          ? ` · Cambio: $${data.changeAmount.toLocaleString("es-CO")}`
          : "";
      sonnerToast.success(`Venta #${closed.order_number} cobrada y cerrada`, {
        description: `Total pagado: $${data.grandTotal.toLocaleString("es-CO")} (${data.paymentMethod})${changeMsg}`,
        ...(!data.printReceipt
          ? {
              action: {
                label: "Imprimir recibo",
                onClick: triggerReceiptPrint,
              },
              duration: 7000,
            }
          : {}),
      });

      if (data.printReceipt) {
        triggerReceiptPrint();
      }

      resetAll();
      onOpenChange(false);
    } catch (err: any) {
      toast({
        title: "Error al procesar la venta",
        description: err?.message || "Error desconocido",
        variant: "destructive",
      });
    }
  };

  return (
    <>
      <Sheet
        open={open}
        onOpenChange={(v) => {
          if (!v) resetAll();
          onOpenChange(v);
        }}
      >
        <SheetContent side="right" className="w-full sm:max-w-lg flex flex-col p-0">
          <SheetHeader className="px-4 pt-4 pb-2 border-b border-border">
            <SheetTitle>
              {isExpressMode
                ? "Venta Rápida / Caja POS"
                : step === 1
                ? "Nuevo Pedido"
                : "Seleccionar Productos"}
            </SheetTitle>
            {isExpressMode && (
              <div className="pt-1.5 space-y-1.5">
                {customersEnabled ? (
                  <CustomerCombobox
                    value={customerSelection}
                    onChange={setCustomerSelection}
                    allowUnregistered
                    compact
                    clearable
                    placeholder="Cliente (opcional)..."
                  />
                ) : (
                  <Input
                    placeholder="Nombre del cliente (opcional)..."
                    value={customerSelection.displayName}
                    onChange={(e) =>
                      setCustomerSelection({ customer: null, displayName: e.target.value })
                    }
                    className="h-8 text-xs"
                  />
                )}
                {creditsEnabled && customerSelection.customer && expressCustomerDebt > 0 && (
                  <div className="flex items-center justify-end">
                    <Badge
                      variant="outline"
                      className="h-6 px-2 text-[11px] font-semibold border-amber-300 bg-amber-50 text-amber-800 gap-1"
                    >
                      <BookOpenCheck className="h-3 w-3" />
                      Saldo fiado actual: ${Math.round(expressCustomerDebt).toLocaleString("es-CO")}
                    </Badge>
                  </div>
                )}
              </div>
            )}
          </SheetHeader>
          <div className="flex-1 overflow-auto">
            {step === 1 && !isExpressMode ? (
              <OrderStep1
                customerSelection={customerSelection}
                setCustomerSelection={setCustomerSelection}
                notes={notes}
                setNotes={setNotes}
                userId={user?.email ?? "—"}
                onContinue={() => setStep(2)}
              />
            ) : (
              <OrderStep2
                cart={cart}
                total={total}
                onAddToCart={handleAddToCart}
                onRemoveFromCart={handleRemoveFromCart}
                onUpdateCartItem={handleUpdateCartItem}
                onCloseOrder={handleCloseOrder}
                isSubmitting={createOrder.isPending || createExpressSale.isPending}
                onBack={() => (isExpressMode ? onOpenChange(false) : setStep(1))}
                hideBackButton={isExpressMode}
                autoFocusScanner={open}
                primaryActionLabel={isExpressMode ? "Cobrar y Cerrar Venta" : undefined}
              />
            )}
          </div>
        </SheetContent>
      </Sheet>

      <CheckoutDialog
        open={expressCheckoutOpen}
        onOpenChange={setExpressCheckoutOpen}
        title="Cobrar y Cerrar Venta"
        subtitle={
          customerSelection.customer?.name ||
          customerSelection.displayName.trim() ||
          "Venta Directa de Mostrador"
        }
        consumedTotal={total}
        closing={createExpressSale.isPending}
        tipRate={tipRate}
        hideTipSection={isExpressMode}
        showPrintOption
        defaultPrintReceipt={autoPrintReceipt}
        initialCustomerId={customerSelection.customer?.id}
        initialCustomerName={
          !customerSelection.customer ? customerSelection.displayName : undefined
        }
        onConfirm={handleConfirmExpressPayment}
      />
    </>
  );
}
