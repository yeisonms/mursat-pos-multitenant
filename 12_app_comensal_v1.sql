-- ============================================================================
-- MUVENDI / MURSAT POS — APP COMENSAL V1 Y QR ÚNICO POR MESA
-- ============================================================================
-- 1. Agrega qr_token único por mesa en public.tables.
-- 2. Crea public.table_order_requests con aislamiento RLS estricto por tenant
--    y publicación en Realtime para aprobación de rondas desde el mapa de mesas.
-- 3. Crea los RPC públicos get_public_table_session y submit_table_diner_request.
-- ============================================================================

BEGIN;

-- 1. Token QR único por mesa
ALTER TABLE public.tables
  ADD COLUMN IF NOT EXISTS qr_token TEXT;

UPDATE public.tables
SET qr_token = substr(md5(gen_random_uuid()::text || id::text), 1, 16)
WHERE qr_token IS NULL OR btrim(qr_token) = '';

ALTER TABLE public.tables
  ALTER COLUMN qr_token SET DEFAULT substr(md5(gen_random_uuid()::text), 1, 16);

ALTER TABLE public.tables
  ALTER COLUMN qr_token SET NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_tables_tenant_qr_token
  ON public.tables (tenant_id, qr_token);

-- 2. Tabla de solicitudes/rondas de comensales en mesa
CREATE TABLE IF NOT EXISTS public.table_order_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  table_id UUID NOT NULL REFERENCES public.tables(id) ON DELETE CASCADE,
  order_id UUID NULL REFERENCES public.orders(id) ON DELETE SET NULL,
  diner_name TEXT NULL,
  notes TEXT NULL,
  items JSONB NOT NULL DEFAULT '[]'::jsonb,
  total_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'pendiente' CHECK (status IN ('pendiente', 'aprobado', 'rechazado')),
  rejection_reason TEXT NULL,
  processed_by UUID NULL,
  processed_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_table_order_requests_tenant_status
  ON public.table_order_requests (tenant_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_table_order_requests_table_created
  ON public.table_order_requests (table_id, created_at DESC);

ALTER TABLE public.table_order_requests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "tenant_isolation_table_order_requests" ON public.table_order_requests;
CREATE POLICY "tenant_isolation_table_order_requests"
  ON public.table_order_requests FOR ALL TO authenticated
  USING (
    tenant_id = public.get_my_tenant_id()
    OR (public.is_superadmin() AND public.get_my_tenant_id() IS NULL)
  )
  WITH CHECK (
    tenant_id = public.get_my_tenant_id()
    OR (public.is_superadmin() AND public.get_my_tenant_id() IS NULL)
  );

GRANT ALL ON public.table_order_requests TO postgres, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.table_order_requests TO authenticated;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.table_order_requests;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

-- 3. RPC público de sesión de mesa para /t/:slug/mesa/:tableToken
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

  SELECT COALESCE(jsonb_agg(to_jsonb(p.*) ORDER BY p.name ASC), '[]'::jsonb)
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
    'recent_requests', v_recent_requests
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_public_table_session(TEXT, TEXT) TO anon, authenticated, service_role;

-- 4. RPC público para enviar una ronda desde la mesa (recalcula precios en servidor)
CREATE OR REPLACE FUNCTION public.submit_table_diner_request(
  p_slug TEXT,
  p_table_token TEXT,
  p_diner_name TEXT,
  p_notes TEXT,
  p_items JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tenant public.tenants%ROWTYPE;
  v_table public.tables%ROWTYPE;
  v_order public.orders%ROWTYPE;
  v_has_open_order BOOLEAN := false;
  v_clean_token TEXT := btrim(COALESCE(p_table_token, ''));
  v_item JSONB;
  v_product public.products%ROWTYPE;
  v_cat_show_app BOOLEAN;
  v_qty INTEGER;
  v_extras NUMERIC(12,2);
  v_mod JSONB;
  v_opt public.modifier_options%ROWTYPE;
  v_norm_mods JSONB;
  v_norm_items JSONB := '[]'::jsonb;
  v_total NUMERIC(12,2) := 0;
  v_req_id UUID;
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

  IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'Debes agregar al menos un producto a tu pedido.';
  END IF;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    v_qty := COALESCE((v_item->>'quantity')::INTEGER, 0);
    IF v_qty <= 0 THEN
      RAISE EXCEPTION 'Cantidad inválida en el pedido.';
    END IF;

    SELECT * INTO v_product
    FROM public.products p
    WHERE p.id = (v_item->>'product_id')::UUID
      AND p.tenant_id = v_tenant.id
      AND p.is_available = true
    LIMIT 1;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Uno de los productos seleccionados ya no está disponible.';
    END IF;

    IF v_product.category_id IS NOT NULL THEN
      SELECT c.show_in_app INTO v_cat_show_app
      FROM public.categories c
      WHERE c.id = v_product.category_id
        AND c.tenant_id = v_tenant.id
      LIMIT 1;

      IF COALESCE(v_cat_show_app, false) = false THEN
        RAISE EXCEPTION 'La categoría de % no está habilitada para autopedido en mesa.', v_product.name;
      END IF;
    END IF;

    v_extras := 0;
    v_norm_mods := '[]'::jsonb;

    IF v_item ? 'modifiers' AND jsonb_typeof(v_item->'modifiers') = 'array' THEN
      FOR v_mod IN SELECT * FROM jsonb_array_elements(v_item->'modifiers')
      LOOP
        SELECT * INTO v_opt
        FROM public.modifier_options mo
        WHERE mo.id = (v_mod->>'option_id')::UUID
          AND mo.tenant_id = v_tenant.id
        LIMIT 1;

        IF FOUND THEN
          v_extras := v_extras + COALESCE(v_opt.price_extra, 0);
          v_norm_mods := v_norm_mods || jsonb_build_array(
            jsonb_build_object(
              'group_id', COALESCE(v_mod->>'group_id', v_opt.group_id::text),
              'group_name', COALESCE(v_mod->>'group_name', ''),
              'option_id', v_opt.id,
              'option_name', v_opt.name,
              'price_extra', COALESCE(v_opt.price_extra, 0)
            )
          );
        END IF;
      END LOOP;
    END IF;

    v_total := v_total + ((COALESCE(v_product.price, 0) + v_extras) * v_qty);

    v_norm_items := v_norm_items || jsonb_build_array(
      jsonb_build_object(
        'product_id', v_product.id,
        'product_name', v_product.name,
        'quantity', v_qty,
        'unit_price', COALESCE(v_product.price, 0),
        'extras_total', v_extras,
        'notes', NULLIF(btrim(COALESCE(v_item->>'notes', '')), ''),
        'modifiers', v_norm_mods
      )
    );
  END LOOP;

  INSERT INTO public.table_order_requests (
    tenant_id,
    table_id,
    order_id,
    diner_name,
    notes,
    items,
    total_amount,
    status
  ) VALUES (
    v_tenant.id,
    v_table.id,
    CASE WHEN v_has_open_order THEN v_order.id ELSE NULL END,
    NULLIF(btrim(COALESCE(p_diner_name, '')), ''),
    NULLIF(btrim(COALESCE(p_notes, '')), ''),
    v_norm_items,
    v_total,
    'pendiente'
  )
  RETURNING id INTO v_req_id;

  RETURN jsonb_build_object(
    'id', v_req_id,
    'total_amount', v_total,
    'status', 'pendiente'
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.submit_table_diner_request(TEXT, TEXT, TEXT, TEXT, JSONB) TO anon, authenticated, service_role;

COMMIT;
NOTIFY pgrst, 'reload schema';
