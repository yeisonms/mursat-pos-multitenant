import type { Product } from "@/types/database";

export type StockTrackedProduct = Pick<
  Product,
  "id" | "name" | "inventory_mode" | "track_inventory" | "stock_quantity"
>;

export interface StockCheckResult {
  allowed: boolean;
  status: "untracked" | "ok" | "warning" | "blocked";
  available: number;
  requested: number;
  remainingAfter: number;
  message: string | null;
}

/**
 * Indica si un producto debe validarse contra stock físico directo (retail 1 a 1).
 * Los productos por receta (heladerías/restaurantes) o sin seguimiento de inventario
 * nunca se bloquean por `stock_quantity`.
 */
export function hasDirectStockControl(
  product: Pick<Product, "inventory_mode" | "track_inventory"> | null | undefined
): boolean {
  if (!product) return false;
  return product.inventory_mode === "direct" && product.track_inventory !== false;
}

export function getAvailableStock(
  product: Pick<Product, "stock_quantity"> | null | undefined
): number {
  return Number(product?.stock_quantity ?? 0);
}

/**
 * Resta el stock comprometido en órdenes abiertas (aún sin cobrar/descontar en Kardex)
 * para calcular el stock disponible real de productos con control directo 1 a 1.
 */
export function applyCommittedStockToProducts<T extends StockTrackedProduct>(
  products: T[],
  committedByProductId: Record<string, number>
): T[] {
  return products.map((product) => {
    if (!hasDirectStockControl(product)) return product;
    const committed = Number(committedByProductId[product.id] ?? 0);
    if (committed <= 0) return product;
    const netStock = Math.max(
      0,
      Math.round((getAvailableStock(product) - committed) * 1000) / 1000
    );
    return { ...product, stock_quantity: netStock };
  });
}

export function getCartQuantityForProduct(
  cart: Array<{ product_id: string; quantity: number }>,
  productId: string,
  excludeIndex?: number | null
): number {
  return cart.reduce((sum, item, idx) => {
    if (excludeIndex !== undefined && excludeIndex !== null && idx === excludeIndex) {
      return sum;
    }
    if (item.product_id !== productId) return sum;
    return sum + Number(item.quantity || 0);
  }, 0);
}

/**
 * Evalúa si se puede vender `requestedTotalForProduct` unidades totales de un producto
 * considerando el stock actual y si el negocio tiene activado `bloquear_venta_sin_stock`.
 */
export function evaluateStockAddition(params: {
  product: StockTrackedProduct | null | undefined;
  requestedTotalForProduct: number;
  blockOutOfStock: boolean;
}): StockCheckResult {
  const { product, requestedTotalForProduct, blockOutOfStock } = params;
  const requested = Math.max(0, Number(requestedTotalForProduct || 0));

  if (!product || !hasDirectStockControl(product)) {
    return {
      allowed: true,
      status: "untracked",
      available: Infinity,
      requested,
      remainingAfter: Infinity,
      message: null,
    };
  }

  const available = getAvailableStock(product);
  const remainingAfter = Math.round((available - requested) * 1000) / 1000;

  if (requested <= available) {
    return {
      allowed: true,
      status: "ok",
      available,
      requested,
      remainingAfter,
      message: null,
    };
  }

  if (blockOutOfStock) {
    const message =
      available <= 0
        ? `"${product.name}" está agotado (stock actual: ${available} und). Ingresa inventario antes de venderlo.`
        : `Stock insuficiente: solo ${available === 1 ? "queda 1 unidad" : `quedan ${available} unidades`} de "${product.name}".`;
    return {
      allowed: false,
      status: "blocked",
      available,
      requested,
      remainingAfter,
      message,
    };
  }

  const message = `Stock insuficiente: hay ${available} und de "${product.name}", vendiendo ${requested} und (quedará en ${remainingAfter} und).`;
  return {
    allowed: true,
    status: "warning",
    available,
    requested,
    remainingAfter,
    message,
  };
}

export interface CartStockValidationSummary {
  valid: boolean;
  blockedItems: Array<{ product: StockTrackedProduct; check: StockCheckResult }>;
  warningItems: Array<{ product: StockTrackedProduct; check: StockCheckResult }>;
}

/**
 * Valida todas las líneas del carrito agrupadas por producto antes de cobrar o confirmar pedido.
 */
export function validateCartStockBeforeCheckout(params: {
  cart: Array<{ product_id: string; quantity: number }>;
  productsById: Map<string, StockTrackedProduct>;
  blockOutOfStock: boolean;
}): CartStockValidationSummary {
  const totalsByProduct = new Map<string, number>();
  for (const line of params.cart) {
    totalsByProduct.set(
      line.product_id,
      (totalsByProduct.get(line.product_id) ?? 0) + Number(line.quantity || 0)
    );
  }

  const blockedItems: Array<{ product: StockTrackedProduct; check: StockCheckResult }> = [];
  const warningItems: Array<{ product: StockTrackedProduct; check: StockCheckResult }> = [];

  for (const [productId, totalQty] of totalsByProduct.entries()) {
    const product = params.productsById.get(productId);
    if (!product) continue;
    const check = evaluateStockAddition({
      product,
      requestedTotalForProduct: totalQty,
      blockOutOfStock: params.blockOutOfStock,
    });
    if (check.status === "blocked") {
      blockedItems.push({ product, check });
    } else if (check.status === "warning") {
      warningItems.push({ product, check });
    }
  }

  return {
    valid: blockedItems.length === 0,
    blockedItems,
    warningItems,
  };
}
