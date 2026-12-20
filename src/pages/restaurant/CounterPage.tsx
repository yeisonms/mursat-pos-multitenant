import { useState } from "react";
import { Search, Plus, Loader2, ShoppingBag, ChevronRight, ScanBarcode, UserRound, BookOpenCheck } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useOrders, useCreateExpressSale } from "@/hooks/useOrders";
import { useOrderItems } from "@/hooks/useOrderItems";
import { useCustomerCreditBalance } from "@/hooks/useCredits";
import { useAuth } from "@/contexts/AuthContext";
import { NewOrderSheet, type CartItem } from "@/components/restaurant/NewOrderSheet";
import { CustomerCombobox, type CustomerSelection } from "@/components/restaurant/CustomerCombobox";
import { OrderStep2 } from "@/components/restaurant/OrderStep2";
import { WebOrderInboxCard } from "@/components/restaurant/WebOrderInboxCard";
import { OrderDetailPanel } from "@/components/restaurant/OrderDetailPanel";
import { CheckoutDialog, type CheckoutConfirmData } from "@/components/restaurant/CheckoutDialog";
import { useRestaurantInfo } from "@/hooks/useRestaurantInfo";
import { printSaleReceiptSmart } from "@/lib/printService";
import { recordOrderCreditCharge } from "@/lib/creditUtils";
import type { Order, OrderItem } from "@/types/database";
import { format } from "date-fns";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import { useIsMobile } from "@/hooks/use-mobile";

const statusLabels: Record<string, string> = {
  pendiente: "Pendiente",
  en_preparacion: "En Curso",
  pendiente_online: "Nuevo",
};

const statusFilters = [
  { label: "Todos", value: "all" },
  { label: "En Curso", value: "en_preparacion" },
  { label: "Pagando", value: "pendiente" },
];

