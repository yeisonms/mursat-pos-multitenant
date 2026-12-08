import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import type {
  SupplyItem,
  SupplyCategory,
  SupplyUnit,
  ProductRecipeItem,
  ModifierOptionRecipeItem,
  InventoryMovement,
  InventoryMovementType,
  RecipeOrderTypeScope,
} from "@/types/database";

export const SUPPLY_CATEGORIES: { value: SupplyCategory; label: string }[] = [
  { value: "helado", label: "Helado" },
  { value: "fruta", label: "Fruta" },
  { value: "empaque", label: "Empaque (Conos, Vasos, Servilletas)" },
  { value: "topping", label: "Topping / Salsa" },
  { value: "lacteo", label: "Lácteo / Crema" },
  { value: "bebida", label: "Bebida" },
  { value: "insumo", label: "Insumo General" },
  { value: "otro", label: "Otro" },
];

export const SUPPLY_CATEGORY_SHORT: Record<SupplyCategory, string> = {
  helado: "Helado",
  fruta: "Fruta",
  empaque: "Empaque",
  topping: "Topping",
  lacteo: "Lácteo",
  bebida: "Bebida",
  insumo: "Insumo",
  otro: "Otro",
};

export const SUPPLY_UNITS: { value: SupplyUnit; label: string }[] = [
  { value: "und", label: "Unidades (und)" },
  { value: "g", label: "Gramos (g)" },
  { value: "kg", label: "Kilogramos (kg)" },
  { value: "ml", label: "Mililitros (ml)" },
  { value: "l", label: "Litros (l)" },
  { value: "oz", label: "Onzas (oz)" },
  { value: "bola", label: "Bolas (bola)" },
  { value: "porcion", label: "Porciones (porcion)" },
];

export const RECIPE_SCOPE_OPTIONS: { value: RecipeOrderTypeScope; label: string }[] = [
  { value: "all", label: "Todos los canales" },
  { value: "mesa", label: "Solo Mesa" },
  { value: "llevar_domicilio", label: "Llevar y Domicilio" },
  { value: "recoger", label: "Solo Mostrador / Llevar" },
  { value: "domicilio", label: "Solo Domicilio" },
];

export const MOVEMENT_TYPE_LABELS: Record<
  InventoryMovementType,
  { label: string; sign: "in" | "out" | "neutral" }
> = {
  compra_entrada: { label: "Compra / Entrada", sign: "in" },
  inventario_inicial: { label: "Inventario Inicial", sign: "neutral" },
  venta_salida: { label: "Venta", sign: "out" },
  reversion_cancelacion: { label: "Reversión por Cancelación", sign: "in" },
  merma_desperdicio: { label: "Merma / Desperdicio", sign: "out" },
  ajuste_positivo: { label: "Ajuste Manual (+)", sign: "in" },
  ajuste_negativo: { label: "Ajuste Manual (-)", sign: "out" },
};

export function isLowStock(
  item: Pick<SupplyItem, "current_stock" | "min_stock" | "is_active">
): boolean {
  return Boolean(item.is_active) && Number(item.current_stock) <= Number(item.min_stock);
}

export function filterLowStockSupplies(items: SupplyItem[]): SupplyItem[] {
  return items
    .filter((item) => isLowStock(item))
    .sort((a, b) => {
      const aOut = Number(a.current_stock) <= 0 ? 0 : 1;
      const bOut = Number(b.current_stock) <= 0 ? 0 : 1;
      if (aOut !== bOut) return aOut - bOut;
      const aGap = Number(a.current_stock) - Number(a.min_stock);
      const bGap = Number(b.current_stock) - Number(b.min_stock);
      if (aGap !== bGap) return aGap - bGap;
      return a.name.localeCompare(b.name);
    });
}

export function recipeAppliesToOrderType(
  scope: RecipeOrderTypeScope,
  orderType: "mesa" | "domicilio" | "recoger"
): boolean {
  if (scope === "all") return true;
  if (scope === orderType) return true;
  if (scope === "llevar_domicilio" && (orderType === "domicilio" || orderType === "recoger")) {
    return true;
  }
  return false;
}

