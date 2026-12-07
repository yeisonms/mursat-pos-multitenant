-- ======================================================================================
-- MIGRACIÓN 03 — CONSOLA MASTER MURSAT SOLUTIONS, PLANES COMERCIALES, TEMAS Y SOPORTE
-- Ejecutar en el SQL Editor de Supabase después de 02_multitenant_core_upgrade.sql
-- ======================================================================================

BEGIN;

-- ======================================================================================
-- 1. CAMPOS COMERCIALES, SUSCRIPCIÓN Y TEMA VISUAL EN public.tenants
-- ======================================================================================
ALTER TABLE public.tenants
  ADD COLUMN IF NOT EXISTS subscription_status TEXT NOT NULL DEFAULT 'active'
    CHECK (subscription_status IN ('trial', 'active', 'past_due', 'suspended')),
  ADD COLUMN IF NOT EXISTS subscription_ends_at DATE,
  ADD COLUMN IF NOT EXISTS monthly_price NUMERIC(15,2) NOT NULL DEFAULT 99900,
  ADD COLUMN IF NOT EXISTS theme_preset TEXT NOT NULL DEFAULT 'mursat-indigo'
    CHECK (theme_preset IN (
      'mursat-indigo',
      'rose-beauty',
      'emerald-fresh',
      'amber-bistro',
      'slate-minimal'
    )),
  ADD COLUMN IF NOT EXISTS owner_notes TEXT;

-- ======================================================================================
-- 2. RPC PÚBLICO SEGURO PARA PORTAL DE LOGIN MARCA BLANCA (/login/:slug) Y TIENDA (/t/:slug)
--    Funciona incluso si el negocio tiene usa_pedidos_web = false (ej. tienda solo POS)
-- ======================================================================================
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
    'active_modules', v_tenant.active_modules
  );
END;
$$;

