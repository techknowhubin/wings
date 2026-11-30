-- Add Includes/Excludes GST mode to gst_settings
ALTER TABLE gst_settings
  ADD COLUMN IF NOT EXISTS gst_inclusive BOOLEAN NOT NULL DEFAULT false;
