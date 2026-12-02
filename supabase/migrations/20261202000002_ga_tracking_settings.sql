-- Add configurable Google Analytics (GA4) and tracking controls to platform_settings
ALTER TABLE public.platform_settings
  ADD COLUMN IF NOT EXISTS ga_measurement_id TEXT,
  ADD COLUMN IF NOT EXISTS ga_enabled BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS track_logged_in_users BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS track_outbound_clicks BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS anonymize_ip BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS debug_mode BOOLEAN NOT NULL DEFAULT false;
