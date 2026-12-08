-- ============================================================================
-- Incremental migration: Outstation One-Way Toggles, Stops & Platform Fee
-- ============================================================================

ALTER TABLE public.cab_fare_settings
  ADD COLUMN IF NOT EXISTS outstation_one_way_enabled BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS platform_fee_enabled BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS platform_fee_mode TEXT NOT NULL DEFAULT 'percent',
  ADD COLUMN IF NOT EXISTS platform_fee_value NUMERIC(10,2) NOT NULL DEFAULT 5,
  ADD COLUMN IF NOT EXISTS platform_fee_outstation BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS platform_fee_local BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS platform_fee_airport BOOLEAN NOT NULL DEFAULT true;

-- Backfill per-vehicle one_way_enabled flag (Tempo Traveller & Urbania default to false)
UPDATE public.cab_fare_settings
SET outstation_rates =
  jsonb_set(
    jsonb_set(
      jsonb_set(
        jsonb_set(
          jsonb_set(
            outstation_rates,
            '{Sedan,one_way_enabled}',
            COALESCE(outstation_rates->'Sedan'->'one_way_enabled', 'true'::jsonb),
            true
          ),
          '{MUV,one_way_enabled}',
          COALESCE(outstation_rates->'MUV'->'one_way_enabled', 'true'::jsonb),
          true
        ),
        '{SUV,one_way_enabled}',
        COALESCE(outstation_rates->'SUV'->'one_way_enabled', 'true'::jsonb),
        true
      ),
      '{Tempo Traveller,one_way_enabled}',
      COALESCE(outstation_rates->'Tempo Traveller'->'one_way_enabled', 'false'::jsonb),
      true
    ),
    '{Urbania,one_way_enabled}',
    COALESCE(outstation_rates->'Urbania'->'one_way_enabled', 'false'::jsonb),
    true
  ),
  updated_at = NOW();
