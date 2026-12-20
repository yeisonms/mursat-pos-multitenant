import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import {
  BookOpen,
  UtensilsCrossed,
  Receipt,
  Search,
  ShoppingBag,
  Plus,
  Minus,
  Trash2,
  Loader2,
  ArrowRight,
  Clock,
  CheckCircle2,
  XCircle,
  Store,
  BellRing,
} from "lucide-react";
import {
  useTableDinerSession,
  useSubmitTableDinerRequest,
  useCreateTableWaiterCall,
} from "@/hooks/useTableDinerSession";
import { WAITER_CALL_QUICK_REASONS } from "@/lib/waiterCalls";
import { applyStoreBranding } from "@/lib/storeBranding";
import { getAvailableStock, getCartQuantityForProduct, hasDirectStockControl } from "@/lib/stockValidation";
import { generateUUID } from "@/lib/utils";
import type { CartItem } from "@/contexts/CartContext";
import type { Product } from "@/types/database";
import ProductDetailModal from "@/components/store/ProductDetailModal";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import { BRAND_STORE_CREDIT } from "@/config/brand";

type DinerView = "welcome" | "menu" | "order" | "account";

function formatPrice(n: number) {
  return new Intl.NumberFormat("es-CO", {
    style: "currency",
    currency: "COP",
    minimumFractionDigits: 0,
  }).format(n);
}

