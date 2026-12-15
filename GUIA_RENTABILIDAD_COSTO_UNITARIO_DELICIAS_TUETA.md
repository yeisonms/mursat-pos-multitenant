# Guía para Replicar **Rentabilidad (P&G) con Costo Unitario e Histórico** en *Las Delicias de Tueta*

Esta guía documenta exactamente los cambios realizados en Muvendi (multi-tenant) y cómo replicarlos en el proyecto anterior **Las Delicias de Tueta** (single-tenant), con el SQL ya adaptado a su esquema (`schema_limpio_delicias_tueta.sql`) y un prompt listo para copiar y pegar.

---

## 1. Problema resuelto y jerarquía de costeo

Antes de este cambio, el **Estado de Resultados (P&G)** calculaba el costo de ventas (`netCogs`) **únicamente** a partir de `inventory_movements` (`venta_salida` menos `reversion_cancelacion`). Si un producto tenía `Precio de Compra / Costo Unitario` (`products.cost`) configurado pero no tenía receta en `product_recipes` (o tenía `track_inventory = false`), no generaba movimientos en el Kardex y su costo aparecía en **\$0** en el P&G.

Con la solución completa (**Opción B: BD + Frontend**), tanto el **Estado de Resultados (P&G)** como el **Ranking de Productos** y la **exportación a Excel** aplican la misma jerarquía por cada ítem activo de una orden cerrada, sin doble conteo:

1. **Prioridad 1 — Costo real en Kardex (`inventory_movements`):**
   - Suma `venta_salida` menos `reversion_cancelacion` por `reference_order_item_id`.
   - Si el ítem generó costo positivo en Kardex (por receta de insumos), gana esta prioridad y **no** se suma costo unitario adicional.
2. **Prioridad 2a — Snapshot histórico en venta (`order_items.unit_cost × quantity`):**
   - Si el ítem no tuvo salida positiva en Kardex, usa el costo unitario congelado en `order_items.unit_cost` al momento de vender/cerrar. Así, si meses después cambias `products.cost`, la rentabilidad histórica no se altera.
3. **Prioridad 2b — Costo de ficha actual (`products.cost × quantity`):**
   - Respaldo automático cuando no hubo Kardex ni `order_items.unit_cost` (`NULL`), permitiendo ver rentabilidad inmediata incluso en ventas previas o antes de correr el SQL.
4. **Sin costo (\$0):**
   - Si todas las fuentes son `0`, el ítem se contabiliza en `uncostedItemsCount` y el nombre del producto se muestra en la alerta de **Calidad del Cálculo**.

---

## 2. Diferencias críticas de esquema: Muvendi vs. *Las Delicias de Tueta*

Al revisar `schema_limpio_delicias_tueta.sql`, hay **4 diferencias obligatorias** que debes respetar al llevar esto a *Las Delicias de Tueta* para evitar errores SQL o de PostgREST:

1. **Sin `tenant_id` ni `public.get_my_tenant_id()`:**
   - *Las Delicias de Tueta* es single-tenant. La función `split_order_items` **no** debe filtrar ni insertar `tenant_id`.
2. **`public.inventory_movements` NO tiene columna `product_id`:**
   - En Tueta solo existe `supply_item_id` (no existe stock directo 1 a 1 en productos). Por lo tanto, en `ProfitabilityTab.tsx`, el `.select(...)` sobre `inventory_movements` **no debe pedir `product_id`** (solo `id, movement_type, total_cost, created_at, reference_order_item_id, supply_item_id`).
3. **`public.products` NO tiene columna `inventory_mode`:**
   - En Tueta solo existe `track_inventory BOOLEAN` y `cost NUMERIC(15,2)`. Por lo tanto:
     - En `ProfitabilityTab.tsx`, dentro de `products:product_id(...)`, **no pidas `inventory_mode`** (pide solo `id, name, cost, categories:category_id(name)`).
     - En `ProductsPage.tsx`, la nota de ayuda bajo el campo de costo se adapta usando solo `form.track_inventory`.
4. **Sin filtros `.eq("tenant_id", tenantId)`:**
   - Las consultas en `ProfitabilityTab.tsx` de Tueta no llevan `tenant_id`.

