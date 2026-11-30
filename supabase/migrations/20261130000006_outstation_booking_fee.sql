-- Add customizable outstation cab booking fee percentage to platform_settings
ALTER TABLE public.platform_settings
  ADD COLUMN IF NOT EXISTS outstation_booking_fee_pct NUMERIC NOT NULL DEFAULT 10;
