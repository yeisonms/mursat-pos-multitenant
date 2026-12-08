-- ======================================================================================
-- MIGRACIÓN MAESTRA MULTI-TENANT CORE — MURSAT POS SaaS
-- Compatible con: Restaurantes, Heladerías y Comercios Retail (Cosméticos, Fiestas, etc.)
-- Orden de ejecución en el proyecto Supabase nuevo:
--   1) Ejecutar primero: schema_limpio_delicias_tueta.sql
--   2) Ejecutar después: 02_multitenant_core_upgrade.sql (este archivo)
-- ======================================================================================

BEGIN;

-- ======================================================================================
-- 1. TABLA CENTRAL DE NEGOCIOS (TENANTS) Y MÓDULOS ACTIVABLES POR RUBRO
-- ======================================================================================
CREATE TABLE IF NOT EXISTS public.tenants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  business_type TEXT NOT NULL DEFAULT 'restaurante'
    CHECK (business_type IN ('restaurante', 'heladeria', 'retail', 'mixto')),
  logo_url TEXT,
  contact_phone TEXT,
  contact_email TEXT,
  currency_code TEXT NOT NULL DEFAULT 'COP',
  locale TEXT NOT NULL DEFAULT 'es-CO',
  timezone TEXT NOT NULL DEFAULT 'America/Bogota',
  is_active BOOLEAN NOT NULL DEFAULT true,
  plan_code TEXT NOT NULL DEFAULT 'pro',
  last_order_number INTEGER NOT NULL DEFAULT 0,
  active_modules JSONB NOT NULL DEFAULT jsonb_build_object(
    'usa_mesas', true,
    'usa_comandas_cocina', true,
    'usa_domicilios', true,
    'usa_recetas_insumos', true,
    'usa_codigo_barras', false,
    'usa_stock_directo', false,
    'usa_pedidos_web', true,
    'usa_finanzas_gastos', true,
    'usa_conciliacion_transferencias', false
  ),
  settings JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

ALTER TABLE public.tenants ENABLE ROW LEVEL SECURITY;

