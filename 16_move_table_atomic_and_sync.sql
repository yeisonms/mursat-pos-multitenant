-- ============================================================================
-- 16_move_table_atomic_and_sync.sql
-- Propósito:
--   1. Crear public.sync_table_occupancy(p_table_id) para mantener sincronizado
--      el estado real de cada mesa (status, current_order_id, current_waiter_id,
--      printed_control) con las órdenes abiertas reales en public.orders.
--   2. Crear public.move_table_order(p_order_id, p_target_table_id) para
--      trasladar órdenes entre mesas de forma atómica y segura (sin permitir
--      traslado a la misma mesa, ni a mesas ocupadas/reservadas, preservando
--      múltiples cuentas en mesa origen y moviendo solicitudes/llamados QR).
--   3. Ejecutar saneamiento idempotente único de todas las mesas actualmente
--      desincronizadas en producción (ej. mesas "fantasma" ocupadas sin orden
--      o mesas marcadas libres/azules con orden abierta).
-- ============================================================================

-- 1. Helper de sincronización de ocupación real de una mesa
CREATE OR REPLACE FUNCTION public.sync_table_occupancy(p_table_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_open RECORD;
BEGIN
  IF p_table_id IS NULL THEN
    RETURN;
  END IF;

  SELECT id, waiter_id
  INTO v_open
  FROM public.orders
  WHERE table_id = p_table_id
    AND status NOT IN ('cerrado', 'cancelado')
  ORDER BY created_at DESC
  LIMIT 1;

  IF FOUND THEN
    UPDATE public.tables
    SET
      status = 'ocupada',
      current_order_id = v_open.id,
      current_waiter_id = COALESCE(v_open.waiter_id, current_waiter_id)
    WHERE id = p_table_id;
  ELSE
    UPDATE public.tables
    SET
      status = CASE WHEN status = 'reservada' THEN 'reservada' ELSE 'libre' END,
      current_order_id = NULL,
      current_waiter_id = NULL,
      printed_control = false
    WHERE id = p_table_id;
  END IF;
END;
$$;

-- 2. RPC atómico para trasladar una orden de una mesa a otra
CREATE OR REPLACE FUNCTION public.move_table_order(
  p_order_id UUID,
  p_target_table_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_is_superadmin BOOLEAN := public.is_superadmin();
  v_my_tenant UUID := public.get_my_tenant_id();
  v_order RECORD;
  v_source RECORD;
  v_target RECORD;
  v_target_active INT := 0;
  v_source_remaining INT := 0;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'No autenticado';
  END IF;

  IF p_order_id IS NULL OR p_target_table_id IS NULL THEN
    RAISE EXCEPTION 'Orden y mesa destino son obligatorias';
  END IF;

  -- Bloquear la orden para evitar traslados concurrentes
  SELECT id, tenant_id, table_id, waiter_id, status
  INTO v_order
  FROM public.orders
  WHERE id = p_order_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Orden no encontrada';
  END IF;

  IF NOT v_is_superadmin AND v_order.tenant_id IS DISTINCT FROM v_my_tenant THEN
    RAISE EXCEPTION 'No tienes permiso para trasladar esta orden';
  END IF;

  IF v_order.status IN ('cerrado', 'cancelado') THEN
    RAISE EXCEPTION 'No se puede trasladar una orden cerrada o cancelada';
  END IF;

  IF v_order.table_id IS NULL THEN
    RAISE EXCEPTION 'La orden no pertenece a una mesa';
  END IF;

  IF v_order.table_id = p_target_table_id THEN
    RAISE EXCEPTION 'La mesa destino no puede ser la misma mesa de origen';
  END IF;

  -- Bloquear ambas mesas en orden determinístico de UUID para evitar deadlocks
  PERFORM 1
  FROM public.tables
  WHERE id IN (v_order.table_id, p_target_table_id)
  ORDER BY id
  FOR UPDATE;

  SELECT id, tenant_id, area_id, status, current_waiter_id, printed_control, is_active
  INTO v_source
  FROM public.tables
  WHERE id = v_order.table_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Mesa de origen no encontrada';
  END IF;

  SELECT id, tenant_id, area_id, status, is_active
  INTO v_target
  FROM public.tables
  WHERE id = p_target_table_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Mesa destino no encontrada';
  END IF;

  IF v_target.tenant_id IS DISTINCT FROM v_order.tenant_id THEN
    RAISE EXCEPTION 'La mesa destino no pertenece a este negocio';
  END IF;

  IF COALESCE(v_target.is_active, true) = false THEN
    RAISE EXCEPTION 'La mesa destino no está activa';
  END IF;

  IF v_target.status = 'reservada' THEN
    RAISE EXCEPTION 'La mesa destino está reservada';
  END IF;

  -- Verificar ocupación real en base a órdenes abiertas
  SELECT COUNT(*)
  INTO v_target_active
  FROM public.orders
  WHERE table_id = p_target_table_id
    AND status NOT IN ('cerrado', 'cancelado');

  IF v_target_active > 0 THEN
    RAISE EXCEPTION 'La mesa destino ya tiene una orden activa';
  END IF;

  -- Contar si quedan otras órdenes abiertas en la mesa origen
  SELECT COUNT(*)
  INTO v_source_remaining
  FROM public.orders
  WHERE table_id = v_order.table_id
    AND id <> p_order_id
    AND status NOT IN ('cerrado', 'cancelado');

  -- Mover la orden
  UPDATE public.orders
  SET table_id = p_target_table_id
  WHERE id = p_order_id;

  -- Mover solicitudes pendientes de App Comensal asociadas (si la tabla existe)
  IF to_regclass('public.table_order_requests') IS NOT NULL THEN
    EXECUTE
      'UPDATE public.table_order_requests
       SET table_id = $1
       WHERE status = ''pendiente''
         AND (
           order_id = $2
           OR ($3 = 0 AND table_id = $4 AND order_id IS NULL)
         )'
    USING p_target_table_id, p_order_id, v_source_remaining, v_order.table_id;
  END IF;

  -- Mover llamados a mesero pendientes si es la única cuenta de la mesa origen
  IF to_regclass('public.table_waiter_calls') IS NOT NULL AND v_source_remaining = 0 THEN
    EXECUTE
      'UPDATE public.table_waiter_calls
       SET table_id = $1
       WHERE status = ''pendiente''
         AND table_id = $2'
    USING p_target_table_id, v_order.table_id;
  END IF;

  -- Marcar mesa destino como ocupada con la orden trasladada
  UPDATE public.tables
  SET
    status = 'ocupada',
    current_order_id = p_order_id,
    current_waiter_id = COALESCE(v_order.waiter_id, v_source.current_waiter_id),
    printed_control = CASE
      WHEN v_source_remaining = 0 THEN COALESCE(v_source.printed_control, false)
      ELSE false
    END
  WHERE id = p_target_table_id;

  -- Sincronizar mesa origen (libre y limpia si no quedan órdenes, o apunta a la siguiente)
  PERFORM public.sync_table_occupancy(v_order.table_id);

  RETURN jsonb_build_object(
    'order_id', p_order_id,
    'source_table_id', v_order.table_id,
    'target_table_id', p_target_table_id,
    'source_area_id', v_source.area_id,
    'target_area_id', v_target.area_id,
    'source_remaining_orders', v_source_remaining
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.sync_table_occupancy(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.move_table_order(UUID, UUID) TO authenticated;

-- 3. Saneamiento idempotente único de mesas desincronizadas
DO $$
DECLARE
  r RECORD;
BEGIN
  FOR r IN
    SELECT t.id
    FROM public.tables t
    WHERE
      -- Caso A: Sin órdenes abiertas, pero con status/punteros/printed_control sucios
      (
        NOT EXISTS (
          SELECT 1
          FROM public.orders o
          WHERE o.table_id = t.id
            AND o.status NOT IN ('cerrado', 'cancelado')
        )
        AND (
          t.status NOT IN ('libre', 'reservada')
          OR t.current_order_id IS NOT NULL
          OR t.current_waiter_id IS NOT NULL
          OR COALESCE(t.printed_control, false) = true
        )
      )
      -- Caso B: Con órdenes abiertas, pero status != 'ocupada' o current_order_id desactualizado
      OR (
        EXISTS (
          SELECT 1
          FROM public.orders o
          WHERE o.table_id = t.id
            AND o.status NOT IN ('cerrado', 'cancelado')
        )
        AND (
          t.status IS DISTINCT FROM 'ocupada'
          OR t.current_order_id IS NULL
          OR NOT EXISTS (
            SELECT 1
            FROM public.orders o2
            WHERE o2.id = t.current_order_id
              AND o2.table_id = t.id
              AND o2.status NOT IN ('cerrado', 'cancelado')
          )
        )
      )
  LOOP
    PERFORM public.sync_table_occupancy(r.id);
  END LOOP;
END;
$$;
