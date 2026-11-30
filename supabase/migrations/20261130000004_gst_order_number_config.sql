-- Add Order Number format configuration to gst_settings (stored on GLOBAL row)
ALTER TABLE gst_settings
  ADD COLUMN IF NOT EXISTS order_number_config JSONB DEFAULT '{}'::jsonb;
