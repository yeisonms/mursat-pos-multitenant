import { useState } from "react";
import { CheckCircle, XCircle, MessageCircle, Clock, MapPin, Phone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import { reprintOrder } from "@/lib/printService";
import { formatWhatsAppPhone } from "@/lib/deliveryUtils";
import { formatDistanceToNow } from "date-fns";
import { es } from "date-fns/locale";
import type { Order } from "@/types/database";
import { useAudioStore } from "@/hooks/useAudioStore";

const REJECT_REASONS = [
  "Producto Agotado",
  "Fuera de Cobertura",
  "Cancelado por el cliente",
  "Otro",
];

interface Props {
  order: Order;
  restaurantName?: string;
  compact?: boolean;
}

export function WebOrderInboxCard({ order, restaurantName }: Props) {
  const [actionState, setActionState] = useState<"none" | "accept" | "reject">("none");
  const [estimatedTime, setEstimatedTime] = useState(15);
  const [rejectReason, setRejectReason] = useState("");
  const [loading, setLoading] = useState(false);
  const { tenant } = useAuth();
  const qc = useQueryClient();
  const { silenceOrder } = useAudioStore();

  const businessName = restaurantName?.trim() || tenant?.name || "";
  const formattedPhone = formatWhatsAppPhone(order.delivery_phone);

  const buildAcceptWhatsAppUrl = (): string | null => {
    if (!formattedPhone) return null;
    const deliveryType = order.type === "domicilio" ? "Domicilio" : "Retiro en local";
    const addressLine =
      order.type === "domicilio" && order.delivery_address
        ? `\n*Dirección:* ${order.delivery_address}`
        : "";
    const message =
      `¡Hola ${order.client_name || "Cliente"}! 👋\n` +
      `Confirmamos tu *Pedido #${order.order_number}*${businessName ? ` en *${businessName}*` : ""}.\n\n` +
      `• *Tipo de entrega:* ${deliveryType}${addressLine}\n` +
      `• *Tiempo estimado:* ${estimatedTime} minutos\n` +
      `• *Total:* $${Number(order.total_amount || 0).toLocaleString("es-CO")}\n\n` +
      `¡Gracias por tu compra! 🙌`;
    return `https://wa.me/${formattedPhone}?text=${encodeURIComponent(message)}`;
  };

  const buildRejectWhatsAppUrl = (): string | null => {
    if (!formattedPhone || !rejectReason) return null;
    const message =
      `Hola ${order.client_name || "Cliente"}, nos comunicamos${businessName ? ` de *${businessName}*` : ""} respecto a tu *Pedido #${order.order_number}*.\n\n` +
      `Lamentablemente *no podremos procesar tu pedido* en esta ocasión.\n\n` +
      `• *Motivo:* ${rejectReason}\n\n` +
      `Te pedimos disculpas por los inconvenientes.`;
    return `https://wa.me/${formattedPhone}?text=${encodeURIComponent(message)}`;
  };

  const handleConfirmAccept = async (openWhatsAppAfter: boolean) => {
    // Abrir pestaña de WhatsApp sincrónicamente en el gesto de clic para evitar bloqueo de popups,
    // antes de que la orden pase a 'en_preparacion' y salga de la bandeja.
    if (openWhatsAppAfter) {
      const waUrl = buildAcceptWhatsAppUrl();
      if (waUrl) {
        window.open(waUrl, "_blank", "noopener,noreferrer");
      } else {
        toast.warning("El pedido no tiene un teléfono válido para WhatsApp; se aceptará normalmente.");
      }
    }

    setLoading(true);
    try {
      const { error } = await supabase
        .from("orders")
        .update({ status: "en_preparacion", estimated_time: estimatedTime })
        .eq("id", order.id);
      if (error) throw error;
      qc.invalidateQueries({ queryKey: ["orders"] });
      toast.success(
        openWhatsAppAfter && formattedPhone
          ? "Pedido aceptado y WhatsApp abierto"
          : "Pedido aceptado"
      );
      await reprintOrder(order.id);
      setActionState("none");
    } catch (err: any) {
      toast.error(err?.message || "Error al aceptar");
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmReject = async (openWhatsAppAfter: boolean) => {
    if (!rejectReason) {
      toast.error("Selecciona un motivo de rechazo");
      return;
    }

    if (openWhatsAppAfter) {
      const waUrl = buildRejectWhatsAppUrl();
      if (waUrl) {
        window.open(waUrl, "_blank", "noopener,noreferrer");
      }
    }

    setLoading(true);
    try {
      const { error } = await supabase
        .from("orders")
        .update({ status: "cancelado", rejection_reason: rejectReason })
        .eq("id", order.id);
      if (error) throw error;
      qc.invalidateQueries({ queryKey: ["orders"] });
      toast.success("Pedido rechazado");
      setActionState("none");
    } catch (err: any) {
      toast.error(err?.message || "Error al rechazar");
    } finally {
      setLoading(false);
    }
  };

  const o = order;

  return (
    <div className="px-4 py-3 space-y-2 border-l-4 border-l-primary hover:bg-white/50 transition-colors">
      {/* Header */}
      <div className="flex items-center justify-between">
        <span className="font-bold text-base text-foreground">#{o.order_number}</span>
        <span className="text-xs font-medium text-primary bg-primary/10 px-2 py-1 rounded-full">
          hace {formatDistanceToNow(new Date(o.created_at), { locale: es })}
        </span>
      </div>

      {/* Client & details */}
      <div className="text-sm font-medium text-foreground/80">{o.client_name ?? "Cliente Web"}</div>
      {o.delivery_phone && (
        <div className="flex items-center gap-1 text-sm text-muted-foreground">
          <Phone className="h-3.5 w-3.5" /> {o.delivery_phone}
        </div>
      )}
      {o.delivery_address && (
        <div className="flex items-start gap-1 text-xs text-muted-foreground">
          <MapPin className="h-3 w-3 mt-0.5 shrink-0" />
          <span className="truncate">{o.delivery_address}</span>
        </div>
      )}

      {/* Total + action buttons */}
      <div className="flex items-center justify-between">
        <span className="font-bold text-lg text-foreground">
          ${Number(o.total_amount || 0).toLocaleString("es-CO")}
        </span>
        {actionState === "none" && (
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="destructive"
              className="h-9 px-3 rounded-lg text-xs gap-1.5"
              onClick={() => {
                silenceOrder(order.id);
                setActionState("reject");
                setRejectReason("");
              }}
            >
              <XCircle className="h-4 w-4" /> Rechazar
            </Button>
            <Button
              size="sm"
              className="h-9 px-3 rounded-lg text-xs gap-1.5"
              onClick={() => {
                silenceOrder(order.id);
                setActionState("accept");
              }}
            >
              <CheckCircle className="h-4 w-4" /> Aceptar
            </Button>
          </div>
        )}
      </div>

      {/* Accept form — 1-clic Aceptar + Enviar WhatsApp */}
      {actionState === "accept" && (
        <div className="bg-green-50 border border-green-200 rounded-lg p-3 space-y-3 animate-in slide-in-from-top-2 duration-200">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-green-600" />
              <Label className="text-sm font-semibold text-green-800">
                Tiempo estimado (min)
              </Label>
            </div>
            <Input
              type="number"
              min={1}
              value={estimatedTime}
              onChange={(e) => setEstimatedTime(parseInt(e.target.value) || 15)}
              className="h-9 w-24 text-center text-base font-bold border-green-300 bg-white focus-visible:ring-green-500"
            />
          </div>

          {formattedPhone ? (
            <div className="space-y-2">
              <Button
                size="sm"
                className="w-full h-10 bg-[#25D366] hover:bg-[#1da851] text-white gap-2 rounded-lg text-xs font-bold shadow-sm"
                onClick={() => handleConfirmAccept(true)}
                disabled={loading}
              >
                <MessageCircle className="h-4 w-4" />
                {loading ? "Confirmando..." : "Aceptar y Enviar WhatsApp"}
              </Button>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  className="flex-1 text-xs bg-white"
                  onClick={() => setActionState("none")}
                  disabled={loading}
                >
                  Cancelar
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="flex-1 text-xs border-green-400 text-green-800 bg-white hover:bg-green-100 gap-1"
                  onClick={() => handleConfirmAccept(false)}
                  disabled={loading}
                >
                  <CheckCircle className="h-3.5 w-3.5" />
                  Solo Aceptar
                </Button>
              </div>
            </div>
          ) : (
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={() => setActionState("none")}
                disabled={loading}
              >
                Cancelar
              </Button>
              <Button
                size="sm"
                className="flex-1 bg-green-600 hover:bg-green-700 text-white gap-1.5"
                onClick={() => handleConfirmAccept(false)}
                disabled={loading}
              >
                <CheckCircle className="h-4 w-4" />
                {loading ? "Guardando..." : "Confirmar Aceptación"}
              </Button>
            </div>
          )}
        </div>
      )}

      {/* Reject form — 1-clic Rechazar + Avisar por WhatsApp */}
      {actionState === "reject" && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-3 space-y-3 animate-in slide-in-from-top-2 duration-200">
          <Label className="text-sm font-semibold text-red-800">Motivo de rechazo</Label>
          <Select value={rejectReason} onValueChange={setRejectReason}>
            <SelectTrigger className="border-red-300 bg-white focus:ring-red-500">
              <SelectValue placeholder="Selecciona un motivo..." />
            </SelectTrigger>
            <SelectContent>
              {REJECT_REASONS.map((r) => (
                <SelectItem key={r} value={r}>
                  {r}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          {formattedPhone ? (
            <div className="space-y-2">
              <Button
                size="sm"
                variant="destructive"
                className="w-full h-10 gap-2 text-xs font-bold"
                onClick={() => handleConfirmReject(true)}
                disabled={loading || !rejectReason}
              >
                <MessageCircle className="h-4 w-4" />
                {loading ? "Guardando..." : "Rechazar y Avisar por WhatsApp"}
              </Button>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  className="flex-1 text-xs bg-white"
                  onClick={() => setActionState("none")}
                  disabled={loading}
                >
                  Cancelar
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="flex-1 text-xs border-red-300 text-red-700 bg-white hover:bg-red-100"
                  onClick={() => handleConfirmReject(false)}
                  disabled={loading || !rejectReason}
                >
                  Solo Rechazar
                </Button>
              </div>
            </div>
          ) : (
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={() => setActionState("none")}
                disabled={loading}
              >
                Cancelar
              </Button>
              <Button
                size="sm"
                variant="destructive"
                className="flex-1 gap-1.5"
                onClick={() => handleConfirmReject(false)}
                disabled={loading || !rejectReason}
              >
                <XCircle className="h-4 w-4" />
                {loading ? "Guardando..." : "Confirmar Rechazo"}
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
