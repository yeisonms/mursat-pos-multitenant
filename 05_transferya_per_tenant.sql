-- ======================================================================================
-- MIGRACIÓN 05 — TRANSFERYA MERCHANT ID INDEPENDIENTE POR NEGOCIO (MULTI-TENANT)
-- Ejecutar en el SQL Editor de Supabase después de 04_strict_tenant_rls_fix.sql
-- ======================================================================================
-- Permite que cada negocio (tenant) conecte su propio Merchant ID de transferYA,
-- aislando los dispositivos y notificaciones bancarias entre clientes.
-- ======================================================================================

BEGIN;

-- 1. Columna transferya_merchant_id en public.tenants (única por comercio si se asigna)
ALTER TABLE public.tenants
  ADD COLUMN IF NOT EXISTS transferya_merchant_id TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_tenants_transferya_merchant_id_unique
  ON public.tenants (transferya_merchant_id)
  WHERE transferya_merchant_id IS NOT NULL AND btrim(transferya_merchant_id) <> '';

-- 2. Garantizar que transfer_reconciliations tenga índice por tenant_id + shift_date
CREATE INDEX IF NOT EXISTS idx_transfer_reconciliations_tenant_date
  ON public.transfer_reconciliations (tenant_id, shift_date DESC);

COMMIT;
NOTIFY pgrst, 'reload schema';
