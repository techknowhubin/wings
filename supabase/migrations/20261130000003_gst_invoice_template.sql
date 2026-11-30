-- Add GST Invoice Template fields to gst_settings (stored on GLOBAL row)
ALTER TABLE gst_settings
  ADD COLUMN IF NOT EXISTS company_legal_name TEXT DEFAULT 'Xplorwing',
  ADD COLUMN IF NOT EXISTS invoice_prefix TEXT DEFAULT 'XW-INV-',
  ADD COLUMN IF NOT EXISTS company_address TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS sac_code TEXT DEFAULT '998552',
  ADD COLUMN IF NOT EXISTS invoice_footer_note TEXT DEFAULT 'This is a computer-generated GST Tax Invoice. Discounts & Wing Credits are applied per Section 15 of the CGST Act.';
