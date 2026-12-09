-- ======================================================================================
--  07_plan_pro_89900_sync.sql — Sincronización de tarifa oficial Plan Pro ($89.900 COP)
-- ======================================================================================
--  Ejecutar en Supabase SQL Editor para que la base de datos refleje $89.900 COP/mes
--  en los negocios Plan Pro que quedaron con la tarifa inicial anterior ($99.900).
--  (No toca negocios con tarifas personalizadas distintas a 99900).
-- ======================================================================================

BEGIN;

-- 1. Actualizar el valor por defecto de la columna monthly_price en public.tenants
ALTER TABLE public.tenants
  ALTER COLUMN monthly_price SET DEFAULT 89900;

-- 2. Actualizar los comercios actualmente en Plan Pro que tenían el valor base anterior (99900)
UPDATE public.tenants
SET
  monthly_price = 89900,
  updated_at = NOW()
WHERE
  plan_code = 'pro'
  AND monthly_price = 99900;

COMMIT;
