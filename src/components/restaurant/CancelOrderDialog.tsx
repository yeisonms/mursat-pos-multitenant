import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Ban, Loader2, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useAuth } from "@/contexts/AuthContext";
import {
  cancelOrVoidOrder,
  getCancellationReasonPresets,
  isOpenOrderStatus,
  validateOrderCancellationReason,
  type CancelOrVoidOrderResult,
} from "@/lib/orderCancellation";
import type { Order } from "@/types/database";

const TYPE_LABELS: Record<Order["type"], string> = {
  domicilio: "Domicilio",
  mesa: "Mesa",
  recoger: "Mostrador",
};

interface CancelOrderDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  order: Order | null;
  activeItemsCount?: number;
  totalItemsCount?: number;
  onSuccess?: (result: CancelOrVoidOrderResult) => void;
}

export function CancelOrderDialog({
  open,
  onOpenChange,
  order,
  activeItemsCount,
  totalItemsCount,
  onSuccess,
}: CancelOrderDialogProps) {
  const { tenantId } = useAuth();
  const qc = useQueryClient();
  const [reason, setReason] = useState("");
  const [wasPrepared, setWasPrepared] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setReason("");
    setWasPrepared(false);
  }, [open, order?.id]);

  if (!order) return null;

  const isOpen = isOpenOrderStatus(order.status);
  const isDelivery = order.type === "domicilio";
  const presets = getCancellationReasonPresets(order.type, isOpen);
  const showWasteToggle = isOpen && (activeItemsCount ?? 1) > 0;
  const validation = validateOrderCancellationReason(reason);

  const titleText = isOpen
    ? isDelivery
      ? `Cancelar Domicilio #${order.order_number}`
      : `Cancelar Orden #${order.order_number}`
    : `Anular Venta #${order.order_number}`;

  const handleConfirm = async () => {
    if (!validation.valid) {
      toast.error(validation.error || "Ingresa el motivo.");
      return;
    }

    setSubmitting(true);
    try {
      const result = await cancelOrVoidOrder({
        order,
        reason: validation.cleanReason,
        wasPrepared: isOpen ? wasPrepared : false,
        tenantId,
        queryClient: qc,
      });

      if (result.mode === "open_cancelled") {
        const label = isDelivery
          ? `Domicilio #${order.order_number} cancelado`
          : `Orden #${order.order_number} cancelada`;
        const descParts = [
          wasPrepared
            ? "Merma registrada en inventario."
            : "Stock útil no afectado.",
          result.releasedTable ? "Mesa liberada." : "",
        ].filter(Boolean);
        toast.success(label, { description: descParts.join(" ") });
      } else {
        toast.success(`Venta #${order.order_number} anulada`, {
          description:
            "El inventario fue revertido en Kardex y el pago descontado del arqueo.",
        });
      }

      onOpenChange(false);
      onSuccess?.(result);
    } catch (err: any) {
      toast.error(
        err?.message ||
          (isOpen
            ? "No se pudo cancelar la orden"
            : "No se pudo anular la venta")
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!submitting) onOpenChange(next);
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-destructive">
            {isOpen ? (
              <Ban className="h-5 w-5" />
            ) : (
              <AlertTriangle className="h-5 w-5" />
            )}
            {titleText}
          </DialogTitle>
          <DialogDescription>
            {isOpen
              ? "La orden saldrá de pedidos en curso, liberará la mesa si aplica y quedará registrada en Auditoría."
              : "Esta acción revertirá automáticamente el stock en el Kardex y descontará el cobro del Arqueo de Caja del turno."}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3 py-1">
          {isOpen ? (
            <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-900 space-y-1">
              <p className="font-semibold">Resumen de cancelación:</p>
              <p>
                • Tipo / Cliente:{" "}
                <strong>
                  {TYPE_LABELS[order.type] ?? order.type}
                  {order.client_name ? ` — ${order.client_name}` : ""}
                </strong>
              </p>
              <p>
                • Monto:{" "}
                <strong>
                  ${Number(order.total_amount ?? 0).toLocaleString("es-CO")}
                </strong>
              </p>
              {typeof activeItemsCount === "number" && activeItemsCount > 0 && (
                <p>
                  • Unidades activas: <strong>{activeItemsCount} und</strong>
                </p>
              )}
            </div>
          ) : (
            <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-900 space-y-1">
              <p className="font-semibold">Resumen de reversión:</p>
              <p>
                • Monto a anular:{" "}
                <strong>
                  ${Number(order.total_amount ?? 0).toLocaleString("es-CO")}
                </strong>{" "}
                ({order.payment_method || "Sin medio"})
              </p>
              {typeof totalItemsCount === "number" && (
                <p>
                  • Artículos: <strong>{totalItemsCount} und</strong> retornarán
                  al inventario.
                </p>
              )}
            </div>
          )}

          {showWasteToggle && (
            <div className="space-y-2">
              <Label className="text-xs font-semibold text-foreground/80 uppercase tracking-wider">
                Estado del pedido en cocina / barra
              </Label>
              <div className="grid grid-cols-1 gap-2">
                <button
                  type="button"
                  onClick={() => setWasPrepared(false)}
                  className={`text-left p-2.5 rounded-xl border transition-all ${
                    !wasPrepared
                      ? "border-primary bg-pastel-pink/50 ring-2 ring-primary/20"
                      : "border-border/60 bg-background hover:bg-secondary/40"
                  }`}
                >
                  <div className="text-xs font-semibold text-foreground">
                    No fue preparado / Sin desperdicio
                  </div>
                  <div className="text-[11px] text-muted-foreground mt-0.5">
                    Conserva el stock útil sin registrar salidas.
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setWasPrepared(true)}
                  className={`text-left p-2.5 rounded-xl border transition-all ${
                    wasPrepared
                      ? "border-destructive bg-destructive/10 ring-2 ring-destructive/20"
                      : "border-border/60 bg-background hover:bg-secondary/40"
                  }`}
                >
                  <div className="text-xs font-semibold text-foreground">
                    Ya fue preparado / Desperdicio (Merma)
                  </div>
                  <div className="text-[11px] text-muted-foreground mt-0.5">
                    Registra la salida de los productos/insumos como merma en el
                    Kardex.
                  </div>
                </button>
              </div>
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="cancel-order-reason" className="text-xs font-semibold">
              {isOpen
                ? "Motivo de cancelación *"
                : "Motivo de anulación o devolución *"}
            </Label>
            <div className="flex flex-wrap gap-1.5 pb-1">
              {presets.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setReason(preset)}
                  className="text-[11px] px-2.5 py-1 rounded-full bg-secondary hover:bg-secondary/80 text-foreground transition-colors"
                >
                  {preset}
                </button>
              ))}
            </div>
            <Textarea
              id="cancel-order-reason"
              rows={2}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={
                isOpen
                  ? "Describe brevemente por qué se cancela esta orden..."
                  : "Describe brevemente por qué se anula esta venta..."
              }
              className="text-sm"
            />
          </div>
        </div>

        <DialogFooter className="gap-2">
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={submitting}
          >
            Atrás
          </Button>
          <Button
            variant="destructive"
            onClick={handleConfirm}
            disabled={submitting || !validation.valid}
            className="gap-1.5"
          >
            {submitting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : isOpen ? (
              <Ban className="h-4 w-4" />
            ) : (
              <RotateCcw className="h-4 w-4" />
            )}
            {isOpen ? "Confirmar Cancelación" : "Confirmar Anulación"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
