-- Add Company GSTIN, Home State, and Intra/Inter-state supply mode to gst_settings
ALTER TABLE gst_settings
  ADD COLUMN IF NOT EXISTS company_gst_number TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS company_state TEXT DEFAULT 'Karnataka',
  ADD COLUMN IF NOT EXISTS default_supply_type TEXT DEFAULT 'auto';
