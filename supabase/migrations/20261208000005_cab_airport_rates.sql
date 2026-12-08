-- ============================================================================
-- Incremental migration: Airport Transfer Rates inside Cab Fare Settings
-- Unifies Airport Transfer base fare, included KM, extra KM rate & pickup parking
-- alongside Outstation and Local Hourly pricing in cab_fare_settings.
-- ============================================================================

ALTER TABLE public.cab_fare_settings
  ADD COLUMN IF NOT EXISTS airport_rates JSONB NOT NULL DEFAULT '{
    "included_distance_km": 35,
    "pickup_parking_charge": 350,
    "rates": {
      "Sedan": { "base_fare": 1099, "extra_km_rate": 14 },
      "MUV": { "base_fare": 1699, "extra_km_rate": 18 },
      "SUV": { "base_fare": 2299, "extra_km_rate": 24 }
    }
  }'::jsonb;

-- Ensure existing row receives default airport_rates JSONB if null/missing keys
UPDATE public.cab_fare_settings
SET airport_rates = COALESCE(
  airport_rates,
  '{
    "included_distance_km": 35,
    "pickup_parking_charge": 350,
    "rates": {
      "Sedan": { "base_fare": 1099, "extra_km_rate": 14 },
      "MUV": { "base_fare": 1699, "extra_km_rate": 18 },
      "SUV": { "base_fare": 2299, "extra_km_rate": 24 }
    }
  }'::jsonb
),
updated_at = NOW();
