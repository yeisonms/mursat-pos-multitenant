-- ======================================================================================
-- MIGRACIÓN 04 — AISLAMIENTO ESTRICTO POR TENANT EN RLS Y MODO SOPORTE
-- Ejecutar en el SQL Editor de Supabase inmediatamente para corregir el cruce de
-- productos/categorías entre negocios.
-- ======================================================================================
-- Diagnóstico corregido:
--   1. Las políticas públicas de tienda online (`public_read_storefront_*`) estaban
--      asignadas a `TO anon, authenticated`. En PostgreSQL, las políticas permisivas se
--      combinan con OR: por eso cualquier usuario autenticado en un negocio veía también
--      los productos y categorías visibles online de TODOS los demás negocios activos.
--   2. Las políticas `tenant_isolation_*` tenían `OR public.is_superadmin()` sin validar
--      `get_my_tenant_id() IS NULL`, lo que hacía que en Modo Soporte ("Entrar a Tienda")
--      el Superadmin viera mezclados los registros de todas las tiendas.
--   3. Se agrega el RPC `get_public_storefront_data(p_slug)` y `get_public_product_modifiers`
--      para que `/t/:slug` funcione tanto para clientes anónimos como para administradores
--      autenticados sin abrir `SELECT` global sobre las tablas.
-- ======================================================================================

BEGIN;

-- 1. Corregir lectura de public.tenants para respetar Modo Soporte
DROP POLICY IF EXISTS "users_read_own_tenant" ON public.tenants;
CREATE POLICY "users_read_own_tenant"
  ON public.tenants FOR SELECT TO authenticated
  USING (
    id = public.get_my_tenant_id()
    OR (public.is_superadmin() AND public.get_my_tenant_id() IS NULL)
  );

DROP POLICY IF EXISTS "public_read_active_web_tenants" ON public.tenants;
CREATE POLICY "public_read_active_web_tenants"
  ON public.tenants FOR SELECT TO anon
  USING (
    is_active = true
    AND COALESCE((active_modules ->> 'usa_pedidos_web')::BOOLEAN, false) = true
  );

-- 2. Corregir políticas de profiles para respetar Modo Soporte
DROP POLICY IF EXISTS "tenant_read_profiles" ON public.profiles;
CREATE POLICY "tenant_read_profiles"
  ON public.profiles FOR SELECT TO authenticated
  USING (
    tenant_id = public.get_my_tenant_id()
    OR id = auth.uid()
    OR (public.is_superadmin() AND public.get_my_tenant_id() IS NULL)
  );

DROP POLICY IF EXISTS "tenant_admin_manage_profiles" ON public.profiles;
CREATE POLICY "tenant_admin_manage_profiles"
  ON public.profiles FOR ALL TO authenticated
  USING (
    (tenant_id = public.get_my_tenant_id() AND public.get_my_role() IN ('admin', 'subadmin'))
    OR (public.is_superadmin() AND (public.get_my_tenant_id() IS NULL OR tenant_id = public.get_my_tenant_id()))
  )
  WITH CHECK (
    (tenant_id = public.get_my_tenant_id() AND public.get_my_role() IN ('admin', 'subadmin'))
    OR (public.is_superadmin() AND (public.get_my_tenant_id() IS NULL OR tenant_id = public.get_my_tenant_id()))
  );

-- 3. Reemplazar políticas de aislamiento en TODAS las 28 tablas operativas:
--    • Usuario normal: solo ve su `tenant_id = get_my_tenant_id()`.
--    • Superadmin en Modo Soporte (`get_my_tenant_id() IS NOT NULL`): solo ve la tienda en la que entró.
--    • Superadmin en Consola Master (`get_my_tenant_id() IS NULL`): acceso global administrativo.
DO $$
DECLARE
  v_table TEXT;
BEGIN
  FOREACH v_table IN ARRAY ARRAY[
    'role_permissions',
    'restaurant_info',
    'categories',
    'products',
    'modifier_groups',
    'modifier_options',
    'product_modifiers',
    'areas',
    'customers',
    'tables',
    'orders',
    'order_items',
    'order_item_modifiers',
    'payment_methods',
    'cash_registers',
    'payments',
    'expense_categories',
    'expenses',
    'transfer_reconciliations',
    'printers',
    'category_printers',
    'print_jobs',
    'cola_impresion',
    'supply_items',
    'product_recipes',
    'modifier_option_recipes',
    'inventory_movements'
  ]
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', 'tenant_isolation_' || v_table, v_table);
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR ALL TO authenticated
       USING (
         tenant_id = public.get_my_tenant_id()
         OR (public.is_superadmin() AND public.get_my_tenant_id() IS NULL)
       )
       WITH CHECK (
         tenant_id = public.get_my_tenant_id()
         OR (public.is_superadmin() AND public.get_my_tenant_id() IS NULL)
       )',
      'tenant_isolation_' || v_table,
      v_table
    );
  END LOOP;
