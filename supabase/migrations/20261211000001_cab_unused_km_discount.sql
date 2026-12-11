-- Add Outstation Unused-KM Discount & minimum distance guardrails to cab_fare_settings
ALTER TABLE public.cab_fare_settings
  ADD COLUMN IF NOT EXISTS unused_km_discount_enabled boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS unused_km_discount_percent numeric(5,2) NOT NULL DEFAULT 50,
  ADD COLUMN IF NOT EXISTS low_utilization_threshold_km_per_day integer NOT NULL DEFAULT 200,
  ADD COLUMN IF NOT EXISTS min_outstation_round_trip_km integer NOT NULL DEFAULT 250,
  ADD COLUMN IF NOT EXISTS min_outstation_one_way_km integer NOT NULL DEFAULT 150;

UPDATE public.cab_fare_settings
SET
  unused_km_discount_enabled = COALESCE(unused_km_discount_enabled, true),
  unused_km_discount_percent = COALESCE(unused_km_discount_percent, 50),
  low_utilization_threshold_km_per_day = COALESCE(low_utilization_threshold_km_per_day, 200),
  min_outstation_round_trip_km = COALESCE(min_outstation_round_trip_km, 250),
  min_outstation_one_way_km = COALESCE(min_outstation_one_way_km, 150)
WHERE id = '00000000-0000-0000-0000-000000000001';
