import { useState, useEffect } from "react";
import { useProductModifierGroups } from "@/hooks/useModifiers";
import { useCart, type CartItem } from "@/contexts/CartContext";
import type { Product, SelectedModifier, ModifierGroup, ModifierOption } from "@/types/database";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Minus, Plus } from "lucide-react";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import {
  evaluateStockAddition,
  getAvailableStock,
  getCartQuantityForProduct,
  hasDirectStockControl,
} from "@/lib/stockValidation";

function formatPrice(n: number) {
  return new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", minimumFractionDigits: 0 }).format(n);
}

interface Props {
  product: Product;
  prefetchedModifierGroups?: (ModifierGroup & { options: ModifierOption[] })[];
  readOnly?: boolean;
  onAddCustomItem?: (item: Omit<CartItem, "id">) => void;
  customAlreadyInCart?: number;
  onClose: () => void;
}

export default function ProductDetailModal({
  product,
  prefetchedModifierGroups,
  readOnly = false,
  onAddCustomItem,
  customAlreadyInCart,
  onClose,
}: Props) {
  const { items: cartItems, addItem } = useCart();
  const isTrackedDirect = hasDirectStockControl(product);
  const totalAvailable = getAvailableStock(product);
  const alreadyInCart =
    onAddCustomItem !== undefined
      ? customAlreadyInCart ?? 0
      : getCartQuantityForProduct(cartItems, product.id);
  const remainingAvailable = isTrackedDirect
    ? Math.max(0, totalAvailable - alreadyInCart)
    : Infinity;
  const { data: fetchedGroups = [] } = useProductModifierGroups(
    prefetchedModifierGroups ? null : product.id
  );
  const modifierGroups = prefetchedModifierGroups ?? fetchedGroups;
  const [quantity, setQuantity] = useState(1);
  const [notes, setNotes] = useState("");
  // selections: groupId -> optionId[]
  const [selections, setSelections] = useState<Record<string, string[]>>({});

  // Reset when product changes
  useEffect(() => {
    setQuantity(1);
    setNotes("");
    setSelections({});
  }, [product.id]);

  const toggleOption = (groupId: string, optionId: string, maxSel: number) => {
    setSelections((prev) => {
      const current = prev[groupId] || [];
      if (maxSel === 1) {
        return { ...prev, [groupId]: [optionId] };
      }
      if (current.includes(optionId)) {
        return { ...prev, [groupId]: current.filter((id) => id !== optionId) };
      }
      if (current.length >= maxSel) return prev;
      return { ...prev, [groupId]: [...current, optionId] };
    });
  };

  // Calculate extras
  const selectedModifiers: SelectedModifier[] = [];
  let extrasTotal = 0;
  for (const group of modifierGroups) {
    const sel = selections[group.id] || [];
    for (const optId of sel) {
      const opt = group.options.find((o) => o.id === optId);
      if (opt) {
        selectedModifiers.push({
          group_id: group.id,
          group_name: group.public_name || group.name,
          option_id: opt.id,
          option_name: opt.name,
          price_extra: opt.price_extra,
        });
        extrasTotal += opt.price_extra;
      }
    }
  }

  const totalPrice = (product.price + extrasTotal) * quantity;

  // Validate required groups
  const isValid = modifierGroups.every((g) => {
    const sel = selections[g.id] || [];
    return sel.length >= g.min_selection;
  });

  const stockCheck = evaluateStockAddition({
    product,
    requestedTotalForProduct: alreadyInCart + quantity,
    blockOutOfStock: true,
  });

  const handleAdd = () => {
    if (!stockCheck.allowed) {
      toast.error(stockCheck.message || "Este producto no tiene suficiente stock disponible.");
      return;
    }
    const itemPayload: Omit<CartItem, "id"> = {
      product_id: product.id,
      product_name: product.name,
      image_url: product.image_url,
      quantity,
      unit_price: product.price,
      extras_total: extrasTotal,
      notes,
      modifiers: selectedModifiers,
    };
    if (onAddCustomItem) {
      onAddCustomItem(itemPayload);
    } else {
      addItem(itemPayload);
    }
    onClose();
  };

  return (
    <Dialog open onOpenChange={() => onClose()}>
      <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto p-0">
        {product.image_url && (
          <div className="w-full h-48 overflow-hidden">
            <img src={product.image_url} alt={product.name} className="w-full h-full object-cover" />
          </div>
        )}
        <div className="p-5 space-y-5">
          <DialogHeader>
            <div className="flex items-center justify-between">
              <DialogTitle className="text-lg">{product.name}</DialogTitle>
              <span className="text-primary font-bold">{formatPrice(product.price)}</span>
            </div>
            {product.description ? (
              <DialogDescription className="text-sm text-muted-foreground mt-1">{product.description}</DialogDescription>
            ) : (
              <DialogDescription className="sr-only">Detalles y opciones del producto</DialogDescription>
            )}
          </DialogHeader>

          {readOnly ? (
            <>
              {isTrackedDirect && (
                <p className="text-xs font-medium text-muted-foreground">
                  {totalAvailable <= 0
                    ? "Producto temporalmente agotado."
                    : `Disponibles: ${totalAvailable} ${totalAvailable === 1 ? "unidad" : "unidades"}`}
                </p>
              )}

              {modifierGroups.map((group) => (
                <div key={group.id} className="space-y-1.5 border-t border-border pt-3">
                  <div>
                    <h4 className="font-semibold text-sm">{group.public_name || group.name}</h4>
                    <p className="text-xs text-muted-foreground">
                      {group.min_selection > 0
                        ? `Obligatorio · elige ${
                            group.min_selection === group.max_selection
                              ? group.min_selection
                              : `entre ${group.min_selection} y ${group.max_selection}`
                          }`
                        : `Opcional · hasta ${group.max_selection}`}
                    </p>
                  </div>
                  <ul className="space-y-1">
                    {group.options.map((opt) => (
                      <li key={opt.id} className="flex items-center justify-between text-sm py-1">
                        <span className="text-foreground">{opt.name}</span>
                        {opt.price_extra > 0 && (
                          <span className="text-xs text-muted-foreground">
                            +{formatPrice(opt.price_extra)}
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}

              <p className="text-xs text-center text-muted-foreground bg-muted/50 rounded-lg px-3 py-2">
                Consulta disponibilidad y realiza tu pedido con nuestro personal.
              </p>

              <Button variant="outline" className="w-full" size="lg" onClick={onClose}>
                Cerrar
              </Button>
            </>
          ) : (
            <>
              {/* Quantity */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-center gap-4 border border-border rounded-lg py-2">
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => setQuantity(Math.max(1, quantity - 1))}
                    disabled={quantity <= 1}
                  >
                    <Minus className="w-4 h-4" />
                  </Button>
                  <span className="text-lg font-bold w-8 text-center">{quantity}</span>
                  <Button
                    variant="ghost"
                    size="icon"
                    disabled={isTrackedDirect && quantity >= remainingAvailable}
                    onClick={() => {
                      if (isTrackedDirect && quantity + 1 > remainingAvailable) {
                        toast.error(`Solo hay ${remainingAvailable} unidades disponibles.`);
                        return;
                      }
                      setQuantity(quantity + 1);
                    }}
                  >
                    <Plus className="w-4 h-4" />
                  </Button>
                </div>
                {isTrackedDirect && (
                  <p className="text-xs text-center text-muted-foreground">
                    {remainingAvailable <= 0
                      ? "No quedan más unidades disponibles de este producto."
                      : `Disponibles: ${remainingAvailable} ${remainingAvailable === 1 ? "unidad" : "unidades"}`}
                  </p>
                )}
              </div>

              {/* Modifier groups */}
              {modifierGroups.map((group) => {
                const sel = selections[group.id] || [];
                const isSingle = group.max_selection === 1;
                return (
                  <div key={group.id} className="space-y-2">
                    <div>
                      <h4 className="font-semibold text-sm">{group.public_name || group.name}</h4>
                      <p className="text-xs text-muted-foreground">
                        Selecciona {group.min_selection === group.max_selection
                          ? `${group.min_selection}`
                          : `entre ${group.min_selection} y ${group.max_selection}`}{" "}
                        {group.max_selection === 1 ? "opción" : "opciones"}
                        {group.min_selection > 0 && <span className="text-destructive ml-1">*</span>}
                      </p>
                    </div>
                    {isSingle ? (
                      <RadioGroup value={sel[0] || ""} onValueChange={(v) => toggleOption(group.id, v, 1)}>
                        {group.options.map((opt) => (
                          <div key={opt.id} className="flex items-center justify-between py-1.5">
                            <div className="flex items-center gap-2">
                              <RadioGroupItem value={opt.id} id={`opt-${opt.id}`} />
                              <Label htmlFor={`opt-${opt.id}`} className="text-sm cursor-pointer">{opt.name}</Label>
                            </div>
                            {opt.price_extra > 0 && <span className="text-xs text-muted-foreground">+{formatPrice(opt.price_extra)}</span>}
                          </div>
                        ))}
                      </RadioGroup>
                    ) : (
                      <div className="space-y-1">
                        {group.options.map((opt) => (
                          <div key={opt.id} className="flex items-center justify-between py-1.5">
                            <div className="flex items-center gap-2">
                              <Checkbox
                                id={`opt-${opt.id}`}
                                checked={sel.includes(opt.id)}
                                onCheckedChange={() => toggleOption(group.id, opt.id, group.max_selection)}
                                disabled={!sel.includes(opt.id) && sel.length >= group.max_selection}
                              />
                              <Label htmlFor={`opt-${opt.id}`} className="text-sm cursor-pointer">{opt.name}</Label>
                            </div>
                            {opt.price_extra > 0 && <span className="text-xs text-muted-foreground">+{formatPrice(opt.price_extra)}</span>}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}

              {/* Notes */}
              <div className="space-y-1">
                <h4 className="font-semibold text-sm">Comentarios</h4>
                <Textarea
                  placeholder="Agrega comentarios"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="min-h-[60px]"
                />
              </div>

              {/* Add button */}
              <Button
                className="w-full"
                size="lg"
                disabled={!isValid || !stockCheck.allowed}
                onClick={handleAdd}
              >
                {!stockCheck.allowed
                  ? "Agotado"
                  : `Agregar a mi pedido · ${formatPrice(totalPrice)}`}
              </Button>
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
