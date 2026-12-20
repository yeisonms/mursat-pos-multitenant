-- =========================================================================================
-- MIGRACIÓN 14: PERFILES DE IMPRESORA TÉRMICA (58mm / 80mm), USB WINDOWS Y CONEXIONES
-- =========================================================================================
-- Descripción:
-- Extiende la tabla public.printers para soportar:
--   - Anchos de papel: '80mm' (estándar, 48 cols) y '58mm' (compacta, 32 cols)
--   - Tipos de conexión:
--       'network'         -> Red LAN / IP (print-proxy TCP 9100)
--       'usb_windows'     -> USB / Bluetooth en Windows vía print-proxy (spooler RAW)
--       'usb_browser'     -> USB PC vía navegador (iframe oculto + --kiosk-printing)
--       'bluetooth_rawbt' -> Android RawBT
--   - device_name: nombre exacto de la impresora en Windows (ej. "POS58 Printer")
--   - auto_cut: activa o desactiva el corte automático (GS V 0)
--
-- Script 100% idempotente y retrocompatible (puede ejecutarse varias veces sin error).
-- =========================================================================================

ALTER TABLE public.printers
  ADD COLUMN IF NOT EXISTS paper_width TEXT NOT NULL DEFAULT '80mm';

ALTER TABLE public.printers
  ADD COLUMN IF NOT EXISTS connection_type TEXT NOT NULL DEFAULT 'network';

ALTER TABLE public.printers
  ADD COLUMN IF NOT EXISTS device_name TEXT;

ALTER TABLE public.printers
  ADD COLUMN IF NOT EXISTS auto_cut BOOLEAN NOT NULL DEFAULT true;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'printers_paper_width_check'
      AND conrelid = 'public.printers'::regclass
  ) THEN
    ALTER TABLE public.printers
      ADD CONSTRAINT printers_paper_width_check
      CHECK (paper_width IN ('58mm', '80mm'));
  END IF;

  -- Actualizar constraint de connection_type para incluir usb_windows de forma idempotente
  IF EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'printers_connection_type_check'
      AND conrelid = 'public.printers'::regclass
  ) THEN
    ALTER TABLE public.printers
      DROP CONSTRAINT printers_connection_type_check;
  END IF;

  ALTER TABLE public.printers
    ADD CONSTRAINT printers_connection_type_check
    CHECK (connection_type IN ('network', 'usb_windows', 'usb_browser', 'bluetooth_rawbt'));
END $$;

COMMENT ON COLUMN public.printers.paper_width IS 'Ancho del papel térmico: 80mm (estándar, 48 cols) o 58mm (compacta, 32 cols)';
COMMENT ON COLUMN public.printers.connection_type IS 'Tipo de conexión: network (LAN/IP), usb_windows (Print Proxy RAW Windows), usb_browser (USB PC vía navegador) o bluetooth_rawbt (Android RawBT)';
COMMENT ON COLUMN public.printers.device_name IS 'Nombre exacto de la impresora instalada en Windows para connection_type = usb_windows';
COMMENT ON COLUMN public.printers.auto_cut IS 'Indica si la impresora tiene cuchilla de corte automático (GS V 0)';
