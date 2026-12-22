-- ======================================================================================
-- MIGRACIÓN 17 — VALIDACIÓN AUTOMÁTICA DE SUSCRIPCIONES, DÍAS DE GRACIA Y SYNC DIARIO
-- Ejecutar en el SQL Editor de Supabase después de 13_committed_stock_availability.sql
-- ======================================================================================
-- Reglas de negocio:
--   • trial (prueba gratis): 0 días de gracia. Bloqueo automático al día siguiente
--     de subscription_ends_at (v_today > subscription_ends_at).
--   • active / past_due (clientes pagos): 3 días de gracia. Bloqueo automático
--     a partir del día +4 (v_today > subscription_ends_at + 3 días).
--   • Zona horaria: usa la columna timezone del tenant o 'America/Bogota' por defecto.
--   • IMPORTANTE: NO se restringe SELECT sobre public.profiles ni users_read_own_tenant
--     en public.tenants, para que el frontend pueda leer el tenant y mostrar la pantalla
--     de bloqueo con botón de WhatsApp y verificación de pago.
-- ======================================================================================

BEGIN;

-- 1. Función pura para evaluar si un negocio tiene acceso vigente
CREATE OR REPLACE FUNCTION public.is_tenant_access_allowed(
  p_is_active BOOLEAN,
  p_subscription_status TEXT,
  p_subscription_ends_at DATE,
  p_timezone TEXT DEFAULT 'America/Bogota'
)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
AS $$
DECLARE
  v_tz TEXT := COALESCE(NULLIF(btrim(p_timezone), ''), 'America/Bogota');
  v_today DATE;
BEGIN
  IF COALESCE(p_is_active, true) = false OR COALESCE(p_subscription_status, 'active') = 'suspended' THEN
    RETURN false;
  END IF;

  IF p_subscription_ends_at IS NULL THEN
    RETURN true;
  END IF;

  BEGIN
    v_today := (now() AT TIME ZONE v_tz)::DATE;
  EXCEPTION WHEN OTHERS THEN
    v_today := (now() AT TIME ZONE 'America/Bogota')::DATE;
  END;

  -- Prueba gratis: 0 días de gracia
  IF p_subscription_status = 'trial' THEN
    RETURN v_today <= p_subscription_ends_at;
  END IF;

  -- Clientes pagos (active / past_due): 3 días de gracia
  IF p_subscription_status IN ('active', 'past_due') THEN
    RETURN v_today <= (p_subscription_ends_at + 3);
  END IF;

  RETURN true;
END;
$$;

GRANT EXECUTE ON FUNCTION public.is_tenant_access_allowed(BOOLEAN, TEXT, DATE, TEXT)
  TO anon, authenticated, service_role;

-- 2. Sincronización automática de estados en BD (para pg_cron o ejecución manual)
CREATE OR REPLACE FUNCTION public.sync_expired_tenant_subscriptions()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_trials_suspended INT := 0;
  v_paid_suspended INT := 0;
  v_moved_to_past_due INT := 0;