export interface ProductRecipeDraft {
  supply_item_id: string;
  quantity_per_unit: number;
  waste_percentage: number;
  applies_to_order_type: RecipeOrderTypeScope;
  notes?: string | null;
}

export function calculateRecipeEstimatedCost(
  drafts: ProductRecipeDraft[],
  suppliesMap: Map<string, Pick<SupplyItem, "unit_cost">>
): number {
  const total = drafts.reduce((acc, row) => {
    const supply = suppliesMap.get(row.supply_item_id);
    if (!supply || row.quantity_per_unit <= 0) return acc;
    const effectiveQty =
      Number(row.quantity_per_unit) * (1 + Number(row.waste_percentage || 0) / 100);
    return acc + effectiveQty * Number(supply.unit_cost || 0);
  }, 0);
  return Math.round(total * 100) / 100;
}

/**
 * Calcula el Costo Promedio Ponderado (CPP) estándar de Kardex al registrar una compra:
 * ((Stock Actual * Costo Actual) + (Cantidad Comprada * Costo Compra)) / (Stock Actual + Cantidad Comprada).
 * Si el stock actual es <= 0, adopta directamente el nuevo costo de compra.
 */
export function calculateWeightedAverageCost(
  currentStock: number,
  currentUnitCost: number,
  addedQuantity: number,
  purchaseUnitCost: number
): number {
  const prevStock = Number(currentStock) || 0;
  const prevCost = Math.max(0, Number(currentUnitCost) || 0);
  const qty = Number(addedQuantity) || 0;
  const buyCost = Math.max(0, Number(purchaseUnitCost) || 0);

  if (qty <= 0) return prevCost;
  if (prevStock <= 0) return Math.round(buyCost * 10000) / 10000;

  const weighted = (prevStock * prevCost + qty * buyCost) / (prevStock + qty);
  return Math.round(weighted * 10000) / 10000;
}

// ============================================================================
// Queries & Mutations — Insumos (supply_items)
// ============================================================================

export function useSupplyItems(onlyActive = false) {
  const { tenantId } = useAuth();
  return useQuery<SupplyItem[]>({
    queryKey: ["supply_items", tenantId ?? "none", { onlyActive }],
    enabled: !!tenantId,
    queryFn: async () => {
      if (!tenantId) return [];
      let query = supabase
        .from("supply_items")
        .select("*")
        .eq("tenant_id", tenantId)
        .order("name", { ascending: true });
      if (onlyActive) {
        query = query.eq("is_active", true);
      }
      const { data, error } = await query;
      if (error) throw error;
      return (data ?? []) as SupplyItem[];
    },
  });
}

export function useLowStockSupplies(enabled = true) {
  const { tenantId } = useAuth();
  return useQuery<SupplyItem[]>({
    queryKey: ["supply_items", "low-stock", tenantId ?? "none"],
    enabled: enabled && !!tenantId,
    refetchInterval: 15000,
    queryFn: async () => {
      if (!tenantId) return [];
      const { data, error } = await supabase
        .from("supply_items")
        .select("*")
        .eq("tenant_id", tenantId)
        .eq("is_active", true)
        .order("name", { ascending: true });
      if (error) throw error;
      return filterLowStockSupplies((data ?? []) as SupplyItem[]);
    },
  });
}

export type CreateSupplyPayload = {
  sku?: string | null;
  name: string;
  category: SupplyCategory;
  unit: SupplyUnit;
  min_stock: number;
  unit_cost: number;
  is_active: boolean;
  initial_stock?: number;
};