---

## 3. Paso 1 — SQL listo para ejecutar en Supabase (*Las Delicias de Tueta*)

Ejecuta este bloque completo en el **SQL Editor de Supabase** del proyecto de *Las Delicias de Tueta*. Es idempotente y ya está adaptado a su esquema single-tenant:

```sql
-- ======================================================================================
--  Snapshot Histórico de Costo Unitario en Ventas (Single-Tenant: Las Delicias de Tueta)
-- ======================================================================================
BEGIN;

-- 1. Columna unit_cost en public.order_items (nullable intencionalmente: NULL permite respaldo)
ALTER TABLE public.order_items
  ADD COLUMN IF NOT EXISTS unit_cost NUMERIC(15,4);

-- 2. Backfill histórico para ventas previas donde products.cost > 0
UPDATE public.order_items oi
SET unit_cost = p.cost
FROM public.products p
WHERE oi.product_id = p.id
  AND oi.unit_cost IS NULL
  AND COALESCE(p.cost, 0) > 0;

-- 3. Trigger BEFORE INSERT en order_items para congelar unit_cost desde products.cost
CREATE OR REPLACE FUNCTION public.snapshot_order_item_unit_cost()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_prod_cost NUMERIC(15,4);
BEGIN
  IF NEW.unit_cost IS NULL AND NEW.product_id IS NOT NULL THEN
    SELECT NULLIF(COALESCE(p.cost, 0), 0)
    INTO v_prod_cost
    FROM public.products p
    WHERE p.id = NEW.product_id;

    NEW.unit_cost := v_prod_cost;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_order_items_snapshot_unit_cost ON public.order_items;
CREATE TRIGGER trg_order_items_snapshot_unit_cost
  BEFORE INSERT ON public.order_items
  FOR EACH ROW
  EXECUTE FUNCTION public.snapshot_order_item_unit_cost();

-- 4. Trigger AFTER UPDATE OF status en orders para completar unit_cost al cerrar si estaba NULL
CREATE OR REPLACE FUNCTION public.backfill_order_items_unit_cost_on_close()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.status = 'cerrado' AND OLD.status IS DISTINCT FROM 'cerrado' THEN
    UPDATE public.order_items oi
    SET unit_cost = NULLIF(COALESCE(p.cost, 0), 0)
    FROM public.products p
    WHERE oi.order_id = NEW.id
      AND oi.product_id = p.id
      AND oi.unit_cost IS NULL
      AND COALESCE(p.cost, 0) > 0;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_orders_backfill_unit_cost_on_close ON public.orders;
CREATE TRIGGER trg_orders_backfill_unit_cost_on_close
  AFTER UPDATE OF status ON public.orders
  FOR EACH ROW
  EXECUTE FUNCTION public.backfill_order_items_unit_cost_on_close();

-- 5. Actualizar split_order_items (single-tenant) para preservar unit_cost al dividir cuentas
CREATE OR REPLACE FUNCTION public.split_order_items(
  original_order_id UUID,
  split_items JSONB
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_new_order_id UUID;
  v_table_id UUID;
  v_waiter_id UUID;
  v_customer_id UUID;
  v_client_name TEXT;
  v_type TEXT;
  v_item JSONB;
  v_item_id UUID;
  v_split_qty INT;
  v_current_qty INT;
  v_unit_price NUMERIC(15,2);
  v_unit_cost NUMERIC(15,4);
  v_product_id UUID;
  v_notes TEXT;
  v_modifiers JSONB;
  v_sum_original NUMERIC(15,2) := 0;
  v_sum_new NUMERIC(15,2) := 0;
BEGIN
  SELECT table_id, waiter_id, customer_id, client_name, type
  INTO v_table_id, v_waiter_id, v_customer_id, v_client_name, v_type
  FROM public.orders
  WHERE id = original_order_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Pedido original no encontrado';
  END IF;

  INSERT INTO public.orders (
    table_id,
    waiter_id,
    customer_id,
    client_name,
    status,
    type,
    total_amount,
    tip_amount
  ) VALUES (
    v_table_id,
    v_waiter_id,
    v_customer_id,
    COALESCE(v_client_name, 'Cuenta') || ' (Dividida)',
    'pendiente',
    v_type,
    0,
    0
  )
  RETURNING id INTO v_new_order_id;

  FOR v_item IN SELECT * FROM jsonb_array_elements(split_items) LOOP
    v_item_id := (v_item->>'order_item_id')::UUID;
    v_split_qty := (v_item->>'split_qty')::INT;

    IF v_split_qty <= 0 THEN
      CONTINUE;
    END IF;

    SELECT quantity, unit_price, unit_cost, product_id, notes, modifiers
    INTO v_current_qty, v_unit_price, v_unit_cost, v_product_id, v_notes, v_modifiers
    FROM public.order_items
    WHERE id = v_item_id AND order_id = original_order_id AND status != 'cancelado';

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Item % no encontrado o ya fue cancelado', v_item_id;
    END IF;

    IF v_split_qty > v_current_qty THEN
      RAISE EXCEPTION 'No puedes separar más cantidad de la que existe en el pedido';
    END IF;

    IF v_split_qty = v_current_qty THEN
      UPDATE public.order_items
      SET order_id = v_new_order_id
      WHERE id = v_item_id;
    ELSE
      UPDATE public.order_items
      SET quantity = quantity - v_split_qty
      WHERE id = v_item_id;

      INSERT INTO public.order_items (
        order_id, product_id, quantity, unit_price, unit_cost, notes, modifiers, status
      ) VALUES (
        v_new_order_id, v_product_id, v_split_qty, v_unit_price, v_unit_cost, v_notes, v_modifiers, 'activo'
      );
    END IF;
  END LOOP;

  SELECT COALESCE(SUM(quantity * unit_price), 0) INTO v_sum_original
  FROM public.order_items
  WHERE order_id = original_order_id AND status != 'cancelado';

  SELECT COALESCE(SUM(quantity * unit_price), 0) INTO v_sum_new
  FROM public.order_items
  WHERE order_id = v_new_order_id AND status != 'cancelado';

  UPDATE public.orders SET total_amount = v_sum_original WHERE id = original_order_id;
  UPDATE public.orders SET total_amount = v_sum_new WHERE id = v_new_order_id;

  RETURN v_new_order_id;
END;
$$;

COMMIT;

NOTIFY pgrst, 'reload schema';
```

