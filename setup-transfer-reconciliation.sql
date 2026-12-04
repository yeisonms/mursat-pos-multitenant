-- ======================================================================================
-- CONCILIACIÓN NOCTURNA DE TRANSFERENCIAS (SINVER + TRANSFERYA)
-- Ejecuta este script en el SQL Editor del Supabase de SINVER
-- ======================================================================================

CREATE TABLE IF NOT EXISTS public.transfer_reconciliations (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  cash_register_id UUID REFERENCES public.cash_registers(id) ON DELETE SET NULL,
  shift_date DATE NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('auto_matched', 'manual_matched', 'manual_approved')),
  transferya_notification_id UUID,
  transferya_snapshot JSONB,
  notes TEXT,
  verified_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  verified_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc', NOW()) NOT NULL,
  CONSTRAINT transfer_reconciliations_order_unique UNIQUE (order_id),
  CONSTRAINT transfer_reconciliations_notif_unique UNIQUE (transferya_notification_id)
);

CREATE INDEX IF NOT EXISTS idx_transfer_reconciliations_shift_date
  ON public.transfer_reconciliations (shift_date);

ALTER TABLE public.transfer_reconciliations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Permitir gestion de conciliaciones a personal autenticado"
  ON public.transfer_reconciliations;

CREATE POLICY "Permitir gestion de conciliaciones a personal autenticado"
  ON public.transfer_reconciliations
  FOR ALL
  TO authenticated
  USING (true)
  WITH CHECK (true);

NOTIFY pgrst, 'reload schema';