export default function TableDinerPage() {
  const { slug, tableToken } = useParams<{ slug?: string; tableToken?: string }>();
  const { data: session, isLoading, error } = useTableDinerSession(slug, tableToken);
  const submitRequest = useSubmitTableDinerRequest();
  const createWaiterCall = useCreateTableWaiterCall();

  const [view, setView] = useState<DinerView>("welcome");
  const [search, setSearch] = useState("");
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [roundItems, setRoundItems] = useState<CartItem[]>([]);
  const [roundSheetOpen, setRoundSheetOpen] = useState(false);
  const [dinerName, setDinerName] = useState("");
  const [roundNotes, setRoundNotes] = useState("");
  const [callDialogOpen, setCallDialogOpen] = useState(false);
  const [callReason, setCallReason] = useState<string>(WAITER_CALL_QUICK_REASONS[0]);
  const [callNote, setCallNote] = useState("");

  const tenant = session?.tenant ?? null;
  const info = session?.info ?? null;
  const table = session?.table ?? null;
  const displayBrandName =
    tenant?.name || info?.restaurant_name || info?.description || "Restaurante";
  const displayLogo = info?.logo_url || tenant?.logo_url || null;

  useEffect(() => {
    if (table?.name && displayBrandName) {
      document.title = `${displayBrandName} — Mesa ${table.name}`;
    }
  }, [displayBrandName, table?.name]);

  useEffect(() => {
    const brandingSlug = tenant?.slug || slug;
    if (!brandingSlug || !displayBrandName) return;
    return applyStoreBranding({
      slug: brandingSlug,
      name: displayBrandName,
      logoUrl: displayLogo,
      themePreset: tenant?.theme_preset || null,
    });
  }, [tenant?.slug, slug, displayBrandName, displayLogo, tenant?.theme_preset]);

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (error || !session || session.notFound || !table) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 p-6">
        <div className="max-w-md w-full bg-white rounded-3xl border border-gray-200 shadow-sm p-8 text-center space-y-3">
          <div className="w-14 h-14 rounded-2xl bg-primary/10 text-primary flex items-center justify-center mx-auto">
            <Store className="h-7 w-7" />
          </div>
          <h1 className="text-xl font-bold text-gray-900">Mesa no disponible</h1>
          <p className="text-sm text-gray-500">
            No pudimos identificar esta mesa o el servicio en mesa no está activo en este establecimiento.
          </p>
        </div>
      </div>
    );
  }

  const isTableOpen = !!session.currentOrder;
  const isOrderMode = view === "order";
  const activeCategories = isOrderMode ? session.appCategories : session.qrCategories;
  const activeCategoryIds = new Set(activeCategories.map((c) => c.id));

  const filteredProducts = session.products.filter((p) => {
    if (p.category_id && !activeCategoryIds.has(p.category_id)) return false;
    if (!p.category_id && p.is_visible_online === false) return false;
    if (search && !p.name.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  });

  const productsByCategory = activeCategories
    .map((cat) => ({
      category: cat,
      products: filteredProducts.filter((p) => p.category_id === cat.id),
    }))
    .filter((g) => g.products.length > 0);

  const selectedProductModifiers = selectedProduct
    ? session.productModifiers
        .filter((pm) => pm.product_id === selectedProduct.id)
        .map((pm) => {
          const group = session.modifierGroups.find((g) => g.id === pm.group_id);
          if (!group) return null;
          return {
            ...group,
            options: session.modifierOptions.filter((o) => o.group_id === group.id),
          };
        })
        .filter((g): g is NonNullable<typeof g> => g !== null)
    : undefined;

  const roundCount = roundItems.reduce((sum, item) => sum + item.quantity, 0);
  const roundTotal = roundItems.reduce(
    (sum, item) => sum + (item.unit_price + item.extras_total) * item.quantity,
    0
  );

  const handleAddRoundItem = (item: Omit<CartItem, "id">) => {
    setRoundItems((prev) => [...prev, { ...item, id: generateUUID() }]);
    toast.success(`${item.product_name} agregado a tu ronda`);
  };

  const handleUpdateRoundQty = (id: string, delta: number) => {
    setRoundItems((prev) =>
      prev
        .map((item) =>
          item.id === id ? { ...item, quantity: item.quantity + delta } : item
        )
        .filter((item) => item.quantity > 0)
    );
  };

  const handleSendRound = async () => {
    if (!slug || !tableToken || roundItems.length === 0) return;
    try {
      await submitRequest.mutateAsync({
        slug,
        tableToken,
        dinerName,
        notes: roundNotes,
        items: roundItems.map((item) => ({
          product_id: item.product_id,
          quantity: item.quantity,
          notes: item.notes,
          modifiers: item.modifiers,
        })),
      });
      setRoundItems([]);
      setRoundNotes("");
      setRoundSheetOpen(false);
      setView("account");
      toast.success("Pedido enviado al mesero para confirmación");
    } catch (err: any) {
      toast.error(err?.message || "No se pudo enviar el pedido");
    }
  };

  const currentAccountSubtotal = session.currentOrderItems.reduce(
    (sum, item) => sum + Number(item.unit_price) * Number(item.quantity),
    0
  );

  const activeCall = session.activeWaiterCall ?? null;
  const isWaiterCallPending = activeCall?.status === "pendiente";
  const isWaiterOnTheWay = activeCall?.status === "atendido";

  const handleConfirmWaiterCall = async () => {
    if (!slug || !tableToken) return;
    try {
      const res = await createWaiterCall.mutateAsync({
        slug,
        tableToken,
        reason: callReason,
        note: callNote,
        dinerName,
      });
      setCallDialogOpen(false);
      setCallNote("");
      toast.success(
        res.already_pending
          ? "Tu mesa ya tiene un llamado pendiente. En breve te atienden."
          : "Listo, ya notificamos al mesero."
      );
    } catch (err: any) {
      toast.error(err?.message || "No se pudo enviar el llamado al mesero");
    }
  };

  const waiterCallDialog = (
    <Dialog open={callDialogOpen} onOpenChange={setCallDialogOpen}>
      <DialogContent className="sm:max-w-sm rounded-3xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <BellRing className="w-5 h-5 text-sky-600" />
            Llamar al mesero
          </DialogTitle>
          <DialogDescription>
            Elige el motivo rápido para que el personal llegue preparado a la Mesa {table.name}.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-1">
          <div className="flex flex-wrap gap-2">
            {WAITER_CALL_QUICK_REASONS.map((reason) => {
              const selected = callReason === reason;
              return (
                <button
                  key={reason}
                  type="button"
                  onClick={() => setCallReason(reason)}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-all ${
                    selected
                      ? "bg-sky-600 text-white border-sky-600 shadow-sm"
                      : "bg-background text-foreground border-border hover:bg-muted"
                  }`}
                >
                  {reason}
                </button>
              );
            })}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="call-note" className="text-xs">
              Detalle adicional (opcional)
            </Label>
            <Input
              id="call-note"
              placeholder="Ej: 2 vasos con agua o servilletas"
              value={callNote}
              onChange={(e) => setCallNote(e.target.value)}
            />
          </div>
        </div>

        <DialogFooter className="gap-2 sm:gap-0">
          <Button type="button" variant="outline" onClick={() => setCallDialogOpen(false)}>
            Cancelar
          </Button>
          <Button
            type="button"
            className="bg-sky-600 hover:bg-sky-700 text-white gap-1.5"
            disabled={createWaiterCall.isPending}
            onClick={handleConfirmWaiterCall}
          >
            {createWaiterCall.isPending ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <BellRing className="w-4 h-4" />
            )}
            Confirmar y llamar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );

  if (view === "welcome") {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col justify-between p-4 sm:p-6">
        <div className="max-w-lg w-full mx-auto my-auto space-y-6">
          <div className="bg-white rounded-3xl border border-gray-200/80 shadow-sm p-6 sm:p-8 text-center space-y-3">
            {displayLogo ? (
              <img
                src={displayLogo}
                alt={displayBrandName}
                className="w-20 h-20 object-contain rounded-full border border-gray-100 shadow-sm bg-white mx-auto"
              />
            ) : (
              <div className="w-16 h-16 rounded-2xl bg-primary/10 text-primary flex items-center justify-center mx-auto">
                <Store className="h-8 w-8" />
              </div>
            )}
            <h1 className="text-2xl font-bold text-gray-900">{displayBrandName}</h1>
            <div className="flex items-center justify-center gap-2 flex-wrap">
              <Badge className="text-sm px-3 py-1">Mesa {table.name}</Badge>
              <Badge variant={isTableOpen ? "secondary" : "outline"} className="text-xs">
                {isTableOpen && session.currentOrder
                  ? `Cuenta #${session.currentOrder.order_number}`
                  : "Disponible para pedir"}
              </Badge>
            </div>
            {info?.slogan && <p className="text-sm text-gray-600">{info.slogan}</p>}
          </div>

          <div className="space-y-3">
            <p className="text-center text-sm font-medium text-gray-600">
              ¿Qué deseas hacer en tu mesa?
            </p>

            <button
              type="button"
              onClick={() => setView("menu")}
              className="w-full text-left bg-white hover:bg-primary/5 border-2 border-gray-200 hover:border-primary/50 rounded-3xl p-5 shadow-sm transition-all flex items-center gap-4 group"
            >
              <div className="w-12 h-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
                <BookOpen className="w-6 h-6" />
              </div>
              <div className="flex-1">
                <h2 className="text-base font-bold text-gray-900">Ver Menú Digital</h2>
                <p className="text-xs sm:text-sm text-gray-500 mt-0.5">
                  Consulta platos, bebidas y precios en modo solo lectura.
                </p>
              </div>
              <ArrowRight className="w-5 h-5 text-gray-400 group-hover:text-primary shrink-0" />
            </button>

            <button
              type="button"
              onClick={() => setView("order")}
              className="w-full text-left bg-primary text-primary-foreground hover:bg-primary/95 rounded-3xl p-5 shadow-md transition-all flex items-center gap-4 group"
            >
              <div className="w-12 h-12 rounded-2xl bg-white/15 flex items-center justify-center shrink-0">
                <UtensilsCrossed className="w-6 h-6" />
              </div>
              <div className="flex-1">
                <h2 className="text-base font-bold">Pedir a mi Mesa</h2>
                <p className="text-xs sm:text-sm text-primary-foreground/85 mt-0.5">
                  Envía pedidos por rondas directo al personal para tu Mesa {table.name}.
                </p>
              </div>
              <ArrowRight className="w-5 h-5 opacity-85 shrink-0" />
            </button>

            {(session.currentOrderItems.length > 0 || session.recentRequests.length > 0) && (
              <Button
                variant="outline"
                className="w-full rounded-2xl h-12 gap-2 bg-white"
                onClick={() => setView("account")}
              >
                <Receipt className="w-4 h-4" />
                Ver mi cuenta · {formatPrice(currentAccountSubtotal)}
              </Button>
            )}

            <Button
              type="button"
              variant="outline"
              disabled={isWaiterCallPending}
              onClick={() => setCallDialogOpen(true)}
              className={`w-full rounded-2xl h-12 gap-2 ${
                isWaiterCallPending
                  ? "bg-sky-50 border-sky-300 text-sky-800 opacity-100"
                  : "bg-white border-sky-200 text-sky-700 hover:bg-sky-50"
              }`}
            >
              <BellRing className="w-4 h-4" />
              {isWaiterCallPending
                ? `Mesero notificado · ${activeCall?.reason || "En espera"}`
                : "Llamar al mesero"}
            </Button>

            {isWaiterOnTheWay && (
              <p className="text-center text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl py-2 px-3">
                ¡Un mesero va en camino a tu mesa!
              </p>
            )}
          </div>
        </div>

        {waiterCallDialog}

        <footer className="text-center text-xs text-gray-400 pt-6 pb-2">
          {BRAND_STORE_CREDIT}
        </footer>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 pb-24">
      <header className="sticky top-0 z-40 bg-white/90 backdrop-blur-xl border-b border-gray-200 shadow-sm">
        <div className="max-w-5xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            {displayLogo && (
              <img
                src={displayLogo}
                alt={displayBrandName}
                className="w-10 h-10 object-contain rounded-full border border-gray-100 bg-white shrink-0"
              />
            )}
            <div className="min-w-0">
              <h1 className="text-base font-bold text-gray-900 truncate">{displayBrandName}</h1>
              <div className="flex items-center gap-1.5">
                <Badge className="text-[11px] px-2 py-0">Mesa {table.name}</Badge>
                {session.currentOrder && (
                  <span className="text-[11px] text-gray-500">
                    Cuenta #{session.currentOrder.order_number}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={isWaiterCallPending}
              onClick={() => setCallDialogOpen(true)}
              className={`gap-1.5 rounded-full text-xs h-8 ${
                isWaiterCallPending
                  ? "border-sky-300 bg-sky-50 text-sky-800 opacity-100"
                  : "border-sky-200 text-sky-700 hover:bg-sky-50"
              }`}
              title="Llamar al mesero"
            >
              <BellRing className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">
                {isWaiterCallPending ? "Mesero notificado" : "Llamar mesero"}
              </span>
            </Button>

            {roundCount > 0 && (
              <Button
                size="sm"
                className="gap-1.5 rounded-full shrink-0"
                onClick={() => setRoundSheetOpen(true)}
              >
                <ShoppingBag className="w-4 h-4" />
                <span>{roundCount}</span>
              </Button>
            )}
          </div>
        </div>

        {isWaiterOnTheWay && (
          <div className="max-w-5xl mx-auto px-4 pb-2">
            <p className="text-center text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg py-1 px-2">
              ¡Un mesero va en camino a tu mesa!
            </p>
          </div>
        )}

        {/* 3 Pestañas principales */}
        <div className="max-w-5xl mx-auto px-4 pb-3 flex gap-2">
          <Button
            size="sm"
            variant={view === "menu" ? "default" : "outline"}
            className="flex-1 gap-1.5 rounded-xl"
            onClick={() => setView("menu")}
          >
            <BookOpen className="w-4 h-4" />
            Menú
          </Button>
          <Button
            size="sm"
            variant={view === "order" ? "default" : "outline"}
            className="flex-1 gap-1.5 rounded-xl"
            onClick={() => setView("order")}
          >
            <UtensilsCrossed className="w-4 h-4" />
            Pedir
          </Button>
          <Button
            size="sm"
            variant={view === "account" ? "default" : "outline"}
            className="flex-1 gap-1.5 rounded-xl"
            onClick={() => setView("account")}
          >
            <Receipt className="w-4 h-4" />
            Mi Cuenta
          </Button>
        </div>

        {view !== "account" && (
          <div className="max-w-5xl mx-auto px-4 pb-3">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              <Input
                placeholder={isOrderMode ? "Buscar para pedir..." : "Buscar en el menú..."}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9 h-9 bg-gray-100/70 border-gray-200/70 rounded-xl text-sm"
              />
            </div>
          </div>
        )}
      </header>

      <main className="max-w-5xl mx-auto p-4 space-y-6">
        {view === "account" ? (
          <div className="space-y-6">
            <section className="bg-white rounded-2xl border border-gray-200 p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-bold text-base text-gray-900">
                  Cuenta actual · Mesa {table.name}
                </h2>
                <span className="text-lg font-extrabold text-primary">
                  {formatPrice(currentAccountSubtotal)}
                </span>
              </div>

              {!session.currentOrder ? (
                <p className="text-sm text-gray-500">
                  {session.recentRequests.length > 0
                    ? "Tu pedido fue enviado y está esperando confirmación del personal para abrir la cuenta de tu mesa."
                    : "Todavía no hay una cuenta abierta en esta mesa. Puedes enviar tu pedido desde la pestaña Pedir."}
                </p>
              ) : session.currentOrderItems.length === 0 ? (
                <p className="text-sm text-gray-500">
                  Aún no hay productos confirmados en tu cuenta.
                </p>
              ) : (
                <ul className="divide-y divide-gray-100">
                  {session.currentOrderItems.map((item) => (
                    <li key={item.id} className="py-2.5 flex items-start justify-between gap-3">
                      <div>
                        <p className="text-sm font-semibold text-gray-900">
                          {item.quantity}x {item.product_name}
                        </p>
                        {item.notes && (
                          <p className="text-xs text-gray-500">{item.notes}</p>
                        )}
                      </div>
                      <span className="text-sm font-bold text-gray-800 shrink-0">
                        {formatPrice(Number(item.unit_price) * Number(item.quantity))}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="space-y-3">
              <h2 className="font-bold text-base text-gray-900 px-1">Rondas enviadas</h2>
              {session.recentRequests.length === 0 ? (
                <div className="bg-white rounded-2xl border border-dashed border-gray-200 p-6 text-center text-sm text-gray-500">
                  Todavía no has enviado pedidos desde el celular en esta mesa.
                </div>
              ) : (
                <div className="space-y-3">
                  {session.recentRequests.map((req) => (
                    <div
                      key={req.id}
                      className="bg-white rounded-2xl border border-gray-200 p-4 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-2">
                          {req.status === "pendiente" && (
                            <Badge variant="secondary" className="gap-1 bg-amber-100 text-amber-800">
                              <Clock className="w-3 h-3" />
                              Pendiente de confirmación
                            </Badge>
                          )}
                          {req.status === "aprobado" && (
                            <Badge className="gap-1 bg-emerald-600 text-white">
                              <CheckCircle2 className="w-3 h-3" />
                              Confirmado
                            </Badge>
                          )}
                          {req.status === "rechazado" && (
                            <Badge variant="destructive" className="gap-1">
                              <XCircle className="w-3 h-3" />
                              Rechazado
                            </Badge>
                          )}
                          {req.diner_name && (
                            <span className="text-xs text-gray-500">por {req.diner_name}</span>
                          )}
                        </div>
                        <span className="text-sm font-bold text-gray-900">
                          {formatPrice(Number(req.total_amount))}
                        </span>
                      </div>

                      <ul className="text-xs text-gray-600 space-y-1">
                        {(req.items || []).map((it, idx) => (
                          <li key={idx}>
                            • {it.quantity}x {it.product_name}
                            {it.modifiers && it.modifiers.length > 0
                              ? ` (${it.modifiers.map((m) => m.option_name).join(", ")})`
                              : ""}
                          </li>
                        ))}
                      </ul>

                      {req.status === "rechazado" && req.rejection_reason && (
                        <p className="text-xs text-destructive bg-destructive/10 rounded-lg px-2.5 py-1.5">
                          Motivo: {req.rejection_reason}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        ) : (
          <>
            {productsByCategory.length === 0 ? (
              <div className="bg-white rounded-2xl border border-dashed border-gray-200 p-10 text-center text-sm text-gray-500">
                {isOrderMode
                  ? "No hay productos habilitados en App comensal para pedir desde la mesa."
                  : "No hay productos disponibles en el menú digital."}
              </div>
            ) : (
              productsByCategory.map(({ category, products: prods }) => (
                <section key={category.id} className="space-y-3">
                  <h2 className="text-lg font-bold text-gray-900 px-1">{category.name}</h2>
                  <div className="grid gap-3 grid-cols-1 md:grid-cols-2">
                    {prods.map((product) => {
                      const isTrackedDirect = hasDirectStockControl(product);
                      const availStock = getAvailableStock(product);
                      const isSoldOut = isTrackedDirect && availStock <= 0;
                      const blockedOrder = isOrderMode && isSoldOut;
                      return (
                        <button
                          key={product.id}
                          type="button"
                          onClick={() => {
                            if (isOrderMode && isSoldOut) return;
                            setSelectedProduct(product);
                          }}
                          className={`relative text-left bg-white rounded-2xl border border-gray-100 overflow-hidden shadow-sm transition-all flex flex-row w-full ${
                            blockedOrder
                              ? "opacity-60 cursor-not-allowed"
                              : "hover:shadow-md cursor-pointer"
                          }`}
                        >
                          <div className="w-24 h-24 shrink-0 bg-gray-50 relative overflow-hidden">
                            {product.image_url ? (
                              <img
                                src={product.image_url}
                                alt={product.name}
                                className={`w-full h-full object-cover ${
                                  isSoldOut ? "grayscale" : ""
                                }`}
                              />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center text-[11px] text-gray-400">
                                Sin imagen
                              </div>
                            )}
                            {isSoldOut && (
                              <span className="absolute top-1.5 left-1.5 rounded-full bg-red-600 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white shadow">
                                Agotado
                              </span>
                            )}
                          </div>
                          <div className="p-3 flex-1 flex flex-col justify-between min-w-0">
                            <div>
                              <h3 className="font-semibold text-sm text-gray-900 line-clamp-1">
                                {product.name}
                              </h3>
                              {product.description && (
                                <p className="text-xs text-gray-500 line-clamp-2 mt-0.5">
                                  {product.description}
                                </p>
                              )}
                            </div>
                            <div className="flex items-center justify-between mt-1.5 gap-2">
                              <div className="flex items-center gap-2">
                                <span className="text-sm font-extrabold text-gray-900">
                                  {formatPrice(product.price)}
                                </span>
                                {isTrackedDirect && !isSoldOut && availStock <= 5 && (
                                  <span className="text-[11px] font-semibold text-amber-700">
                                    Quedan {availStock}
                                  </span>
                                )}
                              </div>
                              {isOrderMode && !isSoldOut && (
                                <span className="w-7 h-7 rounded-full bg-primary text-white flex items-center justify-center shrink-0">
                                  <Plus className="w-4 h-4" />
                                </span>
                              )}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </section>
              ))
            )}
          </>
        )}
      </main>

      {isOrderMode && roundCount > 0 && (
        <div className="fixed bottom-0 left-0 right-0 p-3 bg-white border-t border-gray-200 z-30 shadow-lg">
          <div className="max-w-lg mx-auto">
            <Button
              className="w-full h-11 rounded-xl font-bold"
              onClick={() => setRoundSheetOpen(true)}
            >
              Ver mi ronda ({roundCount}) · {formatPrice(roundTotal)}
            </Button>
          </div>
        </div>
      )}

      {selectedProduct && (
        <ProductDetailModal
          product={selectedProduct}
          prefetchedModifierGroups={selectedProductModifiers}
          readOnly={!isOrderMode}
          onAddCustomItem={isOrderMode ? handleAddRoundItem : undefined}
          customAlreadyInCart={
            isOrderMode
              ? getCartQuantityForProduct(roundItems, selectedProduct.id)
              : undefined
          }
          onClose={() => setSelectedProduct(null)}
        />
      )}

      <Sheet open={roundSheetOpen} onOpenChange={setRoundSheetOpen}>
        <SheetContent side="bottom" className="max-h-[88vh] overflow-y-auto rounded-t-3xl">
          <SheetHeader className="text-left pb-3">
            <SheetTitle>Mi Ronda — Mesa {table.name}</SheetTitle>
            <SheetDescription>
              Revisa tus productos antes de enviarlos al personal.
            </SheetDescription>
          </SheetHeader>

          <div className="space-y-4">
            {roundItems.map((item) => (
              <div
                key={item.id}
                className="flex items-start justify-between gap-3 border-b border-border pb-3"
              >
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-sm">{item.product_name}</p>
                  {item.modifiers.length > 0 && (
                    <p className="text-xs text-muted-foreground">
                      {item.modifiers.map((m) => m.option_name).join(", ")}
                    </p>
                  )}
                  {item.notes && (
                    <p className="text-xs text-muted-foreground italic">{item.notes}</p>
                  )}
                  <p className="text-xs font-bold mt-1">
                    {formatPrice((item.unit_price + item.extras_total) * item.quantity)}
                  </p>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    className="h-7 w-7"
                    onClick={() => handleUpdateRoundQty(item.id, -1)}
                  >
                    {item.quantity <= 1 ? (
                      <Trash2 className="w-3.5 h-3.5 text-destructive" />
                    ) : (
                      <Minus className="w-3.5 h-3.5" />
                    )}
                  </Button>
                  <span className="w-6 text-center text-sm font-bold">{item.quantity}</span>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    className="h-7 w-7"
                    onClick={() => handleUpdateRoundQty(item.id, 1)}
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </div>
            ))}

            <div className="space-y-2">
              <Label htmlFor="diner-name" className="text-xs">
                Tu nombre (opcional)
              </Label>
              <Input
                id="diner-name"
                placeholder="Ej: Laura"
                value={dinerName}
                onChange={(e) => setDinerName(e.target.value)}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="round-notes" className="text-xs">
                Notas del pedido (opcional)
              </Label>
              <Textarea
                id="round-notes"
                placeholder="Ej: Traer servilletas extra"
                value={roundNotes}
                onChange={(e) => setRoundNotes(e.target.value)}
                rows={2}
              />
            </div>

            <div className="flex items-center justify-between pt-2 font-bold text-base">
              <span>Total de esta ronda</span>
              <span>{formatPrice(roundTotal)}</span>
            </div>

            {!isTableOpen && (
              <p className="text-xs text-muted-foreground bg-muted/60 rounded-lg px-3 py-2">
                Tu pedido llegará a caja para confirmar y abrir la cuenta de tu mesa.
              </p>
            )}

            <Button
              className="w-full h-12 text-base font-bold rounded-xl"
              disabled={roundItems.length === 0 || submitRequest.isPending}
              onClick={handleSendRound}
            >
              {submitRequest.isPending && <Loader2 className="w-4 h-4 animate-spin mr-2" />}
              Enviar pedido a Mesa {table.name}
            </Button>
          </div>
        </SheetContent>
      </Sheet>

      {waiterCallDialog}
    </div>
  );
}
