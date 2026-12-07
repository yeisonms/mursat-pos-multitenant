-- ======================================================================================
-- RESET CONTABLE PARA PRUEBAS DESDE CERO + ACTUALIZACIÓN DE COSTO PROMEDIO PONDERADO (CPP)
-- ======================================================================================
-- QUÉ HACE ESTE SCRIPT:
--   1. Actualiza la función register_inventory_movement para usar Costo Promedio Ponderado
--      (CPP) automáticamente en cada compra_entrada (y dejar en el Kardex el costo real pagado).
--   2. Limpia ÚNICAMENTE datos transaccionales de prueba:
--      - Órdenes, ítems y pagos (orders, order_items, order_item_modifiers, payments)
--      - Arqueos de caja y conciliaciones (cash_registers, transfer_reconciliations)
--      - Gastos registrados (expenses)
--      - Movimientos históricos del Kardex (inventory_movements)
--      - Colas de impresión (print_jobs, cola_impresion)
--      - Libera todas las mesas y reinicia el consecutivo de órdenes a #1
--   3. CONSERVA INTACTOS tus:
--      - Productos, categorías, modificadores y recetas
--      - Catálogo de insumos (con su stock y costo actual listo para empezar)
--      - Salas, mesas, métodos de pago, impresoras, perfiles y categorías de gastos
-- ======================================================================================

BEGIN;

-- 1. Actualizar RPC register_inventory_movement con Costo Promedio Ponderado (CPP)
CREATE OR REPLACE FUNCTION public.register_inventory_movement(
  p_supply_item_id UUID,
  p_movement_type TEXT,
  p_quantity NUMERIC,
  p_unit_cost NUMERIC DEFAULT NULL,
  p_notes TEXT DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_prev_stock NUMERIC(15,3);
  v_current_cost NUMERIC(15,4);
  v_signed_qty NUMERIC(15,3);
  v_new_stock NUMERIC(15,3);
  v_final_cost NUMERIC(15,4);
  v_movement_id UUID;
BEGIN
  SELECT current_stock, unit_cost
  INTO v_prev_stock, v_current_cost
  FROM public.supply_items
  WHERE id = p_supply_item_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Insumo % no encontrado', p_supply_item_id;
  END IF;

  IF p_movement_type IN ('compra_entrada', 'ajuste_positivo', 'reversion_cancelacion') THEN
    v_signed_qty := ABS(p_quantity);
  ELSIF p_movement_type IN ('venta_salida', 'merma_desperdicio', 'ajuste_negativo') THEN
    v_signed_qty := -ABS(p_quantity);
  ELSIF p_movement_type = 'inventario_inicial' THEN
    v_signed_qty := p_quantity - v_prev_stock;
  ELSE
    RAISE EXCEPTION 'Tipo de movimiento inválido: %', p_movement_type;
  END IF;

  v_new_stock := v_prev_stock + v_signed_qty;
  v_final_cost := COALESCE(p_unit_cost, v_current_cost, 0);

  UPDATE public.supply_items
  SET current_stock = v_new_stock,
      unit_cost = CASE
        WHEN p_movement_type = 'compra_entrada' AND p_unit_cost IS NOT NULL THEN
          CASE
            WHEN v_prev_stock > 0 AND (v_prev_stock + ABS(v_signed_qty)) > 0
              THEN ROUND(((v_prev_stock * v_current_cost) + (ABS(v_signed_qty) * p_unit_cost)) / (v_prev_stock + ABS(v_signed_qty)), 4)
            ELSE ROUND(p_unit_cost, 4)
          END
        WHEN p_movement_type = 'inventario_inicial' AND p_unit_cost IS NOT NULL
          THEN ROUND(p_unit_cost, 4)
        ELSE unit_cost
      END,
      updated_at = timezone('utc', now())
  WHERE id = p_supply_item_id;

  INSERT INTO public.inventory_movements (
    supply_item_id,
    movement_type,
    quantity,
    previous_stock,
    new_stock,
    unit_cost,
    total_cost,
    notes,
    created_by
  ) VALUES (
    p_supply_item_id,
    p_movement_type,
    v_signed_qty,
    v_prev_stock,
    v_new_stock,
    v_final_cost,
    ROUND(ABS(v_signed_qty) * v_final_cost, 2),
    p_notes,
    auth.uid()
  )
  RETURNING id INTO v_movement_id;

  RETURN v_movement_id;
END;
$$;

-- 2. Liberar mesas ocupadas antes de limpiar órdenes
UPDATE public.tables
SET status = 'libre',
    current_order_id = NULL,
    current_waiter_id = NULL,
    printed_control = false;

-- 3. Limpiar únicamente movimientos transaccionales (ventas, arqueos, gastos, kardex)
DELETE FROM public.transfer_reconciliations;
DELETE FROM public.inventory_movements;
DELETE FROM public.cola_impresion;
DELETE FROM public.print_jobs;
DELETE FROM public.payments;
DELETE FROM public.expenses;
DELETE FROM public.order_item_modifiers;
DELETE FROM public.order_items;
DELETE FROM public.orders;
DELETE FROM public.cash_registers;

-- 4. Reiniciar consecutivo de número de orden a #1
ALTER SEQUENCE public.orders_order_number_seq RESTART WITH 1;

-- 5. Garantizar categoría "Arriendo" en categorías de gastos
INSERT INTO public.expense_categories (name)
VALUES ('Arriendo')
ON CONFLICT (name) DO NOTHING;

COMMIT;
