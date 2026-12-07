-- ======================================================================================
-- ESQUEMA MAESTRO LIMPIO — LAS DELICIAS DE TUETA (HELADERÍA Y FRUTERÍA)
-- Motor: PostgreSQL / Supabase
-- Arquitectura: POS Mesas + Mostrador + Domicilios + Tienda Online + Impresión Realtime
--               + Arqueos/Gastos + Conciliación Transferencias + Recetas e Inventario (Kardex)
-- ======================================================================================
-- NOTA: Script 100% libre de datos de clientes, productos o ventas anteriores.
--       Todos los campos monetarios usan NUMERIC(15,2) para evitar "numeric field overflow".
-- ======================================================================================

BEGIN;

-- ======================================================================================
-- 1. EXTENSIONES REQUERIDAS
-- ======================================================================================
CREATE EXTENSION IF NOT EXISTS "pgcrypto" WITH SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS "uuid-ossp" WITH SCHEMA extensions;

-- Tipo auxiliar usado por procedimientos de pedidos web
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'json_order_item') THEN
    CREATE TYPE public.json_order_item AS (
      product_id UUID,
      quantity INTEGER,
      unit_price NUMERIC(15,2),
      notes TEXT,
      status TEXT
    );
  END IF;
END $$;

-- ======================================================================================
-- 2. IDENTIDAD, ROLES Y CONFIGURACIÓN DEL NEGOCIO
-- ======================================================================================

-- 2.1 Perfiles de Usuarios (vinculados 1:1 con auth.users)
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT,
  email TEXT,
  phone TEXT,
  avatar_url TEXT,
  role TEXT NOT NULL DEFAULT 'mesero'
    CHECK (role IN ('admin', 'subadmin', 'mesero', 'domiciliario', 'cajero', 'cocina')),
  is_active BOOLEAN NOT NULL DEFAULT true,
  last_login TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

-- 2.2 Matriz de Permisos por Rol
CREATE TABLE IF NOT EXISTS public.role_permissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  role TEXT NOT NULL
    CHECK (role IN ('admin', 'subadmin', 'mesero', 'domiciliario', 'cajero', 'cocina')),
  permission TEXT NOT NULL,
  enabled BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT role_permissions_role_permission_key UNIQUE (role, permission)
);

