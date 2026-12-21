import { useState, useEffect } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Minus, Plus, X, Receipt, ShoppingCart, ArrowLeft, RotateCcw, ArrowRightLeft, Bell, BellRing, Check, Ban } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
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
import {
  useAreas,
  useTablesByArea,
  getTableVisualState,
  syncTableOccupancyAfterChange,
} from "@/hooks/useTables";
import { useAuth } from "@/contexts/AuthContext";
import { useOpenTable } from "@/hooks/useOpenTable";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { useIsMobile } from "@/hooks/use-mobile";
import { useRestaurantInfo } from "@/hooks/useRestaurantInfo";
import { CheckoutDialog, type CheckoutConfirmData } from "@/components/restaurant/CheckoutDialog";
import { MoveTableDialog } from "@/components/restaurant/MoveTableDialog";
import { recordOrderCreditCharge } from "@/lib/creditUtils";
import type { Order, OrderItem, Table } from "@/types/database";
import type { CartItem } from "@/components/restaurant/NewOrderSheet";
import { useFavoriteProducts } from "@/hooks/useOrders";
import { usePendingTableRequests, useApproveTableRequest, useRejectTableRequest, useTenantTablesMap } from "@/hooks/useTableOrderRequests";
import { usePendingWaiterCalls, useAttendWaiterCall } from "@/hooks/useWaiterCalls";
import { shouldRoleReceiveWaiterCalls } from "@/lib/waiterCalls";
import { printComanda, printSaleReceiptSmart } from "@/lib/printService";
import { OrderDetailPanel } from "@/components/restaurant/OrderDetailPanel";
import { Sheet, SheetContent } from "@/components/ui/sheet";

const GRID_ROWS = 8;
const GRID_COLS = 10;

