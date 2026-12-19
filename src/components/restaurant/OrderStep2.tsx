import { useState, useEffect, useMemo, useRef } from "react";
import {
  Search,
  ArrowLeft,
  MessageSquare,
  X,
  Check,
  Minus,
  Plus,
  Loader2,
  Trash2,
  ShoppingCart,
  AlertCircle,
  ScanBarcode,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useFavoriteProducts, useSearchProducts } from "@/hooks/useOrders";
import { useProducts, findProductByBarcodeOrSku } from "@/hooks/useProducts";
import { useCommittedStock } from "@/hooks/useCommittedStock";
import { useProductModifierGroups } from "@/hooks/useModifiers";
import { useCategories } from "@/hooks/useCategories";
import { useAuth } from "@/contexts/AuthContext";
import { useIsMobile } from "@/hooks/use-mobile";
import { supabase } from "@/integrations/supabase/client";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  applyCommittedStockToProducts,
  evaluateStockAddition,
  getAvailableStock,
  getCartQuantityForProduct,
  hasDirectStockControl,
  validateCartStockBeforeCheckout,
} from "@/lib/stockValidation";
import type { CartItem } from "./NewOrderSheet";
import type { Product, SelectedModifier, ModifierGroup, ModifierOption } from "@/types/database";

interface Props {
  cart: CartItem[];
  existingItems?: CartItem[];
  total: number;
  onAddToCart: (item: CartItem) => void;
  onRemoveFromCart: (index: number) => void;
  onUpdateCartItem: (index: number, updated: CartItem) => void;
  onCloseOrder: () => void;
  isSubmitting: boolean;
  onBack: () => void;
  mode?: "counter" | "mesa" | "domicilio" | "recoger";
  primaryActionLabel?: string;
  hideBackButton?: boolean;
  autoFocusScanner?: boolean;
}

export type ModifierSelectionsMap = Record<string, SelectedModifier[]>;

function playScannerBeep() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(1046, ctx.currentTime);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.08);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.08);
    setTimeout(() => ctx.close().catch(() => {}), 150);
  } catch {
    // Ignorar si el navegador bloquea WebAudio
  }
}

export function getMissingModifierGroups(
  groups: (ModifierGroup & { options: ModifierOption[] })[],
  selections: ModifierSelectionsMap
): (ModifierGroup & { options: ModifierOption[] })[] {
  return groups.filter((g) => {
    if (g.min_selection <= 0) return false;
    if (!g.options || g.options.length === 0) return false;
    const count = (selections[g.id] || []).length;
    const requiredMin = Math.min(g.min_selection, g.options.length);
    return count < requiredMin;
  });
}

export function calculateModifiersExtra(
  groups: (ModifierGroup & { options: ModifierOption[] })[],
  selections: ModifierSelectionsMap
): number {
  let totalExtra = 0;
  for (const group of groups) {
    const selected = selections[group.id] || [];
    if (selected.length === 0) continue;
    const prices = selected.map((m) => Number(m.price_extra || 0));
    if (group.price_logic === "max") {
      totalExtra += Math.max(...prices);
    } else if (group.price_logic === "average") {
      totalExtra += Math.round(prices.reduce((a, b) => a + b, 0) / prices.length);
    } else {
      totalExtra += prices.reduce((a, b) => a + b, 0);
    }
  }
  return totalExtra;
}

