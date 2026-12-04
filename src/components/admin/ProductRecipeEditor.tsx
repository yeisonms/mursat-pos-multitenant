import { useMemo } from "react";
import { Plus, Trash2, Package } from "lucide-react";
import { Button } from "@/components/ui/button";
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
  RECIPE_SCOPE_OPTIONS,
  calculateRecipeEstimatedCost,
  type ProductRecipeDraft,
} from "@/hooks/useInventory";
import type { SupplyItem, RecipeOrderTypeScope } from "@/types/database";

interface Props {
  supplies: SupplyItem[];
  rows: ProductRecipeDraft[];
  onChange: (rows: ProductRecipeDraft[]) => void;
  trackInventory: boolean;
  onTrackInventoryChange: (checked: boolean) => void;
  onApplyCalculatedCost?: (cost: number) => void;
}

export function ProductRecipeEditor({
  supplies,
  rows,
  onChange,
  trackInventory,
  onTrackInventoryChange,
  onApplyCalculatedCost,
}: Props) {
  const activeSupplies = useMemo(
    () => supplies.filter((s) => s.is_active || rows.some((r) => r.supply_item_id === s.id)),
    [supplies, rows]
  );

  const suppliesMap = useMemo(
    () => new Map(supplies.map((s) => [s.id, s])),
    [supplies]
  );

  const estimatedCost = useMemo(
    () => calculateRecipeEstimatedCost(rows, suppliesMap),
    [rows, suppliesMap]
  );

  const handleAddRow = () => {
    const firstAvailable = activeSupplies[0]?.id || "";
    onChange([
      ...rows,
      {
        supply_item_id: firstAvailable,
        quantity_per_unit: 1,
        waste_percentage: 0,
        applies_to_order_type: "all",
      },
    ]);
  };

  const handleUpdateRow = (index: number, patch: Partial<ProductRecipeDraft>) => {
    onChange(rows.map((r, i) => (i === index ? { ...r, ...patch } : r)));
  };

  const handleRemoveRow = (index: number) => {
    onChange(rows.filter((_, i) => i !== index));
  };

  return (
    <div className="rounded-xl border border-border/70 bg-secondary/25 p-4 space-y-3.5">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-pastel-pink text-primary flex items-center justify-center">
            <Package className="h-4 w-4" />
          </div>
          <div>
            <Label className="text-sm font-semibold text-foreground">
              Receta / Insumos que descuenta
            </Label>
            <p className="text-[11px] text-muted-foreground">
              Se descontarán automáticamente al cerrar la venta del producto
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs text-muted-foreground">Descontar stock</span>
          <Switch checked={trackInventory} onCheckedChange={onTrackInventoryChange} />
        </div>
      </div>

      {activeSupplies.length === 0 ? (
        <p className="text-xs text-muted-foreground bg-background/70 rounded-lg p-3 border border-border/50">
          Aún no hay insumos creados. Ve a <strong>Inventario</strong> (/admin/insumos) para registrar conos, vasos, servilletas, frutas o helados.
        </p>
      ) : (
        <>
          {rows.length > 0 && (
            <div className="space-y-2">
              {rows.map((row, idx) => {
                const supply = suppliesMap.get(row.supply_item_id);
                return (
                  <div
                    key={`${idx}-${row.supply_item_id}`}
                    className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center bg-card p-2.5 rounded-xl border border-border/60"
                  >
                    <div className="sm:col-span-5 min-w-0">
                      <Select
                        value={row.supply_item_id}
                        onValueChange={(v) => handleUpdateRow(idx, { supply_item_id: v })}
                      >
                        <SelectTrigger className="h-9 text-xs">
                          <SelectValue placeholder="Seleccionar insumo..." />
                        </SelectTrigger>
                        <SelectContent>
                          {activeSupplies.map((s) => (
                            <SelectItem key={s.id} value={s.id} className="text-xs">
                              {s.name} ({s.unit})
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="sm:col-span-2 relative min-w-0">
                      <Input
                        type="number"
                        step="0.001"
                        min="0.001"
                        value={row.quantity_per_unit}
                        onChange={(e) =>
                          handleUpdateRow(idx, {
                            quantity_per_unit: Number(e.target.value),
                          })
                        }
                        className="h-9 text-xs pr-9"
                        placeholder="Cant."
                      />
                      <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] text-muted-foreground pointer-events-none">
                        {supply?.unit || ""}
                      </span>
                    </div>

                    <div className="sm:col-span-4 min-w-0">
                      <Select
                        value={row.applies_to_order_type}
                        onValueChange={(v) =>
                          handleUpdateRow(idx, {
                            applies_to_order_type: v as RecipeOrderTypeScope,
                          })
                        }
                      >
                        <SelectTrigger className="h-9 text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {RECIPE_SCOPE_OPTIONS.map((opt) => (
                            <SelectItem key={opt.value} value={opt.value} className="text-xs">
                              {opt.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="sm:col-span-1 flex justify-end">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => handleRemoveRow(idx)}
                        className="h-8 w-8 text-muted-foreground hover:text-destructive"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleAddRow}
              className="h-8 rounded-lg text-xs gap-1.5 border-primary/30 text-primary hover:bg-pastel-pink/50"
            >
              <Plus className="h-3.5 w-3.5" />
              Agregar insumo
            </Button>

            {rows.length > 0 && (
              <div className="flex items-center gap-2 text-xs">
                <span className="text-muted-foreground">
                  Costo receta:{" "}
                  <strong className="text-foreground">
                    ${estimatedCost.toLocaleString("es-CO", { maximumFractionDigits: 2 })}
                  </strong>
                </span>
                {onApplyCalculatedCost && estimatedCost > 0 && (
                  <button
                    type="button"
                    onClick={() => onApplyCalculatedCost(Math.round(estimatedCost))}
                    className="text-primary font-semibold hover:underline"
                  >
                    Usar como costo
                  </button>
                )}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