export function useCreateSupplyItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (payload: CreateSupplyPayload) => {
      const { initial_stock, ...rest } = payload;
      const { data, error } = await supabase
        .from("supply_items")
        .insert({
          sku: rest.sku?.trim() || null,
          name: rest.name.trim(),
          category: rest.category,
          unit: rest.unit,
          current_stock: 0,
          min_stock: Number(rest.min_stock) || 0,
          unit_cost: Number(rest.unit_cost) || 0,
          is_active: rest.is_active,
        })
        .select()
        .single();
      if (error) throw error;

      const created = data as SupplyItem;

      // Si se indicó stock inicial > 0, registrarlo por RPC para dejar trazabilidad en Kardex
      if (initial_stock && Number(initial_stock) > 0) {
        const { error: movErr } = await supabase.rpc("register_inventory_movement", {
          p_supply_item_id: created.id,
          p_movement_type: "inventario_inicial",
          p_quantity: Number(initial_stock),
          p_unit_cost: Number(rest.unit_cost) || 0,
          p_notes: "Inventario inicial al crear insumo",
        });
        if (movErr) throw movErr;
      }

      return created;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["supply_items"] });
      qc.invalidateQueries({ queryKey: ["inventory_movements"] });
    },
  });
}

export function useUpdateSupplyItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      ...updates
    }: Partial<Omit<SupplyItem, "id" | "created_at" | "updated_at" | "current_stock">> & {
      id: string;
    }) => {
      const { data, error } = await supabase
        .from("supply_items")
        .update({
          ...updates,
          sku: updates.sku !== undefined ? updates.sku?.trim() || null : undefined,
          updated_at: new Date().toISOString(),
        })
        .eq("id", id)
        .select()
        .single();
      if (error) throw error;
      return data as SupplyItem;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["supply_items"] });
    },
  });
}

// ============================================================================
// Movimientos Manuales y Kardex (register_inventory_movement / inventory_movements)
// ============================================================================

export function useRegisterInventoryMovement() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (params: {
      supply_item_id: string;
      movement_type: Extract<
        InventoryMovementType,
        | "compra_entrada"
        | "merma_desperdicio"
        | "ajuste_positivo"
        | "ajuste_negativo"
        | "inventario_inicial"
      >;
      quantity: number;
      unit_cost?: number | null;
      notes?: string | null;
      paid_from_cash_register?: {
        cash_register_id: string;
        total_paid: number;
        supply_name: string;
        supply_category: SupplyCategory;
        unit: string;
      } | null;
    }) => {
      const qty = Number(params.quantity);
      const purchaseUnitCost =
        params.unit_cost !== undefined && params.unit_cost !== null
          ? Number(params.unit_cost)
          : null;

      // Para compra_entrada, leer stock y costo vigentes antes del RPC para aplicar Costo Promedio Ponderado (CPP)
      let weightedAvgCost: number | null = null;
      if (params.movement_type === "compra_entrada" && purchaseUnitCost !== null) {
        const { data: currentItem } = await supabase
          .from("supply_items")
          .select("current_stock, unit_cost")
          .eq("id", params.supply_item_id)
          .single();

        if (currentItem) {
          weightedAvgCost = calculateWeightedAverageCost(
            Number(currentItem.current_stock || 0),
            Number(currentItem.unit_cost || 0),
            Math.abs(qty),
            purchaseUnitCost
          );
        }
      }

      const { data, error } = await supabase.rpc("register_inventory_movement", {
        p_supply_item_id: params.supply_item_id,
        p_movement_type: params.movement_type,
        p_quantity: qty,
        p_unit_cost: purchaseUnitCost,
        p_notes: params.notes?.trim() || null,
      });
      if (error) throw error;

      // Garantizar Costo Promedio Ponderado (CPP) en supply_items.unit_cost
      // manteniendo en inventory_movements el costo exacto pagado en esta factura.
      if (weightedAvgCost !== null) {
        const { error: cppErr } = await supabase
          .from("supply_items")
          .update({
            unit_cost: weightedAvgCost,
            updated_at: new Date().toISOString(),
          })
          .eq("id", params.supply_item_id);
        if (cppErr) throw cppErr;
      }

      // Si el usuario marcó "Pagado en efectivo desde la caja abierta", registrar el retiro en Gastos
      // bajo categoría de compra de inventario para cuadrar el Arqueo sin duplicar en Rentabilidad (P&G)
      const cashPay = params.paid_from_cash_register;
      if (
        params.movement_type === "compra_entrada" &&
        cashPay &&
        cashPay.cash_register_id &&
        Number(cashPay.total_paid) > 0
      ) {
        const targetCategoryName =
          cashPay.supply_category === "empaque"
            ? "Empaques y Desechables"
            : "Frutas e Insumos";

        const { data: existingCats } = await supabase
          .from("expense_categories")
          .select("id, name");

        let categoryId = (existingCats ?? []).find(
          (c) => c.name.trim().toLowerCase() === targetCategoryName.toLowerCase()
        )?.id;

        if (!categoryId) {
          const { data: createdCat, error: catErr } = await supabase
            .from("expense_categories")
            .insert({ name: targetCategoryName })
            .select("id")
            .single();
          if (catErr) throw catErr;
          categoryId = createdCat.id;
        }

        const nowLocal = new Date();
        const localDateStr = `${nowLocal.getFullYear()}-${String(
          nowLocal.getMonth() + 1
        ).padStart(2, "0")}-${String(nowLocal.getDate()).padStart(2, "0")}`;

        const extraNote = params.notes?.trim() ? ` — ${params.notes.trim()}` : "";
        const { error: expErr } = await supabase.from("expenses").insert({
          amount: Math.round(Number(cashPay.total_paid) * 100) / 100,
          category_id: categoryId,
          expense_date: localDateStr,
          provider: null,
          payment_method: "Efectivo",
          receipt_type: "Recibo",
          notes: `[Compra Inventario] ${cashPay.supply_name} (${Math.abs(qty)} ${cashPay.unit})${extraNote}`,
          cash_register_id: cashPay.cash_register_id,
        });
        if (expErr) throw expErr;
      }

      return data as string;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["supply_items"] });
      qc.invalidateQueries({ queryKey: ["inventory_movements"] });
      qc.invalidateQueries({ queryKey: ["product_recipes"] });
      qc.invalidateQueries({ queryKey: ["modifier_option_recipes"] });
      qc.invalidateQueries({ queryKey: ["profitability-movements"] });
      qc.invalidateQueries({ queryKey: ["expenses"] });
      qc.invalidateQueries({ queryKey: ["profitability-expenses"] });
      qc.invalidateQueries({ queryKey: ["cash-registers"] });
      qc.invalidateQueries({ queryKey: ["cash-register-expenses"] });
    },
  });
}