export default function CounterPage() {
  const { user, tenant, tenantId, hasModule } = useAuth();
  const usesKitchen = hasModule("usa_comandas_cocina");
  const isExpressRetail = !usesKitchen;
  const customersEnabled = hasModule("usa_clientes");
  const creditsEnabled = hasModule("usa_creditos");
  const autoPrintReceipt = hasModule("auto_impresion_recibo");

  const { info: restaurantInfo } = useRestaurantInfo();
  const tipRate = isExpressRetail ? 0 : restaurantInfo?.default_tip_percentage ?? 0;

  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [sheetOpen, setSheetOpen] = useState(false);
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);

  // Estado embebido de Caja Rápida (POS Express en 1 paso cuando usa_comandas_cocina = false)
  const [expressCart, setExpressCart] = useState<CartItem[]>([]);
  const [expressCustomer, setExpressCustomer] = useState<CustomerSelection>({
    customer: null,
    displayName: "",
  });
  const [expressCheckoutOpen, setExpressCheckoutOpen] = useState(false);
  const createExpressSale = useCreateExpressSale();
  const { data: expressCustomerDebt = 0 } = useCustomerCreditBalance(
    creditsEnabled ? expressCustomer.customer?.id : null
  );

  const [checkoutOrder, setCheckoutOrder] = useState<Order | null>(null);
  const [closing, setClosing] = useState(false);

  const isMobile = useIsMobile();
  const qc = useQueryClient();

  const { data: inboxOrders = [], isLoading: loadInbox } = useOrders(["pendiente_online"]);
  const pickupInbox = inboxOrders.filter((o) => o.type === "recoger");

  const { data: allActive = [], isLoading: loadActive } = useOrders(["pendiente", "en_preparacion"]);
  const active = allActive.filter((o) => o.type === "recoger");

  const filtered = active.filter((o) => {
    if (statusFilter !== "all" && o.status !== statusFilter) return false;
    if (searchTerm) {
      return (
        o.client_name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        String(o.order_number).includes(searchTerm)
      );
    }
    return true;
  });

  const selectedOrder = active.find((o) => o.id === selectedOrderId) ?? null;
  const waiterName = (selectedOrder as any)?.profiles?.full_name || undefined;

  const { data: checkoutItems = [] } = useOrderItems(checkoutOrder?.id ?? null);
  const checkoutActiveItems = checkoutItems.filter((i) => i.status !== "cancelado");
  const consumedTotal = checkoutActiveItems.reduce((s, i) => s + i.quantity * i.unit_price, 0);

  const expressTotal = expressCart.reduce((s, i) => s + i.unit_price * i.quantity, 0);

  const handleExpressAddToCart = (item: CartItem) => {
    setExpressCart((prev) => {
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

  const handleExpressConfirmPayment = async (data: CheckoutConfirmData) => {
    const cartSnapshot = [...expressCart];
    try {
      const closed = await createExpressSale.mutateAsync({
        waiterId: user?.id || null,
        clientName: expressCustomer.displayName.trim() || "Cliente Mostrador",
        customerId: expressCustomer.customer?.id || null,
        items: cartSnapshot,
        subtotal: expressTotal,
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
      toast.success(`Venta #${closed.order_number} registrada y cobrada`, {
        description: `$${data.grandTotal.toLocaleString("es-CO")} · ${data.paymentMethod}${changeMsg}`,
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

      setExpressCart([]);
      setExpressCustomer({ customer: null, displayName: "" });
      setExpressCheckoutOpen(false);
    } catch (err: any) {
      toast.error(err?.message || "Error al cobrar la venta");
    }
  };

  const handleCheckout = async (data: CheckoutConfirmData) => {
    if (!checkoutOrder) return;
    const orderSnapshot = checkoutOrder;
    const itemsSnapshot = [...checkoutActiveItems];
    setClosing(true);
    try {
      const { data: openRegisters } = await supabase
        .from("cash_registers")
        .select("id")
        .eq("status", "open")
        .order("opened_at", { ascending: false })
        .limit(1);
      const openRegisterId = openRegisters?.[0]?.id ?? null;

      const paymentRows =
        data.paymentSplits && data.paymentSplits.length > 0
          ? data.paymentSplits.map((sp) => ({
              order_id: orderSnapshot.id,
              cash_register_id: openRegisterId,
              amount: sp.amount,
              method: sp.method,
            }))
          : [
              {
                order_id: orderSnapshot.id,
                cash_register_id: openRegisterId,
                amount: data.grandTotal,
                method: data.paymentMethod,
              },
            ];
      const { error: payErr } = await supabase.from("payments").insert(paymentRows);
      if (payErr) throw payErr;

      const effectiveDiscount = Math.max(0, Number(data.discountAmount || 0));
      const netSubtotal = data.netSubtotal ?? Math.max(0, consumedTotal - effectiveDiscount);
      const discountNote =
        effectiveDiscount > 0
          ? `[Descuento: -$${effectiveDiscount.toLocaleString("es-CO")}${
              data.discountLabel ? ` (${data.discountLabel})` : ""
            }]`
          : "";
      const nextNotes = [orderSnapshot.general_notes, discountNote].filter(Boolean).join(" · ") || null;

      const closedAt = new Date().toISOString();
      const { error: orderErr } = await supabase
        .from("orders")
        .update({
          status: "cerrado",
          total_amount: netSubtotal,
          tip_amount: data.tipAmount,
          general_notes: nextNotes,
          closed_at: closedAt,
          payment_method: data.paymentMethod,
          ...(data.creditCustomer
            ? {
                customer_id: data.creditCustomer.id,
                client_name: data.creditCustomer.name,
              }
            : {}),
        })
        .eq("id", orderSnapshot.id);
      if (orderErr) throw orderErr;

      if (data.creditCustomer && (data.creditAmount ?? 0) > 0) {
        const creditRes = await recordOrderCreditCharge({
          tenantId: tenant?.id,
          customer: data.creditCustomer,
          orderId: orderSnapshot.id,
          orderNumber: orderSnapshot.order_number,
          cashRegisterId: openRegisterId,
          creditAmount: data.creditAmount!,
          notes: data.creditNotes,
          createdBy: user?.id ?? null,
        });
        if (!creditRes.ok && creditRes.missingTable) {
          toast.warning("Pedido cerrado, pero falta ejecutar 06_customers_credits_multitenant.sql en Supabase.");
        }
      }

      qc.invalidateQueries({ queryKey: ["orders"] });
      qc.invalidateQueries({ queryKey: ["sales-orders"] });
      qc.invalidateQueries({ queryKey: ["products"] });
      qc.invalidateQueries({ queryKey: ["supply_items"] });
      qc.invalidateQueries({ queryKey: ["inventory_movements"] });
      qc.invalidateQueries({ queryKey: ["credit-transactions"] });
      qc.invalidateQueries({ queryKey: ["credit-balance"] });
      const triggerReceiptPrint = () => {
        void printSaleReceiptSmart({
          tenantId,
          tenantSettings: tenant?.settings,
          order: {
            ...orderSnapshot,
            status: "cerrado",
            total_amount: netSubtotal,
            tip_amount: data.tipAmount,
            general_notes: nextNotes,
            closed_at: closedAt,
            payment_method: data.paymentMethod,
            customer_id: data.creditCustomer?.id ?? orderSnapshot.customer_id,
            client_name: data.creditCustomer?.name ?? orderSnapshot.client_name,
          },
          items: itemsSnapshot,
          staffName: waiterName || user?.email || "Caja",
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

      toast.success("Pedido cerrado y cobro registrado", {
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

      setCheckoutOrder(null);
      setSelectedOrderId(null);
    } catch (err: any) {
      toast.error(err?.message || "Error al cerrar pedido");
    } finally {
      setClosing(false);
    }
  };

  // Mobile layout
  if (isMobile) {
    return (
      <div className="flex flex-col h-full">
        <div className="px-4 pt-4 pb-3 space-y-3">
          <div className="flex items-center gap-3">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Buscar pedido..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-9 h-11 rounded-xl bg-background border-border/50 shadow-sm"
              />
            </div>
            <Button
              onClick={() => setSheetOpen(true)}
              className="h-11 rounded-xl shadow-premium gap-1.5 px-4 shrink-0 font-semibold text-sm"
            >
              {isExpressRetail ? <ScanBarcode className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
              {isExpressRetail ? "Nueva Venta" : "Crear pedido"}
            </Button>
          </div>
          {!isExpressRetail && (
            <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-hide">
              {statusFilters.map((f) => (
                <button
                  key={f.value}
                  onClick={() => setStatusFilter(f.value)}
                  className={`px-4 py-2.5 rounded-full text-sm font-medium transition-colors whitespace-nowrap ${
                    statusFilter === f.value
                      ? "bg-primary text-primary-foreground shadow-sm"
                      : "bg-secondary text-muted-foreground hover:bg-secondary/80"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {pickupInbox.length > 0 && (
          <div className="px-4 pb-2">
            <div className="bg-orange-50 rounded-lg border border-orange-200 space-y-0 overflow-hidden">
              <div className="flex items-center gap-2 px-4 py-2 border-b border-orange-100">
                <ShoppingBag className="h-4 w-4 text-orange-600" />
                <span className="text-xs font-bold uppercase text-orange-700">
                  Web - Recoger ({pickupInbox.length})
                </span>
              </div>
              <div className="divide-y divide-orange-100/50">
                {pickupInbox.map((o) => (
                  <WebOrderInboxCard
                    key={o.id}
                    order={o}
                    restaurantName={restaurantInfo?.restaurant_name ?? undefined}
                    compact
                  />
                ))}
              </div>
            </div>
          </div>
        )}

        <div className="flex-1 overflow-auto">
          {loadActive ? (
            <div className="flex justify-center py-8">
              <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
            </div>
          ) : filtered.length === 0 ? (
            <div className="text-center py-10 px-6 space-y-3">
              <p className="text-sm text-muted-foreground">
                {isExpressRetail
                  ? "Toca «Nueva Venta» para escanear o agregar productos y cobrar en un paso."
                  : "Sin pedidos en curso."}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-border">
              {filtered.map((o) => (
                <button
                  key={o.id}
                  onClick={() => setSelectedOrderId(o.id)}
                  className="w-full flex items-center justify-between px-4 py-3.5 text-left hover:bg-muted/50 active:bg-muted transition-colors"
                >
                  <div>
                    <p className="font-bold text-sm">Pedido {o.order_number}</p>
                    <p className="text-xs text-muted-foreground">
                      {format(new Date(o.created_at), "M/d HH:mm")} - {o.client_name ?? "—"}
                    </p>
                  </div>
                  <ChevronRight className="h-5 w-5 text-muted-foreground shrink-0" />
                </button>
              ))}
            </div>
          )}
        </div>

        <NewOrderSheet open={sheetOpen} onOpenChange={setSheetOpen} />

        {selectedOrder && (
          <div className="fixed inset-0 z-50 bg-background flex flex-col">
            <div className="bg-navbar text-navbar-foreground h-14 flex items-center px-4 gap-3 shrink-0">
              <Button
                variant="ghost"
                size="icon"
                className="text-navbar-foreground hover:bg-white/10"
                onClick={() => setSelectedOrderId(null)}
              >
                <ChevronRight className="h-5 w-5 rotate-180" />
              </Button>
              <h2 className="font-bold">Pedido {selectedOrder.order_number}</h2>
            </div>
            <div className="flex-1 overflow-auto">
              <OrderDetailPanel
                order={selectedOrder}
                waiterName={waiterName}
                onCheckout={(order) => setCheckoutOrder(order)}
                onOrderCancelled={() => setSelectedOrderId(null)}
              />
            </div>
          </div>
        )}

        <CheckoutDialog
          open={!!checkoutOrder}
          onOpenChange={(v) => {
            if (!v) setCheckoutOrder(null);
          }}
          title="Cerrar Pedido"
          subtitle={`Pedido #${checkoutOrder?.order_number ?? ""}`}
          consumedTotal={consumedTotal}
          closing={closing}
          tipRate={tipRate}
          initialCustomerId={checkoutOrder?.customer_id}
          initialCustomerName={checkoutOrder?.client_name}
          onConfirm={handleCheckout}
        />
      </div>
    );
  }

  // Desktop layout:
  // Si el negocio es Retail / Venta Directa (usa_comandas_cocina = false) y no hay pedidos abiertos ni web pendientes seleccionados,
  // priorizamos el panel de Caja Rápida con lector de código de barras listo para escanear.
  const hasSidebarOrders = pickupInbox.length > 0 || active.length > 0;

  if (isExpressRetail && !hasSidebarOrders) {
    return (
      <div className="flex flex-col h-full bg-background/50 p-6">
        <div className="max-w-5xl w-full mx-auto flex-1 bg-card shadow-premium rounded-2xl border border-white/40 flex flex-col overflow-hidden">
          <div className="px-5 py-3.5 border-b border-border/60 bg-secondary/20 flex items-center justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
                <ScanBarcode className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-foreground">
                  Caja Rápida — Venta Directa (1 Paso)
                </h2>
                <p className="text-xs text-muted-foreground">
                  Escanea con lector de código de barras + Enter para sumar al instante y cobrar sin pasar por cocina.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 min-w-0">
              {creditsEnabled && expressCustomer.customer && expressCustomerDebt > 0 && (
                <Badge
                  variant="outline"
                  className="h-8 px-2.5 text-xs font-semibold border-amber-300 bg-amber-50 text-amber-800 gap-1 shrink-0"
                  title="Saldo pendiente actual del cliente en Créditos"
                >
                  <BookOpenCheck className="h-3.5 w-3.5" />
                  Fiado: ${Math.round(expressCustomerDebt).toLocaleString("es-CO")}
                </Badge>
              )}
              {customersEnabled ? (
                <div className="w-64 sm:w-72">
                  <CustomerCombobox
                    value={expressCustomer}
                    onChange={setExpressCustomer}
                    allowUnregistered
                    compact
                    clearable
                    placeholder="Cliente (opcional)..."
                  />
                </div>
              ) : (
                <div className="relative w-64">
                  <UserRound className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                  <Input
                    placeholder="Cliente (opcional)..."
                    value={expressCustomer.displayName}
                    onChange={(e) =>
                      setExpressCustomer({ customer: null, displayName: e.target.value })
                    }
                    className="h-9 pl-8 text-xs bg-background"
                  />
                </div>
              )}
            </div>
          </div>

          <div className="flex-1 overflow-hidden">
            <OrderStep2
              cart={expressCart}
              total={expressTotal}
              onAddToCart={handleExpressAddToCart}
              onRemoveFromCart={(idx) =>
                setExpressCart((prev) => prev.filter((_, i) => i !== idx))
              }
              onUpdateCartItem={(idx, updated) =>
                setExpressCart((prev) => prev.map((it, i) => (i === idx ? updated : it)))
              }
              onCloseOrder={() => setExpressCheckoutOpen(true)}
              isSubmitting={createExpressSale.isPending}
              onBack={() => {}}
              hideBackButton
              autoFocusScanner
              primaryActionLabel="Cobrar y Cerrar Venta"
            />
          </div>
        </div>

        <CheckoutDialog
          open={expressCheckoutOpen}
          onOpenChange={setExpressCheckoutOpen}
          title="Cobrar y Cerrar Venta"
          subtitle={
            expressCustomer.customer?.name ||
            expressCustomer.displayName.trim() ||
            "Cliente Mostrador"
          }
          consumedTotal={expressTotal}
          closing={createExpressSale.isPending}
          tipRate={tipRate}
          hideTipSection={isExpressRetail}
          showPrintOption
          defaultPrintReceipt={autoPrintReceipt}
          initialCustomerId={expressCustomer.customer?.id}
          initialCustomerName={
            !expressCustomer.customer ? expressCustomer.displayName : undefined
          }
          onConfirm={handleExpressConfirmPayment}
        />
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full bg-background/50">
      {/* Top bar */}
      <div className="mx-6 mt-4 mb-4 flex items-center gap-4 px-6 py-4 bg-card/80 backdrop-blur-xl border border-white/20 shadow-premium-soft rounded-2xl">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground" />
          <Input
            placeholder="Buscar pedido por cliente o ID..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pl-11 h-12 rounded-xl bg-background border-border/50 shadow-inner text-base"
          />
        </div>
        <Button
          onClick={() => {
            if (isExpressRetail) {
              setSelectedOrderId(null);
            } else {
              setSheetOpen(true);
            }
          }}
          className="h-12 px-6 rounded-xl shadow-premium hover:shadow-premium-hover transition-all gap-2 text-base font-medium"
        >
          {isExpressRetail ? <ScanBarcode className="h-5 w-5" /> : <Plus className="h-5 w-5" />}
          {isExpressRetail ? "Nueva Venta Rápida" : "Nuevo Pedido"}
        </Button>
      </div>

      {/* Split view */}
      <div className="flex flex-1 overflow-hidden px-6 pb-6 gap-6">
        {/* Left: Order list (45%) */}
        <div className="w-[45%] bg-card shadow-premium rounded-2xl border border-white/40 flex flex-col overflow-hidden">
          {(pickupInbox.length > 0 || loadInbox) && (
            <div className="border-b border-border/50 bg-orange-50/50">
              <div className="px-5 py-3 border-b border-orange-100 flex items-center gap-2">
                <ShoppingBag className="h-4 w-4 text-primary" />
                <span className="text-xs font-bold uppercase tracking-widest text-primary">
                  Pedidos Web - Recoger ({pickupInbox.length})
                </span>
              </div>
              {loadInbox ? (
                <div className="flex justify-center py-6">
                  <Loader2 className="h-5 w-5 animate-spin text-primary/50" />
                </div>
              ) : (
                <div className="divide-y divide-orange-100/50">
                  {pickupInbox.map((o) => (
                    <WebOrderInboxCard
                      key={o.id}
                      order={o}
                      restaurantName={restaurantInfo?.restaurant_name ?? undefined}
                    />
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="flex-1 overflow-auto bg-card">
            {loadActive ? (
              <div className="flex justify-center items-center h-full">
                <div className="flex flex-col items-center gap-3 text-muted-foreground">
                  <Loader2 className="h-8 w-8 animate-spin text-primary/40" />
                  <p className="text-sm font-medium">Cargando pedidos...</p>
                </div>
              </div>
            ) : filtered.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-full text-muted-foreground space-y-3">
                <ShoppingBag className="h-12 w-12 text-border" />
                <p className="text-sm font-medium">No hay pedidos abiertos en curso</p>
              </div>
            ) : (
              <Table>
                <TableHeader className="bg-secondary/30 sticky top-0 backdrop-blur-md z-10">
                  <TableRow className="border-b border-border/50 hover:bg-transparent">
                    <TableHead className="w-16 text-xs font-semibold tracking-wider text-muted-foreground uppercase pl-5">
                      Nº
                    </TableHead>
                    <TableHead className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                      Hora
                    </TableHead>
                    <TableHead className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                      Estado
                    </TableHead>
                    <TableHead className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                      Cliente
                    </TableHead>
                    <TableHead className="text-right text-xs font-semibold tracking-wider text-muted-foreground uppercase pr-5">
                      Total
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.map((o) => (
                    <TableRow
                      key={o.id}
                      className={`cursor-pointer transition-all border-b border-border/30 last:border-0 ${
                        selectedOrderId === o.id
                          ? "bg-primary/5 hover:bg-primary/10"
                          : "hover:bg-secondary/40"
                      }`}
                      onClick={() => setSelectedOrderId(o.id)}
                    >
                      <TableCell className="pl-5">
                        <div
                          className={`font-mono text-sm font-bold ${
                            selectedOrderId === o.id ? "text-primary" : ""
                          }`}
                        >
                          {o.order_number}
                        </div>
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {format(new Date(o.created_at), "HH:mm")}
                      </TableCell>
                      <TableCell>
                        <span
                          className={`inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-semibold ${
                            o.status === "en_preparacion"
                              ? "bg-amber-100 text-amber-700"
                              : "bg-primary/10 text-primary"
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full mr-1.5 ${
                              o.status === "en_preparacion" ? "bg-amber-500" : "bg-primary"
                            }`}
                          />
                          {statusLabels[o.status] ?? o.status}
                        </span>
                      </TableCell>
                      <TableCell className="text-sm font-medium text-foreground">
                        {o.client_name ?? "—"}
                      </TableCell>
                      <TableCell className="text-right font-semibold text-sm pr-5">
                        ${o.total_amount.toLocaleString()}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </div>
        </div>

        {/* Right: Detail panel OR Embedded Express POS (55%) */}
        <div className="w-[55%] h-full bg-card shadow-premium rounded-2xl border border-white/40 overflow-hidden relative flex flex-col">
          {selectedOrder ? (
            <OrderDetailPanel
              order={selectedOrder}
              waiterName={waiterName}
              onCheckout={(order) => setCheckoutOrder(order)}
              onOrderCancelled={() => setSelectedOrderId(null)}
            />
          ) : isExpressRetail ? (
            <>
              <div className="px-4 py-2.5 border-b border-border/60 bg-secondary/20 flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-primary flex items-center gap-1.5">
                  <ScanBarcode className="h-4 w-4" />
                  Caja Rápida (Escanear + Cobrar)
                </span>
                <div className="flex items-center gap-2 min-w-0">
                  {creditsEnabled && expressCustomer.customer && expressCustomerDebt > 0 && (
                    <Badge
                      variant="outline"
                      className="h-7 px-2 text-[11px] font-semibold border-amber-300 bg-amber-50 text-amber-800 gap-1 shrink-0"
                      title="Saldo pendiente actual del cliente en Créditos"
                    >
                      <BookOpenCheck className="h-3 w-3" />
                      Fiado: ${Math.round(expressCustomerDebt).toLocaleString("es-CO")}
                    </Badge>
                  )}
                  {customersEnabled ? (
                    <div className="w-60 sm:w-64">
                      <CustomerCombobox
                        value={expressCustomer}
                        onChange={setExpressCustomer}
                        allowUnregistered
                        compact
                        clearable
                        placeholder="Cliente (opcional)..."
                      />
                    </div>
                  ) : (
                    <Input
                      placeholder="Cliente (opcional)..."
                      value={expressCustomer.displayName}
                      onChange={(e) =>
                        setExpressCustomer({ customer: null, displayName: e.target.value })
                      }
                      className="h-8 w-52 text-xs bg-background"
                    />
                  )}
                </div>
              </div>
              <div className="flex-1 overflow-hidden">
                <OrderStep2
                  cart={expressCart}
                  total={expressTotal}
                  onAddToCart={handleExpressAddToCart}
                  onRemoveFromCart={(idx) =>
                    setExpressCart((prev) => prev.filter((_, i) => i !== idx))
                  }
                  onUpdateCartItem={(idx, updated) =>
                    setExpressCart((prev) => prev.map((it, i) => (i === idx ? updated : it)))
                  }
                  onCloseOrder={() => setExpressCheckoutOpen(true)}
                  isSubmitting={createExpressSale.isPending}
                  onBack={() => {}}
                  hideBackButton
                  autoFocusScanner
                  primaryActionLabel="Cobrar y Cerrar Venta"
                />
              </div>
            </>
          ) : (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-gradient-to-b from-transparent to-secondary/20">
              <div className="w-24 h-24 mb-6 rounded-full bg-secondary flex items-center justify-center shadow-inner">
                <ShoppingBag className="h-10 w-10 text-muted-foreground/40" />
              </div>
              <h3 className="text-xl font-semibold text-foreground mb-2">Detalles del Pedido</h3>
              <p className="text-sm text-muted-foreground max-w-sm text-center">
                Selecciona un pedido de la lista a la izquierda para ver los detalles, artículos y
                proceder al cobro.
              </p>
            </div>
          )}
        </div>
      </div>

      <NewOrderSheet open={sheetOpen} onOpenChange={setSheetOpen} />

      <CheckoutDialog
        open={!!checkoutOrder}
        onOpenChange={(v) => {
          if (!v) setCheckoutOrder(null);
        }}
        title="Cerrar Pedido"
        subtitle={`Pedido #${checkoutOrder?.order_number ?? ""}`}
        consumedTotal={consumedTotal}
        closing={closing}
        tipRate={tipRate}
        showPrintOption
        defaultPrintReceipt={autoPrintReceipt}
        initialCustomerId={checkoutOrder?.customer_id}
        initialCustomerName={checkoutOrder?.client_name}
        onConfirm={handleCheckout}
      />

      <CheckoutDialog
        open={expressCheckoutOpen}
        onOpenChange={setExpressCheckoutOpen}
        title="Cobrar y Cerrar Venta"
        subtitle={
          expressCustomer.customer?.name ||
          expressCustomer.displayName.trim() ||
          "Cliente Mostrador"
        }
        consumedTotal={expressTotal}
        closing={createExpressSale.isPending}
        tipRate={tipRate}
        hideTipSection={isExpressRetail}
        showPrintOption
        defaultPrintReceipt={autoPrintReceipt}
        initialCustomerId={expressCustomer.customer?.id}
        initialCustomerName={!expressCustomer.customer ? expressCustomer.displayName : undefined}
        onConfirm={handleExpressConfirmPayment}
      />
    </div>
  );
}