-- ======================================================================================
-- 3. MEJORAR onboard_new_tenant: SOPORTA PLANES, PRECIOS, VENCIMIENTO Y TEMA,
--    SIN ATRAPAR AL SUPERADMIN DENTRO DE LA TIENDA CREADA
-- ======================================================================================
CREATE OR REPLACE FUNCTION public.onboard_new_tenant(
  p_name TEXT,
  p_slug TEXT,
  p_business_type TEXT DEFAULT 'retail',
  p_admin_user_id UUID DEFAULT NULL,
  p_nit TEXT DEFAULT '',
  p_phone TEXT DEFAULT '',
  p_address TEXT DEFAULT '',
  p_plan_code TEXT DEFAULT 'pro',
  p_monthly_price NUMERIC DEFAULT 99900,
  p_subscription_status TEXT DEFAULT 'active',
  p_subscription_ends_at DATE DEFAULT NULL,
  p_theme_preset TEXT DEFAULT NULL,
  p_owner_notes TEXT DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_is_first_tenant BOOLEAN;
  v_caller UUID := auth.uid();
  v_tenant_id UUID;
  v_modules JSONB;
  v_theme TEXT;
  v_ends DATE;
BEGIN
  SELECT NOT EXISTS (SELECT 1 FROM public.tenants) INTO v_is_first_tenant;

  IF v_caller IS NOT NULL AND NOT public.is_superadmin() AND NOT v_is_first_tenant THEN
    RAISE EXCEPTION 'Solo el Superadministrador de Mursat Solutions puede crear nuevos negocios.';
  END IF;

  IF btrim(COALESCE(p_name, '')) = '' OR btrim(COALESCE(p_slug, '')) = '' THEN
    RAISE EXCEPTION 'El nombre y el identificador URL (slug) del negocio son obligatorios.';
  END IF;

  -- Presets de módulos y paleta sugerida según rubro
  IF p_business_type = 'retail' THEN
    v_modules := jsonb_build_object(
      'usa_mesas', false,
      'usa_comandas_cocina', false,
      'usa_domicilios', true,
      'usa_recetas_insumos', false,
      'usa_codigo_barras', true,
      'usa_stock_directo', true,
      'usa_pedidos_web', true,
      'usa_finanzas_gastos', true,
      'usa_conciliacion_transferencias', false
    );
    v_theme := COALESCE(NULLIF(btrim(p_theme_preset), ''), 'mursat-indigo');
  ELSIF p_business_type = 'heladeria' THEN
    v_modules := jsonb_build_object(
      'usa_mesas', true,
      'usa_comandas_cocina', true,
      'usa_domicilios', true,
      'usa_recetas_insumos', true,
      'usa_codigo_barras', false,
      'usa_stock_directo', true,
      'usa_pedidos_web', true,
      'usa_finanzas_gastos', true,
      'usa_conciliacion_transferencias', false
    );
    v_theme := COALESCE(NULLIF(btrim(p_theme_preset), ''), 'rose-beauty');
  ELSIF p_business_type = 'restaurante' THEN
    v_modules := jsonb_build_object(
      'usa_mesas', true,
      'usa_comandas_cocina', true,
      'usa_domicilios', true,
      'usa_recetas_insumos', true,
      'usa_codigo_barras', false,
      'usa_stock_directo', true,
      'usa_pedidos_web', true,
      'usa_finanzas_gastos', true,
      'usa_conciliacion_transferencias', false
    );
    v_theme := COALESCE(NULLIF(btrim(p_theme_preset), ''), 'amber-bistro');
  ELSE
    v_modules := jsonb_build_object(
      'usa_mesas', true,
      'usa_comandas_cocina', true,
      'usa_domicilios', true,
      'usa_recetas_insumos', true,
      'usa_codigo_barras', true,
      'usa_stock_directo', true,
      'usa_pedidos_web', true,
      'usa_finanzas_gastos', true,
      'usa_conciliacion_transferencias', false
    );
    v_theme := COALESCE(NULLIF(btrim(p_theme_preset), ''), 'emerald-fresh');
  END IF;

  v_ends := COALESCE(
    p_subscription_ends_at,
    CASE
      WHEN p_subscription_status = 'trial' THEN (CURRENT_DATE + INTERVAL '15 days')::DATE
      ELSE (CURRENT_DATE + INTERVAL '30 days')::DATE
    END
  );

  INSERT INTO public.tenants (
    name,
    slug,
    business_type,
    contact_phone,
    plan_code,
    monthly_price,
    subscription_status,
    subscription_ends_at,
    theme_preset,
    owner_notes,
    is_active,
    active_modules
  ) VALUES (
    btrim(p_name),
    lower(btrim(p_slug)),
    p_business_type,
    p_phone,
    COALESCE(NULLIF(btrim(p_plan_code), ''), 'pro'),
    COALESCE(p_monthly_price, 99900),
    COALESCE(NULLIF(btrim(p_subscription_status), ''), 'active'),
    v_ends,
    v_theme,
    p_owner_notes,
    p_subscription_status <> 'suspended',
    v_modules
  )
  RETURNING id INTO v_tenant_id;

  -- Configuración fiscal / tirilla POS 1:1
  INSERT INTO public.restaurant_info (
    tenant_id, name, restaurant_name, description, slogan, nit, phone, whatsapp, address
  ) VALUES (
    v_tenant_id, btrim(p_name), upper(btrim(p_name)), btrim(p_name), '', p_nit, p_phone, p_phone, p_address
  );

  -- Medios de pago iniciales
  INSERT INTO public.payment_methods (tenant_id, name, is_active)
  VALUES
    (v_tenant_id, 'Efectivo', true),
    (v_tenant_id, 'Transferencia', true),
    (v_tenant_id, 'Datáfono', true),
    (v_tenant_id, 'Crédito', true);

  -- Rubros de gasto iniciales
  IF p_business_type = 'retail' THEN
    INSERT INTO public.expense_categories (tenant_id, name)
    VALUES
      (v_tenant_id, 'Mercancía e Inventario'),
      (v_tenant_id, 'Empaques y Bolsas'),
      (v_tenant_id, 'Arriendo'),
      (v_tenant_id, 'Servicios'),
      (v_tenant_id, 'Nómina'),
      (v_tenant_id, 'Publicidad'),
      (v_tenant_id, 'Otros');
  ELSE
    INSERT INTO public.expense_categories (tenant_id, name)
    VALUES
      (v_tenant_id, 'Frutas e Insumos'),
      (v_tenant_id, 'Empaques y Desechables'),
      (v_tenant_id, 'Arriendo'),
      (v_tenant_id, 'Servicios'),
      (v_tenant_id, 'Nómina'),
      (v_tenant_id, 'Mantenimiento'),
      (v_tenant_id, 'Otros');
  END IF;

  -- Si es bootstrap inicial, garantizar que quien crea quede como Superadmin puro (sin amarrarlo a una tienda)
  IF v_is_first_tenant AND v_caller IS NOT NULL THEN
    UPDATE public.profiles
    SET is_superadmin = true,
        is_active = true
    WHERE id = v_caller;
  END IF;

  -- Solo vincular p_admin_user_id si se indicó explícitamente un usuario distinto al Superadmin
  IF p_admin_user_id IS NOT NULL THEN
    UPDATE public.profiles
    SET tenant_id = v_tenant_id,
        role = 'admin',
        is_active = true
    WHERE id = p_admin_user_id;

    UPDATE auth.users
    SET raw_app_meta_data = COALESCE(raw_app_meta_data, '{}'::jsonb)
      || jsonb_build_object('tenant_id', v_tenant_id)
    WHERE id = p_admin_user_id;
  END IF;

  RETURN v_tenant_id;
END;
$$;

-- ======================================================================================
-- 4. FUNCIONES DE MODO SOPORTE Y GESTIÓN DE USUARIOS POR TIENDA PARA MURSAT SOLUTIONS
-- ======================================================================================

-- Salir del Modo Soporte y regresar limpio a la Consola Master Mursat Solutions
CREATE OR REPLACE FUNCTION public.exit_support_mode()
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_superadmin() THEN
    RAISE EXCEPTION 'Operación exclusiva para Superadministrador.';
  END IF;

  UPDATE public.profiles
  SET tenant_id = NULL
  WHERE id = auth.uid();

  UPDATE auth.users
  SET raw_app_meta_data = COALESCE(raw_app_meta_data, '{}'::jsonb) - 'tenant_id'
  WHERE id = auth.uid();
END;
$$;

-- Listar todos los usuarios de un negocio específico desde /superadmin
CREATE OR REPLACE FUNCTION public.get_tenant_users_superadmin(p_tenant_id UUID)
RETURNS TABLE (
  id UUID,
  email VARCHAR,
  full_name TEXT,
  role TEXT,
  is_active BOOLEAN,
  is_superadmin BOOLEAN,
  last_sign_in_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_superadmin() THEN
    RAISE EXCEPTION 'Solo el Superadministrador puede consultar usuarios de otros negocios.';
  END IF;

  RETURN QUERY
  SELECT
    p.id,
    u.email::VARCHAR,
    p.full_name,
    p.role,
    p.is_active,
    p.is_superadmin,
    u.last_sign_in_at,
    p.created_at
  FROM public.profiles p
  JOIN auth.users u ON u.id = p.id
  WHERE p.tenant_id = p_tenant_id
    AND p.is_superadmin = false
  ORDER BY p.created_at ASC;
END;
$$;

-- Actualizar estado o rol de un usuario de cualquier negocio desde /superadmin
CREATE OR REPLACE FUNCTION public.update_tenant_user_superadmin(
  p_user_id UUID,
  p_role TEXT DEFAULT NULL,
  p_is_active BOOLEAN DEFAULT NULL,
  p_full_name TEXT DEFAULT NULL
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_superadmin() THEN
    RAISE EXCEPTION 'Solo el Superadministrador puede editar usuarios de clientes.';
  END IF;

  UPDATE public.profiles
  SET role = COALESCE(p_role, role),
      is_active = COALESCE(p_is_active, is_active),
      full_name = COALESCE(p_full_name, full_name)
  WHERE id = p_user_id
    AND is_superadmin = false;
END;
$$;

-- Si tu cuenta Superadmin actual había quedado enlazada a la primera tienda (ej. divanas),
-- liberarla a Consola Master pura (podrás entrar a divanas en cualquier momento con "Modo Soporte")
UPDATE public.profiles
SET tenant_id = NULL
WHERE is_superadmin = true;

-- ======================================================================================
-- 5. GARANTIZAR GRANTS COMPLETOS EN TABLAS, VISTAS Y FUNCIONES NUEVAS
-- ======================================================================================
GRANT ALL ON public.tenants TO postgres, service_role;
GRANT SELECT ON public.tenants TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.tenants TO authenticated;
GRANT SELECT ON public.v_low_stock_supplies, public.v_low_stock_products, public.v_product_recipe_costs TO authenticated, service_role;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO anon, authenticated, service_role;

COMMIT;
NOTIFY pgrst, 'reload schema';
