-- ============================================================================
-- Incremental migration: Independent Per-Trip-Type Platform Fee Rules
-- Allows independent % or distinct Flat (INR) fees for outstation, local, airport
-- ============================================================================

ALTER TABLE public.cab_fare_settings
  ADD COLUMN IF NOT EXISTS platform_fees JSONB NOT NULL DEFAULT '{
    "outstation": { "enabled": true, "mode": "percent", "value": 5 },
    "local": { "enabled": true, "mode": "percent", "value": 5 },
    "airport": { "enabled": true, "mode": "percent", "value": 5 }
  }'::jsonb;

-- Backfill platform_fees from any previously saved legacy single-fee columns
UPDATE public.cab_fare_settings
SET platform_fees = jsonb_build_object(
  'outstation', jsonb_build_object(
    'enabled', COALESCE(platform_fee_outstation, true),
    'mode', COALESCE(NULLIF(platform_fee_mode, ''), 'percent'),
    'value', COALESCE(platform_fee_value, 5)
  ),
  'local', jsonb_build_object(
    'enabled', COALESCE(platform_fee_local, true),
    'mode', COALESCE(NULLIF(platform_fee_mode, ''), 'percent'),
    'value', COALESCE(platform_fee_value, 5)
  ),
  'airport', jsonb_build_object(
    'enabled', COALESCE(platform_fee_airport, true),
    'mode', COALESCE(NULLIF(platform_fee_mode, ''), 'percent'),
    'value', COALESCE(platform_fee_value, 5)
  )
),
updated_at = NOW();
