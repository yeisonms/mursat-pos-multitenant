-- ======================================================================================
--  09_supplier_purchase_items_multitenant.sql — Fase 2 de Proveedores (Compras con Stock)
--  Multi-Tenant SaaS (Muvendi)
-- ======================================================================================
--  Prerrequisito: haber ejecutado 08_suppliers_payables_multitenant.sql
--  Incluye:
--   1. public.supplier_invoice_items (líneas detalladas de cada factura: producto, insumo o concepto libre)
--   2. Columna opcional public.expenses.supplier_id para vincular gastos operativos a un proveedor
--   3. Políticas RLS estrictas por tenant_id (compatibles con Modo Soporte Superadmin)
--   4. Publicación Realtime + recarga del schema cache de PostgREST
-- ======================================================================================

BEGIN;

-- 1. Líneas detalladas de facturas de compra a proveedores
CREATE TABLE IF NOT EXISTS public.supplier_invoice_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL DEFAULT public.get_my_tenant_id() REFERENCES public.tenants(id) ON DELETE CASCADE,
  invoice_id UUID NOT NULL REFERENCES public.supplier_invoices(id) ON DELETE CASCADE,
  supplier_id UUID NOT NULL REFERENCES public.suppliers(id) ON DELETE RESTRICT,
  item_type TEXT NOT NULL DEFAULT 'custom' CHECK (item_type IN ('product', 'supply', 'custom')),
  product_id UUID REFERENCES public.products(id) ON DELETE SET NULL,
  supply_item_id UUID REFERENCES public.supply_items(id) ON DELETE SET NULL,
  description TEXT NOT NULL,
  quantity NUMERIC(15,3) NOT NULL CHECK (quantity > 0),
  unit_cost NUMERIC(15,4) NOT NULL CHECK (unit_cost >= 0),
  line_total NUMERIC(15,2) NOT NULL CHECK (line_total >= 0),
  applied_to_inventory BOOLEAN NOT NULL DEFAULT false,
  inventory_movement_id UUID REFERENCES public.inventory_movements(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_supplier_invoice_items_tenant_invoice
  ON public.supplier_invoice_items(tenant_id, invoice_id);

CREATE INDEX IF NOT EXISTS idx_supplier_invoice_items_tenant_product
  ON public.supplier_invoice_items(tenant_id, product_id)
  WHERE product_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_supplier_invoice_items_tenant_supply
  ON public.supplier_invoice_items(tenant_id, supply_item_id)
  WHERE supply_item_id IS NOT NULL;

-- 2. Relación opcional en expenses.supplier_id (compatible con expenses.provider existente)
ALTER TABLE public.expenses
  ADD COLUMN IF NOT EXISTS supplier_id UUID REFERENCES public.suppliers(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_expenses_tenant_supplier
  ON public.expenses(tenant_id, supplier_id)
  WHERE supplier_id IS NOT NULL;

-- 3. RLS estricto multi-tenant en supplier_invoice_items
ALTER TABLE public.supplier_invoice_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_supplier_invoice_items ON public.supplier_invoice_items;
CREATE POLICY tenant_isolation_supplier_invoice_items ON public.supplier_invoice_items
  FOR ALL TO authenticated
  USING (
    tenant_id = public.get_my_tenant_id()
    OR (public.is_superadmin() AND public.get_my_tenant_id() IS NULL)
  )
  WITH CHECK (
    tenant_id = public.get_my_tenant_id()
    OR (public.is_superadmin() AND public.get_my_tenant_id() IS NULL)
  );

-- 4. Permisos para usuarios autenticados
GRANT SELECT, INSERT, UPDATE, DELETE ON public.supplier_invoice_items TO authenticated;

-- 5. Publicación Realtime (idempotente)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime'
        AND schemaname = 'public'
        AND tablename = 'supplier_invoice_items'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.supplier_invoice_items;
    END IF;
  END IF;
END $$;

COMMIT;

NOTIFY pgrst, 'reload schema';