-- 2.3 Configuración General del Establecimiento y Tienda Online
CREATE TABLE IF NOT EXISTS public.restaurant_info (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL DEFAULT 'Las Delicias de Tueta',
  restaurant_name TEXT DEFAULT 'LAS DELICIAS DE TUETA',
  description TEXT DEFAULT 'Las Delicias de Tueta - Heladería y Frutería',
  slogan TEXT DEFAULT 'Heladería y Frutería',
  nit TEXT DEFAULT '',
  tax_id TEXT DEFAULT '',
  tax_regime TEXT DEFAULT 'Régimen Simplificado',
  pos_resolution TEXT DEFAULT '',
  footer_message TEXT DEFAULT E'GRACIAS POR SU COMPRA\n¡VUELVA PRONTO!',
  address TEXT,
  phone TEXT,
  whatsapp TEXT,
  whatsapp_number TEXT,
  email TEXT,
  facebook_url TEXT,
  instagram_url TEXT,
  logo_url TEXT,
  banner_url TEXT,
  printer_ip TEXT DEFAULT '192.168.1.200',
  enable_pickup BOOLEAN NOT NULL DEFAULT true,
  enable_delivery BOOLEAN NOT NULL DEFAULT true,
  opening_hours JSONB NOT NULL DEFAULT '{}'::jsonb,
  default_delivery_fee NUMERIC(15,2) NOT NULL DEFAULT 0,
  default_tip_percentage NUMERIC(5,2) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

-- ======================================================================================
-- 3. CATÁLOGO COMERCIAL (CATEGORÍAS, PRODUCTOS Y MODIFICADORES)
-- ======================================================================================

-- 3.1 Categorías del Menú
CREATE TABLE IF NOT EXISTS public.categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_visible_online BOOLEAN NOT NULL DEFAULT true,
  show_in_app BOOLEAN NOT NULL DEFAULT true,
  show_in_store BOOLEAN NOT NULL DEFAULT true,
  show_in_qr BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

-- 3.2 Productos (Helados, Copas, Ensaladas de Frutas, Bebidas, Adicionales, etc.)
CREATE TABLE IF NOT EXISTS public.products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  description TEXT,
  price NUMERIC(15,2) NOT NULL DEFAULT 0 CHECK (price >= 0),
  cost NUMERIC(15,2) DEFAULT 0 CHECK (cost >= 0),
  category_id UUID REFERENCES public.categories(id) ON DELETE SET NULL,
  image_url TEXT,
  is_available BOOLEAN NOT NULL DEFAULT true,
  is_tax_included BOOLEAN NOT NULL DEFAULT true,
  is_favorite BOOLEAN NOT NULL DEFAULT false,
  is_visible_online BOOLEAN NOT NULL DEFAULT true,
  track_inventory BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

-- 3.3 Grupos de Modificadores (Ej. Sabores de helado, Tipo de cono/vaso, Salsas, Toppings)
CREATE TABLE IF NOT EXISTS public.modifier_groups (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  public_name TEXT,
  price_logic TEXT NOT NULL DEFAULT 'sum'
    CHECK (price_logic IN ('sum', 'max', 'average')),
  min_selection INTEGER NOT NULL DEFAULT 0 CHECK (min_selection >= 0),
  max_selection INTEGER NOT NULL DEFAULT 1 CHECK (max_selection >= 1)
);

-- 3.4 Opciones de cada Grupo de Modificadores
CREATE TABLE IF NOT EXISTS public.modifier_options (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id UUID NOT NULL REFERENCES public.modifier_groups(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  price_extra NUMERIC(15,2) NOT NULL DEFAULT 0
);

-- 3.5 Relación N:M Producto <-> Grupo de Modificador
CREATE TABLE IF NOT EXISTS public.product_modifiers (
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  group_id UUID NOT NULL REFERENCES public.modifier_groups(id) ON DELETE CASCADE,
  PRIMARY KEY (product_id, group_id)
);

-- ======================================================================================
-- 4. SALONES, MESAS, CLIENTES Y ÓRDENES OPERATIVAS
-- ======================================================================================

-- 4.1 Áreas / Salones
CREATE TABLE IF NOT EXISTS public.areas (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT true
);

-- 4.2 Directorio de Clientes (para domicilios y mostrador)
CREATE TABLE IF NOT EXISTS public.customers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  phone TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

-- 4.3 Mesas (FK circular current_order_id se vincula después de crear public.orders)
CREATE TABLE IF NOT EXISTS public.tables (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  area_id UUID REFERENCES public.areas(id) ON DELETE SET NULL,
  capacity INTEGER NOT NULL DEFAULT 4 CHECK (capacity > 0),
  status TEXT NOT NULL DEFAULT 'libre'
    CHECK (status IN ('libre', 'ocupada', 'reservada')),
  x_position INTEGER DEFAULT 0,
  y_position INTEGER DEFAULT 0,
  shape TEXT NOT NULL DEFAULT 'square'
    CHECK (shape IN ('square', 'round')),
  size_label TEXT NOT NULL DEFAULT 'small'
    CHECK (size_label IN ('small', 'medium', 'large')),
  is_active BOOLEAN NOT NULL DEFAULT true,
  current_order_id UUID,
  current_waiter_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  printed_control BOOLEAN NOT NULL DEFAULT false
);

-- 4.4 Secuencia y Tabla Principal de Órdenes / Pedidos
CREATE SEQUENCE IF NOT EXISTS public.orders_order_number_seq
  AS INTEGER
  START WITH 1
  INCREMENT BY 1
  NO MINVALUE
  NO MAXVALUE
  CACHE 1;

CREATE TABLE IF NOT EXISTS public.orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_number INTEGER NOT NULL DEFAULT nextval('public.orders_order_number_seq'::regclass),
  table_id UUID REFERENCES public.tables(id) ON DELETE SET NULL,
  waiter_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  delivery_person_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  customer_id UUID REFERENCES public.customers(id) ON DELETE SET NULL,
  client_name TEXT,
  client_email TEXT,
  general_notes TEXT,
  status TEXT NOT NULL DEFAULT 'pendiente'
    CHECK (status IN (
      'pendiente',
      'pendiente_online',
      'en_preparacion',
      'listo',
      'entregado',
      'cerrado',
      'cancelado',
      'rechazado'
    )),
  type TEXT NOT NULL DEFAULT 'mesa'
    CHECK (type IN ('mesa', 'domicilio', 'recoger')),
  total_amount NUMERIC(15,2) NOT NULL DEFAULT 0,
  tip_amount NUMERIC(15,2) NOT NULL DEFAULT 0,
  delivery_fee NUMERIC(15,2) DEFAULT 0,
  diner_count INTEGER DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  closed_at TIMESTAMPTZ,
  invoice_status TEXT DEFAULT 'no_facturado',
  payment_method TEXT,
  delivery_address TEXT,
  delivery_phone TEXT,
  delivery_settled BOOLEAN NOT NULL DEFAULT false,
  delivery_settled_at TIMESTAMPTZ,
  rejection_reason TEXT,
  estimated_time INTEGER,
  inventory_deducted BOOLEAN NOT NULL DEFAULT false
);

ALTER SEQUENCE public.orders_order_number_seq OWNED BY public.orders.order_number;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'tables_current_order_id_fkey'
  ) THEN
    ALTER TABLE public.tables
      ADD CONSTRAINT tables_current_order_id_fkey
      FOREIGN KEY (current_order_id) REFERENCES public.orders(id) ON DELETE SET NULL;
  END IF;
END $$;

-- 4.5 Detalle de Ítems por Orden
CREATE TABLE IF NOT EXISTS public.order_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  product_id UUID REFERENCES public.products(id) ON DELETE RESTRICT,
  quantity INTEGER NOT NULL DEFAULT 1 CHECK (quantity > 0),
  unit_price NUMERIC(15,2) NOT NULL DEFAULT 0,
  notes TEXT,
  modifiers JSONB NOT NULL DEFAULT '[]'::jsonb,
  status TEXT NOT NULL DEFAULT 'activo'
    CHECK (status IN ('activo', 'cancelado', 'pendiente')),
  cancellation_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

-- 4.6 Modificadores estructurados por Ítem de Orden
CREATE TABLE IF NOT EXISTS public.order_item_modifiers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_item_id UUID NOT NULL REFERENCES public.order_items(id) ON DELETE CASCADE,
  modifier_option_id UUID REFERENCES public.modifier_options(id) ON DELETE SET NULL,
  price_extra NUMERIC(15,2) NOT NULL DEFAULT 0
);

-- ======================================================================================
-- 5. CAJA, ARQUEOS, PAGOS, GASTOS Y CONCILIACIÓN DE TRANSFERENCIAS
-- ======================================================================================