---

## 4. Paso 2 — Archivos modificados en Muvendi (qué copiar/adaptar en Tueta)

1. **`src/types/database.ts`**
   - Agregar `unit_cost?: number | null;` a la interfaz `OrderItem`.
2. **`src/hooks/useOrderItems.ts`**
   - Agregar `unit_cost?: number | null;` a `OrderItemRow` y mapear `unit_cost: item.unit_cost != null ? Number(item.unit_cost) : null` en `useOrderItems`.
3. **`src/lib/profitability.ts`** *(copiable casi idéntico)*
   - Sus campos nuevos en interfaces (`product_id?`, `supply_item_id?`, `inventory_mode?`, `unit_cost?`) son opcionales, así que funciona igual en Tueta aunque `inventory_movements` no tenga `product_id`.
   - Incluye:
     - `buildKardexCostByOrderItemMap(...)` compartido entre P&G y Ranking.
     - `computeProfitabilityReport(orders, movements, expenses, options, orderItems = [])` con desglose de `kardexNetCogs`, `kardexRecipeCogs`, `kardexDirectCogs`, `fallbackCogs`, `snapshotFallbackCogs`, `catalogFallbackCogs`, `kardexCostedItemsCount`, `fallbackCostedItemsCount`, `uncostedItemsCount`, `uncostedProductNames`.
     - `computeSalesRanking(...)` con prioridad `kardex > snapshot > estimated > none` en `costSource`.
     - `exportProfitabilityToExcel(...)` con filas separadas para Kardex y Costo Unitario de Referencia, y columna `Origen del Costo` en `Top_Productos`.
