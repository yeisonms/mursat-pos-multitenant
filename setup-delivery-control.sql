-- ======================================================================================
-- CONTROL EN TIEMPO REAL Y LIQUIDACIÓN DE DOMICILIOS
-- Ejecuta este script en el SQL Editor de Supabase
-- ======================================================================================

DO $$
BEGIN
  -- 1. Columna para identificar exactamente qué domiciliario entregó/llevó el pedido
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'orders' AND column_name = 'delivery_person_id'
  ) THEN
    ALTER TABLE public.orders
      ADD COLUMN delivery_person_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL;
  END IF;

  -- 2. Columnas para controlar si el domiciliario ya entregó/liquidó ese pedido en caja
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'orders' AND column_name = 'delivery_settled'
  ) THEN
    ALTER TABLE public.orders
      ADD COLUMN delivery_settled BOOLEAN DEFAULT false;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'orders' AND column_name = 'delivery_settled_at'
  ) THEN
    ALTER TABLE public.orders
      ADD COLUMN delivery_settled_at TIMESTAMP WITH TIME ZONE;
  END IF;

  -- 3. Asegurar que exista el método de pago "Crédito" si aún no está registrado
  IF NOT EXISTS (
    SELECT 1 FROM public.payment_methods
    WHERE LOWER(TRANSLATE(name, 'áéíóúÁÉÍÓÚ', 'aeiouAEIOU')) = 'credito'
  ) THEN
    INSERT INTO public.payment_methods (name, is_active)
    VALUES ('Crédito', true);
  END IF;

  -- 4. Habilitar Realtime en la tabla public.orders para notificaciones instantáneas en Caja/Admin
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'orders'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.orders;
  END IF;
END $$;

-- Permite recibir el estado anterior y nuevo completo en eventos UPDATE de Realtime
ALTER TABLE public.orders REPLICA IDENTITY FULL;

-- Recargar caché del esquema en PostgREST
NOTIFY pgrst, 'reload schema';