-- 5.1 Métodos de Pago Configurables
CREATE TABLE IF NOT EXISTS public.payment_methods (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

-- 5.2 Arqueos de Caja
CREATE TABLE IF NOT EXISTS public.cash_registers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  opened_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  closed_at TIMESTAMPTZ,
  opened_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  start_amount NUMERIC(15,2) NOT NULL DEFAULT 0,
  end_amount NUMERIC(15,2),
  total_sold NUMERIC(15,2) NOT NULL DEFAULT 0,
  total_withdrawn NUMERIC(15,2) NOT NULL DEFAULT 0,
  difference NUMERIC(15,2) DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'open'
    CHECK (status IN ('open', 'closed'))
);

-- 5.3 Pagos Recibidos
CREATE TABLE IF NOT EXISTS public.payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID REFERENCES public.orders(id) ON DELETE CASCADE,
  cash_register_id UUID REFERENCES public.cash_registers(id) ON DELETE SET NULL,
  amount NUMERIC(15,2) NOT NULL DEFAULT 0,
  method TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

-- 5.4 Categorías de Gastos y Gastos Operativos (Egresos)
CREATE TABLE IF NOT EXISTS public.expense_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE TABLE IF NOT EXISTS public.expenses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  amount NUMERIC(15,2) NOT NULL CHECK (amount >= 0),
  category_id UUID NOT NULL REFERENCES public.expense_categories(id) ON DELETE RESTRICT,
  expense_date DATE NOT NULL DEFAULT CURRENT_DATE,
  provider TEXT,
  payment_method TEXT,
  receipt_type TEXT,
  notes TEXT,
  cash_register_id UUID REFERENCES public.cash_registers(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

-- 5.5 Conciliación Nocturna de Transferencias (1 a 1 con transferYA)
CREATE TABLE IF NOT EXISTS public.transfer_reconciliations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  cash_register_id UUID REFERENCES public.cash_registers(id) ON DELETE SET NULL,
  shift_date DATE NOT NULL,
  status TEXT NOT NULL
    CHECK (status IN ('auto_matched', 'manual_matched', 'manual_approved')),
  transferya_notification_id UUID,
  transferya_snapshot JSONB,
  notes TEXT,
  verified_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  verified_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT transfer_reconciliations_order_unique UNIQUE (order_id),
  CONSTRAINT transfer_reconciliations_notif_unique UNIQUE (transferya_notification_id)
);

-- ======================================================================================
-- 6. IMPRESORAS TÉRMICAS Y COLAS DE IMPRESIÓN EN TIEMPO REAL
-- ======================================================================================

-- 6.1 Impresoras de Red / Puente Local
CREATE TABLE IF NOT EXISTS public.printers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  ip_address TEXT,
  port INTEGER DEFAULT 9100,
  is_active BOOLEAN NOT NULL DEFAULT true
);

-- 6.2 Enrutamiento de Categorías a Impresoras (ej. Heladería vs Frutería/Cocina)
CREATE TABLE IF NOT EXISTS public.category_printers (
  category_id UUID NOT NULL REFERENCES public.categories(id) ON DELETE CASCADE,
  printer_id UUID NOT NULL REFERENCES public.printers(id) ON DELETE CASCADE,
  PRIMARY KEY (category_id, printer_id)
);

-- 6.3 Trabajos Automáticos de Impresión Remota (Celulares -> PC Servidor Impresión)
CREATE TABLE IF NOT EXISTS public.print_jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  payload JSONB NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'printed', 'expired', 'failed', 'cancelled')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

-- 6.4 Cola de Reimpresión Manual de Comandas (usada en OrderDetailPanel y PrintListener)
CREATE TABLE IF NOT EXISTS public.cola_impresion (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  pedido_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

-- ======================================================================================
-- 7. NUEVO MÓDULO: RECETAS, INSUMOS / EMPAQUES Y KARDEX AUTOMÁTICO
--    Diseñado para Heladería y Frutería (conos, vasos, cucharas, servilletas, frutas,
--    helados, salsas y toppings, soportando recetas por producto y por modificador)
-- ======================================================================================

-- 7.1 Catálogo Maestro de Insumos y Empaques
CREATE TABLE IF NOT EXISTS public.supply_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sku TEXT UNIQUE,
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'insumo'
    CHECK (category IN (
      'insumo',
      'fruta',
      'helado',
      'topping',
      'lacteo',
      'empaque',
      'bebida',
      'otro'
    )),
  unit TEXT NOT NULL DEFAULT 'und'
    CHECK (unit IN ('und', 'g', 'kg', 'ml', 'l', 'oz', 'bola', 'porcion')),
  current_stock NUMERIC(15,3) NOT NULL DEFAULT 0,
  min_stock NUMERIC(15,3) NOT NULL DEFAULT 0,
  unit_cost NUMERIC(15,4) NOT NULL DEFAULT 0 CHECK (unit_cost >= 0),
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

-- 7.2 Receta Base por Producto (permite diferenciar insumos globales vs solo para llevar/domicilio)
CREATE TABLE IF NOT EXISTS public.product_recipes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  supply_item_id UUID NOT NULL REFERENCES public.supply_items(id) ON DELETE RESTRICT,
  quantity_per_unit NUMERIC(15,3) NOT NULL CHECK (quantity_per_unit > 0),
  waste_percentage NUMERIC(5,2) NOT NULL DEFAULT 0
    CHECK (waste_percentage >= 0 AND waste_percentage < 100),
  applies_to_order_type TEXT NOT NULL DEFAULT 'all'
    CHECK (applies_to_order_type IN ('all', 'mesa', 'llevar_domicilio', 'domicilio', 'recoger')),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT product_recipes_unique_item UNIQUE (product_id, supply_item_id, applies_to_order_type)
);

