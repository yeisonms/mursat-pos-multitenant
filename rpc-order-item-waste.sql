-- ======================================================================================
-- RPC OPCIONAL: Registro atómico de merma al cancelar un ítem ya preparado en orden abierta
-- Nota: El frontend también cuenta con respaldo automático vía `register_inventory_movement`
--       si esta función aún no se ha ejecutado en el SQL Editor.
-- ======================================================================================

CREATE OR REPLACE FUNCTION public.register_order_item_waste(
  p_order_item_id UUID,
  p_reason TEXT DEFAULT NULL
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order_id UUID;
  v_order_number INTEGER;
  v_order_type TEXT;
  v_inventory_deducted BOOLEAN;
  v_rec RECORD;
  v_prev_stock NUMERIC(15,3);
  v_new_stock NUMERIC(15,3);
  v_unit_cost NUMERIC(15,4);
BEGIN
  SELECT o.id, o.order_number, o.type, o.inventory_deducted
  INTO v_order_id, v_order_number, v_order_type, v_inventory_deducted
  FROM public.order_items oi
  JOIN public.orders o ON o.id = oi.order_id
  WHERE oi.id = p_order_item_id;

  IF NOT FOUND THEN
    RETURN;
  END IF;

  -- Si la orden ya había descontado inventario (ej. orden cerrada), no descontar dos veces
  IF v_inventory_deducted THEN
    RETURN;
  END IF;

  -- 1. Descontar insumos de la receta base del producto como merma_desperdicio
  FOR v_rec IN
    SELECT
      pr.supply_item_id,
      ROUND(
        (pr.quantity_per_unit * (1 + (pr.waste_percentage / 100.0))) * oi.quantity,
        3
      ) AS total_qty
    FROM public.order_items oi
    JOIN public.products p ON p.id = oi.product_id
    JOIN public.product_recipes pr ON pr.product_id = p.id
    JOIN public.supply_items si ON si.id = pr.supply_item_id
    WHERE oi.id = p_order_item_id
      AND p.track_inventory = true
      AND si.is_active = true
      AND (
        pr.applies_to_order_type = 'all'
        OR pr.applies_to_order_type = v_order_type
        OR (pr.applies_to_order_type = 'llevar_domicilio' AND v_order_type IN ('domicilio', 'recoger'))
      )
  LOOP
    SELECT current_stock, unit_cost
    INTO v_prev_stock, v_unit_cost
    FROM public.supply_items
    WHERE id = v_rec.supply_item_id
    FOR UPDATE;

    v_new_stock := v_prev_stock - v_rec.total_qty;

    UPDATE public.supply_items
    SET current_stock = v_new_stock,
        updated_at = timezone('utc', now())
    WHERE id = v_rec.supply_item_id;

    INSERT INTO public.inventory_movements (
      supply_item_id,
      movement_type,
      quantity,
      previous_stock,
      new_stock,
      unit_cost,
      total_cost,
      reference_order_id,
      reference_order_item_id,
      notes,
      created_by
    ) VALUES (
      v_rec.supply_item_id,
      'merma_desperdicio',
      -v_rec.total_qty,
      v_prev_stock,
      v_new_stock,
      v_unit_cost,
      ROUND(v_rec.total_qty * v_unit_cost, 2),
      v_order_id,
      p_order_item_id,
      COALESCE('Merma por cancelación en orden #' || v_order_number || ': ' || p_reason, 'Merma por ítem cancelado'),
      auth.uid()
    );
  END LOOP;

  -- 2. Descontar insumos de opciones de modificadores seleccionadas en el ítem
  FOR v_rec IN
    WITH selected_mods AS (
      SELECT oi.quantity AS item_qty, oim.modifier_option_id
      FROM public.order_items oi
      JOIN public.order_item_modifiers oim ON oim.order_item_id = oi.id
      WHERE oi.id = p_order_item_id AND oim.modifier_option_id IS NOT NULL
      UNION ALL
      SELECT oi.quantity AS item_qty, (m->>'option_id')::UUID AS modifier_option_id
      FROM public.order_items oi
      CROSS JOIN LATERAL jsonb_array_elements(oi.modifiers) AS m
      WHERE oi.id = p_order_item_id
        AND jsonb_typeof(oi.modifiers) = 'array'
        AND (m->>'option_id') IS NOT NULL
    )
    SELECT
      mor.supply_item_id,
      ROUND(SUM(mor.quantity_per_selection * sm.item_qty), 3) AS total_qty
    FROM selected_mods sm
    JOIN public.modifier_option_recipes mor ON mor.modifier_option_id = sm.modifier_option_id
    JOIN public.supply_items si ON si.id = mor.supply_item_id
    WHERE si.is_active = true
    GROUP BY mor.supply_item_id
  LOOP
    SELECT current_stock, unit_cost
    INTO v_prev_stock, v_unit_cost
    FROM public.supply_items
    WHERE id = v_rec.supply_item_id
    FOR UPDATE;

    v_new_stock := v_prev_stock - v_rec.total_qty;

    UPDATE public.supply_items
    SET current_stock = v_new_stock,
        updated_at = timezone('utc', now())
    WHERE id = v_rec.supply_item_id;

    INSERT INTO public.inventory_movements (
      supply_item_id,
      movement_type,
      quantity,
      previous_stock,
      new_stock,
      unit_cost,
      total_cost,
      reference_order_id,
      reference_order_item_id,
      notes,
      created_by
    ) VALUES (
      v_rec.supply_item_id,
      'merma_desperdicio',
      -v_rec.total_qty,
      v_prev_stock,
      v_new_stock,
      v_unit_cost,
      ROUND(v_rec.total_qty * v_unit_cost, 2),
      v_order_id,
      p_order_item_id,
      COALESCE('Merma modificador en orden #' || v_order_number || ': ' || p_reason, 'Merma modificador por ítem cancelado'),
      auth.uid()
    );
  END LOOP;
END;
$$;

GRANT EXECUTE ON FUNCTION public.register_order_item_waste(UUID, TEXT) TO authenticated, service_role;
NOTIFY pgrst, 'reload schema';
