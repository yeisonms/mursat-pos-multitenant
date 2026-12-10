import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import type { InventoryMovement, InventoryMovementType, Product } from "@/types/database";

/**
 * Determina si un producto de stock directo (retail) está agotado o por debajo
 * de su stock mínimo configurado.
 */
export function isLowStockProduct(
  p: Pick<
    Product,
    "inventory_mode" | "track_inventory" | "is_available" | "stock_quantity" | "min_stock"
  >
): boolean {
  if (p.is_available === false) return false;
  if (p.track_inventory === false) return false;
  if (p.inventory_mode !== "direct") return false;
  const stock = Number(p.stock_quantity ?? 0);
  const min = Number(p.min_stock ?? 0);
  return stock <= min;
}

export function filterLowStockProducts(items: Product[]): Product[] {
  return items
    .filter((item) => isLowStockProduct(item))
    .sort((a, b) => {
      const aStock = Number(a.stock_quantity ?? 0);
      const bStock = Number(b.stock_quantity ?? 0);
      const aOut = aStock <= 0 ? 0 : 1;
      const bOut = bStock <= 0 ? 0 : 1;
      if (aOut !== bOut) return aOut - bOut;
      const aGap = aStock - Number(a.min_stock ?? 0);
      const bGap = bStock - Number(b.min_stock ?? 0);
      if (aGap !== bGap) return aGap - bGap;
      return a.name.localeCompare(b.name);
    });
}

export function useLowStockProducts(enabled = true) {
  const { tenantId } = useAuth();
  return useQuery<Product[]>({
    queryKey: ["products", "low-stock", tenantId ?? "none"],
    enabled: enabled && !!tenantId,
    refetchInterval: 15000,
    queryFn: async () => {
      if (!tenantId) return [];
      const { data, error } = await supabase
        .from("products")
        .select("*")
        .eq("tenant_id", tenantId)
        .eq("is_available", true)
        .eq("inventory_mode", "direct")
        .order("name", { ascending: true });
      if (error) throw error;
      return filterLowStockProducts((data ?? []) as Product[]);
    },
  });
}

/**
 * Busca coincidencia exacta por Código de Barras o SKU (insensible a mayúsculas/espacios).
 * Diseñado para captura instantánea con lector láser USB/Bluetooth en caja.
 */
export function findProductByBarcodeOrSku(
  products: Product[],
  rawCode: string
): Product | undefined {
  const code = String(rawCode ?? "").trim();
  if (!code) return undefined;
  const lower = code.toLowerCase();

  return (
    products.find(
      (p) => p.is_available !== false && p.barcode && p.barcode.trim() === code
    ) ||
    products.find(
      (p) =>
        p.is_available !== false &&
        p.sku &&
        p.sku.trim().toLowerCase() === lower
    )
  );
}

export function useProducts() {
  const { tenantId } = useAuth();
  return useQuery<Product[]>({
    queryKey: ["products", tenantId ?? "none"],
    enabled: !!tenantId,
    queryFn: async () => {
      if (!tenantId) return [];
      const { data, error } = await supabase
        .from("products")
        .select("*")
        .eq("tenant_id", tenantId)
        .order("name", { ascending: true });
      if (error) throw error;
      return data as Product[];
    },
  });
}

export function useCreateProduct() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (
      product: Omit<Product, "id"> & { initial_stock?: number }
    ) => {
      const { initial_stock, ...dbPayload } = product;
      const { data, error } = await supabase
        .from("products")
        .insert({
          ...dbPayload,
          sku: dbPayload.sku?.trim() || null,
          barcode: dbPayload.barcode?.trim() || null,
          stock_quantity: 0,
        })
        .select()
        .single();
      if (error) throw error;

      const created = data as Product;

      // Si es producto de stock directo con inventario inicial > 0, registrarlo vía Kardex RPC
      if (
        created.inventory_mode === "direct" &&
        initial_stock &&
        Number(initial_stock) > 0
      ) {
        const { error: movErr } = await supabase.rpc(
          "register_product_stock_movement",
          {
            p_product_id: created.id,
            p_movement_type: "inventario_inicial",
            p_quantity: Number(initial_stock),
            p_unit_cost: Number(dbPayload.cost || 0),
            p_notes: "Inventario inicial al crear producto",
          }
        );
        if (movErr) throw movErr;
      }

      return created;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["products"] });
      qc.invalidateQueries({ queryKey: ["inventory_movements"] });
      qc.invalidateQueries({ queryKey: ["product_kardex_movements"] });
    },
  });
}