-- 7.3 Receta por Opción de Modificador (ej. "Cono Waffle" descuenta 1 cono; "Sabor Fresa" descuenta 90g helado)
CREATE TABLE IF NOT EXISTS public.modifier_option_recipes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  modifier_option_id UUID NOT NULL REFERENCES public.modifier_options(id) ON DELETE CASCADE,
  supply_item_id UUID NOT NULL REFERENCES public.supply_items(id) ON DELETE RESTRICT,
  quantity_per_selection NUMERIC(15,3) NOT NULL CHECK (quantity_per_selection > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT modifier_option_recipes_unique_item UNIQUE (modifier_option_id, supply_item_id)
);

-- 7.4 Kardex / Movimientos de Inventario (trazabilidad completa de entradas, ventas, mermas y ajustes)
CREATE TABLE IF NOT EXISTS public.inventory_movements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  supply_item_id UUID NOT NULL REFERENCES public.supply_items(id) ON DELETE RESTRICT,
  movement_type TEXT NOT NULL
    CHECK (movement_type IN (
      'inventario_inicial',
      'compra_entrada',
      'venta_salida',
      'reversion_cancelacion',
      'merma_desperdicio',
      'ajuste_positivo',
      'ajuste_negativo'
    )),
  quantity NUMERIC(15,3) NOT NULL,
  previous_stock NUMERIC(15,3) NOT NULL,
  new_stock NUMERIC(15,3) NOT NULL,
  unit_cost NUMERIC(15,4) NOT NULL DEFAULT 0,
  total_cost NUMERIC(15,2) NOT NULL DEFAULT 0,
  reference_order_id UUID REFERENCES public.orders(id) ON DELETE SET NULL,
  reference_order_item_id UUID REFERENCES public.order_items(id) ON DELETE SET NULL,
  notes TEXT,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

-- ======================================================================================
-- 8. ÍNDICES DE RENDIMIENTO (ÓRDENES, COBROS, IMPRESIÓN E INVENTARIO)
-- ======================================================================================
CREATE INDEX IF NOT EXISTS idx_products_category_available
  ON public.products (category_id, is_available);