BEGIN
  -- 2a. Pruebas vencidas (v_today > subscription_ends_at) -> suspended + is_active = false
  WITH updated AS (
    UPDATE public.tenants t
    SET subscription_status = 'suspended',
        is_active = false,
        updated_at = now()
    WHERE t.subscription_status = 'trial'
      AND t.is_active = true
      AND t.subscription_ends_at IS NOT NULL
      AND (now() AT TIME ZONE COALESCE(NULLIF(btrim(t.timezone), ''), 'America/Bogota'))::DATE > t.subscription_ends_at
    RETURNING t.id
  )
  SELECT COUNT(*) INTO v_trials_suspended FROM updated;

  -- 2b. Clientes pagos fuera de los 3 días de gracia -> suspended + is_active = false
  WITH updated AS (
    UPDATE public.tenants t
    SET subscription_status = 'suspended',
        is_active = false,
        updated_at = now()
    WHERE t.subscription_status IN ('active', 'past_due')
      AND t.is_active = true
      AND t.subscription_ends_at IS NOT NULL
      AND (now() AT TIME ZONE COALESCE(NULLIF(btrim(t.timezone), ''), 'America/Bogota'))::DATE > (t.subscription_ends_at + 3)
    RETURNING t.id
  )
  SELECT COUNT(*) INTO v_paid_suspended FROM updated;

  -- 2c. Clientes pagos en días de gracia (1..3 días vencidos) -> past_due
  WITH updated AS (
    UPDATE public.tenants t
    SET subscription_status = 'past_due',
        updated_at = now()
    WHERE t.subscription_status = 'active'
      AND t.is_active = true
      AND t.subscription_ends_at IS NOT NULL
      AND (now() AT TIME ZONE COALESCE(NULLIF(btrim(t.timezone), ''), 'America/Bogota'))::DATE > t.subscription_ends_at
      AND (now() AT TIME ZONE COALESCE(NULLIF(btrim(t.timezone), ''), 'America/Bogota'))::DATE <= (t.subscription_ends_at + 3)
    RETURNING t.id
  )
  SELECT COUNT(*) INTO v_moved_to_past_due FROM updated;

  RETURN jsonb_build_object(
    'trials_suspended', v_trials_suspended,
    'paid_suspended', v_paid_suspended,
    'moved_to_past_due', v_moved_to_past_due,
    'executed_at', now()
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.sync_expired_tenant_subscriptions() TO service_role;

-- 3. Actualizar RPC público de marca (/login/:slug) con vigencia real
CREATE OR REPLACE FUNCTION public.get_tenant_public_brand(p_slug TEXT)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tenant public.tenants%ROWTYPE;
BEGIN
  SELECT * INTO v_tenant
  FROM public.tenants
  WHERE slug = lower(btrim(p_slug))
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  RETURN jsonb_build_object(
    'id', v_tenant.id,
    'name', v_tenant.name,
    'slug', v_tenant.slug,
    'business_type', v_tenant.business_type,
    'logo_url', v_tenant.logo_url,
    'theme_preset', v_tenant.theme_preset,
    'is_active', v_tenant.is_active,
    'subscription_status', v_tenant.subscription_status,
    'subscription_ends_at', v_tenant.subscription_ends_at,
    'access_allowed', public.is_tenant_access_allowed(
      v_tenant.is_active,
      v_tenant.subscription_status,
      v_tenant.subscription_ends_at,
      v_tenant.timezone
    ),
    'active_modules', v_tenant.active_modules
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_tenant_public_brand(TEXT) TO anon, authenticated, service_role;

-- 4. Tienda Online pública con validación de vigencia (preserva lógica de stock comprometido de 13)
CREATE OR REPLACE FUNCTION public.get_public_storefront_data(p_slug TEXT)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tenant public.tenants%ROWTYPE;
  v_info JSONB;
  v_categories JSONB;
  v_products JSONB;
  v_groups JSONB;
  v_options JSONB;
  v_prod_mods JSONB;
BEGIN
  SELECT * INTO v_tenant
  FROM public.tenants
  WHERE slug = lower(btrim(p_slug))
    AND is_active = true
    AND public.is_tenant_access_allowed(is_active, subscription_status, subscription_ends_at, timezone)
    AND COALESCE((active_modules ->> 'usa_pedidos_web')::BOOLEAN, false) = true
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  SELECT to_jsonb(ri.*) INTO v_info
  FROM public.restaurant_info ri
  WHERE ri.tenant_id = v_tenant.id
  LIMIT 1;

  SELECT COALESCE(jsonb_agg(to_jsonb(c.*) ORDER BY c.sort_order ASC, c.name ASC), '[]'::jsonb)
  INTO v_categories
  FROM public.categories c
  WHERE c.tenant_id = v_tenant.id
    AND c.show_in_store = true;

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
  WHERE p.tenant_id = v_tenant.id
    AND p.is_available = true
    AND p.is_visible_online = true;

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
    'categories', v_categories,
    'products', v_products,
    'modifier_groups', v_groups,
    'modifier_options', v_options,
    'product_modifiers', v_prod_mods
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_public_storefront_data(TEXT) TO anon, authenticated, service_role;

-- 5. Carta QR pública con validación de vigencia (preserva lógica de stock comprometido de 13)
CREATE OR REPLACE FUNCTION public.get_public_qr_menu_data(p_slug TEXT)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tenant public.tenants%ROWTYPE;
  v_info JSONB;
  v_categories JSONB;
  v_products JSONB;
  v_groups JSONB;
  v_options JSONB;
  v_prod_mods JSONB;
BEGIN
  SELECT * INTO v_tenant
  FROM public.tenants
  WHERE slug = lower(btrim(p_slug))
    AND is_active = true
    AND public.is_tenant_access_allowed(is_active, subscription_status, subscription_ends_at, timezone)
    AND COALESCE((active_modules ->> 'usa_pedidos_web')::BOOLEAN, false) = true
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  SELECT to_jsonb(ri.*) INTO v_info
  FROM public.restaurant_info ri
  WHERE ri.tenant_id = v_tenant.id
  LIMIT 1;

  SELECT COALESCE(jsonb_agg(to_jsonb(c.*) ORDER BY c.sort_order ASC, c.name ASC), '[]'::jsonb)
  INTO v_categories
  FROM public.categories c
  WHERE c.tenant_id = v_tenant.id
    AND c.show_in_qr = true;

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
      (p.category_id IS NOT NULL AND c.show_in_qr = true)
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
    'categories', v_categories,
    'products', v_products,
    'modifier_groups', v_groups,
    'modifier_options', v_options,
    'product_modifiers', v_prod_mods
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_public_qr_menu_data(TEXT) TO anon, authenticated, service_role;

-- 6. Política pública de lectura de tiendas web con validación de vigencia
DROP POLICY IF EXISTS "public_read_active_web_tenants" ON public.tenants;
CREATE POLICY "public_read_active_web_tenants"
  ON public.tenants FOR SELECT TO anon
  USING (
    is_active = true
    AND public.is_tenant_access_allowed(is_active, subscription_status, subscription_ends_at, timezone)
    AND COALESCE((active_modules ->> 'usa_pedidos_web')::BOOLEAN, false) = true
  );

-- 7. Programar ejecución diaria en pg_cron si la extensión está habilitada (00:05 America/Bogota = 05:05 UTC)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    BEGIN
      PERFORM cron.unschedule('muvendi_sync_expired_subscriptions');
    EXCEPTION WHEN OTHERS THEN
      NULL;
    END;

    PERFORM cron.schedule(
      'muvendi_sync_expired_subscriptions',
      '5 5 * * *',
      'SELECT public.sync_expired_tenant_subscriptions();'
    );
  END IF;
END $$;

COMMIT;
NOTIFY pgrst, 'reload schema';
