-- ======================================================================================
-- MIGRACIÓN 06 — GESTIÓN COMPLETA DE CLIENTES Y MÓDULO DE CRÉDITOS / CARTERA MULTI-TENANT
-- Ejecutar en el SQL Editor de Supabase después de 05_transferya_per_tenant.sql
-- ======================================================================================
-- Incluye:
--   1. Columna `address` en `public.customers` + FK `ON DELETE SET NULL` en `orders.customer_id`.
--   2. `public.payments.order_id` opcional (NULL permitido) para registrar abonos de cartera
--      en la caja activa sin duplicar ventas.
--   3. Tabla `public.credit_transactions` con aislamiento estricto por `tenant_id` (RLS),
--      índices compuestos, Realtime y método de pago "Crédito" garantizado por comercio.
-- ======================================================================================

BEGIN;

-- 1. Clientes: dirección habitual y borrado seguro sin romper ventas históricas
ALTER TABLE public.customers
  ADD COLUMN IF NOT EXISTS address TEXT;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.table_constraints
    WHERE table_schema = 'public'
      AND table_name = 'orders'
      AND constraint_name = 'orders_customer_id_fkey'
  ) THEN
    ALTER TABLE public.orders DROP CONSTRAINT orders_customer_id_fkey;
  END IF;

  ALTER TABLE public.orders
    ADD CONSTRAINT orders_customer_id_fkey
    FOREIGN KEY (customer_id) REFERENCES public.customers(id) ON DELETE SET NULL;
END $$;

-- 2. Permitir pagos sin order_id (abonos de crédito que ingresan a caja o banco)
ALTER TABLE public.payments
  ALTER COLUMN order_id DROP NOT NULL;

-- 3. Tabla multi-tenant de movimientos de crédito (cargos/fiados y abonos)
CREATE TABLE IF NOT EXISTS public.credit_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL DEFAULT public.get_my_tenant_id() REFERENCES public.tenants(id) ON DELETE CASCADE,
  customer_id UUID NOT NULL REFERENCES public.customers(id) ON DELETE RESTRICT,
  order_id UUID REFERENCES public.orders(id) ON DELETE SET NULL,
  cash_register_id UUID REFERENCES public.cash_registers(id) ON DELETE SET NULL,
  payment_id UUID REFERENCES public.payments(id) ON DELETE SET NULL,
  type TEXT NOT NULL CHECK (type IN ('charge', 'payment')),
  amount NUMERIC(15, 2) NOT NULL CHECK (amount > 0),
  payment_method TEXT,
  notes TEXT,
  transaction_date TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

ALTER TABLE public.credit_transactions
  ADD COLUMN IF NOT EXISTS tenant_id UUID NOT NULL DEFAULT public.get_my_tenant_id() REFERENCES public.tenants(id) ON DELETE CASCADE;

-- 4. Índices compuestos multi-tenant
CREATE INDEX IF NOT EXISTS idx_credit_tx_tenant_customer_date
  ON public.credit_transactions (tenant_id, customer_id, transaction_date DESC);

CREATE INDEX IF NOT EXISTS idx_credit_tx_tenant_date
  ON public.credit_transactions (tenant_id, transaction_date DESC);

CREATE INDEX IF NOT EXISTS idx_credit_tx_order_id
  ON public.credit_transactions (order_id)
  WHERE order_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_credit_tx_cash_register_id
  ON public.credit_transactions (cash_register_id)
  WHERE cash_register_id IS NOT NULL;

-- 5. Trigger automático para updated_at
CREATE OR REPLACE FUNCTION public.touch_credit_transactions_updated_at()
RETURNS trigger AS $$
BEGIN
  NEW.updated_at = timezone('utc', now());
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_credit_transactions_updated_at ON public.credit_transactions;
CREATE TRIGGER trg_credit_transactions_updated_at
  BEFORE UPDATE ON public.credit_transactions
  FOR EACH ROW
  EXECUTE FUNCTION public.touch_credit_transactions_updated_at();

-- 6. RLS de aislamiento estricto por tenant (idéntico a 04_strict_tenant_rls_fix.sql)
ALTER TABLE public.credit_transactions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Permitir lectura de credit_transactions a autenticados" ON public.credit_transactions;
DROP POLICY IF EXISTS "Permitir inserción de credit_transactions a autenticados" ON public.credit_transactions;
DROP POLICY IF EXISTS "Permitir actualización de credit_transactions a autenticados" ON public.credit_transactions;
DROP POLICY IF EXISTS "Permitir eliminación de credit_transactions a autenticados" ON public.credit_transactions;
DROP POLICY IF EXISTS "tenant_isolation_credit_transactions" ON public.credit_transactions;

CREATE POLICY "tenant_isolation_credit_transactions"
  ON public.credit_transactions FOR ALL TO authenticated
  USING (
    tenant_id = public.get_my_tenant_id()
    OR (public.is_superadmin() AND public.get_my_tenant_id() IS NULL)
  )
  WITH CHECK (
    tenant_id = public.get_my_tenant_id()
    OR (public.is_superadmin() AND public.get_my_tenant_id() IS NULL)
  );

GRANT ALL ON public.credit_transactions TO postgres, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.credit_transactions TO authenticated;

-- 7. Garantizar que todos los comercios tengan registrado el método "Crédito"
--    (solo activo si el negocio ya tiene encendido el módulo `usa_creditos`)
INSERT INTO public.payment_methods (tenant_id, name, is_active)
SELECT t.id, 'Crédito', COALESCE((t.active_modules ->> 'usa_creditos')::BOOLEAN, false)
FROM public.tenants t
ON CONFLICT (tenant_id, name) DO NOTHING;

-- 8. Publicar en Supabase Realtime
DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.credit_transactions;
EXCEPTION
  WHEN duplicate_object THEN NULL;
  WHEN undefined_object THEN NULL;
END $$;

COMMIT;
NOTIFY pgrst, 'reload schema';