export function OrderStep2({
  cart,
  existingItems = [],
  total,
  onAddToCart,
  onRemoveFromCart,
  onUpdateCartItem,
  onCloseOrder,
  isSubmitting,
  onBack,
  mode = "counter",
  primaryActionLabel,
  hideBackButton = false,
  autoFocusScanner = false,
}: Props) {
  const [search, setSearch] = useState("");
  const [scanningCode, setScanningCode] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [qty, setQty] = useState(1);
  const [itemNotes, setItemNotes] = useState("");
  const [showNotes, setShowNotes] = useState(false);
  const [editingCartIndex, setEditingCartIndex] = useState<number | null>(null);
  const [selectedModifiers, setSelectedModifiers] = useState<ModifierSelectionsMap>({});
  const [showModifierValidation, setShowModifierValidation] = useState(false);
  const [showMobileCart, setShowMobileCart] = useState(false);
  const [activeCategoryId, setActiveCategoryId] = useState<string | null>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const isMobile = useIsMobile();
  const { tenantId, hasModule } = useAuth();
  const usesBarcode = hasModule("usa_codigo_barras");
  const usesKitchen = hasModule("usa_comandas_cocina");
  const blockOutOfStock = hasModule("bloquear_venta_sin_stock");

  const { data: allProducts = [] } = useProducts();
  const { data: committedStockMap = {} } = useCommittedStock();
  const effectiveProducts = useMemo(
    () => applyCommittedStockToProducts(allProducts, committedStockMap),
    [allProducts, committedStockMap]
  );
  const productsById = useMemo(
    () => new Map(effectiveProducts.map((p) => [p.id, p])),
    [effectiveProducts]
  );
  const { data: favorites = [], isLoading: loadFav } = useFavoriteProducts();
  const { data: searchResults = [] } = useSearchProducts(search);
  const { data: modifierGroups = [], isLoading: loadingModifiers } = useProductModifierGroups(
    editingProduct?.id ?? null
  );
  const { data: categories = [] } = useCategories();

  useEffect(() => {
    if (autoFocusScanner && !isMobile) {
      setTimeout(() => searchInputRef.current?.focus(), 80);
    }
  }, [autoFocusScanner, isMobile]);

  // Fetch products by category
  const { data: categoryProducts = [] } = useQuery<Product[]>({
    queryKey: ["products-by-category", tenantId ?? "none", activeCategoryId],
    queryFn: async () => {
      if (!activeCategoryId || !tenantId) return [];
      const { data, error } = await supabase
        .from("products")
        .select("*")
        .eq("tenant_id", tenantId)
        .eq("category_id", activeCategoryId)
        .eq("is_available", true)
        .order("name");
      if (error) throw error;
      return data as Product[];
    },
    enabled: !!activeCategoryId && !!tenantId,
  });

  const displayProducts = search.trim().length >= 2 ? searchResults : [];

  useEffect(() => {
    if (editingProduct && editingCartIndex === null) {
      setSelectedModifiers({});
      setShowModifierValidation(false);
    }
  }, [editingProduct?.id, editingCartIndex]);

  const resolveTrackedProduct = (p: Product | null | undefined): Product | null => {
    if (!p) return null;
    return productsById.get(p.id) ?? p;
  };

  const handleSelectProduct = (rawProduct: Product) => {
    const p = resolveTrackedProduct(rawProduct) ?? rawProduct;
    if (hasDirectStockControl(p)) {
      const alreadyInCart = getCartQuantityForProduct(cart, p.id);
      const check = evaluateStockAddition({
        product: p,
        requestedTotalForProduct: alreadyInCart + 1,
        blockOutOfStock,
      });
      if (!check.allowed) {
        toast.error(check.message || "Producto sin stock disponible");
        return;
      }
      if (check.status === "warning" && check.message) {
        toast.warning(check.message);
      }
    }
    setEditingProduct(p);
    setQty(1);
    setItemNotes("");
    setShowNotes(false);
    setEditingCartIndex(null);
    setSelectedModifiers({});
    setShowModifierValidation(false);
  };

  /**
   * Captura rápida por Lector de Código de Barras (pistola USB/Bluetooth + Enter) o SKU exacto.
   * Si el producto no exige modificadores obligatorios, lo suma +1 al carrito de inmediato.
   */
  const handleBarcodeOrEnter = async (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== "Enter") return;
    const rawCode = search.trim();
    if (!rawCode) return;

    e.preventDefault();
    setScanningCode(true);

    try {
      let matched = findProductByBarcodeOrSku(allProducts, rawCode);

      if (!matched && tenantId) {
        const { data } = await supabase
          .from("products")
          .select("*")
          .eq("tenant_id", tenantId)
          .eq("is_available", true)
          .or(`barcode.eq.${rawCode},sku.ilike.${rawCode}`)
          .limit(1)
          .maybeSingle();
        if (data) matched = data as Product;
      }

      if (!matched && displayProducts.length === 1) {
        matched = displayProducts[0] as Product;
      }

      if (!matched) {
        toast.error(`Código o producto no encontrado: "${rawCode}"`);
        return;
      }

      // Verificar si el producto tiene grupos modificadores obligatorios
      const { data: prodModLinks } = await supabase
        .from("product_modifiers")
        .select("group_id, modifier_groups:group_id(min_selection)")
        .eq("product_id", matched.id);

      const requiresModifiers = (prodModLinks || []).some(
        (link: any) => Number(link?.modifier_groups?.min_selection || 0) > 0
      );

      if (requiresModifiers) {
        setSearch("");
        handleSelectProduct(matched);
        return;
      }

      const resolvedMatched = resolveTrackedProduct(matched) ?? matched;
      const inCartQty = getCartQuantityForProduct(cart, resolvedMatched.id);
      const scanStockCheck = evaluateStockAddition({
        product: resolvedMatched,
        requestedTotalForProduct: inCartQty + 1,
        blockOutOfStock,
      });
      if (!scanStockCheck.allowed) {
        toast.error(scanStockCheck.message || "Stock insuficiente");
        setSearch("");
        searchInputRef.current?.focus();
        return;
      }
      if (scanStockCheck.status === "warning" && scanStockCheck.message) {
        toast.warning(scanStockCheck.message);
      }

      onAddToCart({
        product_id: resolvedMatched.id,
        product_name: resolvedMatched.name,
        quantity: 1,
        unit_price: resolvedMatched.price,
        notes: null,
        modifiers: [],
      });

      playScannerBeep();
      toast.success(`+1 ${resolvedMatched.name}`, {
        description: `$${resolvedMatched.price.toLocaleString("es-CO")}`,
        duration: 1400,
      });
      setSearch("");
      searchInputRef.current?.focus();
    } finally {
      setScanningCode(false);
    }
  };

  const handleEditCartItem = (index: number) => {
    const item = cart[index];
    const existingExtra = (item.modifiers || []).reduce(
      (sum, m) => sum + Number(m.price_extra || 0),
      0
    );
    const fullProd = productsById.get(item.product_id);
    setEditingProduct(
      fullProd
        ? { ...fullProd, price: Math.max(0, item.unit_price - existingExtra) }
        : ({
            id: item.product_id,
            name: item.product_name,
            price: Math.max(0, item.unit_price - existingExtra),
          } as Product)
    );
    setQty(item.quantity);
    setItemNotes(item.notes || "");
    setShowNotes(!!item.notes);
    setEditingCartIndex(index);
    setShowModifierValidation(false);

    const mods: ModifierSelectionsMap = {};
    (item.modifiers || []).forEach((m) => {
      if (!mods[m.group_id]) mods[m.group_id] = [];
      mods[m.group_id].push(m);
    });
    setSelectedModifiers(mods);
  };

  const handleSingleModifierChange = (groupId: string, optionId: string) => {
    const group = modifierGroups.find((g) => g.id === groupId);
    const option = group?.options.find((o) => o.id === optionId);
    if (!group || !option) return;
    setSelectedModifiers((prev) => ({
      ...prev,
      [groupId]: [
        {
          group_id: groupId,
          group_name: group.name,
          option_id: option.id,
          option_name: option.name,
          price_extra: option.price_extra,
        },
      ],
    }));
  };

  const handleMultiModifierToggle = (
    group: ModifierGroup & { options: ModifierOption[] },
    option: ModifierOption
  ) => {
    setSelectedModifiers((prev) => {
      const current = prev[group.id] || [];
      const exists = current.some((m) => m.option_id === option.id);
      if (exists) {
        return {
          ...prev,
          [group.id]: current.filter((m) => m.option_id !== option.id),
        };
      }
      if (current.length >= group.max_selection) {
        toast.warning(
          `Máximo ${group.max_selection} opciones en "${group.public_name || group.name}"`
        );
        return prev;
      }
      return {
        ...prev,
        [group.id]: [
          ...current,
          {
            group_id: group.id,
            group_name: group.name,
            option_id: option.id,
            option_name: option.name,
            price_extra: option.price_extra,
          },
        ],
      };
    });
  };

  const missingRequiredGroups = useMemo(
    () => getMissingModifierGroups(modifierGroups, selectedModifiers),
    [modifierGroups, selectedModifiers]
  );

  const modifierExtra = useMemo(
    () => calculateModifiersExtra(modifierGroups, selectedModifiers),
    [modifierGroups, selectedModifiers]
  );

  const flatModifiers = useMemo(
    () => Object.values(selectedModifiers).flat(),
    [selectedModifiers]
  );

  const resolvedEditingProduct = useMemo(
    () => resolveTrackedProduct(editingProduct),
    [editingProduct, productsById]
  );

  const editingStockCheck = useMemo(() => {
    if (!resolvedEditingProduct) return null;
    const otherLinesQty = getCartQuantityForProduct(
      cart,
      resolvedEditingProduct.id,
      editingCartIndex
    );
    return evaluateStockAddition({
      product: resolvedEditingProduct,
      requestedTotalForProduct: otherLinesQty + qty,
      blockOutOfStock,
    });
  }, [resolvedEditingProduct, cart, editingCartIndex, qty, blockOutOfStock]);

  const handleIncreaseEditingQty = () => {
    if (resolvedEditingProduct && hasDirectStockControl(resolvedEditingProduct)) {
      const otherLinesQty = getCartQuantityForProduct(
        cart,
        resolvedEditingProduct.id,
        editingCartIndex
      );
      const nextCheck = evaluateStockAddition({
        product: resolvedEditingProduct,
        requestedTotalForProduct: otherLinesQty + qty + 1,
        blockOutOfStock,
      });
      if (!nextCheck.allowed) {
        toast.error(nextCheck.message || "Stock insuficiente");
        return;
      }
    }
    setQty(qty + 1);
  };

  const handleIncrementCartItem = (index: number) => {
    const item = cart[index];
    const prod = productsById.get(item.product_id);
    if (prod && hasDirectStockControl(prod)) {
      const currentTotal = getCartQuantityForProduct(cart, prod.id);
      const check = evaluateStockAddition({
        product: prod,
        requestedTotalForProduct: currentTotal + 1,
        blockOutOfStock,
      });
      if (!check.allowed) {
        toast.error(check.message || "Stock insuficiente");
        return;
      }
      if (check.status === "warning" && check.message) {
        toast.warning(check.message);
      }
    }
    onUpdateCartItem(index, { ...item, quantity: item.quantity + 1 });
  };

  const handleProceedOrder = () => {
    const validation = validateCartStockBeforeCheckout({
      cart,
      productsById,
      blockOutOfStock,
    });
    if (!validation.valid) {
      const first = validation.blockedItems[0];
      toast.error(first.check.message || "Hay productos en el carrito que superan el stock disponible.");
      return;
    }
    if (validation.warningItems.length > 0) {
      toast.warning(
        validation.warningItems[0].check.message ||
          "Algunos productos quedarán con inventario negativo."
      );
    }
    onCloseOrder();
  };

  const handleConfirm = () => {
    if (!editingProduct) return;
    if (loadingModifiers) {
      toast.info("Cargando opciones del producto...");
      return;
    }

    if (missingRequiredGroups.length > 0) {
      setShowModifierValidation(true);
      const missingNames = missingRequiredGroups
        .map((g) => `${g.public_name || g.name} (mín. ${g.min_selection})`)
        .join(", ");
      toast.error(`Debes seleccionar: ${missingNames}`);
      return;
    }

    if (editingStockCheck && !editingStockCheck.allowed) {
      toast.error(editingStockCheck.message || "Stock insuficiente");
      return;
    }
    if (editingStockCheck?.status === "warning" && editingStockCheck.message) {
      toast.warning(editingStockCheck.message);
    }

    const cartItem: CartItem = {
      product_id: editingProduct.id,
      product_name: editingProduct.name,
      quantity: qty,
      unit_price: editingProduct.price + modifierExtra,
      notes: itemNotes || null,
      modifiers: flatModifiers,
    };
    if (editingCartIndex !== null) {
      onUpdateCartItem(editingCartIndex, cartItem);
    } else {
      onAddToCart(cartItem);
    }
    setEditingProduct(null);
    setEditingCartIndex(null);
    setSelectedModifiers({});
    setShowModifierValidation(false);
    if (usesBarcode && !isMobile) {
      setTimeout(() => searchInputRef.current?.focus(), 50);
    }
  };

  const handleCancel = () => {
    setEditingProduct(null);
    setEditingCartIndex(null);
    setSelectedModifiers({});
    setShowModifierValidation(false);
  };

  const itemTotal = editingProduct ? qty * (editingProduct.price + modifierExtra) : 0;

  const resolvedActionLabel =
    primaryActionLabel ||
    (mode === "mesa"
      ? usesKitchen
        ? "Enviar a Cocina"
        : "Confirmar Pedido"
      : usesKitchen
      ? "Crear Pedido"
      : "Cobrar y Cerrar Venta");

  const searchPlaceholder = usesBarcode
    ? "Escanear código de barras + Enter o buscar..."
    : "Buscar producto por nombre o SKU...";

  const renderModifierSelector = (
    group: ModifierGroup & { options: ModifierOption[] },
    compact = false
  ) => {
    const selectedList = selectedModifiers[group.id] || [];
    const isRequired = group.min_selection > 0 && group.options.length > 0;
    const isMissing = missingRequiredGroups.some((m) => m.id === group.id);
    const showErrorRing = showModifierValidation && isMissing;

    if (group.max_selection <= 1) {
      return (
        <div key={group.id} className="space-y-1">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-semibold text-foreground/80">
              {group.public_name || group.name}
              {isRequired && <span className="text-destructive ml-1">* Obligatorio</span>}
            </span>
            {showErrorRing && (
              <span className="text-destructive font-semibold">Selecciona 1 opción</span>
            )}
          </div>
          <Select
            value={selectedList[0]?.option_id || ""}
            onValueChange={(val) => handleSingleModifierChange(group.id, val)}
          >
            <SelectTrigger
              className={`${compact ? "h-8 text-xs" : "h-10"} bg-white ${
                showErrorRing
                  ? "border-destructive ring-2 ring-destructive/20"
                  : isRequired && selectedList.length === 0
                  ? "border-amber-400"
                  : ""
              }`}
            >
              <SelectValue placeholder={`--- Elige ${group.public_name || group.name} ---`} />
            </SelectTrigger>
            <SelectContent>
              {group.options.map((opt) => (
                <SelectItem key={opt.id} value={opt.id}>
                  {opt.name} {opt.price_extra > 0 ? `(+$${opt.price_extra.toLocaleString()})` : ""}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      );
    }

    return (
      <div
        key={group.id}
        className={`rounded-lg border p-2 space-y-1.5 bg-white ${
          showErrorRing ? "border-destructive ring-2 ring-destructive/20" : "border-border/70"
        }`}
      >
        <div className="flex items-center justify-between text-[11px]">
          <span className="font-semibold text-foreground">
            {group.public_name || group.name}
            {isRequired && <span className="text-destructive ml-1">* Obligatorio</span>}
          </span>
          <span className="text-muted-foreground">
            {selectedList.length}/{group.max_selection}
            {isRequired ? ` (mín. ${group.min_selection})` : ""}
          </span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {group.options.map((opt) => {
            const active = selectedList.some((m) => m.option_id === opt.id);
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => handleMultiModifierToggle(group, opt)}
                className={`px-2.5 py-1 rounded-full text-xs font-medium border transition-colors ${
                  active
                    ? "bg-primary text-primary-foreground border-primary shadow-sm"
                    : "bg-secondary/40 text-foreground border-border hover:bg-secondary"
                }`}
              >
                {opt.name}
                {opt.price_extra > 0 ? ` +$${opt.price_extra.toLocaleString()}` : ""}
              </button>
            );
          })}
        </div>
      </div>
    );
  };

  // Mobile layout
  if (isMobile) {
    if (showMobileCart) {
      return (
        <div className="flex flex-col h-full bg-background">
          <div className="bg-primary text-primary-foreground h-14 flex items-center px-4 gap-3 shrink-0">
            <Button
              variant="ghost"
              size="icon"
              className="text-primary-foreground hover:bg-white/20"
              onClick={() => setShowMobileCart(false)}
            >
              <ArrowLeft className="h-5 w-5" />
            </Button>
            <div className="flex-1">
              <h2 className="font-bold">Resumen de Venta</h2>
              <p className="text-xs opacity-80">{cart.length} ítem(s)</p>
            </div>
          </div>

          <div className="flex-1 overflow-auto p-4 space-y-4">
            {existingItems.length > 0 && (
              <div className="bg-muted/50 rounded-xl p-4 space-y-2">
                <p className="text-sm font-semibold text-muted-foreground">Confirmados</p>
                {existingItems.map((item, i) => (
                  <div key={`ex-${i}`} className="flex items-center justify-between text-sm">
                    <span>
                      {item.quantity} {item.product_name}
                    </span>
                    <span className="font-medium">
                      ${(item.quantity * item.unit_price).toLocaleString("es-CO")}
                    </span>
                  </div>
                ))}
              </div>
            )}

            {cart.length > 0 ? (
              <div className="bg-accent/30 rounded-xl p-4 space-y-2">
                <p className="text-sm font-semibold">En Carrito</p>
                {cart.map((item, i) => (
                  <div key={i} className="flex items-center justify-between text-sm">
                    <button
                      className="flex-1 text-left"
                      onClick={() => {
                        setShowMobileCart(false);
                        handleEditCartItem(i);
                      }}
                    >
                      <span>
                        {item.quantity}x {item.product_name}
                      </span>
                      {item.notes && (
                        <span className="text-xs text-muted-foreground ml-1">({item.notes})</span>
                      )}
                      <span className="ml-2 font-medium text-muted-foreground">
                        ${(item.quantity * item.unit_price).toLocaleString("es-CO")}
                      </span>
                    </button>
                    <button
                      onClick={() => onRemoveFromCart(i)}
                      className="text-muted-foreground hover:text-destructive p-1"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                ))}
                <div className="flex justify-between font-bold text-sm pt-2 border-t border-border">
                  <span>Total</span>
                  <span>${total.toLocaleString("es-CO")}</span>
                </div>
              </div>
            ) : (
              <div className="text-center text-muted-foreground py-8">
                <p>Sin productos agregados</p>
                <button
                  onClick={() => setShowMobileCart(false)}
                  className="text-primary text-sm mt-2 font-medium"
                >
                  + Adicionar productos
                </button>
              </div>
            )}
          </div>

          <div className="border-t border-border p-4 bg-card">
            <Button
              className="w-full h-12 text-base font-semibold"
              onClick={handleProceedOrder}
              disabled={cart.length === 0 || isSubmitting}
            >
              {isSubmitting && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
              {resolvedActionLabel}
            </Button>
          </div>
        </div>
      );
    }

    if (editingProduct) {
      const hasMissing = !loadingModifiers && missingRequiredGroups.length > 0;
      return (
        <div className="flex flex-col h-full bg-background">
          <div className="bg-primary text-primary-foreground h-14 flex items-center px-4 gap-3 shrink-0">
            <Button
              variant="ghost"
              size="icon"
              className="text-primary-foreground hover:bg-primary/80"
              onClick={handleCancel}
            >
              <ArrowLeft className="h-5 w-5" />
            </Button>
            <h2 className="font-bold flex-1 truncate">{editingProduct.name}</h2>
            <span className="text-sm font-semibold">$ {itemTotal.toLocaleString()}</span>
          </div>

          <div className="flex-1 overflow-auto p-4 space-y-4">
            <div className="flex items-center justify-center gap-4">
              <Button
                size="icon"
                variant="outline"
                className="h-10 w-10"
                onClick={() => setQty(Math.max(1, qty - 1))}
              >
                <Minus className="h-4 w-4" />
              </Button>
              <span className="text-2xl font-bold w-12 text-center">{qty}</span>
              <Button
                size="icon"
                variant="outline"
                className="h-10 w-10"
                onClick={handleIncreaseEditingQty}
              >
                <Plus className="h-4 w-4" />
              </Button>
            </div>

            {editingStockCheck &&
              (editingStockCheck.status === "blocked" ||
                editingStockCheck.status === "warning") && (
                <div
                  className={`rounded-lg border px-3 py-2 text-xs font-medium flex items-center gap-2 ${
                    editingStockCheck.status === "blocked"
                      ? "border-destructive/40 bg-destructive/10 text-destructive"
                      : "border-amber-300 bg-amber-50 text-amber-900"
                  }`}
                >
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{editingStockCheck.message}</span>
                </div>
              )}

            {loadingModifiers ? (
              <div className="flex items-center gap-2 text-xs text-muted-foreground py-2">
                <Loader2 className="h-4 w-4 animate-spin" /> Cargando opciones...
              </div>
            ) : modifierGroups.length > 0 ? (
              <div className="space-y-3">
                <p className="text-sm font-semibold text-muted-foreground">Opciones / Modificadores</p>
                {modifierGroups.map((group) => renderModifierSelector(group, false))}
              </div>
            ) : null}

            <div className="space-y-2">
              <p className="text-sm font-semibold text-muted-foreground">Comentario</p>
              <Input
                placeholder="Nota opcional..."
                value={itemNotes}
                onChange={(e) => setItemNotes(e.target.value)}
              />
            </div>
          </div>

          <div className="border-t border-border p-4 bg-card space-y-2">
            {hasMissing && (
              <p className="text-xs text-destructive font-medium flex items-center gap-1.5">
                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                Selecciona las opciones obligatorias para continuar
              </p>
            )}
            <Button
              className={`w-full h-12 text-base font-semibold ${hasMissing ? "opacity-60" : ""}`}
              onClick={handleConfirm}
              disabled={loadingModifiers}
            >
              <Check className="h-5 w-5 mr-2" />
              {editingCartIndex !== null ? "Actualizar" : "Agregar"} — $ {itemTotal.toLocaleString()}
            </Button>
          </div>
        </div>
      );
    }

    return (
      <div className="flex flex-col h-full">
        <div className="flex items-center gap-2 px-3 py-2 border-b border-border bg-navbar">
          {!hideBackButton && (
            <Button
              variant="ghost"
              size="icon"
              onClick={onBack}
              className="shrink-0 text-navbar-foreground hover:bg-primary/80"
            >
              <ArrowLeft className="h-5 w-5" />
            </Button>
          )}
          <div className="relative flex-1">
            {usesBarcode ? (
              <ScanBarcode className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-primary" />
            ) : (
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            )}
            <Input
              ref={searchInputRef}
              placeholder={searchPlaceholder}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={handleBarcodeOrEnter}
              className="pl-9 bg-background"
            />
          </div>
        </div>

        {!search && (
          <div className="flex items-center gap-0 border-b border-border bg-muted/30 overflow-x-auto px-1">
            <button
              onClick={() => setActiveCategoryId(null)}
              className={`px-4 py-2.5 text-sm font-medium whitespace-nowrap border-b-2 transition-colors ${
                !activeCategoryId
                  ? "border-primary text-primary"
                  : "border-transparent text-muted-foreground"
              }`}
            >
              Favoritos
            </button>
            {categories.map((cat) => (
              <button
                key={cat.id}
                onClick={() => setActiveCategoryId(cat.id)}
                className={`px-4 py-2.5 text-sm font-medium whitespace-nowrap border-b-2 transition-colors ${
                  activeCategoryId === cat.id
                    ? "border-primary text-primary"
                    : "border-transparent text-muted-foreground"
                }`}
              >
                {cat.name}
              </button>
            ))}
          </div>
        )}

        <div className="flex-1 overflow-auto">
          {search.trim().length >= 2 ? (
            <div className="divide-y divide-border">
              {displayProducts.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-8">Sin resultados</p>
              ) : (
                displayProducts.map((p) => (
                  <button
                    key={p.id}
                    onClick={() => handleSelectProduct(p as Product)}
                    className="w-full flex items-center justify-between px-4 py-3.5 text-left hover:bg-muted/50 active:bg-muted"
                  >
                    <div>
                      <p className="text-sm font-medium">{p.name}</p>
                      <p className="text-xs text-muted-foreground">
                        $ {(p as Product).price.toLocaleString("es-CO")}
                      </p>
                    </div>
                    <div className="h-10 w-10 rounded-full border-2 border-border flex items-center justify-center shrink-0">
                      <Plus className="h-5 w-5 text-foreground" />
                    </div>
                  </button>
                ))
              )}
            </div>
          ) : activeCategoryId ? (
            <div className="divide-y divide-border">
              {categoryProducts.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-8">
                  Sin productos en esta categoría
                </p>
              ) : (
                categoryProducts.map((p) => (
                  <button
                    key={p.id}
                    onClick={() => handleSelectProduct(p)}
                    className="w-full flex items-center justify-between px-4 py-3.5 text-left hover:bg-muted/50 active:bg-muted"
                  >
                    <div>
                      <p className="text-sm font-medium">{p.name}</p>
                      <p className="text-xs text-muted-foreground">
                        $ {p.price.toLocaleString("es-CO")}
                      </p>
                    </div>
                    <div className="h-10 w-10 rounded-full border-2 border-border flex items-center justify-center shrink-0">
                      <Plus className="h-5 w-5 text-foreground" />
                    </div>
                  </button>
                ))
              )}
            </div>
          ) : (
            <div className="divide-y divide-border">
              {loadFav ? (
                <div className="flex justify-center py-8">
                  <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
                </div>
              ) : favorites.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-8">
                  No hay favoritos. Selecciona una categoría o escanea un código.
                </p>
              ) : (
                favorites.map((p) => (
                  <button
                    key={p.id}
                    onClick={() => handleSelectProduct(p as Product)}
                    className="w-full flex items-center justify-between px-4 py-3.5 text-left hover:bg-muted/50 active:bg-muted"
                  >
                    <div>
                      <p className="text-sm font-medium">{p.name}</p>
                      <p className="text-xs text-muted-foreground">
                        $ {(p as Product).price.toLocaleString("es-CO")}
                      </p>
                    </div>
                    <div className="h-10 w-10 rounded-full border-2 border-border flex items-center justify-center shrink-0">
                      <Plus className="h-5 w-5 text-foreground" />
                    </div>
                  </button>
                ))
              )}
            </div>
          )}
        </div>

        <div className="border-t border-border p-3 bg-card">
          <Button
            className="w-full h-12 text-base font-semibold gap-2"
            onClick={() => setShowMobileCart(true)}
          >
            <ShoppingCart className="h-5 w-5" />
            Ver Carrito
            {cart.length > 0 && (
              <span className="ml-1">
                ({cart.length}) — ${total.toLocaleString("es-CO")}
              </span>
            )}
          </Button>
        </div>
      </div>
    );
  }

  // Desktop layout
  const hasMissingDesktop = !loadingModifiers && missingRequiredGroups.length > 0;
  const gridSourceProducts = activeCategoryId ? categoryProducts : (favorites as Product[]);

  return (
    <div className="flex flex-col h-full">
      {/* Top Search & Barcode Scanner Bar */}
      <div className="flex items-center gap-2 px-4 py-2.5 border-b border-border bg-card/60">
        {!hideBackButton && (
          <Button variant="ghost" size="icon" onClick={onBack} className="shrink-0">
            <ArrowLeft className="h-4 w-4" />
          </Button>
        )}
        <div className="relative flex-1">
          {scanningCode ? (
            <Loader2 className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 animate-spin text-primary" />
          ) : usesBarcode ? (
            <ScanBarcode className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-primary" />
          ) : (
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          )}
          <Input
            ref={searchInputRef}
            placeholder={searchPlaceholder}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={handleBarcodeOrEnter}
            className={`pl-9 ${usesBarcode ? "border-primary/40 focus-visible:ring-primary/30" : ""}`}
          />
        </div>
      </div>

      {/* Category Filter Pills on Desktop */}
      {!search && categories.length > 0 && (
        <div className="flex items-center gap-1.5 px-4 py-2 border-b border-border/60 bg-secondary/20 overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={() => setActiveCategoryId(null)}
            className={`px-3 py-1 rounded-full text-xs font-semibold whitespace-nowrap transition-colors ${
              !activeCategoryId
                ? "bg-primary text-primary-foreground shadow-sm"
                : "bg-background text-muted-foreground hover:text-foreground border border-border/60"
            }`}
          >
            ⭐ Favoritos
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setActiveCategoryId(cat.id)}
              className={`px-3 py-1 rounded-full text-xs font-semibold whitespace-nowrap transition-colors ${
                activeCategoryId === cat.id
                  ? "bg-primary text-primary-foreground shadow-sm"
                  : "bg-background text-muted-foreground hover:text-foreground border border-border/60"
              }`}
            >
              {cat.name}
            </button>
          ))}
        </div>
      )}

      {/* Item edit row */}
      {editingProduct && (
        <div className="border-b-2 border-amber-400">
          <div className="bg-amber-100 px-3 py-2 flex items-center gap-2">
            <Button
              size="icon"
              variant="outline"
              className="h-8 w-8 shrink-0 border-amber-300 bg-amber-50"
              onClick={() => setQty(Math.max(1, qty - 1))}
            >
              <Minus className="h-3 w-3" />
            </Button>
            <span className="w-7 text-center font-bold text-sm">{qty}</span>
            <Button
              size="icon"
              variant="outline"
              className="h-8 w-8 shrink-0 border-amber-300 bg-amber-50"
              onClick={handleIncreaseEditingQty}
            >
              <Plus className="h-3 w-3" />
            </Button>
            <span className="flex-1 text-sm font-medium truncate">{editingProduct.name}</span>
            <span className="text-sm font-semibold shrink-0">$ {itemTotal.toLocaleString()}</span>
            <Button
              size="icon"
              variant="ghost"
              onClick={() => setShowNotes(!showNotes)}
              className="h-8 w-8 shrink-0 text-amber-800"
            >
              <MessageSquare className="h-4 w-4" />
            </Button>
            <Button
              size="icon"
              disabled={loadingModifiers}
              title={
                hasMissingDesktop
                  ? "Selecciona primero las opciones obligatorias"
                  : "Confirmar ítem"
              }
              className={`h-8 w-8 shrink-0 transition-colors ${
                hasMissingDesktop
                  ? "bg-amber-300 hover:bg-amber-400 text-amber-950"
                  : "bg-green-600 hover:bg-green-700 text-white"
              }`}
              onClick={handleConfirm}
            >
              {loadingModifiers ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Check className="h-3.5 w-3.5" />
              )}
            </Button>
            <Button
              size="icon"
              variant="ghost"
              className="h-8 w-8 shrink-0 text-destructive"
              onClick={handleCancel}
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
          {showNotes && (
            <div className="bg-amber-50 px-3 py-2 border-t border-amber-200">
              <Input
                placeholder="Comentario del ítem..."
                value={itemNotes}
                onChange={(e) => setItemNotes(e.target.value)}
                className="h-8 text-xs bg-white"
              />
            </div>
          )}
          {loadingModifiers ? (
            <div className="bg-amber-50 px-3 py-2 border-t border-amber-200 flex items-center gap-2 text-xs text-amber-800">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Cargando opciones...
            </div>
          ) : modifierGroups.length > 0 ? (
            <div className="bg-amber-50 px-3 py-2 border-t border-amber-200 space-y-2">
              {modifierGroups.map((group) => renderModifierSelector(group, true))}
            </div>
          ) : null}
          <div className="bg-amber-50 px-3 py-1.5 border-t border-amber-200 flex items-center justify-between gap-2 flex-wrap">
            <p className="text-xs font-semibold text-amber-800">
              Total a confirmar: ${itemTotal.toLocaleString()}
              {resolvedEditingProduct && hasDirectStockControl(resolvedEditingProduct) && (
                <span className="ml-2 font-normal text-amber-900/80">
                  (Stock disponible: {getAvailableStock(resolvedEditingProduct)} und)
                </span>
              )}
            </p>
            {editingStockCheck &&
              (editingStockCheck.status === "blocked" ||
                editingStockCheck.status === "warning") && (
                <span
                  className={`text-[11px] font-semibold flex items-center gap-1 ${
                    editingStockCheck.status === "blocked"
                      ? "text-destructive"
                      : "text-amber-800"
                  }`}
                >
                  <AlertCircle className="h-3 w-3" />
                  {editingStockCheck.message}
                </span>
              )}
            {hasMissingDesktop && (
              <span className="text-[11px] font-semibold text-destructive flex items-center gap-1">
                <AlertCircle className="h-3 w-3" />
                Falta: {missingRequiredGroups.map((g) => g.public_name || g.name).join(", ")}
              </span>
            )}
          </div>
        </div>
      )}

      {/* Product grid / search results */}
      <div className="flex-1 overflow-auto p-4">
        {search.trim().length >= 2 ? (
          <div className="space-y-1">
            {displayProducts.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-4">
                Sin resultados — presiona Enter si escaneaste un código exacto
              </p>
            ) : (
              displayProducts.map((p) => {
                const prod = p as Product;
                return (
                  <button
                    key={prod.id}
                    onClick={() => handleSelectProduct(prod)}
                    className="w-full text-left px-3 py-2 rounded-md hover:bg-muted flex justify-between items-center text-sm"
                  >
                    <div className="min-w-0">
                      <span className="font-medium">{prod.name}</span>
                      {(prod.barcode || prod.sku) && (
                        <span className="ml-2 text-xs font-mono text-muted-foreground">
                          [{prod.barcode || prod.sku}]
                        </span>
                      )}
                    </div>
                    <span className="text-primary font-semibold shrink-0">
                      ${prod.price.toLocaleString("es-CO")}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        ) : (
          <>
            {loadFav && !activeCategoryId ? (
              <div className="flex justify-center py-6">
                <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
              </div>
            ) : gridSourceProducts.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-6">
                {activeCategoryId
                  ? "No hay productos activos en esta categoría."
                  : "Escanea un código de barras arriba, elige una categoría o marca productos como favoritos."}
              </p>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                {gridSourceProducts.map((rawP) => {
                  const p = resolveTrackedProduct(rawP) ?? rawP;
                  const tracked = hasDirectStockControl(p);
                  const avail = getAvailableStock(p);
                  const isOut = tracked && avail <= 0;
                  return (
                    <button
                      key={p.id}
                      onClick={() => handleSelectProduct(p)}
                      className={`flex flex-col items-start gap-0.5 rounded-lg border bg-card p-3 text-left transition-all ${
                        isOut && blockOutOfStock
                          ? "border-destructive/30 opacity-65 hover:border-destructive/60"
                          : "border-border hover:border-primary hover:shadow-sm"
                      }`}
                    >
                      <div className="w-full flex items-center justify-between text-[11px] text-muted-foreground font-mono">
                        <span className="truncate">{p.sku || p.barcode || `#${p.id.slice(0, 6)}`}</span>
                        {tracked && (
                          <span
                            className={
                              isOut
                                ? "text-destructive font-semibold"
                                : "text-emerald-700"
                            }
                          >
                            {isOut ? `Agotado (${avail})` : `Stock: ${avail}`}
                          </span>
                        )}
                      </div>
                      <span className="text-sm font-medium leading-tight line-clamp-2">{p.name}</span>
                      <span className="text-xs text-primary font-semibold">
                        ${p.price.toLocaleString("es-CO")}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </>
        )}

        {/* Existing items (for mesa re-entry) */}
        {existingItems.length > 0 && (
          <div className="mt-4 pt-3 border-t border-border">
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">
              🕒 Pedidos anteriores ({existingItems.length})
            </p>
            <div className="space-y-1">
              {existingItems.map((item, i) => (
                <div
                  key={`existing-${i}`}
                  className="flex items-center gap-2 text-sm py-1 text-muted-foreground"
                >
                  <span className="flex-1">
                    {item.quantity}x {item.product_name}
                  </span>
                  <span className="font-medium shrink-0">
                    ${(item.quantity * item.unit_price).toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Cart summary with +/- and delete */}
        {cart.length > 0 && (
          <div className="mt-4 pt-3 border-t border-border">
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">
              {mode === "mesa" ? "🆕 Nueva comanda" : "🛒 Carrito de Venta"} ({cart.length} ítems)
            </p>
            <div className="space-y-1.5">
              {cart.map((item, i) => (
                <div key={i} className="flex items-center gap-2 text-sm py-1 group">
                  <div className="flex items-center gap-1 shrink-0">
                    <Button
                      type="button"
                      size="icon"
                      variant="outline"
                      className="h-6 w-6"
                      onClick={() => {
                        if (item.quantity <= 1) onRemoveFromCart(i);
                        else onUpdateCartItem(i, { ...item, quantity: item.quantity - 1 });
                      }}
                    >
                      <Minus className="h-3 w-3" />
                    </Button>
                    <span className="w-6 text-center font-semibold text-xs">{item.quantity}</span>
                    <Button
                      type="button"
                      size="icon"
                      variant="outline"
                      className="h-6 w-6"
                      onClick={() => handleIncrementCartItem(i)}
                    >
                      <Plus className="h-3 w-3" />
                    </Button>
                  </div>
                  <button
                    onClick={() => handleEditCartItem(i)}
                    className="flex-1 text-left hover:text-primary transition-colors truncate"
                  >
                    <span>{item.product_name}</span>
                    {item.modifiers && item.modifiers.length > 0 && (
                      <span className="text-xs text-muted-foreground ml-1">
                        [{item.modifiers.map((m) => m.option_name).join(", ")}]
                      </span>
                    )}
                    {item.notes && (
                      <span className="text-xs text-muted-foreground ml-1">({item.notes})</span>
                    )}
                  </button>
                  <span className="font-semibold shrink-0">
                    ${(item.quantity * item.unit_price).toLocaleString("es-CO")}
                  </span>
                  <Button
                    size="icon"
                    variant="ghost"
                    className="h-6 w-6 text-muted-foreground hover:text-destructive"
                    onClick={() => onRemoveFromCart(i)}
                  >
                    <Trash2 className="h-3 w-3" />
                  </Button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Footer */}
      <div className="border-t border-border bg-card px-4 py-3 flex items-center justify-between">
        <div>
          <p className="text-xs text-muted-foreground">
            {mode === "mesa" ? "Nueva comanda" : "Total a cobrar"}
          </p>
          <p className="text-lg font-bold text-primary">${total.toLocaleString("es-CO")}</p>
        </div>
        <Button
          onClick={handleProceedOrder}
          disabled={cart.length === 0 || isSubmitting}
          className="gap-2 font-semibold"
        >
          {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
          {resolvedActionLabel}
        </Button>
      </div>
    </div>
  );
}
