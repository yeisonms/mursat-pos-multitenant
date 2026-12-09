-- ======================================================================================
--  08_suppliers_payables_multitenant.sql — Módulo de Proveedores y Cuentas por Pagar
--  Multi-Tenant SaaS (Muvendi)
-- ======================================================================================
--  Incluye:
--   1. public.suppliers          (directorio, contacto WhatsApp, días de crédito, datos bancarios, rubros)
--   2. public.supplier_catalog   (asociación Proveedor <-> Categorías, Productos, Insumos o Artículos)
--   3. public.supplier_invoices  (facturas de compra / obligaciones con fecha de vencimiento)
--   4. public.supplier_payments  (abonos y pagos parciales/totales vinculados a caja o banco)
--   5. Políticas RLS estrictas por tenant_id (compatibles con Modo Soporte Superadmin)
--   6. Publicación Realtime + recarga del schema cache de PostgREST
-- ======================================================================================

BEGIN;

-- 1. Tabla de Proveedores
CREATE TABLE IF NOT EXISTS public.suppliers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL DEFAULT public.get_my_tenant_id() REFERENCES public.tenants(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  tax_id TEXT,
  contact_name TEXT,
  phone TEXT,
  email TEXT,
  city TEXT,
  address TEXT,
  credit_days INTEGER NOT NULL DEFAULT 0 CHECK (credit_days >= 0),
  payment_details TEXT,
  specialty_tags TEXT[] NOT NULL DEFAULT '{}'::TEXT[],
  notes TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_suppliers_tenant_name
  ON public.suppliers(tenant_id, name);

-- 2. Catálogo de artículos / rubros que surte cada proveedor (búsqueda inversa: "lociones", "sandalias", etc.)
CREATE TABLE IF NOT EXISTS public.supplier_catalog (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL DEFAULT public.get_my_tenant_id() REFERENCES public.tenants(id) ON DELETE CASCADE,
  supplier_id UUID NOT NULL REFERENCES public.suppliers(id) ON DELETE CASCADE,
  category_id UUID REFERENCES public.categories(id) ON DELETE SET NULL,
  product_id UUID REFERENCES public.products(id) ON DELETE SET NULL,
  supply_item_id UUID REFERENCES public.supply_items(id) ON DELETE SET NULL,
  custom_label TEXT,
  supplier_sku TEXT,
  last_cost NUMERIC(15,2) CHECK (last_cost IS NULL OR last_cost >= 0),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_supplier_catalog_tenant_supplier
  ON public.supplier_catalog(tenant_id, supplier_id);

CREATE INDEX IF NOT EXISTS idx_supplier_catalog_tenant_category
  ON public.supplier_catalog(tenant_id, category_id)
  WHERE category_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_supplier_catalog_tenant_product
  ON public.supplier_catalog(tenant_id, product_id)
  WHERE product_id IS NOT NULL;

-- 3. Facturas de compra / Cuentas por Pagar a Proveedores
CREATE TABLE IF NOT EXISTS public.supplier_invoices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL DEFAULT public.get_my_tenant_id() REFERENCES public.tenants(id) ON DELETE CASCADE,
  supplier_id UUID NOT NULL REFERENCES public.suppliers(id) ON DELETE RESTRICT,
  invoice_number TEXT,
  issue_date DATE NOT NULL DEFAULT CURRENT_DATE,
  due_date DATE NOT NULL DEFAULT CURRENT_DATE,
  total_amount NUMERIC(15,2) NOT NULL CHECK (total_amount > 0),
  paid_amount NUMERIC(15,2) NOT NULL DEFAULT 0 CHECK (paid_amount >= 0),
  status TEXT NOT NULL DEFAULT 'pendiente' CHECK (status IN ('pendiente', 'parcial', 'pagada')),
  notes TEXT,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_supplier_invoices_tenant_due
  ON public.supplier_invoices(tenant_id, status, due_date ASC);

CREATE INDEX IF NOT EXISTS idx_supplier_invoices_tenant_supplier
  ON public.supplier_invoices(tenant_id, supplier_id, due_date ASC);

-- 4. Pagos y Abonos a Proveedores
CREATE TABLE IF NOT EXISTS public.supplier_payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL DEFAULT public.get_my_tenant_id() REFERENCES public.tenants(id) ON DELETE CASCADE,
  supplier_id UUID NOT NULL REFERENCES public.suppliers(id) ON DELETE RESTRICT,
  invoice_id UUID NOT NULL REFERENCES public.supplier_invoices(id) ON DELETE CASCADE,
  cash_register_id UUID REFERENCES public.cash_registers(id) ON DELETE SET NULL,
  expense_id UUID REFERENCES public.expenses(id) ON DELETE SET NULL,
  amount NUMERIC(15,2) NOT NULL CHECK (amount > 0),
  payment_date DATE NOT NULL DEFAULT CURRENT_DATE,
  payment_method TEXT NOT NULL DEFAULT 'Transferencia',
  origin TEXT NOT NULL DEFAULT 'banco' CHECK (origin IN ('caja', 'banco')),
  notes TEXT,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_supplier_payments_tenant_invoice
  ON public.supplier_payments(tenant_id, invoice_id, payment_date DESC);

CREATE INDEX IF NOT EXISTS idx_supplier_payments_tenant_supplier
  ON public.supplier_payments(tenant_id, supplier_id, payment_date DESC);

-- 5. Triggers de updated_at
CREATE OR REPLACE FUNCTION public.touch_suppliers_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_touch_suppliers_updated_at ON public.suppliers;
CREATE TRIGGER trg_touch_suppliers_updated_at
  BEFORE UPDATE ON public.suppliers
  FOR EACH ROW
  EXECUTE FUNCTION public.touch_suppliers_updated_at();

DROP TRIGGER IF EXISTS trg_touch_supplier_invoices_updated_at ON public.supplier_invoices;
CREATE TRIGGER trg_touch_supplier_invoices_updated_at
  BEFORE UPDATE ON public.supplier_invoices
  FOR EACH ROW
  EXECUTE FUNCTION public.touch_suppliers_updated_at();

-- 6. RLS estricto multi-tenant en las 4 tablas (idéntico a 04_strict_tenant_rls_fix.sql)
DO $$
DECLARE
  v_table TEXT;
BEGIN
  FOREACH v_table IN ARRAY ARRAY[
    'suppliers',
    'supplier_catalog',
    'supplier_invoices',
    'supplier_payments'
  ]
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', v_table);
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
    EXECUTE format('GRANT ALL ON public.%I TO postgres, service_role', v_table);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO authenticated', v_table);
  END LOOP;
END $$;

-- 7. Publicar en Realtime (idempotente)
DO $$
DECLARE
  v_table TEXT;
BEGIN
  FOREACH v_table IN ARRAY ARRAY['suppliers', 'supplier_invoices', 'supplier_payments']
  LOOP
    BEGIN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', v_table);
    EXCEPTION
      WHEN duplicate_object THEN NULL;
      WHEN undefined_object THEN NULL;
    END;
  END LOOP;
END $$;

COMMIT;
NOTIFY pgrst, 'reload schema';
