import { useState } from "react";
import { useHasPermission } from "@/hooks/useRolePermissions";
import { Search, Plus, Check, Pencil, X, Minus, Loader2, ArrowRightLeft, Printer, Scissors, RefreshCcw, MessageCircle, Phone, Ban } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { useFavoriteProducts, useSearchProducts } from "@/hooks/useOrders";
import { useOrderItems, useCancelOrderItem, type OrderItemRow } from "@/hooks/useOrderItems";
import type { Order, Product } from "@/types/database";
import { format } from "date-fns";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { reprintOrder, printControlReceipt } from "@/lib/printService";
import { formatWhatsAppPhone } from "@/lib/deliveryUtils";
import { useAuth } from "@/contexts/AuthContext";
import { useRestaurantInfo } from "@/hooks/useRestaurantInfo";
import { useQueryClient, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { SplitBillDialog } from "./SplitBillDialog";
import { CancelOrderDialog } from "./CancelOrderDialog";
import { canCancelOpenOrderByRole, isOpenOrderStatus } from "@/lib/orderCancellation";

interface Props {
  order: Order;
  waiterName?: string;
  onCheckout: (order: Order, activeTotal: number) => void;
  onMoveTable?: () => void;
  onSplitSuccess?: (newOrderId: string) => void;
  onOrderCancelled?: (order: Order) => void;
}

export function OrderDetailPanel({ order, waiterName, onCheckout, onMoveTable, onSplitSuccess, onOrderCancelled }: Props) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { tenant, role, isSuperadmin } = useAuth();
  const { info: restaurantInfo } = useRestaurantInfo();
  const [cancelItem, setCancelItem] = useState<OrderItemRow | null>(null);
  const [cancelReason, setCancelReason] = useState("");
  const [cancelQty, setCancelQty] = useState(1);
  const [wasPreparedWaste, setWasPreparedWaste] = useState(false);
  const [cancelOrderOpen, setCancelOrderOpen] = useState(false);
  const [splitOpen, setSplitOpen] = useState(false);
  const [editClientOpen, setEditClientOpen] = useState(false);
  const [editingClientName, setEditingClientName] = useState("");
  const [savingClient, setSavingClient] = useState(false);
  const { data: canCharge = false } = useHasPermission("charge_table");
  const canCancelOrder =
    canCancelOpenOrderByRole(role, isSuperadmin) && isOpenOrderStatus(order.status);

  const { data: items = [], isLoading: loadingItems } = useOrderItems(order.id);
  const cancelItemMut = useCancelOrderItem();

  const { data: waiterProfile } = useQuery({
    queryKey: ["profile", order.waiter_id],
    queryFn: async () => {
      if (!order.waiter_id) return null;
      const { data } = await supabase.from("profiles").select("full_name").eq("id", order.waiter_id).maybeSingle();
      return data;
    },
    enabled: !!order.waiter_id,
  });

  const displayWaiterName = waiterName || waiterProfile?.full_name || "—";

  const activeItems = items.filter((i) => i.status !== "cancelado");
  const cancelledItems = items.filter((i) => i.status === "cancelado");
  const activeTotal = activeItems.reduce((s, i) => s + i.quantity * i.unit_price, 0);

  const handleAddProductsClick = () => {
    if (order.type === "recoger") {
      navigate(`/restaurant/counter/${order.id}/take-order`);
    } else if (order.type === "domicilio") {
      navigate(`/restaurant/delivery/${order.id}/take-order`);
    } else {
      navigate(`/restaurant/tables/${order.id}/take-order`);
    }
  };

  const handleConfirmCancel = async () => {
    if (!cancelItem || !cancelReason.trim()) return;
    try {
      await cancelItemMut.mutateAsync({
        itemId: cancelItem.id,
        reason: cancelReason.trim(),
        orderId: order.id,
        wasPrepared: wasPreparedWaste,
        cancelQuantity: cancelQty,
      });
      setCancelItem(null);
      setCancelReason("");
      setCancelQty(1);
      setWasPreparedWaste(false);
      toast.success(
        wasPreparedWaste
          ? `Cancelación (${cancelQty}x) y merma registradas en inventario`
          : `Cancelación (${cancelQty}x) registrada sin afectar stock útil`
      );
    } catch (err: any) {
      console.error(err);
      toast.error("Error al cancelar: " + (err.message || "Desconocido"));
    }
  };

  const handleEditClient = async () => {
    if (!editingClientName.trim()) return;
    setSavingClient(true);
    try {
      const { error } = await supabase
        .from("orders")
        .update({ client_name: editingClientName.trim() })
        .eq("id", order.id);
      if (error) throw error;
      toast.success("Cliente actualizado");
      qc.invalidateQueries({ queryKey: ["orders"] });
      setEditClientOpen(false);
    } catch (err: any) {
      toast.error("Error al actualizar cliente");
    } finally {
      setSavingClient(false);
    }
  };

  const handlePrintControl = async () => {
    if (!order || activeItems.length === 0) {
      toast.error("No hay productos válidos para imprimir.");
      return;
    }

    try {
      const { data: products } = await supabase
        .from("products")
        .select("id, category_id, name")
        .in(
          "id",
          activeItems.map((i) => i.product_id)
        );

      const pMap = new Map((products || []).map((p) => [p.id, p]));

      const printItems = activeItems.map((item) => ({
        product_id: item.product_id,
        product_name: pMap.get(item.product_id)?.name || "Producto",
        quantity: item.quantity,
        notes: item.notes || null,
        category_id: pMap.get(item.product_id)?.category_id || null,
      }));

      let tableName = "";
      if (order.table_id) {
        const { data: tableData } = await supabase.from("tables").select("name").eq("id", order.table_id).single();
        if (tableData) tableName = tableData.name;
      }

      await printControlReceipt({
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        restaurantName: (restaurantInfo as any)?.restaurant_name ?? "MI NEGOCIO",
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        nit: (restaurantInfo as any)?.nit ?? "",
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        address: (restaurantInfo as any)?.address ?? "",
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        phone: (restaurantInfo as any)?.phone ?? "",
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        taxRegime: (restaurantInfo as any)?.tax_regime ?? "",
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        posResolution: (restaurantInfo as any)?.pos_resolution ?? "",
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        slogan: (restaurantInfo as any)?.slogan ?? "",
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        footerMessage: (restaurantInfo as any)?.footer_message ?? "",
        tableName: tableName || "?",
        orderNumber: order.order_number ?? 0,
        waiterName: displayWaiterName,
        items: activeItems.map(i => ({ name: pMap.get(i.product_id)?.name || "Producto", quantity: i.quantity, unit_price: i.unit_price })),
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        tipPercentage: (restaurantInfo as any)?.default_tip_percentage ?? 0,
      });

      if (order.table_id) {
        await supabase.from("tables").update({ printed_control: true }).eq("id", order.table_id);
      }
      qc.invalidateQueries({ queryKey: ["tables"] });
      toast.success("Control de mesa enviado a impresión");
    } catch (err: any) {
      toast.error("Error al imprimir control: " + err.message);
    }
  };

  const handleReprint = async () => {
    try {
      if (!order || activeItems.length === 0) {
        toast.error("No hay productos válidos para reimprimir.");
        return;
      }
      const ok = await reprintOrder(order.id);
      if (ok) {
        toast.success("Comanda enviada a reimpresión");
      } else {
        toast.error("No se pudo reimprimir la comanda");
      }
    } catch (err: any) {
      console.error(err);
      toast.error("Error al solicitar reimpresión");
    }
  };

  return (
    <div className="flex flex-col h-full bg-card rounded-2xl overflow-hidden relative">
      {/* Refined Header */}
      <div className="bg-primary/10 text-primary px-6 py-3 flex items-center justify-between border-b border-primary/10">
        <div className="flex items-center gap-2">
          <span className="text-sm uppercase tracking-widest font-bold opacity-90">Orden Activa</span>
          <span className="font-extrabold text-lg tracking-tight">#{order.order_number}</span>
        </div>
        <div className="flex items-center gap-1">
          {onMoveTable && (
            <Button onClick={onMoveTable} size="icon" variant="ghost" className="h-9 w-9 text-primary hover:bg-primary/20 hover:text-primary rounded-full transition-colors" title="Trasladar">
              <ArrowRightLeft className="h-4 w-4" />
            </Button>
          )}
          <Button onClick={handlePrintControl} disabled={activeItems.length === 0} size="icon" variant="ghost" className="h-9 w-9 text-primary hover:bg-primary/20 hover:text-primary rounded-full transition-colors" title="Imprimir Control">
            <Printer className="h-4 w-4" />
          </Button>
          <Button onClick={handleReprint} disabled={activeItems.length === 0} size="icon" variant="ghost" className="h-9 w-9 text-primary hover:bg-primary/20 hover:text-primary rounded-full transition-colors" title="Reimprimir Comanda">
            <RefreshCcw className="h-4 w-4" />
          </Button>
          <Button onClick={() => { setEditingClientName(order.client_name || ""); setEditClientOpen(true); }} size="icon" variant="ghost" className="h-9 w-9 text-primary hover:bg-primary/20 hover:text-primary rounded-full transition-colors" title="Editar Cliente">
            <Pencil className="h-4 w-4" />
          </Button>
          {canCancelOrder && (
            <Button
              onClick={() => setCancelOrderOpen(true)}
              size="icon"
              variant="ghost"
              className="h-9 w-9 text-destructive hover:bg-destructive/15 hover:text-destructive rounded-full transition-colors"
              title={order.type === "domicilio" ? "Cancelar domicilio" : "Cancelar orden"}
            >
              <Ban className="h-4 w-4" />
            </Button>
          )}
        </div>
      </div>

      {/* Info blocks with better typography */}
      <div className="px-6 py-3 space-y-1.5 border-b border-border/50 text-sm bg-background/30">
        <div className="flex items-center justify-between">
          <span className="text-muted-foreground font-medium">Hora Inicio</span>
          <span className="font-semibold text-foreground">{format(new Date(order.created_at), "dd/MM/yy HH:mm")}</span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-muted-foreground font-medium">Mesero</span>
          <span className="font-semibold text-foreground">{displayWaiterName}</span>
        </div>
        {order.type !== "mesa" && (
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground font-medium">Cliente</span>
            <span className="font-semibold text-foreground">{order.client_name || "—"}</span>
          </div>
        )}
        {order.delivery_phone && (
          <div className="flex items-center justify-between gap-2 pt-0.5">
            <a
              href={`tel:${order.delivery_phone.replace(/\s+/g, "")}`}
              className="text-muted-foreground font-medium inline-flex items-center gap-1 hover:text-primary"
            >
              <Phone className="h-3.5 w-3.5" />
              {order.delivery_phone}
            </a>
            {formatWhatsAppPhone(order.delivery_phone) && (
              <a
                href={`https://wa.me/${formatWhatsAppPhone(order.delivery_phone)}?text=${encodeURIComponent(
                  `¡Hola ${order.client_name || "Cliente"}! 👋 Te escribimos de *${
                    restaurantInfo?.restaurant_name || tenant?.name || "nuestra tienda"
                  }* respecto a tu *Pedido #${order.order_number}* ($${Number(
                    order.total_amount || 0
                  ).toLocaleString("es-CO")}).`
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#25D366] hover:bg-[#1da851] text-white shadow-sm"
                title="Escribir al cliente por WhatsApp"
              >
                <MessageCircle className="h-3 w-3" />
                WhatsApp
              </a>
            )}
          </div>
        )}
      </div>

      {/* Primary Action Section */}
      <div className="p-5 pb-2 space-y-3">
        <Button
          className="w-full h-11 gap-2 font-bold bg-primary/5 text-primary hover:bg-primary/10 hover:text-primary border-2 border-primary/20 shadow-sm rounded-xl transition-all"
          variant="outline"
          onClick={handleAddProductsClick}
        >
          <Plus className="h-5 w-5" />
          Añadir Productos
        </Button>
      </div>

      {/* Items list */}
      <div className="flex-1 overflow-auto px-6 py-2">
        {loadingItems ? (
          <div className="flex justify-center py-8"><Loader2 className="h-6 w-6 animate-spin text-primary/40" /></div>
        ) : activeItems.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-8 text-muted-foreground">
            <p className="text-sm font-medium">La orden está vacía</p>
          </div>
        ) : (
          <div className="space-y-3 mt-2">
            {activeItems.map((item) => (
              <div key={item.id} className="flex items-start gap-3 py-3 border-b border-border/40 last:border-0 group">
                <div className="bg-secondary/50 text-foreground font-bold text-sm w-8 h-8 rounded-lg flex items-center justify-center shrink-0">
                  {item.quantity}
                </div>
                <div className="flex-1 min-w-0 pt-1">
                  <p className="text-sm font-semibold text-foreground leading-tight">{item.product_name}</p>
                  {item.modifiers && item.modifiers.length > 0 && (
                    <div className="flex flex-wrap gap-1 mt-1.5">
                      {item.modifiers.map((mod: any, idx: number) => (
                        <span key={idx} className="text-[13px] font-semibold text-foreground/90 bg-secondary/40 px-1.5 py-0.5 rounded shadow-sm border border-border/50">
                          {mod.option_name}
                        </span>
                      ))}
                    </div>
                  )}
                  {item.notes &&
                    item.notes.trim() !==
                      (item.modifiers || []).map((m: any) => m.option_name).join(", ").trim() && (
                    <p className="text-[13px] font-semibold text-foreground/90 mt-1.5 leading-snug bg-secondary/10 p-1.5 rounded-md border-l-2 border-primary/50">{item.notes}</p>
                  )}
                </div>
                <div className="flex flex-col items-end gap-2 pt-1">
                  <span className="text-sm font-bold text-foreground">${(item.quantity * item.unit_price).toLocaleString()}</span>
                  <button
                    onClick={() => {
                      setCancelItem(item);
                      setCancelReason("");
                      setCancelQty(1);
                      setWasPreparedWaste(false);
                    }}
                    className="text-muted-foreground/50 hover:text-destructive opacity-0 group-hover:opacity-100 transition-all"
                    title="Cancelar item"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
            {cancelledItems.map((item) => (
              <div key={item.id} className="flex items-start gap-3 py-3 opacity-50 grayscale border-b border-border/20">
                <div className="bg-secondary/30 text-muted-foreground font-bold text-sm w-8 h-8 rounded-lg flex items-center justify-center shrink-0">
                  {item.quantity}
                </div>
                <div className="flex-1 min-w-0 pt-1">
                  <p className="text-sm font-medium line-through">{item.product_name}</p>
                  {item.cancellation_reason && <p className="text-xs text-destructive font-bold mt-1 bg-destructive/10 px-2 py-0.5 rounded-md w-fit">{item.cancellation_reason}</p>}
                </div>
                <span className="text-sm font-medium pt-1 line-through">${(item.quantity * item.unit_price).toLocaleString()}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Footer sticky bottom */}
      <div className="border-t border-border/50 px-5 py-4 bg-background/50 backdrop-blur-md">
        <div className="flex items-center justify-between mb-3">
          <span className="font-semibold text-sm text-muted-foreground uppercase tracking-widest">Total a Pagar</span>
          <span className="text-3xl font-bold tracking-tight text-foreground">${activeTotal.toLocaleString()}</span>
        </div>
        <div className="flex items-center gap-3">
          <Button variant="outline" className="h-12 flex-1 rounded-xl text-sm font-medium border-border/60 hover:bg-secondary/50 transition-colors">
            % Descuento
          </Button>
          {canCharge && (
            <>
              {onSplitSuccess && order.type === "mesa" && activeItems.length > 0 && (
                <Button
                  className="h-12 w-12 shrink-0 rounded-xl bg-orange-100 text-orange-600 hover:bg-orange-200 border border-orange-200 shadow-sm transition-all"
                  variant="outline"
                  onClick={() => setSplitOpen(true)}
                  title="Dividir Cuenta"
                >
                  <Scissors className="h-5 w-5" />
                </Button>
              )}
              <Button
                className="h-12 flex-[2] rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground font-bold text-base shadow-premium hover:shadow-premium-hover transition-all"
                onClick={() => onCheckout(order, activeTotal)}
                disabled={activeTotal === 0}
              >
                Cobrar Orden
              </Button>
            </>
          )}
        </div>
        {canCancelOrder && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setCancelOrderOpen(true)}
            className="mt-2.5 w-full h-9 rounded-xl text-xs font-semibold gap-1.5 border-destructive/40 text-destructive hover:bg-destructive/10 hover:text-destructive"
          >
            <Ban className="h-3.5 w-3.5" />
            {order.type === "domicilio" ? "Cancelar Domicilio" : "Cancelar Orden"}
          </Button>
        )}
      </div>

      {/* Edit client dialog */}
      <Dialog open={editClientOpen} onOpenChange={setEditClientOpen}>
        <DialogContent className="sm:max-w-sm rounded-2xl border-0 shadow-premium">
          <DialogHeader>
            <DialogTitle className="text-center text-xl font-bold tracking-tight mb-2">Editar Cliente</DialogTitle>
            <DialogDescription className="sr-only">Modifica el nombre del cliente asociado a esta orden</DialogDescription>
          </DialogHeader>
          <div className="space-y-3 mb-2">
            <Label className="text-xs font-semibold text-foreground/80 uppercase tracking-wider">Nombre del Cliente</Label>
            <Input
              autoFocus
              value={editingClientName}
              onChange={(e) => setEditingClientName(e.target.value)}
              placeholder="Ej. Juan Pérez"
              className="h-12 border-border/50 text-base"
            />
          </div>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="ghost" onClick={() => setEditClientOpen(false)} className="w-full font-semibold">Cancelar</Button>
            <Button onClick={handleEditClient} disabled={savingClient} className="w-full font-bold shadow-premium">
              {savingClient && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
              Guardar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Cancel confirmation dialog */}
      <Dialog
        open={!!cancelItem}
        onOpenChange={(v) => {
          if (!v) {
            setCancelItem(null);
            setWasPreparedWaste(false);
          }
        }}
      >
        <DialogContent className="sm:max-w-md rounded-2xl border-0 shadow-premium">
          <DialogHeader>
            <DialogTitle className="text-center text-xl font-bold tracking-tight mb-1">
              Cancelar Producto
            </DialogTitle>
            <DialogDescription className="text-sm text-center text-muted-foreground mb-2">
              {cancelItem
                ? `${cancelItem.quantity}x ${cancelItem.product_name ?? "Producto"}`
                : "¿Deseas cancelar este producto de la orden?"}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 mb-3">
            {cancelItem && cancelItem.quantity > 1 && (
              <div className="flex items-center justify-between p-3 rounded-xl bg-secondary/40 border border-border/60">
                <div>
                  <Label className="text-xs font-semibold text-foreground/80 uppercase tracking-wider">
                    Cantidad a cancelar
                  </Label>
                  <p className="text-xs text-muted-foreground">
                    De {cancelItem.quantity} unidades en la orden
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    size="icon"
                    variant="outline"
                    className="h-8 w-8 rounded-lg"
                    disabled={cancelQty <= 1}
                    onClick={() => setCancelQty((q) => Math.max(1, q - 1))}
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </Button>
                  <span className="w-8 text-center font-bold text-sm">{cancelQty}</span>
                  <Button
                    type="button"
                    size="icon"
                    variant="outline"
                    className="h-8 w-8 rounded-lg"
                    disabled={cancelQty >= cancelItem.quantity}
                    onClick={() =>
                      setCancelQty((q) => Math.min(cancelItem.quantity, q + 1))
                    }
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            )}

            <div className="space-y-2">
              <Label className="text-xs font-semibold text-foreground/80 uppercase tracking-wider">
                Estado del producto en cocina / barra
              </Label>
              <div className="grid grid-cols-1 gap-2">
                <button
                  type="button"
                  onClick={() => setWasPreparedWaste(false)}
                  className={`text-left p-3 rounded-xl border transition-all ${
                    !wasPreparedWaste
                      ? "border-primary bg-pastel-pink/50 ring-2 ring-primary/20"
                      : "border-border/60 bg-background hover:bg-secondary/40"
                  }`}
                >
                  <div className="text-sm font-semibold text-foreground">
                    No fue preparado / Sin desperdicio
                  </div>
                  <div className="text-xs text-muted-foreground mt-0.5">
                    Conserva o reintegra los insumos al stock útil.
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setWasPreparedWaste(true)}
                  className={`text-left p-3 rounded-xl border transition-all ${
                    wasPreparedWaste
                      ? "border-destructive bg-destructive/10 ring-2 ring-destructive/20"
                      : "border-border/60 bg-background hover:bg-secondary/40"
                  }`}
                >
                  <div className="text-sm font-semibold text-foreground">
                    Ya fue preparado / Desperdicio (Merma)
                  </div>
                  <div className="text-xs text-muted-foreground mt-0.5">
                    No devuelve al stock útil y registra la salida como merma en el Kardex.
                  </div>
                </button>
              </div>
            </div>

            <div className="space-y-2">
              <Label className="text-xs font-semibold text-foreground/80 uppercase tracking-wider">
                Motivo de Cancelación *
              </Label>
              <Textarea
                placeholder="Ej. El cliente cambió de sabor..."
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                rows={2}
                className="resize-none rounded-xl bg-secondary/30 border-border/50 focus:border-primary/50 transition-colors"
              />
            </div>
          </div>

          <DialogFooter className="gap-3 sm:gap-2 flex-col sm:flex-row">
            <Button
              variant="ghost"
              className="w-full sm:w-auto rounded-xl h-11"
              onClick={() => {
                setCancelItem(null);
                setWasPreparedWaste(false);
              }}
            >
              Atrás
            </Button>
            <Button
              className="w-full sm:w-auto rounded-xl h-11 bg-destructive hover:bg-destructive/90 text-white shadow-soft"
              disabled={!cancelReason.trim() || cancelItemMut.isPending}
              onClick={handleConfirmCancel}
            >
              {cancelItemMut.isPending && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
              Confirmar cancelación
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <SplitBillDialog
        open={splitOpen}
        onOpenChange={setSplitOpen}
        orderId={order.id}
        items={items}
        onSplitSuccess={(newId) => {
          if (onSplitSuccess) onSplitSuccess(newId);
        }}
      />

      <CancelOrderDialog
        open={cancelOrderOpen}
        onOpenChange={setCancelOrderOpen}
        order={order}
        activeItemsCount={activeItems.reduce((acc, i) => acc + i.quantity, 0)}
        onSuccess={() => onOrderCancelled?.(order)}
      />
    </div>
  );
}