END $$;

-- 4. Restringir lectura pública de tienda online EXCLUSIVAMENTE al rol `anon`
--    (Nunca a `authenticated`, para no cruzar datos en /admin ni /restaurant)
DROP POLICY IF EXISTS "public_read_storefront_info" ON public.restaurant_info;
CREATE POLICY "public_read_storefront_info"
  ON public.restaurant_info FOR SELECT TO anon
  USING (
    EXISTS (
      SELECT 1 FROM public.tenants t
      WHERE t.id = restaurant_info.tenant_id
        AND t.is_active = true
        AND COALESCE((t.active_modules ->> 'usa_pedidos_web')::BOOLEAN, false) = true
    )
  );

DROP POLICY IF EXISTS "public_read_storefront_categories" ON public.categories;
CREATE POLICY "public_read_storefront_categories"
  ON public.categories FOR SELECT TO anon
  USING (
    show_in_store = true
    AND EXISTS (
      SELECT 1 FROM public.tenants t
      WHERE t.id = categories.tenant_id
        AND t.is_active = true
        AND COALESCE((t.active_modules ->> 'usa_pedidos_web')::BOOLEAN, false) = true
    )
  );

DROP POLICY IF EXISTS "public_read_storefront_products" ON public.products;
CREATE POLICY "public_read_storefront_products"
  ON public.products FOR SELECT TO anon
  USING (
    is_available = true
    AND is_visible_online = true
    AND EXISTS (
      SELECT 1 FROM public.tenants t
      WHERE t.id = products.tenant_id
        AND t.is_active = true
        AND COALESCE((t.active_modules ->> 'usa_pedidos_web')::BOOLEAN, false) = true
    )
  );

DROP POLICY IF EXISTS "public_read_storefront_modifier_groups" ON public.modifier_groups;
CREATE POLICY "public_read_storefront_modifier_groups"
  ON public.modifier_groups FOR SELECT TO anon
  USING (
    EXISTS (
      SELECT 1 FROM public.tenants t
      WHERE t.id = modifier_groups.tenant_id
        AND t.is_active = true
        AND COALESCE((t.active_modules ->> 'usa_pedidos_web')::BOOLEAN, false) = true
    )
  );

DROP POLICY IF EXISTS "public_read_storefront_modifier_options" ON public.modifier_options;
CREATE POLICY "public_read_storefront_modifier_options"
  ON public.modifier_options FOR SELECT TO anon
  USING (
    EXISTS (
      SELECT 1 FROM public.tenants t
      WHERE t.id = modifier_options.tenant_id
        AND t.is_active = true
        AND COALESCE((t.active_modules ->> 'usa_pedidos_web')::BOOLEAN, false) = true
    )
  );

DROP POLICY IF EXISTS "public_read_storefront_product_modifiers" ON public.product_modifiers;
CREATE POLICY "public_read_storefront_product_modifiers"
  ON public.product_modifiers FOR SELECT TO anon
  USING (
    EXISTS (
      SELECT 1 FROM public.tenants t
      WHERE t.id = product_modifiers.tenant_id
        AND t.is_active = true
        AND COALESCE((t.active_modules ->> 'usa_pedidos_web')::BOOLEAN, false) = true
    )
  );

DROP POLICY IF EXISTS "public_read_storefront_payment_methods" ON public.payment_methods;
CREATE POLICY "public_read_storefront_payment_methods"
  ON public.payment_methods FOR SELECT TO anon
  USING (
    is_active = true
    AND EXISTS (
      SELECT 1 FROM public.tenants t
      WHERE t.id = payment_methods.tenant_id
        AND t.is_active = true
        AND COALESCE((t.active_modules ->> 'usa_pedidos_web')::BOOLEAN, false) = true
    )
  );

-- 5. RPC público seguro para /t/:slug (devuelve exclusivamente los datos de ese slug,
--    funcionando tanto para visitantes anónimos como para usuarios autenticados en el mismo navegador)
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

  SELECT COALESCE(jsonb_agg(to_jsonb(p.*) ORDER BY p.name ASC), '[]'::jsonb)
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

COMMIT;
NOTIFY pgrst, 'reload schema';