// ──────────────────────────────────────────────────────────────
// Main Page
// ──────────────────────────────────────────────────────────────
export default function TablesMapPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const qc = useQueryClient();
  const { user, role, tenantId, tenant, isSuperadmin, hasModule } = useAuth();
  const canReceiveWaiterCalls =
    (!hasModule || hasModule("usa_mesas")) &&
    shouldRoleReceiveWaiterCalls(role, tenant?.settings, isSuperadmin);
  const autoPrintReceipt = hasModule("auto_impresion_recibo");
  const isMobile = useIsMobile();
  const { info: restaurantInfo } = useRestaurantInfo();
  const tipRate = restaurantInfo?.default_tip_percentage ?? 0;
  const canCheckout = role === "admin" || role === "cajero";

  const { data: profile } = useQuery({
    queryKey: ["profile", user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select("full_name")
        .eq("id", user!.id)
        .single();
      if (error) throw error;
      return data;
    },
    enabled: !!user?.id,
  });

  const { data: areas = [], isLoading: areasLoading } = useAreas();
  const [activeAreaId, setActiveAreaId] = useState<string | null>(null);
  const selectedAreaId = activeAreaId || (areas.length > 0 ? areas[0].id : null);
  const { data: tables = [] } = useTablesByArea(selectedAreaId);
  const { data: allTenantTables = [] } = useTenantTablesMap(!!tenantId);
  const { data: pendingTableRequests = [] } = usePendingTableRequests();
  const { data: pendingWaiterCalls = [] } = usePendingWaiterCalls(canReceiveWaiterCalls);
  const attendWaiterCall = useAttendWaiterCall();
  const approveTableRequest = useApproveTableRequest();
  const rejectTableRequest = useRejectTableRequest();

  const tableIds = tables.map((t) => t.id);
  const { data: allActiveOrders = [] } = useQuery({
    queryKey: ["active-orders", tableIds],
    queryFn: async () => {
      if (tableIds.length === 0) return [];
      const { data, error } = await supabase
        .from("orders")
        .select("*")
        .in("table_id", tableIds)
        .neq("status", "cerrado")
        .neq("status", "cancelado")
        .order("created_at", { ascending: true });
      if (error) throw error;
      return data;
    },
    enabled: tableIds.length > 0,
  });

  // Fetch waiter names from both tables and active orders (handles stale table.current_waiter_id)
  const waiterIds = Array.from(
    new Set(
      [
        ...tables.map((t) => t.current_waiter_id),
        ...allActiveOrders.map((o) => o.waiter_id),
      ].filter((id): id is string => Boolean(id))
    )
  );
  const { data: waiterProfiles = [] } = useQuery({
    queryKey: ["waiter-profiles", waiterIds],
    queryFn: async () => {
      if (waiterIds.length === 0) return [];
      const { data, error } = await supabase
        .from("profiles")
        .select("id, full_name")
        .in("id", waiterIds);
      if (error) throw error;
      return data as { id: string; full_name: string | null }[];
    },
    enabled: waiterIds.length > 0,
  });
  const waiterNameMap = Object.fromEntries(
    waiterProfiles.map((p) => [p.id, p.full_name ?? ""])
  );

  const openTable = useOpenTable();

  // Dialog/Drawer state for opening a free table
  const [dialogTable, setDialogTable] = useState<Table | null>(null);
  const [dinerCount, setDinerCount] = useState(1);
  const [comment, setComment] = useState("");

  // Selected table derived from live query data so it never holds stale status/order pointers
  const [selectedTableId, setSelectedTableId] = useState<string | null>(null);
  const selectedTable = selectedTableId
    ? tables.find((t) => t.id === selectedTableId) ??
      allTenantTables.find((t) => t.id === selectedTableId) ??
      null
    : null;
  const [moveTableOpen, setMoveTableOpen] = useState(false);

  // Checkout state
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [checkoutOrderId, setCheckoutOrderId] = useState<string | null>(null);
  const [checkoutOrderNumber, setCheckoutOrderNumber] = useState<number | null>(null);
  const [checkoutTable, setCheckoutTable] = useState<Table | null>(null);
  const [checkoutConsumedTotal, setCheckoutConsumedTotal] = useState(0);
  const [checkoutOrderOverride, setCheckoutOrderOverride] = useState<any>(null);
  const [closing, setClosing] = useState(false);

  const [activeOrderId, setActiveOrderId] = useState<string | null>(null);

  // Auto-seleccionar mesa cuando se navega desde notificación/campana (/restaurant/tables?mesa=<id>)
  const requestedMesaId = searchParams.get("mesa");
  useEffect(() => {
    if (!requestedMesaId) return;
    const target =
      tables.find((t) => t.id === requestedMesaId) ||
      allTenantTables.find((t) => t.id === requestedMesaId);
    if (!target) return;
    if (target.area_id && target.area_id !== selectedAreaId) {
      setActiveAreaId(target.area_id);
    }
    setSelectedTableId(target.id);
    setActiveOrderId(null);
    const next = new URLSearchParams(searchParams);
    next.delete("mesa");
    setSearchParams(next, { replace: true });
  }, [requestedMesaId, tables, allTenantTables, selectedAreaId, searchParams, setSearchParams]);

  const handleSplitSuccess = async (newOrderId: string) => {
    try {
      const { data: newOrderData, error } = await supabase
        .from("orders")
        .select("*")
        .eq("id", newOrderId)
        .single();
      if (error) throw error;
      if (newOrderData) {
        setCheckoutOrderId(newOrderData.id);
        setCheckoutOrderNumber(newOrderData.order_number);
        setCheckoutTable(selectedTable);
        setCheckoutConsumedTotal(newOrderData.total_amount || 0);
        setCheckoutOrderOverride(newOrderData);
        setCheckoutOpen(true);
      }
    } catch (err) {
      console.error("Error fetching split order for checkout:", err);
      toast.error("Cuenta dividida, pero no se pudo abrir el cobro automáticamente.");
    }
  };

  const activeOrdersForSelectedTable = selectedTable
    ? allActiveOrders.filter(o => o.table_id === selectedTable.id)
    : [];

  const pendingRequestsForSelectedTable = selectedTable
    ? pendingTableRequests.filter((r) => r.table_id === selectedTable.id)
    : [];

  const pendingWaiterCallsForSelectedTable = selectedTable
    ? pendingWaiterCalls.filter((c) => c.table_id === selectedTable.id)
    : [];

  const selectedOrder = activeOrderId
    ? allActiveOrders.find(o => o.id === activeOrderId)
    : null;

  const tableAt = (x: number, y: number) =>
    tables.find((t) => t.x_position === x && t.y_position === y);

  const handleTableClick = (table: Table) => {
    setSelectedTableId(table.id);
    setActiveOrderId(null); // Reset detail view to show Dashboard
  };

  const handleOpenTable = async () => {
    if (!dialogTable || !user) return;
    try {
      const order = await openTable.mutateAsync({
        tableId: dialogTable.id,
        areaId: dialogTable.area_id!,
        waiterId: user.id,
        dinerCount: dinerCount,
        comment: comment || null,
      });
      toast.success("Mesa abierta");
      setDialogTable(null);
      setDialogTable(null);
      navigate(`/restaurant/tables/${order.id}/take-order`);
    } catch {
      toast.error("Error al abrir mesa");
    }
  };

  const handleCheckout = async (data: CheckoutConfirmData) => {
    const targetOrderId = checkoutOrderOverride?.id || checkoutOrderId;
    if (!targetOrderId || !checkoutTable) return;
    setClosing(true);
    try {
      // Get existing items total and details for receipt printing
      const { data: orderItems } = await supabase
        .from("order_items")
        .select("id, order_id, product_id, quantity, unit_price, notes, modifiers, products:product_id(name)")
        .eq("order_id", targetOrderId)
        .neq("status", "cancelado");
      const consumedTotal = (orderItems ?? []).reduce((s, i) => s + i.unit_price * i.quantity, 0);
      const effectiveDiscount = Math.max(0, Number(data.discountAmount || 0));
      const netSubtotal = Math.max(0, consumedTotal - effectiveDiscount);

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
              order_id: targetOrderId,
              cash_register_id: openRegisterId,
              amount: sp.amount,
              method: sp.method,
            }))
          : [
              {
                order_id: targetOrderId,
                cash_register_id: openRegisterId,
                amount: data.grandTotal,
                method: data.paymentMethod,
              },
            ];
      const { error: payErr } = await supabase.from("payments").insert(paymentRows);
      if (payErr) throw payErr;

      const closedAt = new Date().toISOString();
      const { error: orderErr } = await supabase
        .from("orders")
        .update({
          status: "cerrado",
          total_amount: netSubtotal,
          tip_amount: data.tipAmount,
          closed_at: closedAt,
          payment_method: data.paymentMethod,
          ...(data.creditCustomer
            ? {
                customer_id: data.creditCustomer.id,
                client_name: data.creditCustomer.name,
              }
            : {}),
        })
        .eq("id", targetOrderId);
      if (orderErr) throw orderErr;

      if (data.creditCustomer && (data.creditAmount ?? 0) > 0) {
        const creditRes = await recordOrderCreditCharge({
          tenantId,
          customer: data.creditCustomer,
          orderId: targetOrderId,
          orderNumber: checkoutOrderOverride?.order_number ?? checkoutOrderNumber ?? null,
          cashRegisterId: openRegisterId,
          creditAmount: data.creditAmount!,
          notes: data.creditNotes,
          createdBy: user?.id ?? null,
        });
        if (!creditRes.ok && creditRes.missingTable) {
          toast.warning("Cuenta cerrada, pero falta ejecutar 06_customers_credits_multitenant.sql en Supabase.");
        }
        qc.invalidateQueries({ queryKey: ["credit-transactions"] });
        qc.invalidateQueries({ queryKey: ["credit-balance"] });
      }

      if (checkoutTable.id) {
        await syncTableOccupancyAfterChange(checkoutTable.id);
      }

      const baseOrder = (checkoutOrderOverride ??
        allActiveOrders.find((o) => o.id === targetOrderId)) as Partial<Order> | undefined;
      const closedOrder: Order = {
        ...(baseOrder as Order),
        id: targetOrderId,
        tenant_id: tenantId ?? baseOrder?.tenant_id,
        order_number: baseOrder?.order_number ?? checkoutOrderNumber ?? 0,
        table_id: checkoutTable.id,
        waiter_id: baseOrder?.waiter_id ?? user?.id ?? null,
        customer_id: data.creditCustomer?.id ?? baseOrder?.customer_id ?? null,
        client_name: data.creditCustomer?.name ?? baseOrder?.client_name ?? null,
        general_notes: baseOrder?.general_notes ?? null,
        status: "cerrado",
        type: (baseOrder?.type ?? "mesa") as Order["type"],
        total_amount: netSubtotal,
        tip_amount: data.tipAmount,
        diner_count: baseOrder?.diner_count ?? null,
        created_at: baseOrder?.created_at ?? closedAt,
        closed_at: closedAt,
        invoice_status: baseOrder?.invoice_status ?? null,
        payment_method: data.paymentMethod,
        delivery_address: baseOrder?.delivery_address ?? null,
        delivery_phone: baseOrder?.delivery_phone ?? null,
        delivery_fee: baseOrder?.delivery_fee ?? null,
        rejection_reason: baseOrder?.rejection_reason ?? null,
        estimated_time: baseOrder?.estimated_time ?? null,
      };
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const receiptItems: OrderItem[] = (orderItems ?? []).map((it: any) => ({
        id: it.id,
        order_id: it.order_id ?? targetOrderId,
        product_id: it.product_id,
        product_name: it.products?.name || "Producto",
        quantity: it.quantity,
        unit_price: it.unit_price,
        notes: it.notes ?? null,
        modifiers: it.modifiers ?? [],
      }));
      const triggerReceiptPrint = () => {
        void printSaleReceiptSmart({
          tenantId,
          tenantSettings: tenant?.settings,
          order: closedOrder,
          items: receiptItems,
          tableName: checkoutTable.name,
          staffName: profile?.full_name || user?.email || "Caja",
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

      qc.invalidateQueries({ queryKey: ["orders"] });
      qc.invalidateQueries({ queryKey: ["active-orders"] });
      qc.invalidateQueries({ queryKey: ["tables"] });
      qc.invalidateQueries({ queryKey: ["sales-orders"] });
      qc.invalidateQueries({ queryKey: ["committed-stock"] });
      toast.success("Mesa cerrada y cobro registrado", {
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
      setCheckoutOpen(false);

      if (targetOrderId === activeOrderId) {
        setActiveOrderId(null);
      }
      setCheckoutOrderOverride(null);

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } catch (err: any) {
      toast.error(err?.message || "Error al cerrar mesa");
    } finally {
      setClosing(false);
    }
  };

  // Shared form for opening a table
  const openTableForm = (
    <div className="space-y-5 px-1">
      <div>
        <Label className="text-base font-medium">Personas</Label>
        <div className="flex items-center gap-4 mt-2">
          <Button variant="outline" size="icon" className="h-12 w-12 rounded-xl text-lg" onClick={() => setDinerCount(Math.max(1, dinerCount - 1))}>
            <Minus className="h-5 w-5" />
          </Button>
          <span className="text-2xl font-bold w-10 text-center">{dinerCount}</span>
          <Button variant="outline" size="icon" className="h-12 w-12 rounded-xl text-lg" onClick={() => setDinerCount(dinerCount + 1)}>
            <Plus className="h-5 w-5" />
          </Button>
        </div>
      </div>
      <div className="border-t border-border pt-4">
        <Label className="text-base font-medium">Camarero</Label>
        <p className="text-sm text-muted-foreground mt-1">{profile?.full_name ?? user?.email ?? "—"}</p>
      </div>
      <div className="border-t border-border pt-4">
        <Label className="text-base font-medium">Comentario</Label>
        <Textarea placeholder="Notas opcionales..." value={comment} onChange={(e) => setComment(e.target.value)} rows={2} className="mt-2" />
      </div>
    </div>
  );

  const openTableButton = (
    <Button onClick={handleOpenTable} disabled={openTable.isPending} className="w-full h-12 text-base font-semibold">
      {openTable.isPending && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
      Abrir nueva cuenta
    </Button>
  );

  // ── TableDashboard component ──
  const renderTableDashboard = () => (
    <div className="flex-1 flex flex-col pt-4 overflow-y-auto">
      <div className="px-6 pb-4">
        <Button
          className="w-full h-12 text-base font-bold text-white shadow-md bg-green-500 hover:bg-green-600"
          onClick={() => {
            if (selectedTable) {
              setDialogTable(selectedTable);
              setDinerCount(1);
              setComment("");
            }
          }}
        >
          <Plus className="h-5 w-5 mr-2" />
          Abrir Nueva Cuenta
        </Button>
      </div>

      <div className="flex-1 px-4 space-y-3 pb-8">
        {pendingWaiterCallsForSelectedTable.length > 0 && (
          <div className="space-y-2 mb-4">
            <Label className="text-sm text-sky-700 px-2 font-semibold flex items-center gap-1.5">
              <BellRing className="h-4 w-4" />
              Llamado a mesero activo
            </Label>
            {pendingWaiterCallsForSelectedTable.map((call) => (
              <div
                key={call.id}
                className="bg-sky-50 border border-sky-300 rounded-xl p-3.5 space-y-2 shadow-sm"
              >
                <div className="text-xs font-bold text-sky-950">
                  {call.reason}
                  {call.diner_name ? ` · ${call.diner_name}` : ""}
                </div>
                {call.note && <p className="text-xs text-sky-900">{call.note}</p>}
                <Button
                  size="sm"
                  className="w-full gap-1.5 bg-sky-600 hover:bg-sky-700 text-white"
                  disabled={attendWaiterCall.isPending}
                  onClick={async () => {
                    try {
                      await attendWaiterCall.mutateAsync(call.id);
                      toast.success(`Mesa ${selectedTable?.name} marcada como atendida`);
                    } catch {
                      toast.error("No se pudo marcar como atendida");
                    }
                  }}
                >
                  <Check className="h-3.5 w-3.5" />
                  Marcar como atendido
                </Button>
              </div>
            ))}
          </div>
        )}

        {pendingRequestsForSelectedTable.length > 0 && (
          <div className="space-y-2.5 mb-4">
            <Label className="text-sm text-amber-700 px-2 font-semibold flex items-center gap-1.5">
              <Bell className="h-4 w-4" />
              Pedidos desde App Comensal ({pendingRequestsForSelectedTable.length})
            </Label>
            {pendingRequestsForSelectedTable.map((req) => {
              const fallbackOrder =
                activeOrdersForSelectedTable.find((o) => o.id === req.order_id) ||
                activeOrdersForSelectedTable[0] ||
                null;
              return (
                <div
                  key={req.id}
                  className="bg-amber-50/90 border border-amber-300 rounded-xl p-3.5 space-y-2.5 shadow-sm"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold uppercase tracking-wide text-amber-900">
                      Ronda pendiente {req.diner_name ? `· ${req.diner_name}` : ""}
                    </span>
                    <span className="text-sm font-extrabold text-amber-950">
                      ${Number(req.total_amount || 0).toLocaleString("es-CO")}
                    </span>
                  </div>
                  <ul className="text-xs text-amber-950 space-y-1">
                    {(req.items || []).map((it, idx) => (
                      <li key={idx}>
                        • <strong>{it.quantity}x {it.product_name}</strong>
                        {it.modifiers && it.modifiers.length > 0
                          ? ` (${it.modifiers.map((m) => m.option_name).join(", ")})`
                          : ""}
                        {it.notes ? ` — "${it.notes}"` : ""}
                      </li>
                    ))}
                  </ul>
                  {req.notes && (
                    <p className="text-xs text-amber-900 italic">Nota: {req.notes}</p>
                  )}
                  <div className="flex gap-2 pt-1">
                    <Button
                      size="sm"
                      className="flex-1 gap-1 bg-emerald-600 hover:bg-emerald-700 text-white"
                      disabled={approveTableRequest.isPending}
                      onClick={async () => {
                        try {
                          await approveTableRequest.mutateAsync({
                            request: req,
                            tableName: selectedTable?.name,
                            fallbackOrderId: fallbackOrder?.id ?? null,
                            orderNumber: fallbackOrder?.order_number ?? null,
                          });
                          toast.success(`Pedido agregado a Mesa ${selectedTable?.name}`);
                        } catch (err: any) {
                          toast.error(err?.message || "No se pudo aprobar el pedido");
                        }
                      }}
                    >
                      <Check className="h-3.5 w-3.5" />
                      {activeOrdersForSelectedTable.length === 0
                        ? "Aprobar y abrir mesa"
                        : "Aprobar y enviar a cocina"}
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="gap-1 text-destructive border-destructive/30 hover:bg-destructive/10"
                      disabled={rejectTableRequest.isPending}
                      onClick={async () => {
                        try {
                          await rejectTableRequest.mutateAsync({ requestId: req.id });
                          toast.info("Solicitud rechazada");
                        } catch (err: any) {
                          toast.error(err?.message || "No se pudo rechazar");
                        }
                      }}
                    >
                      <Ban className="h-3.5 w-3.5" />
                      Rechazar
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <Label className="text-sm text-muted-foreground px-2 font-medium">Cuentas Activas ({activeOrdersForSelectedTable.length})</Label>

        {activeOrdersForSelectedTable.length === 0 ? (
          <div className="flex flex-col items-center justify-center p-8 text-center text-muted-foreground bg-accent/30 rounded-2xl border border-dashed mx-2 mt-4">
            <ShoppingCart className="h-10 w-10 mb-3 opacity-20" />
            <p className="text-sm font-medium">Mesa vacía</p>
            <p className="text-xs mt-1">Acá aparecerán los pedidos de la mesa.</p>
          </div>
        ) : (
          activeOrdersForSelectedTable.map(order => (
            <button
              key={order.id}
              onClick={() => setActiveOrderId(order.id)}
              className="w-full text-left bg-card hover:bg-accent border shadow-sm p-4 rounded-xl flex items-center justify-between transition-all"
            >
              <div>
                <p className="font-bold text-base flex items-center gap-2">
                  <span>Venta #{order.order_number}</span>
                  {order.client_name && (
                    <span className="text-xs font-normal text-muted-foreground bg-accent px-2 py-0.5 rounded-full">
                      {order.client_name}
                    </span>
                  )}
                </p>
                <div className="flex items-center gap-3 mt-1.5 text-xs text-muted-foreground font-medium">
                  {order.waiter_id && waiterNameMap[order.waiter_id] && (
                    <span>🧑‍🍳 {waiterNameMap[order.waiter_id]}</span>
                  )}
                  {order.diner_count && (
                    <span>👤 x{order.diner_count}</span>
                  )}
                </div>
              </div>
              <div className="text-right flex flex-col items-end gap-1">
                <span className="text-lg font-bold text-primary">
                  ${(order.total_amount || 0).toLocaleString()}
                </span>
                <span className="text-[10px] uppercase font-bold text-primary/80 bg-primary/10 px-2 py-0.5 rounded-sm">
                  {order.status}
                </span>
              </div>
            </button>
          ))
        )}
      </div>
    </div>
  );

  // ── Table grid (shared between mobile and desktop) ──
  const mobileTableGrid = (
    <div className="grid grid-cols-3 gap-3 p-4">
      {tables.map((table) => {
        const activeOrdersOnTable = allActiveOrders.filter((o) => o.table_id === table.id);
        const isOccupied = activeOrdersOnTable.length > 0;
        const isSelected = selectedTable?.id === table.id;
        const { backgroundColor } = getTableVisualState(table, isOccupied);
        const tileWaiterId = table.current_waiter_id || activeOrdersOnTable[0]?.waiter_id;
        const pendingReqCount = pendingTableRequests.filter((r) => r.table_id === table.id).length;
        const hasWaiterCall = pendingWaiterCalls.some((c) => c.table_id === table.id);
        return (
          <button
            key={table.id}
            onClick={() => handleTableClick(table)}
            className={`relative flex flex-col items-center justify-center gap-1 text-white font-bold aspect-square transition-all hover:scale-[1.02] active:scale-95 shadow-md ${table.shape === "round" ? "rounded-full" : "rounded-2xl"
              } ${isSelected ? "ring-4 ring-primary ring-offset-2 ring-offset-background shadow-premium" : hasWaiterCall ? "ring-4 ring-sky-400 ring-offset-2 ring-offset-background" : ""}`}
            style={{
              backgroundColor,
              minHeight: 72,
            }}
          >
            {hasWaiterCall && (
              <span className="absolute -top-1.5 -left-1.5 min-w-[22px] h-[22px] px-1 rounded-full bg-sky-600 text-white text-[10px] font-extrabold flex items-center justify-center ring-2 ring-white animate-pulse">
                <BellRing className="w-3 h-3" />
              </span>
            )}
            {pendingReqCount > 0 && (
              <span className="absolute -top-1.5 -right-1.5 min-w-[22px] h-[22px] px-1 rounded-full bg-amber-500 text-white text-[11px] font-extrabold flex items-center justify-center ring-2 ring-white animate-pulse">
                {pendingReqCount}
              </span>
            )}
            <span className="text-xl leading-none tracking-tight">{table.name}</span>
            {isOccupied && tileWaiterId && waiterNameMap[tileWaiterId] && (
              <span className="text-[10px] uppercase font-medium leading-tight opacity-90 max-w-full truncate px-2 text-center bg-black/20 rounded-full py-0.5 mt-1">
                {waiterNameMap[tileWaiterId]}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );

  return (
    <div className="flex flex-col h-full bg-background/50">
      {/* Area Tabs + Legend */}
      {areas.length > 0 && (
        <div className="flex items-center justify-between flex-wrap gap-2 px-6 py-3 border-b border-border/50 bg-background/80 backdrop-blur-md shrink-0 sticky top-0 z-20">
          <div className="flex items-center gap-2 overflow-x-auto">
            {areas.map((area) => {
              const isActive = area.id === selectedAreaId;
              return (
                <button
                  key={area.id}
                  onClick={() => { setActiveAreaId(area.id); setSelectedTableId(null); }}
                  className={`px-5 py-2 text-sm font-semibold rounded-full transition-all whitespace-nowrap ${isActive ? "bg-primary text-primary-foreground shadow-sm" : "bg-secondary/50 text-muted-foreground hover:bg-secondary hover:text-foreground"
                    }`}
                >
                  {area.name}
                </button>
              );
            })}
          </div>
          <div className="flex items-center gap-3 text-xs font-medium text-muted-foreground shrink-0">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: "#10b981" }} />
              Libre
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: "#f97316" }} />
              Ocupada
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: "#3b82f6" }} />
              Control impreso
            </span>
          </div>
        </div>
      )}

      {/* Pending Waiter Calls Banner */}
      {canReceiveWaiterCalls && pendingWaiterCalls.length > 0 && (
        <div className="px-6 py-2.5 bg-sky-50 border-b border-sky-200 flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2 text-sky-900 text-sm font-medium">
            <BellRing className="h-4 w-4 text-sky-600 animate-bounce" />
            <span>
              <strong>{pendingWaiterCalls.length}</strong> mesa(s) llamando al mesero
            </span>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            {pendingWaiterCalls.map((call) => {
              const targetTable =
                tables.find((t) => t.id === call.table_id) ||
                allTenantTables.find((t) => t.id === call.table_id);
              const tableLabel = targetTable ? `Mesa ${targetTable.name}` : "Mesa";
              return (
                <div key={call.id} className="flex items-center gap-1">
                  <Button
                    size="sm"
                    className="h-7 text-xs bg-sky-600 hover:bg-sky-700 text-white gap-1"
                    disabled={attendWaiterCall.isPending}
                    onClick={async () => {
                      try {
                        await attendWaiterCall.mutateAsync(call.id);
                        toast.success(`${tableLabel} marcada como atendida`);
                      } catch {
                        toast.error("No se pudo marcar como atendida");
                      }
                    }}
                  >
                    <Check className="h-3 w-3" />
                    Atender {tableLabel}
                  </Button>
                  {targetTable && (
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 text-xs border-sky-300 bg-white text-sky-900 hover:bg-sky-100"
                      onClick={() => {
                        if (targetTable.area_id && targetTable.area_id !== selectedAreaId) {
                          setActiveAreaId(targetTable.area_id);
                        }
                        handleTableClick(targetTable);
                      }}
                    >
                      Ver
                    </Button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Pending App Comensal Requests Banner */}
      {pendingTableRequests.length > 0 && (
        <div className="px-6 py-2.5 bg-amber-50 border-b border-amber-200 flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2 text-amber-900 text-sm font-medium">
            <Bell className="h-4 w-4 text-amber-600 animate-bounce" />
            <span>
              Tienes <strong>{pendingTableRequests.length}</strong> pedido(s) pendiente(s) de App Comensal
            </span>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            {pendingTableRequests.map((req) => {
              const targetTable =
                tables.find((t) => t.id === req.table_id) ||
                allTenantTables.find((t) => t.id === req.table_id);
              if (!targetTable) {
                return (
                  <Button
                    key={req.id}
                    size="sm"
                    variant="outline"
                    className="h-7 text-xs border-amber-400 bg-white text-amber-950 hover:bg-amber-100"
                    onClick={() => toast.info("Selecciona la sala de la mesa para revisar este pedido.")}
                  >
                    Pedido pendiente
                  </Button>
                );
              }
              return (
                <Button
                  key={req.id}
                  size="sm"
                  variant="outline"
                  className="h-7 text-xs border-amber-400 bg-white text-amber-950 hover:bg-amber-100"
                  onClick={() => {
                    if (targetTable.area_id && targetTable.area_id !== selectedAreaId) {
                      setActiveAreaId(targetTable.area_id);
                    }
                    handleTableClick(targetTable);
                  }}
                >
                  Revisar Mesa {targetTable.name}
                </Button>
              );
            })}
          </div>
        </div>
      )}

      {/* Main content */}
      <div className="flex-1 overflow-hidden">
        {areasLoading ? (
          <div className="flex items-center justify-center h-full">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        ) : !selectedAreaId ? (
          <div className="flex items-center justify-center h-full text-muted-foreground">
            No hay salas configuradas
          </div>
        ) : isMobile ? (
          /* ── MOBILE: split panel ── */
          <div className="flex h-full">
            {/* Left: table list (scrollable) */}
            <div
              className={`overflow-y-auto border-r border-border transition-all duration-200 ${selectedTable ? "w-[30%]" : "w-full"
                }`}
            >
              {selectedTable ? (
                /* Compact single-column when panel is open */
                <div className="flex flex-col gap-2 p-2">
                  {tables.map((table) => {
                    const isOccupied = allActiveOrders.some((o) => o.table_id === table.id);
                    const isSelected = selectedTable?.id === table.id;
                    const { backgroundColor } = getTableVisualState(table, isOccupied);
                    return (
                      <button
                        key={table.id}
                        onClick={() => handleTableClick(table)}
                        className={`flex flex-col items-center justify-center text-white font-bold py-3 transition-all ${table.shape === "round" ? "rounded-full" : "rounded-xl"
                          } ${isSelected ? "ring-2 ring-white ring-offset-1" : ""}`}
                        style={{
                          backgroundColor,
                          minHeight: 56,
                        }}
                      >
                        <span className="text-sm leading-none">{table.name}</span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                mobileTableGrid
              )}
            </div>

            {/* Right: order detail panel / Dashboard */}
            {selectedTable && (
              <div className="flex-1 overflow-hidden flex flex-col bg-background">
                {activeOrderId && selectedOrder ? (
                  <OrderDetailPanel
                    order={selectedOrder}
                    waiterName={selectedOrder.waiter_id && waiterNameMap[selectedOrder.waiter_id] ? waiterNameMap[selectedOrder.waiter_id] : undefined}
                    onCheckout={(order, activeTotal) => {
                      setCheckoutOrderId(order.id);
                      setCheckoutOrderNumber(order.order_number);
                      setCheckoutTable(selectedTable);
                      setCheckoutConsumedTotal(activeTotal);
                      setCheckoutOrderOverride(null);
                      setCheckoutOpen(true);
                    }}
                    onMoveTable={() => setMoveTableOpen(true)}
                    onSplitSuccess={handleSplitSuccess}
                    onOrderCancelled={() => setActiveOrderId(null)}
                  />
                ) : (
                  <>
                    <div className="bg-primary text-primary-foreground h-14 flex items-center px-4 gap-3 shrink-0">
                      <div className="flex-1">
                        <h2 className="font-bold">Mesa {selectedTable.name}</h2>
                      </div>
                    </div>
                    {renderTableDashboard()}
                  </>
                )}
              </div>
            )}
          </div>
        ) : (
          /* ── DESKTOP: positioned grid ── */
          <div className="p-8 overflow-auto h-full flex items-center justify-center bg-secondary/5">
            <div
              className="grid gap-[10px] p-8 bg-card rounded-[2rem] shadow-premium border border-white/40"
              style={{
                gridTemplateColumns: `repeat(${GRID_COLS}, 80px)`,
                gridTemplateRows: `repeat(${GRID_ROWS}, 80px)`,
              }}
            >
              {Array.from({ length: GRID_ROWS }).map((_, y) =>
                Array.from({ length: GRID_COLS }).map((_, x) => {
                  const table = tableAt(x, y);
                  if (table) {
                    const activeOrdersOnTable = allActiveOrders.filter((o) => o.table_id === table.id);
                    const isOccupied = activeOrdersOnTable.length > 0;
                    const { backgroundColor } = getTableVisualState(table, isOccupied);
                    const tileWaiterId = table.current_waiter_id || activeOrdersOnTable[0]?.waiter_id;
                    const pendingReqCount = pendingTableRequests.filter((r) => r.table_id === table.id).length;
                    const hasWaiterCall = pendingWaiterCalls.some((c) => c.table_id === table.id);
                    return (
                      <button
                        key={`${x}-${y}`}
                        onClick={() => handleTableClick(table)}
                        className={`relative flex flex-col items-center justify-center gap-1 text-white font-bold transition-all hover:scale-[1.05] active:scale-95 shadow-md hover:shadow-premium-hover ${table.shape === "round" ? "rounded-full" : "rounded-[1.25rem]"
                          } ${hasWaiterCall ? "ring-4 ring-sky-400 ring-offset-2 ring-offset-background" : ""}`}
                        style={{
                          backgroundColor,
                          width: table.size_label === "medium" ? 76 : 64,
                          height: table.size_label === "medium" ? 76 : 64,
                          margin: "auto",
                        }}
                      >
                        {hasWaiterCall && (
                          <span className="absolute -top-1.5 -left-1.5 min-w-[22px] h-[22px] px-1 rounded-full bg-sky-600 text-white text-[10px] font-extrabold flex items-center justify-center ring-2 ring-white animate-pulse">
                            <BellRing className="w-3 h-3" />
                          </span>
                        )}
                        {pendingReqCount > 0 && (
                          <span className="absolute -top-1.5 -right-1.5 min-w-[22px] h-[22px] px-1 rounded-full bg-amber-500 text-white text-[11px] font-extrabold flex items-center justify-center ring-2 ring-white animate-pulse">
                            {pendingReqCount}
                          </span>
                        )}
                        <span className="text-xl leading-none tracking-tight">{table.name}</span>
                        {isOccupied && tileWaiterId && waiterNameMap[tileWaiterId] && (
                          <span className="text-[9px] uppercase font-medium leading-tight opacity-90 max-w-full truncate px-2 text-center bg-black/20 rounded-full py-0.5 mt-0.5">
                            {waiterNameMap[tileWaiterId]}
                          </span>
                        )}
                      </button>
                    );
                  }
                  return (
                    <div key={`${x}-${y}`} className="border-2 border-dashed border-border/30 rounded-[1.25rem] bg-secondary/10" />
                  );
                })
              )}
            </div>
          </div>
        )}
      </div>

      {/* Desktop Sheet Override */}
      {!isMobile && (
        <Sheet open={!!selectedTable} onOpenChange={(v) => !v && setSelectedTableId(null)}>
          <SheetContent className="w-full sm:max-w-md p-0 flex flex-col gap-0 border-l border-border/50 shadow-2xl">
            {activeOrderId && selectedOrder ? (
              <div className="flex flex-col h-full w-full">
                <div className="bg-card border-b border-border/50 h-10 flex items-center px-4 shrink-0 transition-colors hover:bg-accent cursor-pointer" onClick={() => setActiveOrderId(null)}>
                  <ArrowLeft className="h-4 w-4 mr-2" />
                  <span className="font-medium text-sm">Volver al Dashboard</span>
                </div>
                <OrderDetailPanel
                  order={selectedOrder}
                  waiterName={selectedOrder.waiter_id ? waiterNameMap[selectedOrder.waiter_id] : undefined}
                  onCheckout={(order, activeTotal) => {
                    setCheckoutOrderId(order.id);
                    setCheckoutOrderNumber(order.order_number);
                    if (selectedTable) setCheckoutTable(selectedTable);
                    setCheckoutConsumedTotal(activeTotal);
                    setCheckoutOrderOverride(null);
                    setCheckoutOpen(true);
                  }}
                  onMoveTable={() => setMoveTableOpen(true)}
                  onSplitSuccess={handleSplitSuccess}
                  onOrderCancelled={() => setActiveOrderId(null)}
                />
              </div>
            ) : (
              <div className="flex flex-col h-full w-full">
                <div className="bg-secondary/20 h-16 flex flex-col justify-center px-6 shrink-0 border-b border-border">
                  <h2 className="font-bold text-lg">Mesa {selectedTable?.name}</h2>
                </div>
                {renderTableDashboard()}
              </div>
            )}
          </SheetContent>
        </Sheet>
      )}

      {/* Full-screen Overlay for Mobile */}
      {isMobile && selectedTable && (
        <div className="fixed inset-0 z-50 bg-background flex flex-col">
          <div className="bg-primary text-primary-foreground h-14 flex items-center px-4 gap-3 shrink-0">
            {activeOrderId ? (
              <>
                <Button variant="ghost" size="icon" className="text-primary-foreground hover:bg-white/10" onClick={() => setActiveOrderId(null)}>
                  <ArrowLeft className="h-5 w-5" />
                </Button>
                <div className="flex-1">
                  <h2 className="font-bold">Venta #{selectedOrder?.order_number}</h2>
                </div>
              </>
            ) : (
              <>
                <Button variant="ghost" size="icon" className="text-primary-foreground hover:bg-white/10" onClick={() => setSelectedTableId(null)}>
                  <X className="h-5 w-5" />
                </Button>
                <div className="flex-1">
                  <h2 className="font-bold">Mesa {selectedTable.name}</h2>
                </div>
              </>
            )}
          </div>
          <div className="flex-1 overflow-auto flex flex-col">
            {activeOrderId && selectedOrder ? (
              <OrderDetailPanel
                order={selectedOrder}
                waiterName={selectedOrder.waiter_id ? waiterNameMap[selectedOrder.waiter_id] : undefined}
                onCheckout={(order, activeTotal) => {
                  setCheckoutOrderId(order.id);
                  setCheckoutOrderNumber(order.order_number);
                  if (selectedTable) setCheckoutTable(selectedTable);
                  setCheckoutConsumedTotal(activeTotal);
                  setCheckoutOrderOverride(null);
                  setCheckoutOpen(true);
                }}
                onMoveTable={() => setMoveTableOpen(true)}
                onSplitSuccess={handleSplitSuccess}
                onOrderCancelled={() => setActiveOrderId(null)}
              />
            ) : (
              renderTableDashboard()
            )}
          </div>
        </div>
      )}

      {/* Open Table - Drawer on mobile, Dialog on desktop */}
      {isMobile ? (
        <Drawer open={!!dialogTable} onOpenChange={(v) => !v && setDialogTable(null)}>
          <DrawerContent>
            <DrawerHeader>
              <DrawerTitle className="text-center text-xl">
                Mesa {dialogTable?.name}
                <span className="block text-sm font-normal text-muted-foreground mt-0.5">Libre</span>
              </DrawerTitle>
            </DrawerHeader>
            <div className="px-4 pb-2">{openTableForm}</div>
            <DrawerFooter>{openTableButton}</DrawerFooter>
          </DrawerContent>
        </Drawer>
      ) : (
        <Dialog open={!!dialogTable} onOpenChange={(v) => !v && setDialogTable(null)}>
          <DialogContent className="sm:max-w-sm">
            <DialogHeader>
              <DialogTitle>Abrir Mesa {dialogTable?.name}</DialogTitle>
              <DialogDescription className="sr-only">Formulario para ingresar comensales y abrir la mesa</DialogDescription>
            </DialogHeader>
            {openTableForm}
            <DialogFooter>{openTableButton}</DialogFooter>
          </DialogContent>
        </Dialog>
      )}

      {/* Checkout Dialog */}
      {canCheckout && (
        <CheckoutDialog
          open={checkoutOpen}
          onOpenChange={(v) => {
            if (!v) {
              setCheckoutOpen(false);
              if (checkoutOrderOverride) setCheckoutOrderOverride(null);
            }
          }}
          title={checkoutOrderOverride ? "Cobrar Cuenta Dividida" : "Cerrar Cuenta"}
          subtitle={checkoutOrderOverride ? `Pedido Alterno (Mesa ${checkoutTable?.name})` : `Mesa #${checkoutOrderNumber ?? ""}`}
          consumedTotal={checkoutConsumedTotal}
          closing={closing}
          tipRate={tipRate}
          defaultPrintReceipt={autoPrintReceipt}
          initialCustomerId={
            checkoutOrderOverride?.customer_id ??
            allActiveOrders.find((o) => o.id === checkoutOrderId)?.customer_id
          }
          onConfirm={handleCheckout}
        />
      )}

      {/* Move Table Dialog */}
      <MoveTableDialog
        open={moveTableOpen}
        onOpenChange={setMoveTableOpen}
        sourceTable={selectedTable}
        order={selectedOrder}
        onMoved={({ targetTable }) => {
          if (targetTable.area_id && targetTable.area_id !== selectedAreaId) {
            setActiveAreaId(targetTable.area_id);
          }
          setSelectedTableId(targetTable.id);
        }}
      />
    </div>
  );
}