CREATE INDEX IF NOT EXISTS idx_orders_status_type_created
  ON public.orders (status, type, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_orders_created_at
  ON public.orders (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_orders_closed_at
  ON public.orders (closed_at DESC);

CREATE INDEX IF NOT EXISTS idx_orders_waiter
  ON public.orders (waiter_id);

CREATE INDEX IF NOT EXISTS idx_orders_delivery_person
  ON public.orders (delivery_person_id, status);

CREATE INDEX IF NOT EXISTS idx_order_items_order_status
  ON public.order_items (order_id, status);

CREATE INDEX IF NOT EXISTS idx_payments_order_id
  ON public.payments (order_id);

CREATE INDEX IF NOT EXISTS idx_payments_cash_register_id
  ON public.payments (cash_register_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_cash_registers_status_opened
  ON public.cash_registers (status, opened_at DESC);

CREATE INDEX IF NOT EXISTS idx_expenses_date_category
  ON public.expenses (expense_date DESC, category_id);

CREATE INDEX IF NOT EXISTS idx_transfer_reconciliations_shift_date
  ON public.transfer_reconciliations (shift_date);

CREATE INDEX IF NOT EXISTS idx_print_jobs_status_created
  ON public.print_jobs (status, created_at ASC);

CREATE INDEX IF NOT EXISTS idx_cola_impresion_created
  ON public.cola_impresion (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_product_recipes_product
  ON public.product_recipes (product_id);

CREATE INDEX IF NOT EXISTS idx_modifier_option_recipes_option
  ON public.modifier_option_recipes (modifier_option_id);

CREATE INDEX IF NOT EXISTS idx_inventory_movements_supply_created
  ON public.inventory_movements (supply_item_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_inventory_movements_order
  ON public.inventory_movements (reference_order_id);

-- ======================================================================================
-- 9. FUNCIONES RPC Y TRIGGERS OPERATIVOS
-- ======================================================================================

-- 9.1 Trigger de creación automática de perfil al registrar usuario en auth.users
--     NOTA: El primer usuario creado en el proyecto recibe automáticamente rol 'admin' activo.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_is_first_user BOOLEAN;
  v_role TEXT;
  v_active BOOLEAN;
BEGIN
  SELECT NOT EXISTS (SELECT 1 FROM public.profiles) INTO v_is_first_user;

  IF NEW.raw_user_meta_data ? 'role' THEN
    v_role := NEW.raw_user_meta_data->>'role';
    v_active := COALESCE((NEW.raw_user_meta_data->>'is_active')::BOOLEAN, true);
  ELSIF v_is_first_user THEN
    v_role := 'admin';
    v_active := true;
  ELSE
    v_role := 'mesero';
    v_active := false;
  END IF;

  INSERT INTO public.profiles (id, full_name, email, role, is_active)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(NEW.email, '@', 1)),
    NEW.email,
    v_role,
    v_active
  )
  ON CONFLICT (id) DO UPDATE
    SET email = EXCLUDED.email,
        full_name = COALESCE(EXCLUDED.full_name, public.profiles.full_name);

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

-- 9.2 RPC: Listado administrativo de miembros del equipo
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
  ORDER BY p.full_name ASC;
$$;

-- 9.3 RPC: Crear pedido desde la Tienda Online pública (/menu/checkout) de forma atómica
CREATE OR REPLACE FUNCTION public.create_web_order(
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
  v_order_id UUID;
  v_order_number INTEGER;
  v_item JSONB;
BEGIN
  INSERT INTO public.orders (
    client_name,
    delivery_phone,
    delivery_address,
    delivery_fee,
    status,
    type,
    total_amount,
    tip_amount,
    payment_method,
    general_notes
  ) VALUES (
    p_client_name,
    p_delivery_phone,
    p_delivery_address,
    COALESCE(p_delivery_fee, 0),
    'pendiente_online',
    p_type,
    COALESCE(p_total_amount, 0),
    0,
    p_payment_method,
    p_general_notes
  )
  RETURNING id, order_number INTO v_order_id, v_order_number;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items) LOOP
    INSERT INTO public.order_items (
      order_id,
      product_id,
      quantity,
      unit_price,
      notes,
      modifiers,
      status
    ) VALUES (
      v_order_id,
      (v_item->>'product_id')::UUID,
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

-- 9.4 RPC: Dividir cuenta de mesa (Split Bill)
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
  WHERE id = original_order_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Pedido original no encontrado';
  END IF;

  INSERT INTO public.orders (
    table_id,
    waiter_id,
    customer_id,
    client_name,
    status,
    type,
    total_amount,
    tip_amount
  ) VALUES (
    v_table_id,
    v_waiter_id,
    v_customer_id,
    COALESCE(v_client_name, 'Cuenta') || ' (Dividida)',
    'pendiente',
    v_type,
    0,
    0
  )
  RETURNING id INTO v_new_order_id;

  FOR v_item IN SELECT * FROM jsonb_array_elements(split_items) LOOP
    v_item_id := (v_item->>'order_item_id')::UUID;
    v_split_qty := (v_item->>'split_qty')::INT;

    IF v_split_qty <= 0 THEN
      CONTINUE;
    END IF;

    SELECT quantity, unit_price, product_id, notes, modifiers
    INTO v_current_qty, v_unit_price, v_product_id, v_notes, v_modifiers
    FROM public.order_items
    WHERE id = v_item_id AND order_id = original_order_id AND status != 'cancelado';

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Item % no encontrado o ya fue cancelado', v_item_id;
    END IF;

    IF v_split_qty > v_current_qty THEN
      RAISE EXCEPTION 'No puedes separar más cantidad de la que existe en el pedido';
    END IF;

    IF v_split_qty = v_current_qty THEN
      UPDATE public.order_items
      SET order_id = v_new_order_id
      WHERE id = v_item_id;
    ELSE
      UPDATE public.order_items
      SET quantity = quantity - v_split_qty
      WHERE id = v_item_id;

      INSERT INTO public.order_items (
        order_id, product_id, quantity, unit_price, notes, modifiers, status
      ) VALUES (
        v_new_order_id, v_product_id, v_split_qty, v_unit_price, v_notes, v_modifiers, 'activo'
      );
    END IF;
  END LOOP;

  SELECT COALESCE(SUM(quantity * unit_price), 0) INTO v_sum_original
  FROM public.order_items
  WHERE order_id = original_order_id AND status != 'cancelado';

  SELECT COALESCE(SUM(quantity * unit_price), 0) INTO v_sum_new
  FROM public.order_items
  WHERE order_id = v_new_order_id AND status != 'cancelado';

  UPDATE public.orders SET total_amount = v_sum_original WHERE id = original_order_id;
  UPDATE public.orders SET total_amount = v_sum_new WHERE id = v_new_order_id;

  RETURN v_new_order_id;
END;
$$;

-- 9.5 Trigger: Sumar/Restar Pagos en el Arqueo de Caja Activo (Ingresos)
CREATE OR REPLACE FUNCTION public.update_cash_register_income()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'INSERT' AND NEW.cash_register_id IS NOT NULL THEN
    UPDATE public.cash_registers
    SET total_sold = COALESCE(total_sold, 0) + NEW.amount
    WHERE id = NEW.cash_register_id;
  ELSIF TG_OP = 'DELETE' AND OLD.cash_register_id IS NOT NULL THEN
    UPDATE public.cash_registers
    SET total_sold = COALESCE(total_sold, 0) - OLD.amount
    WHERE id = OLD.cash_register_id;
  END IF;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS on_payment_changed ON public.payments;
CREATE TRIGGER on_payment_changed
  AFTER INSERT OR DELETE ON public.payments
  FOR EACH ROW
  EXECUTE FUNCTION public.update_cash_register_income();

-- 9.6 Trigger: Sumar/Restar/Actualizar Gastos en el Arqueo de Caja Activo (Egresos)
CREATE OR REPLACE FUNCTION public.update_cash_register_expenses()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'INSERT' AND NEW.cash_register_id IS NOT NULL THEN
    UPDATE public.cash_registers
    SET total_withdrawn = COALESCE(total_withdrawn, 0) + NEW.amount
    WHERE id = NEW.cash_register_id;
  ELSIF TG_OP = 'DELETE' AND OLD.cash_register_id IS NOT NULL THEN
    UPDATE public.cash_registers
    SET total_withdrawn = GREATEST(0, COALESCE(total_withdrawn, 0) - OLD.amount)
    WHERE id = OLD.cash_register_id;
  ELSIF TG_OP = 'UPDATE' THEN
    IF OLD.cash_register_id IS NOT NULL THEN
      UPDATE public.cash_registers
      SET total_withdrawn = GREATEST(0, COALESCE(total_withdrawn, 0) - OLD.amount)
      WHERE id = OLD.cash_register_id;
    END IF;
    IF NEW.cash_register_id IS NOT NULL THEN
      UPDATE public.cash_registers
      SET total_withdrawn = COALESCE(total_withdrawn, 0) + NEW.amount
      WHERE id = NEW.cash_register_id;
    END IF;
  END IF;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS on_expense_changed ON public.expenses;
CREATE TRIGGER on_expense_changed
  AFTER INSERT OR UPDATE OR DELETE ON public.expenses
  FOR EACH ROW
  EXECUTE FUNCTION public.update_cash_register_expenses();

-- 9.7 RPC + Trigger de Inventario: Movimientos Manuales y Descuento Automático por Receta al Cerrar Orden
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
BEGIN
  -- CASO A: El pedido se cierra -> descontar insumos de productos y modificadores (1 sola vez)
  IF NEW.status = 'cerrado'
     AND OLD.status IS DISTINCT FROM 'cerrado'
     AND NEW.inventory_deducted = false THEN

    -- A.1 Descuento por recetas base de productos activos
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
        AND oi.status = 'activo'
        AND p.track_inventory = true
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
        'venta_salida',
        -v_rec.total_qty,
        v_prev_stock,
        v_new_stock,
        v_unit_cost,
        ROUND(v_rec.total_qty * v_unit_cost, 2),
        NEW.id,
        v_rec.order_item_id,
        'Descuento automático por venta #' || NEW.order_number,
        auth.uid()
      );
    END LOOP;

    -- A.2 Descuento por recetas de opciones de modificadores (cono, vaso, sabor, topping)
    FOR v_rec IN
      WITH selected_mods AS (
        -- Modificadores en tabla relacional order_item_modifiers
        SELECT oi.id AS order_item_id, oi.quantity AS item_qty, oim.modifier_option_id
        FROM public.order_items oi
        JOIN public.order_item_modifiers oim ON oim.order_item_id = oi.id
        WHERE oi.order_id = NEW.id AND oi.status = 'activo' AND oim.modifier_option_id IS NOT NULL
        UNION ALL
        -- Modificadores en columna JSONB order_items.modifiers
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

  -- CASO B: Un pedido que ya había descontado inventario se anula/cancela -> revertir Kardex
  ELSIF NEW.status = 'cancelado'
        AND OLD.inventory_deducted = true THEN

    FOR v_mov IN
      SELECT supply_item_id, ABS(quantity) AS restore_qty, reference_order_item_id
      FROM public.inventory_movements
      WHERE reference_order_id = NEW.id
        AND movement_type = 'venta_salida'
    LOOP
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
        v_mov.supply_item_id,
        'reversion_cancelacion',
        v_mov.restore_qty,
        v_prev_stock,
        v_new_stock,
        v_unit_cost,
        ROUND(v_mov.restore_qty * v_unit_cost, 2),
        NEW.id,
        v_mov.reference_order_item_id,
        'Reversión por cancelación de orden #' || NEW.order_number,
        auth.uid()
      );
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

-- 9.8 Función auxiliar SECURITY DEFINER para consultar el rol propio sin recursión RLS
CREATE OR REPLACE FUNCTION public.get_my_role()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role FROM public.profiles WHERE id = auth.uid();
$$;

-- 9.9 Vistas analíticas de apoyo para Costeo de Recetas y Alertas de Stock Bajo
CREATE OR REPLACE VIEW public.v_low_stock_supplies
WITH (security_invoker = true)
AS
SELECT
  id,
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

CREATE OR REPLACE VIEW public.v_product_recipe_costs
WITH (security_invoker = true)
AS
SELECT
  p.id AS product_id,
  p.name AS product_name,
  p.price AS sale_price,
  COALESCE(
    ROUND(
      SUM(pr.quantity_per_unit * (1 + (pr.waste_percentage / 100.0)) * si.unit_cost),
      2
    ),
    0
  ) AS calculated_recipe_cost,
  p.price - COALESCE(
    ROUND(
      SUM(pr.quantity_per_unit * (1 + (pr.waste_percentage / 100.0)) * si.unit_cost),
      2
    ),
    0
  ) AS gross_margin
FROM public.products p
LEFT JOIN public.product_recipes pr ON pr.product_id = p.id
LEFT JOIN public.supply_items si ON si.id = pr.supply_item_id
GROUP BY p.id, p.name, p.price;

-- ======================================================================================
-- 10. SEGURIDAD ROW LEVEL SECURITY (RLS) EN TODAS LAS TABLAS
-- ======================================================================================
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.role_permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.restaurant_info ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.modifier_groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.modifier_options ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_modifiers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.areas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tables ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_item_modifiers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_methods ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cash_registers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expense_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transfer_reconciliations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.printers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.category_printers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.print_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cola_impresion ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.supply_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_recipes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.modifier_option_recipes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_movements ENABLE ROW LEVEL SECURITY;

-- 10.1 Políticas de Lectura Pública (Tienda Online / Menú QR sin login)
DROP POLICY IF EXISTS "public_read_restaurant_info" ON public.restaurant_info;
CREATE POLICY "public_read_restaurant_info"
  ON public.restaurant_info FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "public_read_categories" ON public.categories;
CREATE POLICY "public_read_categories"
  ON public.categories FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "public_read_products" ON public.products;
CREATE POLICY "public_read_products"
  ON public.products FOR SELECT TO anon USING (is_available = true);

DROP POLICY IF EXISTS "public_read_modifier_groups" ON public.modifier_groups;
CREATE POLICY "public_read_modifier_groups"
  ON public.modifier_groups FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "public_read_modifier_options" ON public.modifier_options;
CREATE POLICY "public_read_modifier_options"
  ON public.modifier_options FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "public_read_product_modifiers" ON public.product_modifiers;
CREATE POLICY "public_read_product_modifiers"
  ON public.product_modifiers FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "public_read_payment_methods" ON public.payment_methods;
CREATE POLICY "public_read_payment_methods"
  ON public.payment_methods FOR SELECT TO anon, authenticated USING (true);

-- Permitir creación de pedidos web públicos (además del RPC create_web_order SECURITY DEFINER)
DROP POLICY IF EXISTS "public_insert_web_orders" ON public.orders;
CREATE POLICY "public_insert_web_orders"
  ON public.orders FOR INSERT TO anon
  WITH CHECK (status = 'pendiente_online');

DROP POLICY IF EXISTS "public_insert_web_order_items" ON public.order_items;
CREATE POLICY "public_insert_web_order_items"
  ON public.order_items FOR INSERT TO anon
  WITH CHECK (true);

DROP POLICY IF EXISTS "public_insert_web_order_item_modifiers" ON public.order_item_modifiers;
CREATE POLICY "public_insert_web_order_item_modifiers"
  ON public.order_item_modifiers FOR INSERT TO anon
  WITH CHECK (true);

-- 10.2 Políticas para Personal Autenticado (Admin, Subadmin, Cajero, Mesero, Domiciliario, Cocina)
DROP POLICY IF EXISTS "staff_read_profiles" ON public.profiles;
CREATE POLICY "staff_read_profiles"
  ON public.profiles FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "staff_update_own_profile" ON public.profiles;
CREATE POLICY "staff_update_own_profile"
  ON public.profiles FOR UPDATE TO authenticated
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "admin_manage_profiles" ON public.profiles;
CREATE POLICY "admin_manage_profiles"
  ON public.profiles FOR ALL TO authenticated
  USING (public.get_my_role() IN ('admin', 'subadmin'))
  WITH CHECK (public.get_my_role() IN ('admin', 'subadmin'));

DROP POLICY IF EXISTS "staff_manage_role_permissions" ON public.role_permissions;
CREATE POLICY "staff_manage_role_permissions"
  ON public.role_permissions FOR ALL TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "staff_manage_restaurant_info" ON public.restaurant_info;
CREATE POLICY "staff_manage_restaurant_info"
  ON public.restaurant_info FOR ALL TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "staff_manage_categories" ON public.categories;
CREATE POLICY "staff_manage_categories"
  ON public.categories FOR ALL TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "staff_manage_products" ON public.products;
CREATE POLICY "staff_manage_products"
  ON public.products FOR ALL TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "staff_manage_modifier_groups" ON public.modifier_groups;
CREATE POLICY "staff_manage_modifier_groups"
  ON public.modifier_groups FOR ALL TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "staff_manage_modifier_options" ON public.modifier_options;
CREATE POLICY "staff_manage_modifier_options"
  ON public.modifier_options FOR ALL TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "staff_manage_product_modifiers" ON public.product_modifiers;
CREATE POLICY "staff_manage_product_modifiers"
  ON public.product_modifiers FOR ALL TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "staff_manage_areas" ON public.areas;
CREATE POLICY "staff_manage_areas"
  ON public.areas FOR ALL TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "staff_manage_customers" ON public.customers;
CREATE POLICY "staff_manage_customers"
  ON public.customers FOR ALL TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "staff_manage_tables" ON public.tables;
CREATE POLICY "staff_manage_tables"
  ON public.tables FOR ALL TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "staff_manage_orders" ON public.orders;
CREATE POLICY "staff_manage_orders"
  ON public.orders FOR ALL TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "staff_manage_order_items" ON public.order_items;
CREATE POLICY "staff_manage_order_items"
  ON public.order_items FOR ALL TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "staff_manage_order_item_modifiers" ON public.order_item_modifiers;
CREATE POLICY "staff_manage_order_item_modifiers"
  ON public.order_item_modifiers FOR ALL TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "staff_manage_payment_methods" ON public.payment_methods;
CREATE POLICY "staff_manage_payment_methods"
  ON public.payment_methods FOR ALL TO authenticated
  USING (public.get_my_role() IN ('admin', 'subadmin', 'cajero'))
  WITH CHECK (public.get_my_role() IN ('admin', 'subadmin', 'cajero'));

DROP POLICY IF EXISTS "staff_manage_cash_registers" ON public.cash_registers;
CREATE POLICY "staff_manage_cash_registers"
  ON public.cash_registers FOR ALL TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "staff_manage_payments" ON public.payments;
CREATE POLICY "staff_manage_payments"
  ON public.payments FOR ALL TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "staff_manage_expense_categories" ON public.expense_categories;
CREATE POLICY "staff_manage_expense_categories"
  ON public.expense_categories FOR ALL TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "staff_manage_expenses" ON public.expenses;
CREATE POLICY "staff_manage_expenses"
  ON public.expenses FOR ALL TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "staff_manage_transfer_reconciliations" ON public.transfer_reconciliations;
CREATE POLICY "staff_manage_transfer_reconciliations"
  ON public.transfer_reconciliations FOR ALL TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "staff_manage_printers" ON public.printers;
CREATE POLICY "staff_manage_printers"
  ON public.printers FOR ALL TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "staff_manage_category_printers" ON public.category_printers;
CREATE POLICY "staff_manage_category_printers"
  ON public.category_printers FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- Colas de impresión: lectura/escritura abierta para dispositivos autenticados y puente local
DROP POLICY IF EXISTS "print_jobs_all_access" ON public.print_jobs;
CREATE POLICY "print_jobs_all_access"
  ON public.print_jobs FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "cola_impresion_all_access" ON public.cola_impresion;
CREATE POLICY "cola_impresion_all_access"
  ON public.cola_impresion FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

-- Políticas de Recetas e Inventario
DROP POLICY IF EXISTS "staff_read_supply_items" ON public.supply_items;
CREATE POLICY "staff_read_supply_items"
  ON public.supply_items FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "admin_manage_supply_items" ON public.supply_items;
CREATE POLICY "admin_manage_supply_items"
  ON public.supply_items FOR ALL TO authenticated
  USING (public.get_my_role() IN ('admin', 'subadmin', 'cajero'))
  WITH CHECK (public.get_my_role() IN ('admin', 'subadmin', 'cajero'));

DROP POLICY IF EXISTS "staff_read_product_recipes" ON public.product_recipes;
CREATE POLICY "staff_read_product_recipes"
  ON public.product_recipes FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "admin_manage_product_recipes" ON public.product_recipes;
CREATE POLICY "admin_manage_product_recipes"
  ON public.product_recipes FOR ALL TO authenticated
  USING (public.get_my_role() IN ('admin', 'subadmin'))
  WITH CHECK (public.get_my_role() IN ('admin', 'subadmin'));

DROP POLICY IF EXISTS "staff_read_modifier_recipes" ON public.modifier_option_recipes;
CREATE POLICY "staff_read_modifier_recipes"
  ON public.modifier_option_recipes FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "admin_manage_modifier_recipes" ON public.modifier_option_recipes;
CREATE POLICY "admin_manage_modifier_recipes"
  ON public.modifier_option_recipes FOR ALL TO authenticated
  USING (public.get_my_role() IN ('admin', 'subadmin'))
  WITH CHECK (public.get_my_role() IN ('admin', 'subadmin'));

DROP POLICY IF EXISTS "staff_read_inventory_movements" ON public.inventory_movements;
CREATE POLICY "staff_read_inventory_movements"
  ON public.inventory_movements FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "staff_insert_inventory_movements" ON public.inventory_movements;
CREATE POLICY "staff_insert_inventory_movements"
  ON public.inventory_movements FOR INSERT TO authenticated WITH CHECK (true);

-- ======================================================================================
-- 11. PERMISOS DE ESQUEMA Y FUNCIONES (GRANTS)
-- ======================================================================================
GRANT USAGE ON SCHEMA public TO postgres, anon, authenticated, service_role;
GRANT ALL ON ALL TABLES IN SCHEMA public TO postgres, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO anon, authenticated;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO postgres, anon, authenticated, service_role;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO postgres, anon, authenticated, service_role;

-- ======================================================================================
-- 12. STORAGE BUCKETS Y POLÍTICAS RLS DE ARCHIVOS (IMÁGENES Y LOGO)
-- ======================================================================================
INSERT INTO storage.buckets (id, name, public)
VALUES
  ('product-images', 'product-images', true),
  ('store-assets', 'store-assets', true)
ON CONFLICT (id) DO UPDATE SET public = true;

DROP POLICY IF EXISTS "public_read_product_images" ON storage.objects;
CREATE POLICY "public_read_product_images"
  ON storage.objects FOR SELECT TO anon, authenticated
  USING (bucket_id = 'product-images');

DROP POLICY IF EXISTS "staff_manage_product_images" ON storage.objects;
CREATE POLICY "staff_manage_product_images"
  ON storage.objects FOR ALL TO authenticated
  USING (bucket_id = 'product-images')
  WITH CHECK (bucket_id = 'product-images');

DROP POLICY IF EXISTS "public_read_store_assets" ON storage.objects;
CREATE POLICY "public_read_store_assets"
  ON storage.objects FOR SELECT TO anon, authenticated
  USING (bucket_id = 'store-assets');

DROP POLICY IF EXISTS "staff_manage_store_assets" ON storage.objects;
CREATE POLICY "staff_manage_store_assets"
  ON storage.objects FOR ALL TO authenticated
  USING (bucket_id = 'store-assets')
  WITH CHECK (bucket_id = 'store-assets');

-- ======================================================================================
-- 13. PUBLICACIÓN SUPABASE REALTIME (TIEMPO REAL)
-- ======================================================================================
ALTER TABLE public.orders REPLICA IDENTITY FULL;
ALTER TABLE public.tables REPLICA IDENTITY FULL;
ALTER TABLE public.print_jobs REPLICA IDENTITY FULL;
ALTER TABLE public.cola_impresion REPLICA IDENTITY FULL;

DO $$
DECLARE
  v_table TEXT;
BEGIN
  FOREACH v_table IN ARRAY ARRAY[
    'orders',
    'order_items',
    'tables',
    'print_jobs',
    'cola_impresion'
  ]
  LOOP
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime'
        AND schemaname = 'public'
        AND tablename = v_table
    ) THEN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', v_table);
    END IF;
  END LOOP;
END $$;

-- ======================================================================================
-- 14. CATÁLOGOS ESTRUCTURALES MÍNIMOS (SIN DATOS DE CLIENTES NI VENTAS)
-- ======================================================================================
INSERT INTO public.payment_methods (name, is_active)
VALUES
  ('Efectivo', true),
  ('Transferencia', true),
  ('Crédito', true)
ON CONFLICT (name) DO NOTHING;

INSERT INTO public.expense_categories (name)
VALUES
  ('Frutas e Insumos'),
  ('Empaques y Desechables'),
  ('Proveedores'),
  ('Servicios'),
  ('Nómina'),
  ('Mantenimiento'),
  ('Otros')
ON CONFLICT (name) DO NOTHING;

COMMIT;

-- Recargar caché del esquema de la API REST (PostgREST)
NOTIFY pgrst, 'reload schema';