export function useInventoryMovements(supplyItemId?: string | null, limit = 150) {
  const { tenantId } = useAuth();
  return useQuery<InventoryMovement[]>({
    queryKey: ["inventory_movements", tenantId ?? "none", supplyItemId ?? "all", limit],
    enabled: !!tenantId,
    queryFn: async () => {
      if (!tenantId) return [];
      let query = supabase
        .from("inventory_movements")
        .select("*, supply_items:supply_item_id(id, name, unit, category)")
        .eq("tenant_id", tenantId)
        .order("created_at", { ascending: false })
        .limit(limit);

      if (supplyItemId) {
        query = query.eq("supply_item_id", supplyItemId);
      }

      const { data, error } = await query;
      if (error) throw error;
      return (data ?? []) as InventoryMovement[];
    },
  });
}

// ============================================================================
// Recetas de Producto (product_recipes)
// ============================================================================

export function useAllProductRecipes() {
  const { tenantId } = useAuth();
  return useQuery<ProductRecipeItem[]>({
    queryKey: ["product_recipes", "all", tenantId ?? "none"],
    enabled: !!tenantId,
    queryFn: async () => {
      if (!tenantId) return [];
      const { data, error } = await supabase
        .from("product_recipes")
        .select("*, supply_items:supply_item_id(id, name, unit, unit_cost, is_active)")
        .eq("tenant_id", tenantId)
        .order("created_at", { ascending: true });
      if (error) throw error;
      return (data ?? []) as ProductRecipeItem[];
    },
  });
}

export async function fetchProductRecipes(productId: string): Promise<ProductRecipeItem[]> {
  const { data, error } = await supabase
    .from("product_recipes")
    .select("*, supply_items:supply_item_id(id, name, unit, unit_cost, is_active)")
    .eq("product_id", productId)
    .order("created_at", { ascending: true });
  if (error) throw error;
  return (data ?? []) as ProductRecipeItem[];
}

