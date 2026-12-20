-- ============================================================================
-- MUVENDI / MURSAT POS — APP COMENSAL V2.0: LLAMAR AL MESERO
-- ============================================================================
-- 1. Crea public.table_waiter_calls con RLS estricto por tenant, GRANTS y
--    publicación en supabase_realtime.
-- 2. Crea el RPC público create_table_waiter_call con control anti-spam.
-- 3. Actualiza get_public_table_session conservando el cálculo de stock
--    comprometido (13_committed_stock_availability.sql) e incluyendo
--    active_waiter_call para mostrar confirmación en vivo al comensal.
-- ============================================================================

BEGIN;

-- 1. Tabla de llamados a mesero desde la mesa
CREATE TABLE IF NOT EXISTS public.table_waiter_calls (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  table_id UUID NOT NULL REFERENCES public.tables(id) ON DELETE CASCADE,
  diner_name TEXT NULL,
  reason TEXT NOT NULL DEFAULT 'Atención en mesa',
  note TEXT NULL,
  status TEXT NOT NULL DEFAULT 'pendiente' CHECK (status IN ('pendiente', 'atendido')),
  attended_by UUID NULL,
  attended_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_table_waiter_calls_tenant_status
  ON public.table_waiter_calls (tenant_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_table_waiter_calls_table_created
  ON public.table_waiter_calls (table_id, created_at DESC);

ALTER TABLE public.table_waiter_calls ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "tenant_isolation_table_waiter_calls" ON public.table_waiter_calls;
CREATE POLICY "tenant_isolation_table_waiter_calls"
  ON public.table_waiter_calls FOR ALL TO authenticated
  USING (
    tenant_id = public.get_my_tenant_id()
    OR (public.is_superadmin() AND public.get_my_tenant_id() IS NULL)
  )
  WITH CHECK (
    tenant_id = public.get_my_tenant_id()
    OR (public.is_superadmin() AND public.get_my_tenant_id() IS NULL)
  );

GRANT ALL ON public.table_waiter_calls TO postgres, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.table_waiter_calls TO authenticated;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.table_waiter_calls;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

-- 2. RPC público para crear llamado a mesero (con anti-spam de 45s y deduplicación)
CREATE OR REPLACE FUNCTION public.create_table_waiter_call(
  p_slug TEXT,
  p_table_token TEXT,
  p_reason TEXT DEFAULT 'Atención en mesa',
  p_note TEXT DEFAULT NULL,
  p_diner_name TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tenant public.tenants%ROWTYPE;
  v_table public.tables%ROWTYPE;
  v_existing public.table_waiter_calls%ROWTYPE;
  v_clean_token TEXT := btrim(COALESCE(p_table_token, ''));
  v_clean_reason TEXT := COALESCE(NULLIF(btrim(COALESCE(p_reason, '')), ''), 'Atención en mesa');
  v_clean_note TEXT := NULLIF(btrim(COALESCE(p_note, '')), '');
  v_clean_name TEXT := NULLIF(btrim(COALESCE(p_diner_name, '')), '');
  v_created public.table_waiter_calls%ROWTYPE;
BEGIN
  SELECT * INTO v_tenant
  FROM public.tenants
  WHERE slug = lower(btrim(p_slug))
    AND is_active = true
    AND COALESCE((active_modules ->> 'usa_mesas')::BOOLEAN, false) = true
  LIMIT 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Negocio no disponible o sin módulo de mesas activo.';
  END IF;

  SELECT * INTO v_table
  FROM public.tables t
  WHERE t.tenant_id = v_tenant.id
    AND (t.qr_token = v_clean_token OR t.id::text = v_clean_token)
  LIMIT 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Mesa no encontrada.';
  END IF;

  -- Si ya existe un llamado pendiente para esta mesa, devolverlo sin duplicar timbre
  SELECT * INTO v_existing
  FROM public.table_waiter_calls wc
  WHERE wc.tenant_id = v_tenant.id
    AND wc.table_id = v_table.id
    AND wc.status = 'pendiente'
  ORDER BY wc.created_at DESC
  LIMIT 1;

  IF FOUND THEN
    RETURN jsonb_build_object(
      'id', v_existing.id,
      'reason', v_existing.reason,
      'note', v_existing.note,
      'status', v_existing.status,
      'already_pending', true,
      'created_at', v_existing.created_at
    );
  END IF;

  -- Anti-spam: impedir otro llamado si el último fue hace menos de 45 segundos
  SELECT * INTO v_existing
  FROM public.table_waiter_calls wc
  WHERE wc.tenant_id = v_tenant.id
    AND wc.table_id = v_table.id
    AND wc.created_at >= now() - interval '45 seconds'
  ORDER BY wc.created_at DESC
  LIMIT 1;

  IF FOUND THEN
    RAISE EXCEPTION 'Ya notificamos al mesero hace unos segundos. Por favor espera un momento.';
  END IF;

  INSERT INTO public.table_waiter_calls (
    tenant_id,
    table_id,
    diner_name,
    reason,
    note,
    status
  ) VALUES (
    v_tenant.id,
    v_table.id,
    v_clean_name,
    v_clean_reason,
    v_clean_note,
    'pendiente'
  )
  RETURNING * INTO v_created;

  RETURN jsonb_build_object(
    'id', v_created.id,
    'reason', v_created.reason,
    'note', v_created.note,
    'status', v_created.status,
    'already_pending', false,
    'created_at', v_created.created_at
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.create_table_waiter_call(TEXT, TEXT, TEXT, TEXT, TEXT) TO anon, authenticated, service_role;

-- 3. Actualizar get_public_table_session conservando stock comprometido + active_waiter_call
CREATE OR REPLACE FUNCTION public.get_public_table_session(
  p_slug TEXT,
  p_table_token TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tenant public.tenants%ROWTYPE;
  v_table public.tables%ROWTYPE;
  v_info JSONB;
  v_order public.orders%ROWTYPE;
  v_has_open_order BOOLEAN := false;
  v_qr_categories JSONB;
  v_app_categories JSONB;
  v_products JSONB;
  v_groups JSONB;
  v_options JSONB;
  v_prod_mods JSONB;
  v_current_order JSONB := NULL;
  v_current_order_items JSONB := '[]'::jsonb;
  v_recent_requests JSONB := '[]'::jsonb;
  v_active_waiter_call JSONB := NULL;
  v_clean_token TEXT := btrim(COALESCE(p_table_token, ''));
BEGIN
  SELECT * INTO v_tenant
  FROM public.tenants
  WHERE slug = lower(btrim(p_slug))
    AND is_active = true
    AND COALESCE((active_modules ->> 'usa_mesas')::BOOLEAN, false) = true
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  SELECT * INTO v_table
  FROM public.tables t
  WHERE t.tenant_id = v_tenant.id
    AND (t.qr_token = v_clean_token OR t.id::text = v_clean_token)
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  SELECT to_jsonb(ri.*) INTO v_info
  FROM public.restaurant_info ri
  WHERE ri.tenant_id = v_tenant.id
  LIMIT 1;

  IF v_table.current_order_id IS NOT NULL THEN
    SELECT * INTO v_order
    FROM public.orders o
    WHERE o.id = v_table.current_order_id
      AND o.tenant_id = v_tenant.id
      AND o.status NOT IN ('cerrado', 'cancelado')
    LIMIT 1;
    IF FOUND THEN
      v_has_open_order := true;
    END IF;
  END IF;

  IF NOT v_has_open_order THEN
    SELECT * INTO v_order
    FROM public.orders o
    WHERE o.table_id = v_table.id
      AND o.tenant_id = v_tenant.id
      AND o.status NOT IN ('cerrado', 'cancelado')
    ORDER BY o.created_at DESC
    LIMIT 1;
    IF FOUND THEN
      v_has_open_order := true;
    END IF;
  END IF;

  IF v_has_open_order THEN
    v_current_order := jsonb_build_object(
      'id', v_order.id,
      'order_number', v_order.order_number,
      'status', v_order.status,
      'total_amount', COALESCE(v_order.total_amount, 0),
      'diner_count', v_order.diner_count,
      'created_at', v_order.created_at
    );

    SELECT COALESCE(
      jsonb_agg(
        jsonb_build_object(
          'id', oi.id,
          'product_id', oi.product_id,
          'product_name', COALESCE(pr.name, 'Producto'),
          'quantity', oi.quantity,
          'unit_price', oi.unit_price,
          'notes', oi.notes,
          'status', oi.status
        )
        ORDER BY oi.id ASC
      ),
      '[]'::jsonb
    )
    INTO v_current_order_items
    FROM public.order_items oi
    LEFT JOIN public.products pr ON pr.id = oi.product_id
    WHERE oi.order_id = v_order.id
      AND COALESCE(oi.status, 'activo') <> 'cancelado';

    SELECT COALESCE(
      jsonb_agg(to_jsonb(r.*) ORDER BY r.created_at DESC),
      '[]'::jsonb
    )
    INTO v_recent_requests
    FROM (
      SELECT *
      FROM public.table_order_requests req
      WHERE req.tenant_id = v_tenant.id
        AND req.table_id = v_table.id
        AND (req.order_id = v_order.id OR req.order_id IS NULL)
      ORDER BY req.created_at DESC
      LIMIT 20
    ) r;
  ELSE
    SELECT COALESCE(
      jsonb_agg(to_jsonb(r.*) ORDER BY r.created_at DESC),
      '[]'::jsonb
    )
    INTO v_recent_requests
    FROM (
      SELECT *
      FROM public.table_order_requests req
      WHERE req.tenant_id = v_tenant.id
        AND req.table_id = v_table.id
        AND req.order_id IS NULL
        AND req.created_at >= now() - interval '6 hours'
      ORDER BY req.created_at DESC
      LIMIT 20
    ) r;
  END IF;

  -- Último llamado pendiente o atendido recientemente (últimos 3 minutos)
  SELECT to_jsonb(wc.*)
  INTO v_active_waiter_call
  FROM public.table_waiter_calls wc
  WHERE wc.tenant_id = v_tenant.id
    AND wc.table_id = v_table.id
    AND (
      wc.status = 'pendiente'
      OR (wc.status = 'atendido' AND wc.attended_at >= now() - interval '3 minutes')
    )
  ORDER BY
    CASE WHEN wc.status = 'pendiente' THEN 0 ELSE 1 END,
    wc.created_at DESC
  LIMIT 1;

  SELECT COALESCE(jsonb_agg(to_jsonb(c.*) ORDER BY c.sort_order ASC, c.name ASC), '[]'::jsonb)
  INTO v_qr_categories
  FROM public.categories c
  WHERE c.tenant_id = v_tenant.id
    AND c.show_in_qr = true;

  SELECT COALESCE(jsonb_agg(to_jsonb(c.*) ORDER BY c.sort_order ASC, c.name ASC), '[]'::jsonb)
  INTO v_app_categories
  FROM public.categories c
  WHERE c.tenant_id = v_tenant.id
    AND c.show_in_app = true;

  SELECT COALESCE(
    jsonb_agg(
      CASE
        WHEN p.inventory_mode = 'direct' AND COALESCE(p.track_inventory, true) = true THEN
          jsonb_set(
            to_jsonb(p.*),
            '{stock_quantity}',
            to_jsonb(GREATEST(0, COALESCE(p.stock_quantity, 0) - public.get_committed_direct_stock(v_tenant.id, p.id)))
          )
        ELSE to_jsonb(p.*)
      END
      ORDER BY p.name ASC
    ),
    '[]'::jsonb
  )
  INTO v_products
  FROM public.products p
  LEFT JOIN public.categories c ON c.id = p.category_id
  WHERE p.tenant_id = v_tenant.id
    AND p.is_available = true
    AND (
      (p.category_id IS NOT NULL AND (c.show_in_qr = true OR c.show_in_app = true))
      OR (p.category_id IS NULL AND p.is_visible_online = true)
    );

  SELECT COALESCE(jsonb_agg(to_jsonb(mg.*) ORDER BY mg.name ASC), '[]'::jsonb)
  INTO v_groups
  FROM public.modifier_groups mg
  WHERE mg.tenant_id = v_tenant.id;

  SELECT COALESCE(jsonb_agg(to_jsonb(mo.*) ORDER BY mo.name ASC), '[]'::jsonb)
  INTO v_options
  FROM public.modifier_options mo
  WHERE mo.tenant_id = v_tenant.id;

  SELECT COALESCE(jsonb_agg(to_jsonb(pm.*)), '[]'::jsonb)
  INTO v_prod_mods
  FROM public.product_modifiers pm
  WHERE pm.tenant_id = v_tenant.id;

  RETURN jsonb_build_object(
    'tenant', jsonb_build_object(
      'id', v_tenant.id,
      'name', v_tenant.name,
      'slug', v_tenant.slug,
      'business_type', v_tenant.business_type,
      'logo_url', v_tenant.logo_url,
      'theme_preset', v_tenant.theme_preset,
      'contact_phone', v_tenant.contact_phone,
      'contact_email', v_tenant.contact_email,
      'is_active', v_tenant.is_active,
      'active_modules', v_tenant.active_modules
    ),
    'info', v_info,
    'table', jsonb_build_object(
      'id', v_table.id,
      'name', v_table.name,
      'status', v_table.status,
      'capacity', v_table.capacity,
      'current_order_id', v_table.current_order_id,
      'qr_token', v_table.qr_token
    ),
    'qr_categories', v_qr_categories,
    'app_categories', v_app_categories,
    'products', v_products,
    'modifier_groups', v_groups,
    'modifier_options', v_options,
    'product_modifiers', v_prod_mods,
    'current_order', v_current_order,
    'current_order_items', v_current_order_items,
    'recent_requests', v_recent_requests,
    'active_waiter_call', v_active_waiter_call
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_public_table_session(TEXT, TEXT) TO anon, authenticated, service_role;

COMMIT;
NOTIFY pgrst, 'reload schema';
