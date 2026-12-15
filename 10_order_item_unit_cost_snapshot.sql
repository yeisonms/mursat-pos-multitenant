-- ======================================================================================
--  10_order_item_unit_cost_snapshot.sql — Snapshot Histórico de Costo Unitario en Ventas
--  Multi-Tenant SaaS (Muvendi)
-- ======================================================================================
--  Propósito:
--   1. Agregar columna nullable public.order_items.unit_cost NUMERIC(15,4) para congelar
--      el costo unitario del producto al momento de la venta (sin alterar histórico si
--      luego cambia products.cost). NULL = sin costo asignado al vender (permite respaldo).
--   2. Backfill inicial de ítems existentes cuyo unit_cost sea NULL desde products.cost > 0.
--   3. Trigger BEFORE INSERT en public.order_items para capturar automáticamente el costo
--      desde todos los canales de venta (POS mostrador, mesas, domicilio, tienda online).
--   4. Trigger AFTER UPDATE OF status en public.orders para completar unit_cost al cerrar
--      si quedó NULL al momento de tomar la comanda.
--   5. Actualizar public.split_order_items para preservar unit_cost al dividir cuentas.
-- ======================================================================================

BEGIN;

-- 1. Columna unit_cost en public.order_items (nullable intencionalmente)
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

-- 5. Actualizar split_order_items para preservar unit_cost al dividir una cuenta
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
  v_my_tenant UUID := public.get_my_tenant_id();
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
  WHERE id = original_order_id AND tenant_id = v_my_tenant;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Pedido original no encontrado en este negocio';
  END IF;

  INSERT INTO public.orders (
    tenant_id, table_id, waiter_id, customer_id, client_name, status, type, total_amount, tip_amount
  ) VALUES (
    v_my_tenant, v_table_id, v_waiter_id, v_customer_id,
    COALESCE(v_client_name, 'Cuenta') || ' (Dividida)', 'pendiente', v_type, 0, 0
  )
  RETURNING id INTO v_new_order_id;

  FOR v_item IN SELECT * FROM jsonb_array_elements(split_items) LOOP
    v_item_id := (v_item->>'order_item_id')::UUID;
    v_split_qty := (v_item->>'split_qty')::INT;
    IF v_split_qty <= 0 THEN CONTINUE; END IF;

    SELECT quantity, unit_price, unit_cost, product_id, notes, modifiers
    INTO v_current_qty, v_unit_price, v_unit_cost, v_product_id, v_notes, v_modifiers
    FROM public.order_items
    WHERE id = v_item_id AND order_id = original_order_id AND tenant_id = v_my_tenant AND status != 'cancelado';

    IF NOT FOUND THEN RAISE EXCEPTION 'Ítem % no válido', v_item_id; END IF;
    IF v_split_qty > v_current_qty THEN RAISE EXCEPTION 'No puedes separar más cantidad de la disponible'; END IF;

    IF v_split_qty = v_current_qty THEN
      UPDATE public.order_items SET order_id = v_new_order_id WHERE id = v_item_id;
    ELSE
      UPDATE public.order_items SET quantity = quantity - v_split_qty WHERE id = v_item_id;
      INSERT INTO public.order_items (
        tenant_id, order_id, product_id, quantity, unit_price, unit_cost, notes, modifiers, status
      ) VALUES (
        v_my_tenant, v_new_order_id, v_product_id, v_split_qty, v_unit_price, v_unit_cost, v_notes, v_modifiers, 'activo'
      );
    END IF;
  END LOOP;

  SELECT COALESCE(SUM(quantity * unit_price), 0) INTO v_sum_original
  FROM public.order_items WHERE order_id = original_order_id AND status != 'cancelado';

  SELECT COALESCE(SUM(quantity * unit_price), 0) INTO v_sum_new
  FROM public.order_items WHERE order_id = v_new_order_id AND status != 'cancelado';

  UPDATE public.orders SET total_amount = v_sum_original WHERE id = original_order_id;
  UPDATE public.orders SET total_amount = v_sum_new WHERE id = v_new_order_id;

  RETURN v_new_order_id;
END;
$$;

COMMIT;

NOTIFY pgrst, 'reload schema';