4. **`src/pages/restaurant/ProfitabilityTab.tsx`** *(adaptar queries sin `tenant_id`, sin `product_id` en `inventory_movements` y sin `inventory_mode` en `products`)*
   - Query `inventory_movements`: seleccionar `id, movement_type, total_cost, created_at, reference_order_item_id, supply_item_id`.
   - Query `order_items`: consultar en lotes (`CHUNK_SIZE = 200`), pidiendo `unit_cost` y con reintento automático sin `unit_cost` si Supabase responde error `42703`/`PGRST204`.
   - Manejo visible de error en `order_items`: desestructurar `isError: isOrderItemsError, error: orderItemsError, refetch: refetchOrderItems` y mostrar un banner visible con botón **"Reintentar"** encima de las tarjetas KPI si falla la consulta (para evitar que el costo de respaldo quede en `$0` de forma silenciosa).
   - Pasar `closedOrderItems` como 5.º argumento de `computeProfitabilityReport(...)` e incluir `closedOrderIds.length > 0 && loadingRankingItems` en `isLoading`.
   - UI transparente:
     - KPI **"Costo de Ventas + Mermas"** mostrando desglose de Kardex, Costo unit. (cuando > 0) y Merma.
     - P&G con línea de **Costo Real en Kardex** y línea condicional de **Costo Unitario de Referencia (Productos sin Kardex)** con badge `Histórico` / `Ficha` / `Histórico + Ficha`.
     - **Calidad del Cálculo** con alerta de ítems en `$0` (listando productos y botones a `/admin/productos` y `/admin/recetas`), aviso informativo cuando hay costo unitario de respaldo, y confirmación verde cuando todo está costeado por Kardex.
     - Tabla **Ranking de Productos** mostrando el origen (`Kardex`, `Histórico`, `Ficha`, `Sin costo`) debajo de cada costo.
5. **`src/pages/admin/ProductsPage.tsx`**
   - Debajo del input **Precio de Compra / Costo Unitario**, mostrar la nota contextual usando `form.track_inventory`:
     - Si `form.track_inventory`: `"Si agregas receta con insumos, el P&G usará el costo real de la receta; sin receta, usará este valor."`
     - Si `!form.track_inventory`: `"Se guarda en cada venta como costo histórico para tu Rentabilidad (P&G)."`
6. **`vite.config.ts`** *(si Tueta usa `VitePWA`)*
   - Agregar `skipWaiting: true`, `clientsClaim: true` y `cleanupOutdatedCaches: true` dentro de `VitePWA({ registerType: "autoUpdate", workbox: { ... } })` para que los navegadores con PWA instalada reciban las actualizaciones de inmediato al recargar sin quedar atrapados en caché vieja.
7. **`src/test/profitability.test.ts`**
   - Agregar las pruebas unitarias de respaldo con `products.cost`, jerarquía `Kardex > unit_cost > products.cost` sin doble conteo, exclusión de ítems/órdenes canceladas y `costSource` en el ranking.

---

## 5. Paso 3 — Prompt listo para copiar en el repositorio de *Las Delicias de Tueta*

Abre una sesión en el proyecto de **Las Delicias de Tueta** y pega este prompt:

```text
Necesito replicar la mejora del módulo de Rentabilidad (P&G) para que los productos sin receta (o sin control de inventario) no aparezcan con costo $0 cuando tienen Precio de Compra / Costo Unitario (products.cost), congelando además el costo histórico en order_items.unit_cost.

Ten en cuenta las diferencias de este proyecto (single-tenant) respecto a Muvendi:
1. No existe tenant_id ni get_my_tenant_id().
2. inventory_movements NO tiene product_id (solo supply_item_id).
3. products NO tiene inventory_mode (solo track_inventory y cost).

Implementa lo siguiente:
1. Crea un script SQL idempotente (por ejemplo, migracion_order_item_unit_cost_snapshot.sql) en single-tenant con:
   - ALTER TABLE public.order_items ADD COLUMN IF NOT EXISTS unit_cost NUMERIC(15,4); (nullable, sin DEFAULT 0).
   - Backfill inicial desde products.cost > 0 cuando unit_cost IS NULL.
   - Trigger BEFORE INSERT (trg_order_items_snapshot_unit_cost) que asigne NULLIF(COALESCE(p.cost, 0), 0) a NEW.unit_cost si viene NULL.
   - Trigger AFTER UPDATE OF status en public.orders (trg_orders_backfill_unit_cost_on_close) que al pasar a 'cerrado' complete unit_cost NULL en sus order_items desde products.cost > 0.
   - Actualiza public.split_order_items (single-tenant) para copiar unit_cost al clonar ítems divididos.
2. Actualiza src/types/database.ts (OrderItem.unit_cost?) y src/hooks/useOrderItems.ts (OrderItemRow.unit_cost? y mapeo).
3. Actualiza src/lib/profitability.ts con la jerarquía de costeo sin doble conteo:
   - Prioridad 1: Kardex real (venta_salida - reversion_cancelacion por reference_order_item_id).
   - Prioridad 2a: order_items.unit_cost * quantity (solo si no hubo Kardex).
   - Prioridad 2b: products.cost * quantity (solo si no hubo Kardex ni unit_cost).
   - Sin costo: contabilizar uncostedItemsCount y uncostedProductNames.
   - Aplica la misma jerarquía en computeSalesRanking (costSource: "kardex" | "snapshot" | "estimated" | "none") y separa los conceptos en exportProfitabilityToExcel.
4. Actualiza src/pages/restaurant/ProfitabilityTab.tsx:
   - En inventory_movements selecciona supply_item_id (sin product_id).
   - En order_items consulta en lotes de 200 incluyendo unit_cost (sin inventory_mode en products), con fallback automático sin unit_cost si aún no se ha ejecutado el SQL.
   - Si falla la consulta de order_items (isError), muestra un banner visible con botón "Reintentar" encima de los KPI para no mostrar $0 silenciosamente.
   - Pasa closedOrderItems a computeProfitabilityReport e incluye su carga en isLoading.
   - Muestra en KPI, P&G, Calidad del Cálculo y Ranking el desglose transparente entre Kardex, Costo Unitario de Referencia (Histórico/Ficha) y productos sin costo (con acceso a Editar Productos y Recetas).
5. En src/pages/admin/ProductsPage.tsx, agrega debajo de "Precio de Compra / Costo Unitario" una nota breve explicando que si el producto tiene receta manda la receta y, si no, se usa ese costo unitario en el P&G.
6. Si existe VitePWA en vite.config.ts, agrega skipWaiting: true, clientsClaim: true y cleanupOutdatedCaches: true en workbox para evitar que la caché PWA retenga versiones anteriores tras desplegar.
7. Agrega pruebas unitarias en src/test/profitability.test.ts cubriendo el respaldo sin receta, la jerarquía completa sin doble conteo y la exclusión de órdenes/ítems cancelados, y verifica con npm test y npm run build.
```

---

## 6. Orden de ejecución y checklist de verificación (5 minutos)

1. **Primero en Supabase (*Las Delicias de Tueta*):** ejecuta el SQL de la sección 3 en el **SQL Editor**.
2. **Después en el código de *Las Delicias de Tueta*:** aplica los cambios de frontend (o usa el prompt de la sección 5), verifica que pasen `npm test` y `npm run build`, haz `git push` y realiza una recarga forzada (`Ctrl + Shift + R`) tras el deploy para limpiar cualquier Service Worker previo.
3. **Prueba en la app:**
   - **Producto sin receta con costo > \$0:** vende 1 unidad y cierra la orden → en **Rentabilidad (P&G)** debe aparecer el costo bajo *"Costo Unitario de Referencia"* con badge `Histórico`.
   - **Producto con receta:** vende 1 unidad y cierra la orden → debe sumar únicamente en *"Costo Real en Kardex"* (sin duplicar el costo unitario).
   - **Producto sin receta y costo \$0:** debe aparecer listado en la alerta amarilla de **Calidad del Cálculo** con enlace directo a Productos/Recetas.
   - **Cambio de costo posterior:** sube `products.cost` en un producto ya vendido → el mes pasado/ventas previas deben mantener el costo congelado en `order_items.unit_cost`.