export async function saveProductRecipes(
  productId: string,
  drafts: ProductRecipeDraft[]
): Promise<void> {
  const { error: delErr } = await supabase
    .from("product_recipes")
    .delete()
    .eq("product_id", productId);
  if (delErr) throw delErr;

  const validRows = drafts.filter(
    (d) => d.supply_item_id && Number(d.quantity_per_unit) > 0
  );
  if (validRows.length === 0) return;

  // Evitar duplicados (product_id, supply_item_id, applies_to_order_type)
  const deduped = new Map<string, ProductRecipeDraft>();
  for (const row of validRows) {
    const key = `${row.supply_item_id}::${row.applies_to_order_type}`;
    const existing = deduped.get(key);
    if (existing) {
      existing.quantity_per_unit =
        Number(existing.quantity_per_unit) + Number(row.quantity_per_unit);
    } else {
      deduped.set(key, { ...row });
    }
  }

  const payload = Array.from(deduped.values()).map((r) => ({
    product_id: productId,
    supply_item_id: r.supply_item_id,
    quantity_per_unit: Number(r.quantity_per_unit),
    waste_percentage: Number(r.waste_percentage) || 0,
    applies_to_order_type: r.applies_to_order_type || "all",
    notes: r.notes?.trim() || null,
  }));

  const { error: insErr } = await supabase.from("product_recipes").insert(payload);
  if (insErr) throw insErr;
}

// ============================================================================
// Recetas por Opción de Modificador (modifier_option_recipes)
// ============================================================================

export interface FullModifierOptionRecipe extends ModifierOptionRecipeItem {
  modifier_options?: {
    id: string;
    name: string;
    price_extra: number;
    group_id: string;
    modifier_groups?: {
      id: string;
      name: string;
      public_name: string | null;
    } | null;
  } | null;
}

export function useAllModifierOptionRecipes() {
  return useQuery<FullModifierOptionRecipe[]>({
    queryKey: ["modifier_option_recipes", "all"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("modifier_option_recipes")
        .select(
          "*, supply_items:supply_item_id(id, name, unit, unit_cost, is_active), modifier_options:modifier_option_id(id, name, price_extra, group_id, modifier_groups:group_id(id, name, public_name))"
        )
        .order("created_at", { ascending: true });
      if (error) throw error;
      return (data ?? []) as FullModifierOptionRecipe[];
    },
  });
}

export function useModifierOptionRecipesByOptions(optionIds: string[]) {
  return useQuery<ModifierOptionRecipeItem[]>({
    queryKey: ["modifier_option_recipes", optionIds],
    enabled: optionIds.length > 0,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("modifier_option_recipes")
        .select("*, supply_items:supply_item_id(id, name, unit, unit_cost, is_active)")
        .in("modifier_option_id", optionIds);
      if (error) throw error;
      return (data ?? []) as ModifierOptionRecipeItem[];
    },
  });
}

export function useSaveModifierOptionRecipes() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      modifierOptionId,
      rows,
    }: {
      modifierOptionId: string;
      rows: { supply_item_id: string; quantity_per_selection: number }[];
    }) => {
      const { error: delErr } = await supabase
        .from("modifier_option_recipes")
        .delete()
        .eq("modifier_option_id", modifierOptionId);
      if (delErr) throw delErr;

      const valid = rows.filter(
        (r) => r.supply_item_id && Number(r.quantity_per_selection) > 0
      );
      if (valid.length === 0) return;

      const deduped = new Map<string, number>();
      for (const r of valid) {
        deduped.set(
          r.supply_item_id,
          (deduped.get(r.supply_item_id) || 0) + Number(r.quantity_per_selection)
        );
      }

      const payload = Array.from(deduped.entries()).map(([supply_item_id, qty]) => ({
        modifier_option_id: modifierOptionId,
        supply_item_id,
        quantity_per_selection: qty,
      }));

      const { error: insErr } = await supabase
        .from("modifier_option_recipes")
        .insert(payload);
      if (insErr) throw insErr;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["modifier_option_recipes"] });
    },
  });
}
