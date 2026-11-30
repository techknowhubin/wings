-- Add Invoice Number series configuration (with Year/Month & predefined series) to gst_settings
ALTER TABLE gst_settings
  ADD COLUMN IF NOT EXISTS invoice_number_config JSONB DEFAULT '{}'::jsonb;