export function useUpdateProduct() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...updates }: Partial<Product> & { id: string }) => {
      const cleanUpdates = { ...updates };
      if (cleanUpdates.sku !== undefined) {
        cleanUpdates.sku = cleanUpdates.sku?.trim() || null;
      }
      if (cleanUpdates.barcode !== undefined) {
        cleanUpdates.barcode = cleanUpdates.barcode?.trim() || null;
      }
      const { data, error } = await supabase
        .from("products")
        .update(cleanUpdates)
        .eq("id", id)
        .select()
        .single();
      if (error) throw error;
      return data as Product;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["products"] }),
  });
}

export interface FormattedDeleteError {
  title: string;
  description: string;
  isFk: boolean;
}

/**
 * Traduce errores técnicos de PostgreSQL (especialmente clave foránea 23503) al intentar
 * eliminar un producto a mensajes claros para el usuario final.
 */
export function formatProductDeleteError(err: unknown): FormattedDeleteError {
  const e = err as { code?: string; message?: string; details?: string } | null;
  const raw = `${e?.message || ""} ${e?.details || ""}`.toLowerCase();
  const isFk = e?.code === "23503" || raw.includes("foreign key constraint");

  if (isFk) {
    if (raw.includes("order_items")) {
      return {
        isFk: true,
        title: "Este producto no se puede eliminar",
        description:
          "Ya tiene ventas registradas en tu historial. Para no dañar tus reportes de ventas, arqueos ni tu rentabilidad (P&G), te recomendamos desactivarlo para ocultarlo del POS y de la Tienda Online.",
      };
    }
    if (raw.includes("inventory_movements") || raw.includes("supplier_invoice_items")) {
      return {
        isFk: true,
        title: "Este producto no se puede eliminar",
        description:
          "Tiene movimientos de inventario o compras registradas en Kardex. Para conservar la trazabilidad de tus costos y existencias, desactívalo para ocultarlo del catálogo.",
      };
    }
    return {
      isFk: true,
      title: "Este producto no se puede eliminar",
      description:
        "Tiene registros históricos asociados en el sistema. Para conservar tus reportes intactos, desactívalo para ocultarlo del POS y de la Tienda Online.",
    };
  }

  return {
    isFk: false,
    title: "No se pudo eliminar el producto",
    description: e?.message || "Ocurrió un error inesperado al intentar eliminar el producto.",
  };
}

export function useDeleteProduct() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("products").delete().eq("id", id);
      if (error) {
        const formatted = formatProductDeleteError(error);
        const friendly = new Error(formatted.description) as Error & {
          title?: string;
          isFk?: boolean;
        };
        friendly.title = formatted.title;
        friendly.isFk = formatted.isFk;
        throw friendly;
      }
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["products"] }),
  });
}

export function useRegisterProductStockMovement() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (params: {
      product_id: string;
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
    }) => {
      const { data, error } = await supabase.rpc(
        "register_product_stock_movement",
        {
          p_product_id: params.product_id,
          p_movement_type: params.movement_type,
          p_quantity: Number(params.quantity),
          p_unit_cost:
            params.unit_cost !== undefined && params.unit_cost !== null
              ? Number(params.unit_cost)
              : null,
          p_notes: params.notes?.trim() || null,
        }
      );
      if (error) throw error;
      return data as string;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["products"] });
      qc.invalidateQueries({ queryKey: ["inventory_movements"] });
      qc.invalidateQueries({ queryKey: ["product_kardex_movements"] });
      qc.invalidateQueries({ queryKey: ["profitability-movements"] });
    },
  });
}

export function useProductKardexMovements(
  productId?: string | null,
  limit = 200
) {
  const { tenantId } = useAuth();
  return useQuery<InventoryMovement[]>({
    queryKey: ["product_kardex_movements", tenantId ?? "none", productId ?? "all", limit],
    enabled: !!tenantId,
    queryFn: async () => {
      if (!tenantId) return [];
      let query = supabase
        .from("inventory_movements")
        .select("*, products:product_id(id, name, sku, barcode)")
        .eq("tenant_id", tenantId)
        .not("product_id", "is", null)
        .order("created_at", { ascending: false })
        .limit(limit);

      if (productId) {
        query = query.eq("product_id", productId);
      }

      const { data, error } = await query;
      if (error) throw error;
      return (data ?? []) as unknown as InventoryMovement[];
    },
  });
}