-- ======================================================================================
-- 2. VINCULAR PROFILES A TENANTS + FUNCIONES AUXILIARES DE SESIÓN (SIN RECURSIÓN RLS)
-- ======================================================================================
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS tenant_id UUID REFERENCES public.tenants(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS is_superadmin BOOLEAN NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS idx_profiles_tenant_role
  ON public.profiles (tenant_id, role);

-- Devuelve el tenant_id activo del usuario autenticado.
-- Nota: Se consulta primero profiles.tenant_id para permitir que un superadmin pueda
-- cambiar de negocio activo en tiempo real, con respaldo en JWT app_metadata.
CREATE OR REPLACE FUNCTION public.get_my_tenant_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(
    (SELECT tenant_id FROM public.profiles WHERE id = auth.uid()),
    NULLIF(auth.jwt() -> 'app_metadata' ->> 'tenant_id', '')::UUID
  );
$$;

CREATE OR REPLACE FUNCTION public.is_superadmin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(
    (SELECT is_superadmin FROM public.profiles WHERE id = auth.uid()),
    false
  );
$$;

-- Políticas RLS sobre public.tenants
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

DROP POLICY IF EXISTS "admin_update_own_tenant" ON public.tenants;
CREATE POLICY "admin_update_own_tenant"
  ON public.tenants FOR UPDATE TO authenticated
  USING (
    (id = public.get_my_tenant_id() AND public.get_my_role() = 'admin')
    OR public.is_superadmin()
  )
  WITH CHECK (
    (id = public.get_my_tenant_id() AND public.get_my_role() = 'admin')
    OR public.is_superadmin()
  );

DROP POLICY IF EXISTS "superadmin_manage_tenants" ON public.tenants;
CREATE POLICY "superadmin_manage_tenants"
  ON public.tenants FOR ALL TO authenticated
  USING (public.is_superadmin())
  WITH CHECK (public.is_superadmin());

-- ======================================================================================
-- 3. INCORPORAR tenant_id EN TODAS LAS TABLAS OPERATIVAS + AJUSTAR CONSTRAINTS UNIQUE
-- ======================================================================================

-- Limpiar semillas globales sin tenant creadas por el script inicial single-tenant
-- (onboard_new_tenant crea los métodos de pago y rubros de gasto propios de cada cliente)
DELETE FROM public.payment_methods WHERE true;
DELETE FROM public.expense_categories WHERE true;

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
    EXECUTE format(
      'ALTER TABLE public.%I ADD COLUMN IF NOT EXISTS tenant_id UUID NOT NULL DEFAULT public.get_my_tenant_id() REFERENCES public.tenants(id) ON DELETE CASCADE',
      v_table
    );
  END LOOP;
END $$;

-- Reemplazar UNIQUE globales por UNIQUE aislados por tenant_id
ALTER TABLE public.role_permissions DROP CONSTRAINT IF EXISTS role_permissions_role_permission_key;
ALTER TABLE public.role_permissions DROP CONSTRAINT IF EXISTS role_permissions_tenant_role_perm_key;
ALTER TABLE public.role_permissions
  ADD CONSTRAINT role_permissions_tenant_role_perm_key UNIQUE (tenant_id, role, permission);

ALTER TABLE public.restaurant_info DROP CONSTRAINT IF EXISTS restaurant_info_tenant_unique;
ALTER TABLE public.restaurant_info
  ADD CONSTRAINT restaurant_info_tenant_unique UNIQUE (tenant_id);

ALTER TABLE public.payment_methods DROP CONSTRAINT IF EXISTS payment_methods_name_key;
ALTER TABLE public.payment_methods DROP CONSTRAINT IF EXISTS payment_methods_tenant_name_key;
ALTER TABLE public.payment_methods
  ADD CONSTRAINT payment_methods_tenant_name_key UNIQUE (tenant_id, name);

ALTER TABLE public.expense_categories DROP CONSTRAINT IF EXISTS expense_categories_name_key;
ALTER TABLE public.expense_categories DROP CONSTRAINT IF EXISTS expense_categories_tenant_name_key;
ALTER TABLE public.expense_categories
  ADD CONSTRAINT expense_categories_tenant_name_key UNIQUE (tenant_id, name);

ALTER TABLE public.supply_items DROP CONSTRAINT IF EXISTS supply_items_sku_key;
CREATE UNIQUE INDEX IF NOT EXISTS idx_supply_items_tenant_sku_unique
  ON public.supply_items (tenant_id, sku)
  WHERE sku IS NOT NULL AND btrim(sku) <> '';

-- ======================================================================================
-- 4. EXTENSIÓN DE CATÁLOGO E INVENTARIO HÍBRIDO (RECETAS + RETAIL / CÓDIGO DE BARRAS)
-- ======================================================================================

-- 4.1 Eliminar vista dependiente antes de ampliar precisión de products.cost
DROP VIEW IF EXISTS public.v_product_recipe_costs;
DROP VIEW IF EXISTS public.v_low_stock_supplies;
DROP VIEW IF EXISTS public.v_low_stock_products;

-- Campos Retail en public.products:
-- price = precio_venta | cost = precio_compra (CPP) | barcode | sku | stock_quantity | inventory_mode
ALTER TABLE public.products
  ALTER COLUMN cost TYPE NUMERIC(15,4),
  ADD COLUMN IF NOT EXISTS sku TEXT,
  ADD COLUMN IF NOT EXISTS barcode TEXT,
  ADD COLUMN IF NOT EXISTS inventory_mode TEXT NOT NULL DEFAULT 'recipe'
    CHECK (inventory_mode IN ('none', 'recipe', 'direct')),
  ADD COLUMN IF NOT EXISTS stock_quantity NUMERIC(15,3) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS min_stock NUMERIC(15,3) NOT NULL DEFAULT 0;

UPDATE public.products
SET inventory_mode = 'none'
WHERE track_inventory = false AND inventory_mode = 'recipe';

-- Índices únicos parciales de SKU y Código de Barras por Tenant (lectura instantánea con lector láser)
CREATE UNIQUE INDEX IF NOT EXISTS idx_products_tenant_barcode_unique
  ON public.products (tenant_id, barcode)
  WHERE barcode IS NOT NULL AND btrim(barcode) <> '';

CREATE UNIQUE INDEX IF NOT EXISTS idx_products_tenant_sku_unique
  ON public.products (tenant_id, sku)
  WHERE sku IS NOT NULL AND btrim(sku) <> '';

-- 4.2 Unificar Kardex (public.inventory_movements) para soportar Insumos O Productos Directos
ALTER TABLE public.inventory_movements
  ALTER COLUMN supply_item_id DROP NOT NULL,
  ADD COLUMN IF NOT EXISTS product_id UUID REFERENCES public.products(id) ON DELETE RESTRICT;

ALTER TABLE public.inventory_movements
  DROP CONSTRAINT IF EXISTS inventory_movements_single_target_check;

ALTER TABLE public.inventory_movements
  ADD CONSTRAINT inventory_movements_single_target_check
  CHECK (num_nonnulls(supply_item_id, product_id) = 1);

-- ======================================================================================
-- 5. ÍNDICES COMPUESTOS MULTI-TENANT DE ALTO RENDIMIENTO
-- ======================================================================================
CREATE INDEX IF NOT EXISTS idx_categories_tenant_sort
  ON public.categories (tenant_id, sort_order);

CREATE INDEX IF NOT EXISTS idx_products_tenant_cat_avail
  ON public.products (tenant_id, category_id, is_available);

CREATE INDEX IF NOT EXISTS idx_products_tenant_fav
  ON public.products (tenant_id, is_favorite)
  WHERE is_available = true;

CREATE INDEX IF NOT EXISTS idx_tables_tenant_area_status
  ON public.tables (tenant_id, area_id, status);

CREATE INDEX IF NOT EXISTS idx_orders_tenant_status_created
  ON public.orders (tenant_id, status, type, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_orders_tenant_created
  ON public.orders (tenant_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_orders_tenant_number
  ON public.orders (tenant_id, order_number DESC);

CREATE INDEX IF NOT EXISTS idx_order_items_tenant_order
  ON public.order_items (tenant_id, order_id, status);

CREATE INDEX IF NOT EXISTS idx_cash_registers_tenant_status
  ON public.cash_registers (tenant_id, status, opened_at DESC);

CREATE INDEX IF NOT EXISTS idx_payments_tenant_register
  ON public.payments (tenant_id, cash_register_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_expenses_tenant_date
  ON public.expenses (tenant_id, expense_date DESC, category_id);

CREATE INDEX IF NOT EXISTS idx_print_jobs_tenant_status_created
  ON public.print_jobs (tenant_id, status, created_at ASC);

CREATE INDEX IF NOT EXISTS idx_cola_impresion_tenant_created
  ON public.cola_impresion (tenant_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_inv_movements_tenant_created
  ON public.inventory_movements (tenant_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_inv_movements_product_created
  ON public.inventory_movements (product_id, created_at DESC)
  WHERE product_id IS NOT NULL;

-- ======================================================================================
-- 6. CONSECUTIVO DE ÓRDENES INDEPENDIENTE POR NEGOCIO (REEMPLAZA SECUENCIA GLOBAL)
-- ======================================================================================
ALTER TABLE public.orders ALTER COLUMN order_number DROP DEFAULT;

CREATE OR REPLACE FUNCTION public.assign_tenant_order_number()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_next_num INTEGER;
BEGIN
  IF NEW.tenant_id IS NULL THEN
    NEW.tenant_id := public.get_my_tenant_id();
  END IF;

  IF NEW.tenant_id IS NULL THEN
    RAISE EXCEPTION 'No se pudo determinar el tenant_id para la orden';
  END IF;

  IF NEW.order_number IS NULL OR NEW.order_number <= 0 THEN
    UPDATE public.tenants
    SET last_order_number = last_order_number + 1,
        updated_at = timezone('utc', now())
    WHERE id = NEW.tenant_id
    RETURNING last_order_number INTO v_next_num;

    NEW.order_number := v_next_num;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_assign_tenant_order_number ON public.orders;
CREATE TRIGGER trg_assign_tenant_order_number
  BEFORE INSERT ON public.orders
  FOR EACH ROW
  EXECUTE FUNCTION public.assign_tenant_order_number();

-- ======================================================================================
-- 7. MOTOR DE INVENTARIO UNIFICADO: RECETAS + VENTA DIRECTA RETAIL + MERMAS + CPP
-- ======================================================================================

-- 7.1 RPC para entradas de compras, ajustes, mermas e inventario inicial en Productos Directos (Retail)
CREATE OR REPLACE FUNCTION public.register_product_stock_movement(
  p_product_id UUID,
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
  v_tenant_id UUID;
  v_prev_stock NUMERIC(15,3);
  v_current_cost NUMERIC(15,4);
  v_signed_qty NUMERIC(15,3);
  v_new_stock NUMERIC(15,3);
  v_final_cost NUMERIC(15,4);
  v_new_cpp NUMERIC(15,4);
  v_movement_id UUID;
BEGIN
  SELECT tenant_id, stock_quantity, COALESCE(cost, 0)
  INTO v_tenant_id, v_prev_stock, v_current_cost
  FROM public.products
  WHERE id = p_product_id
    AND (tenant_id = public.get_my_tenant_id() OR public.is_superadmin())
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Producto % no encontrado en tu negocio', p_product_id;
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

  -- Calcular Costo Promedio Ponderado (CPP) en compras de mercancía retail
  v_new_cpp := v_current_cost;
  IF p_movement_type = 'compra_entrada' AND p_unit_cost IS NOT NULL THEN
    IF v_prev_stock > 0 AND (v_prev_stock + ABS(v_signed_qty)) > 0 THEN
      v_new_cpp := ROUND(((v_prev_stock * v_current_cost) + (ABS(v_signed_qty) * p_unit_cost)) / (v_prev_stock + ABS(v_signed_qty)), 4);
    ELSE
      v_new_cpp := ROUND(p_unit_cost, 4);
    END IF;
  ELSIF p_movement_type = 'inventario_inicial' AND p_unit_cost IS NOT NULL THEN
    v_new_cpp := ROUND(p_unit_cost, 4);
  END IF;

  UPDATE public.products
  SET stock_quantity = v_new_stock,
      cost = v_new_cpp
  WHERE id = p_product_id;

  INSERT INTO public.inventory_movements (
    tenant_id,
    product_id,
    movement_type,
    quantity,
    previous_stock,
    new_stock,
    unit_cost,
    total_cost,
    notes,
    created_by
  ) VALUES (
    v_tenant_id,
    p_product_id,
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

-- 7.2 Actualizar RPC de movimientos de insumos con aislamiento por tenant_id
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
  v_tenant_id UUID;
  v_prev_stock NUMERIC(15,3);
  v_current_cost NUMERIC(15,4);
  v_signed_qty NUMERIC(15,3);
  v_new_stock NUMERIC(15,3);
  v_final_cost NUMERIC(15,4);
  v_movement_id UUID;
BEGIN
  SELECT tenant_id, current_stock, unit_cost
  INTO v_tenant_id, v_prev_stock, v_current_cost
  FROM public.supply_items
  WHERE id = p_supply_item_id
    AND (tenant_id = public.get_my_tenant_id() OR public.is_superadmin())
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Insumo % no encontrado en tu negocio', p_supply_item_id;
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
    tenant_id,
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
    v_tenant_id,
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

-- 7.3 Trigger Híbrido al Cerrar o Anular Orden (Soporta Recetas + Stock Directo Retail en paralelo)
--     NOTA: Se dispara TANTO en INSERT (cobro express 1-paso retail con status='cerrado')
--           COMO en UPDATE OF status (flujo restaurante/mostrador tradicional).
CREATE OR REPLACE FUNCTION public.sync_order_inventory_on_status_change()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_rec RECORD;
  v_prev_stock NUMERIC(15,3);
  v_new_stock NUMERIC(15,3);
  v_unit_cost NUMERIC(15,4);
  v_mov RECORD;
  v_was_closed BOOLEAN := (TG_OP = 'UPDATE' AND OLD.status = 'cerrado');
  v_was_deducted BOOLEAN := (TG_OP = 'UPDATE' AND OLD.inventory_deducted = true);
BEGIN
  -- =========================================================================
  -- CASO A: Orden cerrada -> Descontar inventario según modo de cada producto
  -- =========================================================================
  IF NEW.status = 'cerrado'
     AND NOT v_was_closed
     AND NEW.inventory_deducted = false THEN

    -- Si es INSERT directo en 'cerrado' sin ítems insertados todavía, dejar inventory_deducted = false
    -- para que el trigger en order_items o el cierre posterior lo procese una vez existan ítems.
    IF NOT EXISTS (
      SELECT 1 FROM public.order_items WHERE order_id = NEW.id AND status = 'activo'
    ) THEN
      RETURN NEW;
    END IF;

    -- A.1 Productos con Stock Directo 1 a 1 (Retail: Cosméticos, Fiestas, Bebidas embotelladas)
    FOR v_rec IN
      SELECT
        oi.id AS order_item_id,
        p.id AS product_id,
        oi.quantity::NUMERIC(15,3) AS total_qty
      FROM public.order_items oi
      JOIN public.products p ON p.id = oi.product_id
      WHERE oi.order_id = NEW.id
        AND oi.tenant_id = NEW.tenant_id
        AND oi.status = 'activo'
        AND p.track_inventory = true
        AND p.inventory_mode = 'direct'
    LOOP
      SELECT stock_quantity, COALESCE(cost, 0)
      INTO v_prev_stock, v_unit_cost
      FROM public.products
      WHERE id = v_rec.product_id
      FOR UPDATE;

      v_new_stock := v_prev_stock - v_rec.total_qty;

      UPDATE public.products
      SET stock_quantity = v_new_stock
      WHERE id = v_rec.product_id;

      INSERT INTO public.inventory_movements (
        tenant_id,
        product_id,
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
        NEW.tenant_id,
        v_rec.product_id,
        'venta_salida',
        -v_rec.total_qty,
        v_prev_stock,
        v_new_stock,
        v_unit_cost,
        ROUND(v_rec.total_qty * v_unit_cost, 2),
        NEW.id,
        v_rec.order_item_id,
        'Venta directa retail #' || NEW.order_number,
        auth.uid()
      );
    END LOOP;

    -- A.2 Productos con Receta de Insumos (Heladería / Restaurante)
    FOR v_rec IN
      SELECT
        oi.id AS order_item_id,
        pr.supply_item_id,
        ROUND(
          (pr.quantity_per_unit * (1 + (pr.waste_percentage / 100.0))) * oi.quantity,
          3
        ) AS total_qty
      FROM public.order_items oi
      JOIN public.products p ON p.id = oi.product_id
      JOIN public.product_recipes pr ON pr.product_id = p.id
      JOIN public.supply_items si ON si.id = pr.supply_item_id
      WHERE oi.order_id = NEW.id
        AND oi.tenant_id = NEW.tenant_id
        AND oi.status = 'activo'
        AND p.track_inventory = true
        AND p.inventory_mode = 'recipe'
        AND si.is_active = true
        AND (
          pr.applies_to_order_type = 'all'
          OR pr.applies_to_order_type = NEW.type
          OR (pr.applies_to_order_type = 'llevar_domicilio' AND NEW.type IN ('domicilio', 'recoger'))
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
        tenant_id,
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
        NEW.tenant_id,
        v_rec.supply_item_id,
        'venta_salida',
        -v_rec.total_qty,
        v_prev_stock,
        v_new_stock,
        v_unit_cost,
        ROUND(v_rec.total_qty * v_unit_cost, 2),
        NEW.id,
        v_rec.order_item_id,
        'Descuento receta venta #' || NEW.order_number,
        auth.uid()
      );
    END LOOP;

    -- A.3 Recetas asociadas a Modificadores seleccionados (Sabores, Conos, Toppings)
    FOR v_rec IN
      WITH selected_mods AS (
        SELECT oi.id AS order_item_id, oi.quantity AS item_qty, oim.modifier_option_id
        FROM public.order_items oi
        JOIN public.order_item_modifiers oim ON oim.order_item_id = oi.id
        WHERE oi.order_id = NEW.id AND oi.status = 'activo' AND oim.modifier_option_id IS NOT NULL
        UNION ALL
        SELECT oi.id AS order_item_id, oi.quantity AS item_qty, (m->>'option_id')::UUID AS modifier_option_id
        FROM public.order_items oi
        CROSS JOIN LATERAL jsonb_array_elements(oi.modifiers) AS m
        WHERE oi.order_id = NEW.id
          AND oi.status = 'activo'
          AND jsonb_typeof(oi.modifiers) = 'array'
          AND (m->>'option_id') IS NOT NULL
      )
      SELECT
        sm.order_item_id,
        mor.supply_item_id,
        ROUND(SUM(mor.quantity_per_selection * sm.item_qty), 3) AS total_qty
      FROM selected_mods sm
      JOIN public.modifier_option_recipes mor ON mor.modifier_option_id = sm.modifier_option_id
      JOIN public.supply_items si ON si.id = mor.supply_item_id
      WHERE si.is_active = true
        AND si.tenant_id = NEW.tenant_id
      GROUP BY sm.order_item_id, mor.supply_item_id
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
        tenant_id,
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
        NEW.tenant_id,
        v_rec.supply_item_id,
        'venta_salida',
        -v_rec.total_qty,
        v_prev_stock,
        v_new_stock,
        v_unit_cost,
        ROUND(v_rec.total_qty * v_unit_cost, 2),
        NEW.id,
        v_rec.order_item_id,
        'Descuento modificador venta #' || NEW.order_number,
        auth.uid()
      );
    END LOOP;

    NEW.inventory_deducted := true;

  -- =========================================================================
  -- CASO B: Orden anulada -> Revertir tanto stock directo como insumos
  -- =========================================================================
  ELSIF NEW.status = 'cancelado'
        AND v_was_deducted THEN

    FOR v_mov IN
      SELECT supply_item_id, product_id, ABS(quantity) AS restore_qty, reference_order_item_id
      FROM public.inventory_movements
      WHERE reference_order_id = NEW.id
        AND tenant_id = NEW.tenant_id
        AND movement_type = 'venta_salida'
    LOOP
      IF v_mov.supply_item_id IS NOT NULL THEN
        SELECT current_stock, unit_cost
        INTO v_prev_stock, v_unit_cost
        FROM public.supply_items
        WHERE id = v_mov.supply_item_id
        FOR UPDATE;

        v_new_stock := v_prev_stock + v_mov.restore_qty;

        UPDATE public.supply_items
        SET current_stock = v_new_stock,
            updated_at = timezone('utc', now())
        WHERE id = v_mov.supply_item_id;

        INSERT INTO public.inventory_movements (
          tenant_id, supply_item_id, movement_type, quantity, previous_stock, new_stock,
          unit_cost, total_cost, reference_order_id, reference_order_item_id, notes, created_by
        ) VALUES (
          NEW.tenant_id, v_mov.supply_item_id, 'reversion_cancelacion', v_mov.restore_qty,
          v_prev_stock, v_new_stock, v_unit_cost, ROUND(v_mov.restore_qty * v_unit_cost, 2),
          NEW.id, v_mov.reference_order_item_id,
          'Reversión insumo por anulación orden #' || NEW.order_number, auth.uid()
        );

      ELSIF v_mov.product_id IS NOT NULL THEN
        SELECT stock_quantity, COALESCE(cost, 0)
        INTO v_prev_stock, v_unit_cost
        FROM public.products
        WHERE id = v_mov.product_id
        FOR UPDATE;

        v_new_stock := v_prev_stock + v_mov.restore_qty;

        UPDATE public.products
        SET stock_quantity = v_new_stock
        WHERE id = v_mov.product_id;

        INSERT INTO public.inventory_movements (
          tenant_id, product_id, movement_type, quantity, previous_stock, new_stock,
          unit_cost, total_cost, reference_order_id, reference_order_item_id, notes, created_by
        ) VALUES (
          NEW.tenant_id, v_mov.product_id, 'reversion_cancelacion', v_mov.restore_qty,
          v_prev_stock, v_new_stock, v_unit_cost, ROUND(v_mov.restore_qty * v_unit_cost, 2),
          NEW.id, v_mov.reference_order_item_id,
          'Reversión stock retail por anulación orden #' || NEW.order_number, auth.uid()
        );
      END IF;
    END LOOP;

    NEW.inventory_deducted := false;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_order_inventory_sync ON public.orders;
CREATE TRIGGER on_order_inventory_sync
  BEFORE UPDATE OF status ON public.orders
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_order_inventory_on_status_change();

-- 7.4 RPC de Merma al cancelar un ítem ya preparado en orden abierta (Híbrido + Multi-Tenant)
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
  v_tenant_id UUID;
  v_order_id UUID;
  v_order_number INTEGER;
  v_order_type TEXT;
  v_inventory_deducted BOOLEAN;
  v_rec RECORD;
  v_prev_stock NUMERIC(15,3);
  v_new_stock NUMERIC(15,3);
  v_unit_cost NUMERIC(15,4);
BEGIN
  SELECT o.tenant_id, o.id, o.order_number, o.type, o.inventory_deducted
  INTO v_tenant_id, v_order_id, v_order_number, v_order_type, v_inventory_deducted
  FROM public.order_items oi
  JOIN public.orders o ON o.id = oi.order_id
  WHERE oi.id = p_order_item_id
    AND (o.tenant_id = public.get_my_tenant_id() OR public.is_superadmin());

  IF NOT FOUND OR v_inventory_deducted THEN
    RETURN;
  END IF;

  -- Merma de producto con stock directo
  FOR v_rec IN
    SELECT p.id AS product_id, oi.quantity::NUMERIC(15,3) AS total_qty
    FROM public.order_items oi
    JOIN public.products p ON p.id = oi.product_id
    WHERE oi.id = p_order_item_id
      AND p.track_inventory = true
      AND p.inventory_mode = 'direct'
  LOOP
    SELECT stock_quantity, COALESCE(cost, 0)
    INTO v_prev_stock, v_unit_cost
    FROM public.products
    WHERE id = v_rec.product_id
    FOR UPDATE;

    v_new_stock := v_prev_stock - v_rec.total_qty;
    UPDATE public.products SET stock_quantity = v_new_stock WHERE id = v_rec.product_id;

    INSERT INTO public.inventory_movements (
      tenant_id, product_id, movement_type, quantity, previous_stock, new_stock,
      unit_cost, total_cost, reference_order_id, reference_order_item_id, notes, created_by
    ) VALUES (
      v_tenant_id, v_rec.product_id, 'merma_desperdicio', -v_rec.total_qty,
      v_prev_stock, v_new_stock, v_unit_cost, ROUND(v_rec.total_qty * v_unit_cost, 2),
      v_order_id, p_order_item_id,
      COALESCE('Merma producto en orden #' || v_order_number || ': ' || p_reason, 'Merma por ítem cancelado'),
      auth.uid()
    );
  END LOOP;

  -- Merma de receta base de insumos
  FOR v_rec IN
    SELECT
      pr.supply_item_id,
      ROUND((pr.quantity_per_unit * (1 + (pr.waste_percentage / 100.0))) * oi.quantity, 3) AS total_qty
    FROM public.order_items oi
    JOIN public.products p ON p.id = oi.product_id
    JOIN public.product_recipes pr ON pr.product_id = p.id
    JOIN public.supply_items si ON si.id = pr.supply_item_id
    WHERE oi.id = p_order_item_id
      AND p.track_inventory = true
      AND p.inventory_mode = 'recipe'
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
    SET current_stock = v_new_stock, updated_at = timezone('utc', now())
    WHERE id = v_rec.supply_item_id;

    INSERT INTO public.inventory_movements (
      tenant_id, supply_item_id, movement_type, quantity, previous_stock, new_stock,
      unit_cost, total_cost, reference_order_id, reference_order_item_id, notes, created_by
    ) VALUES (
      v_tenant_id, v_rec.supply_item_id, 'merma_desperdicio', -v_rec.total_qty,
      v_prev_stock, v_new_stock, v_unit_cost, ROUND(v_rec.total_qty * v_unit_cost, 2),
      v_order_id, p_order_item_id,
      COALESCE('Merma receta en orden #' || v_order_number || ': ' || p_reason, 'Merma por ítem cancelado'),
      auth.uid()
    );
  END LOOP;

  -- Merma de insumos por opciones de modificadores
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
    SELECT mor.supply_item_id, ROUND(SUM(mor.quantity_per_selection * sm.item_qty), 3) AS total_qty
    FROM selected_mods sm
    JOIN public.modifier_option_recipes mor ON mor.modifier_option_id = sm.modifier_option_id
    JOIN public.supply_items si ON si.id = mor.supply_item_id
    WHERE si.is_active = true AND si.tenant_id = v_tenant_id
    GROUP BY mor.supply_item_id
  LOOP
    SELECT current_stock, unit_cost
    INTO v_prev_stock, v_unit_cost
    FROM public.supply_items
    WHERE id = v_rec.supply_item_id
    FOR UPDATE;

    v_new_stock := v_prev_stock - v_rec.total_qty;
    UPDATE public.supply_items
    SET current_stock = v_new_stock, updated_at = timezone('utc', now())
    WHERE id = v_rec.supply_item_id;

    INSERT INTO public.inventory_movements (
      tenant_id, supply_item_id, movement_type, quantity, previous_stock, new_stock,
      unit_cost, total_cost, reference_order_id, reference_order_item_id, notes, created_by
    ) VALUES (
      v_tenant_id, v_rec.supply_item_id, 'merma_desperdicio', -v_rec.total_qty,
      v_prev_stock, v_new_stock, v_unit_cost, ROUND(v_rec.total_qty * v_unit_cost, 2),
      v_order_id, p_order_item_id,
      COALESCE('Merma modificador en orden #' || v_order_number || ': ' || p_reason, 'Merma modificador por ítem cancelado'),
      auth.uid()
    );
  END LOOP;
END;
$$;

-- 7.5 Recrear Vistas Analíticas Multi-Tenant (security_invoker = true respeta RLS automáticamente)
CREATE OR REPLACE VIEW public.v_low_stock_supplies
WITH (security_invoker = true)
AS
SELECT
  id,
  tenant_id,
  sku,
  name,
  category,
  unit,
  current_stock,
  min_stock,
  (min_stock - current_stock) AS shortage_qty,
  unit_cost
FROM public.supply_items
WHERE is_active = true
  AND current_stock <= min_stock
ORDER BY (min_stock - current_stock) DESC;

CREATE OR REPLACE VIEW public.v_low_stock_products
WITH (security_invoker = true)
AS
SELECT
  id,
  tenant_id,
  sku,
  barcode,
  name,
  stock_quantity,
  min_stock,
  (min_stock - stock_quantity) AS shortage_qty,
  COALESCE(cost, 0) AS unit_cost,
  price AS sale_price
FROM public.products
WHERE is_available = true
  AND track_inventory = true
  AND inventory_mode = 'direct'
  AND stock_quantity <= min_stock
ORDER BY (min_stock - stock_quantity) DESC;

CREATE OR REPLACE VIEW public.v_product_recipe_costs
WITH (security_invoker = true)
AS
SELECT
  p.id AS product_id,
  p.tenant_id,
  p.name AS product_name,
  p.sku,
  p.barcode,
  p.inventory_mode,
  p.stock_quantity,
  p.price AS sale_price,
  CASE
    WHEN p.inventory_mode = 'direct' THEN ROUND(COALESCE(p.cost, 0), 2)
    ELSE COALESCE(
      ROUND(SUM(pr.quantity_per_unit * (1 + (pr.waste_percentage / 100.0)) * si.unit_cost), 2),
      ROUND(COALESCE(p.cost, 0), 2)
    )
  END AS calculated_recipe_cost,
  p.price - CASE
    WHEN p.inventory_mode = 'direct' THEN ROUND(COALESCE(p.cost, 0), 2)
    ELSE COALESCE(
      ROUND(SUM(pr.quantity_per_unit * (1 + (pr.waste_percentage / 100.0)) * si.unit_cost), 2),
      ROUND(COALESCE(p.cost, 0), 2)
    )
  END AS gross_margin
FROM public.products p
LEFT JOIN public.product_recipes pr ON pr.product_id = p.id
LEFT JOIN public.supply_items si ON si.id = pr.supply_item_id
GROUP BY p.id, p.tenant_id, p.name, p.sku, p.barcode, p.inventory_mode, p.stock_quantity, p.price, p.cost;

-- ======================================================================================
-- 8. FUNCIONES SECURITY DEFINER DE GESTIÓN DE EQUIPO, CUENTA DIVIDIDA Y PEDIDOS WEB
-- ======================================================================================

-- 8.1 Trigger de creación automática de perfil al registrar usuario en auth.users
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_is_first_user BOOLEAN;
  v_tenant_id UUID;
  v_role TEXT;
  v_active BOOLEAN;
  v_is_superadmin BOOLEAN := false;
BEGIN
  SELECT NOT EXISTS (SELECT 1 FROM public.profiles) INTO v_is_first_user;

  v_tenant_id := COALESCE(
    NULLIF(NEW.raw_app_meta_data ->> 'tenant_id', '')::UUID,
    NULLIF(NEW.raw_user_meta_data ->> 'tenant_id', '')::UUID
  );

  IF v_is_first_user THEN
    v_role := 'admin';
    v_active := true;
    v_is_superadmin := true;
  ELSIF NEW.raw_user_meta_data ? 'role' THEN
    v_role := NEW.raw_user_meta_data ->> 'role';
    v_active := COALESCE((NEW.raw_user_meta_data ->> 'is_active')::BOOLEAN, true);
  ELSE
    v_role := 'mesero';
    v_active := false;
  END IF;

  INSERT INTO public.profiles (id, tenant_id, full_name, email, role, is_active, is_superadmin)
  VALUES (
    NEW.id,
    v_tenant_id,
    COALESCE(NEW.raw_user_meta_data ->> 'full_name', split_part(NEW.email, '@', 1)),
    NEW.email,
    v_role,
    v_active,
    v_is_superadmin
  )
  ON CONFLICT (id) DO UPDATE
    SET tenant_id = COALESCE(EXCLUDED.tenant_id, public.profiles.tenant_id),
        email = EXCLUDED.email,
        full_name = COALESCE(EXCLUDED.full_name, public.profiles.full_name);

  RETURN NEW;
END;
$$;

-- 8.2 Listado administrativo de miembros del equipo AISLADO al tenant actual
CREATE OR REPLACE FUNCTION public.get_admin_users()
RETURNS TABLE (
  id UUID,
  email VARCHAR,
  full_name TEXT,
  role TEXT,
  is_active BOOLEAN,
  last_sign_in_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    p.id,
    u.email::VARCHAR,
    p.full_name,
    p.role,
    p.is_active,
    u.last_sign_in_at,
    p.created_at
  FROM public.profiles p
  JOIN auth.users u ON p.id = u.id
  WHERE p.tenant_id = public.get_my_tenant_id()
  ORDER BY p.full_name ASC;
$$;

-- 8.3 Dividir cuenta de mesa (Split Bill) preservando tenant_id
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

    SELECT quantity, unit_price, product_id, notes, modifiers
    INTO v_current_qty, v_unit_price, v_product_id, v_notes, v_modifiers
    FROM public.order_items
    WHERE id = v_item_id AND order_id = original_order_id AND tenant_id = v_my_tenant AND status != 'cancelado';

    IF NOT FOUND THEN RAISE EXCEPTION 'Ítem % no válido', v_item_id; END IF;
    IF v_split_qty > v_current_qty THEN RAISE EXCEPTION 'No puedes separar más cantidad de la disponible'; END IF;

    IF v_split_qty = v_current_qty THEN
      UPDATE public.order_items SET order_id = v_new_order_id WHERE id = v_item_id;
    ELSE
      UPDATE public.order_items SET quantity = quantity - v_split_qty WHERE id = v_item_id;
      INSERT INTO public.order_items (
        tenant_id, order_id, product_id, quantity, unit_price, notes, modifiers, status
      ) VALUES (
        v_my_tenant, v_new_order_id, v_product_id, v_split_qty, v_unit_price, v_notes, v_modifiers, 'activo'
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

-- 8.4 Crear pedido desde la Tienda Online pública (/t/:slug/checkout) validando tenant e ítems
CREATE OR REPLACE FUNCTION public.create_web_order_for_tenant(
  p_tenant_slug TEXT,
  p_client_name TEXT,
  p_delivery_phone TEXT,
  p_delivery_address TEXT,
  p_delivery_fee NUMERIC,
  p_type TEXT,
  p_total_amount NUMERIC,
  p_payment_method TEXT,
  p_general_notes TEXT,
  p_items JSONB
)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tenant_id UUID;
  v_order_id UUID;
  v_order_number INTEGER;
  v_item JSONB;
  v_prod_id UUID;
BEGIN
  SELECT id INTO v_tenant_id
  FROM public.tenants
  WHERE slug = lower(btrim(p_tenant_slug))
    AND is_active = true
    AND COALESCE((active_modules ->> 'usa_pedidos_web')::BOOLEAN, false) = true;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'La tienda en línea no está disponible para este negocio';
  END IF;

  INSERT INTO public.orders (
    tenant_id, client_name, delivery_phone, delivery_address, delivery_fee,
    status, type, total_amount, tip_amount, payment_method, general_notes
  ) VALUES (
    v_tenant_id, p_client_name, p_delivery_phone, p_delivery_address, COALESCE(p_delivery_fee, 0),
    'pendiente_online', p_type, COALESCE(p_total_amount, 0), 0, p_payment_method, p_general_notes
  )
  RETURNING id, order_number INTO v_order_id, v_order_number;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items) LOOP
    v_prod_id := (v_item->>'product_id')::UUID;

    IF NOT EXISTS (
      SELECT 1 FROM public.products
      WHERE id = v_prod_id AND tenant_id = v_tenant_id AND is_available = true
    ) THEN
      RAISE EXCEPTION 'Uno de los productos del carrito no pertenece a esta tienda o no está disponible';
    END IF;

    INSERT INTO public.order_items (
      tenant_id, order_id, product_id, quantity, unit_price, notes, modifiers, status
    ) VALUES (
      v_tenant_id,
      v_order_id,
      v_prod_id,
      COALESCE((v_item->>'quantity')::INTEGER, 1),
      COALESCE((v_item->>'unit_price')::NUMERIC, 0),
      v_item->>'notes',
      COALESCE(v_item->'modifiers', '[]'::jsonb),
      COALESCE(v_item->>'status', 'activo')
    );
  END LOOP;

  RETURN json_build_object('id', v_order_id, 'order_number', v_order_number);
END;
$$;

-- ======================================================================================
-- 9. POLÍTICAS RLS MULTI-TENANT ESTRICTAS EN LAS 28 TABLAS
-- ======================================================================================

-- 9.1 Limpiar políticas single-tenant heredadas (USING true)
DO $$
DECLARE
  r RECORD;
BEGIN
  FOR r IN
    SELECT schemaname, tablename, policyname
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename <> 'tenants'
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON %I.%I', r.policyname, r.schemaname, r.tablename);
  END LOOP;
END $$;

-- 9.2 Perfiles de usuario (aislados al mismo tenant)
CREATE POLICY "tenant_read_profiles"
  ON public.profiles FOR SELECT TO authenticated
  USING (
    tenant_id = public.get_my_tenant_id()
    OR id = auth.uid()
    OR (public.is_superadmin() AND public.get_my_tenant_id() IS NULL)
  );

CREATE POLICY "tenant_update_own_profile"
  ON public.profiles FOR UPDATE TO authenticated
  USING (id = auth.uid())
  WITH CHECK (
    id = auth.uid()
    AND (tenant_id IS NOT DISTINCT FROM public.get_my_tenant_id() OR public.is_superadmin())
  );

CREATE POLICY "tenant_admin_manage_profiles"
  ON public.profiles FOR ALL TO authenticated
  USING (
    (tenant_id = public.get_my_tenant_id() AND public.get_my_role() IN ('admin', 'subadmin'))
    OR public.is_superadmin()
  )
  WITH CHECK (
    (tenant_id = public.get_my_tenant_id() AND public.get_my_role() IN ('admin', 'subadmin'))
    OR public.is_superadmin()
  );

-- 9.3 Aislar automáticamente todas las tablas operativas para personal autenticado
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

-- 9.4 Lectura pública controlada (Tienda Online /t/:slug exclusivamente para rol anon)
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

-- ======================================================================================
-- 10. FUNCIÓN DE ONBOARDING RÁPIDO Y CAMBIO DE NEGOCIO (SUPERADMIN / BOOTSTRAP INICIAL)
-- ======================================================================================
CREATE OR REPLACE FUNCTION public.onboard_new_tenant(
  p_name TEXT,
  p_slug TEXT,
  p_business_type TEXT DEFAULT 'retail', -- 'restaurante' | 'heladeria' | 'retail' | 'mixto'
  p_admin_user_id UUID DEFAULT NULL,
  p_nit TEXT DEFAULT '',
  p_phone TEXT DEFAULT '',
  p_address TEXT DEFAULT ''
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_is_first_tenant BOOLEAN;
  v_caller UUID := auth.uid();
  v_target_admin UUID;
  v_tenant_id UUID;
  v_modules JSONB;
BEGIN
  SELECT NOT EXISTS (SELECT 1 FROM public.tenants) INTO v_is_first_tenant;

  -- Autorización: permitido desde SQL Editor (v_caller IS NULL), para superadmin,
  -- o cuando se está creando el primer negocio del sistema (bootstrap inicial).
  IF v_caller IS NOT NULL AND NOT public.is_superadmin() AND NOT v_is_first_tenant THEN
    RAISE EXCEPTION 'Solo el Superadministrador de la plataforma puede dar de alta nuevos negocios.';
  END IF;

  IF btrim(COALESCE(p_name, '')) = '' OR btrim(COALESCE(p_slug, '')) = '' THEN
    RAISE EXCEPTION 'El nombre y el identificador URL (slug) del negocio son obligatorios.';
  END IF;

  -- Presets inteligentes de módulos según el rubro del cliente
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
  ELSIF p_business_type IN ('heladeria', 'restaurante') THEN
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
  END IF;

  INSERT INTO public.tenants (name, slug, business_type, contact_phone, active_modules)
  VALUES (btrim(p_name), lower(btrim(p_slug)), p_business_type, p_phone, v_modules)
  RETURNING id INTO v_tenant_id;

  -- Crear configuración operativa y de ticket POS 1:1
  INSERT INTO public.restaurant_info (
    tenant_id, name, restaurant_name, description, slogan, nit, phone, whatsapp, address
  ) VALUES (
    v_tenant_id, btrim(p_name), upper(btrim(p_name)), btrim(p_name), '', p_nit, p_phone, p_phone, p_address
  );

  -- Sembrar medios de pago iniciales del negocio
  INSERT INTO public.payment_methods (tenant_id, name, is_active)
  VALUES
    (v_tenant_id, 'Efectivo', true),
    (v_tenant_id, 'Transferencia', true),
    (v_tenant_id, 'Datáfono', true),
    (v_tenant_id, 'Crédito', true);

  -- Sembrar rubros de gasto según tipo de negocio (compatibles con P&G sin doble conteo)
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

  v_target_admin := COALESCE(p_admin_user_id, CASE WHEN v_is_first_tenant THEN v_caller ELSE NULL END);

  IF v_target_admin IS NOT NULL THEN
    UPDATE public.profiles
    SET tenant_id = v_tenant_id,
        role = 'admin',
        is_active = true,
        is_superadmin = CASE WHEN v_is_first_tenant THEN true ELSE is_superadmin END
    WHERE id = v_target_admin;

    UPDATE auth.users
    SET raw_app_meta_data = COALESCE(raw_app_meta_data, '{}'::jsonb)
      || jsonb_build_object('tenant_id', v_tenant_id)
    WHERE id = v_target_admin;
  END IF;

  RETURN v_tenant_id;
END;
$$;

-- Permite al Superadmin cambiar de negocio activo para dar soporte o configurar catálogo
CREATE OR REPLACE FUNCTION public.switch_active_tenant(p_tenant_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_superadmin() THEN
    RAISE EXCEPTION 'Solo el Superadministrador puede cambiar de negocio activo.';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.tenants WHERE id = p_tenant_id) THEN
    RAISE EXCEPTION 'Negocio no encontrado.';
  END IF;

  UPDATE public.profiles
  SET tenant_id = p_tenant_id
  WHERE id = auth.uid();

  UPDATE auth.users
  SET raw_app_meta_data = COALESCE(raw_app_meta_data, '{}'::jsonb)
    || jsonb_build_object('tenant_id', p_tenant_id)
  WHERE id = auth.uid();
END;
$$;

GRANT ALL ON public.tenants TO postgres, service_role;
GRANT SELECT ON public.tenants TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.tenants TO authenticated;
GRANT SELECT ON public.v_low_stock_supplies, public.v_low_stock_products, public.v_product_recipe_costs TO authenticated, service_role;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO anon, authenticated, service_role;

COMMIT;
NOTIFY pgrst, 'reload schema';
